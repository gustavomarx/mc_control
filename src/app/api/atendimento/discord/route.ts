export const runtime = 'nodejs'

import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from 'firebase-admin/auth'
import { Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/firebase-admin'
import { CHECKS, nomeCurto, type Check } from '@/lib/atendimento-checks'

// Recebe o resultado da verificação do WhatsApp (feita no navegador), guarda só as contagens
// e, se pedido, manda o resumo para o canal de atendimento no Discord.
// LGPD: no Discord vai só primeiro nome + inicial e os 4 últimos dígitos. Sem texto de mensagem.
//
// Env: DISCORD_WEBHOOK_ATENDIMENTO

interface ItemEntrada { nome?: string; final4?: string; ha?: string }
interface Entrada {
  rotulo?: string
  enviarDiscord?: boolean
  grupos?: Partial<Record<Check, ItemEntrada[]>>
}

async function requisitante(req: NextRequest) {
  const token = req.cookies.get('firebase-token')?.value
  if (!token) return null
  try {
    const decoded = await getAuth().verifyIdToken(token)
    const snap = await adminDb.collection('usuarios').doc(decoded.uid).get()
    const u = snap.data()
    if (!u || u.ativo === false) return null
    if (u.perfil !== 'admin' && !u.permissoes?.atendimento) return null
    return { uid: decoded.uid, nome: String(u.nome ?? '') }
  } catch {
    return null
  }
}

const MAX_POR_GRUPO = 30
const LIMITE_DISCORD = 1900  // o Discord aceita até 2000 caracteres por mensagem

// Divide em mensagens de até LIMITE_DISCORD caracteres, sempre em linha inteira
function dividir(texto: string): string[] {
  const partes: string[] = []
  let atual = ''
  for (const linha of texto.split('\n')) {
    if (atual && atual.length + linha.length + 1 > LIMITE_DISCORD) { partes.push(atual); atual = '' }
    atual = atual ? `${atual}\n${linha}` : linha.slice(0, LIMITE_DISCORD)
  }
  if (atual) partes.push(atual)
  return partes
}

function montarMensagem(rotulo: string, grupos: Entrada['grupos'], quem: string): string {
  const linhas = [`📋 **Atendimento WhatsApp · ${rotulo}**`]
  let algum = false
  for (const c of CHECKS) {
    const itens = grupos?.[c.chave] ?? []
    if (!itens.length) continue
    algum = true
    if (c.chave === 'nao_lida') { linhas.push(`${c.emoji} ${c.titulo}: ${itens.length}`); continue }
    linhas.push('', `${c.emoji} **${c.titulo} (${itens.length})**`)
    for (const it of itens.slice(0, MAX_POR_GRUPO)) {
      const final = /^\d{4}$/.test(it.final4 ?? '') ? ` · final ${it.final4}` : ''
      const ha = it.ha ? ` · ${String(it.ha).slice(0, 20)}` : ''
      linhas.push(`${nomeCurto(String(it.nome ?? ''))}${final}${ha}`)
    }
    if (itens.length > MAX_POR_GRUPO) linhas.push(`_+ ${itens.length - MAX_POR_GRUPO} no sistema_`)
  }
  if (!algum) linhas.push('Nenhuma pendência encontrada. 🎉')
  if (quem) linhas.push('', `-# verificado por ${nomeCurto(quem)}`)
  return linhas.join('\n')
}

export async function POST(req: NextRequest) {
  const u = await requisitante(req)
  if (!u) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })

  const corpo = await req.json().catch(() => null) as Entrada | null
  if (!corpo?.grupos) return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  const rotulo = String(corpo.rotulo ?? '').slice(0, 80)

  const contagens = Object.fromEntries(CHECKS.map(c => [c.chave, corpo.grupos?.[c.chave]?.length ?? 0]))

  let discord: 'enviado' | 'nao_pedido' | 'sem_webhook' | 'erro' = 'nao_pedido'
  if (corpo.enviarDiscord) {
    const url = process.env.DISCORD_WEBHOOK_ATENDIMENTO
    if (!url) discord = 'sem_webhook'
    else {
      discord = 'enviado'
      for (const parte of dividir(montarMensagem(rotulo, corpo.grupos, u.nome))) {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: parte, allowed_mentions: { parse: [] } }),
        }).catch(() => null)
        if (!r?.ok) { discord = 'erro'; break }
      }
    }
  }

  try {
    await adminDb.collection('atendimento_verificacoes').add({
      criadoEm: Timestamp.now(), rotulo, contagens, discord, uid: u.uid,
    })
  } catch (err) {
    console.error('[atendimento/discord] histórico', err)
  }

  return NextResponse.json({ ok: true, discord })
}
