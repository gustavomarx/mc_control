'use client'

// Atendimento WhatsApp: verificação manual (meio-dia / fim do dia) do que ficou pendente
// no WhatsApp Web aberto neste computador. Só regras, sem IA.
// LGPD: as conversas são lidas pela mc_extension e ficam só na memória desta página.
// No servidor fica só a contagem; no Discord, primeiro nome + inicial e final do telefone.

import { useEffect, useMemo, useState } from 'react'
import {
  type ConversaWa, type OpcaoDia, type Check, type ItemCheck,
  CHECKS, analisar, janelaDe, opcoesDia, opcaoSugerida, desdeParaLeitura, haQuanto, formatarTelefone,
} from '@/lib/atendimento-checks'
import { detectarExtensao, pedirExtensao, versaoMinima } from '@/lib/extensao'

const VERSAO_MINIMA = '1.7'

interface RespostaLeitura {
  ok: boolean
  erro?: string
  diag?: Record<string, unknown>
  total?: number
  semTelefone?: number
  conversas?: ConversaWa[]
}

type EstadoExt = 'verificando' | 'ok' | 'ausente' | 'desatualizada'

export default function AtendimentoPage() {
  const [ext, setExt] = useState<{ estado: EstadoExt; versao: string | null }>({ estado: 'verificando', versao: null })
  const [opcao, setOpcao] = useState<OpcaoDia>(() => opcaoSugerida())
  const [enviarDiscord, setEnviarDiscord] = useState(false)  // desligado por padrão: envio só quando a pessoa marcar
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<{ texto: string; diag?: Record<string, unknown> } | null>(null)
  const [leitura, setLeitura] = useState<{ conversas: ConversaWa[]; total: number; semTelefone: number; em: Date } | null>(null)
  const [discord, setDiscord] = useState<{ opcao: OpcaoDia; status: string } | null>(null)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    detectarExtensao().then(r => setExt({
      estado: !r.instalada ? 'ausente' : versaoMinima(r.versao, VERSAO_MINIMA) ? 'ok' : 'desatualizada',
      versao: r.versao,
    }))
  }, [])

  function mostrarAviso(t: string) {
    setAviso(t)
    setTimeout(() => setAviso(''), 2500)
  }

  const opcoes = useMemo(() => opcoesDia(leitura?.em ?? new Date()), [leitura])
  const janela = useMemo(() => janelaDe(opcao, leitura?.em ?? new Date()), [opcao, leitura])
  const resultado = useMemo(
    () => leitura ? analisar(leitura.conversas, janela, leitura.em) : null,
    [leitura, janela],
  )
  const totalPendencias = resultado ? CHECKS.reduce((s, c) => s + resultado[c.chave].length, 0) : 0

  async function enviarResumo(res: Record<Check, ItemCheck[]>, rotulo: string, em: Date, mandar: boolean, op: OpcaoDia) {
    const grupos = Object.fromEntries(CHECKS.map(c => [
      c.chave,
      res[c.chave].map(i => ({ nome: i.nome, final4: i.final4, ha: haQuanto(i.quando, em) })),
    ]))
    try {
      const r = await fetch('/api/atendimento/discord', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotulo, enviarDiscord: mandar, grupos }),
      })
      const j = await r.json().catch(() => ({}))
      if (!mandar) return
      const status =
        !r.ok ? 'Não consegui enviar ao Discord (sem permissão ou sessão expirada).' :
        j.discord === 'enviado' ? 'Resumo enviado no Discord.' :
        j.discord === 'sem_webhook' ? 'Discord ainda não configurado no servidor (DISCORD_WEBHOOK_ATENDIMENTO).' :
        'Erro ao enviar ao Discord.'
      setDiscord({ opcao: op, status })
    } catch {
      if (mandar) setDiscord({ opcao: op, status: 'Erro ao enviar ao Discord.' })
    }
  }

  async function verificar() {
    setLendo(true)
    setErro(null)
    setDiscord(null)
    try {
      const em = new Date()
      const r = await pedirExtensao<RespostaLeitura>('waVerificar', { desde: desdeParaLeitura(em) }, 60_000)
      if (!r?.ok || !r.conversas) {
        setErro({ texto: r?.erro ?? 'Não consegui ler o WhatsApp Web.', diag: r?.diag })
        return
      }
      const nova = { conversas: r.conversas, total: r.total ?? r.conversas.length, semTelefone: r.semTelefone ?? 0, em }
      setLeitura(nova)
      const j = janelaDe(opcao, em)
      await enviarResumo(analisar(nova.conversas, j, em), j.rotulo, em, enviarDiscord, opcao)
    } catch (e) {
      setErro({ texto: e instanceof Error ? e.message : String(e) })
    } finally {
      setLendo(false)
    }
  }

  async function abrir(i: ItemCheck) {
    try {
      const r = await pedirExtensao<{ ok: boolean; erro?: string; recarregou?: boolean }>(
        'waAbrirConversa', { conversaId: i.conversaId, telefone: i.telefone }, 20_000,
      )
      if (!r?.ok) mostrarAviso(r?.erro ?? 'Não consegui abrir a conversa.')
      else if (r.recarregou) mostrarAviso('Abrindo no WhatsApp Web (ele recarrega)…')
    } catch (e) {
      mostrarAviso(e instanceof Error ? e.message : 'Não consegui abrir a conversa.')
    }
  }

  function copiar(tel: string) {
    navigator.clipboard.writeText(tel.startsWith('55') ? tel.slice(2) : tel).then(() => mostrarAviso('Número copiado'))
  }

  const extPronta = ext.estado === 'ok'

  return (
    <div className="flex-1 overflow-y-auto bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 py-6 lg:px-6 lg:py-8 flex flex-col gap-5">

        <div>
          <h1 className="text-lg font-semibold text-gray-900">Atendimento WhatsApp</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Confere no WhatsApp Web deste computador o que ficou pendente. As conversas não são salvas.
          </p>
        </div>

        {/* Extensão */}
        {ext.estado === 'ausente' && (
          <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            A extensão <strong>mc_extension</strong> não foi detectada neste Chrome.{' '}
            <a href="/mc_extension.zip" download className="underline font-medium">Baixar extensão</a>, instalar e recarregar a página.
          </div>
        )}
        {ext.estado === 'desatualizada' && (
          <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            A extensão está desatualizada{ext.versao ? ` (versão ${ext.versao})` : ''}. Precisa da {VERSAO_MINIMA} ou mais nova:{' '}
            <a href="/mc_extension.zip" download className="underline font-medium">baixe de novo</a>, extraia por cima da pasta antiga e
            clique em recarregar em <span className="font-mono">chrome://extensions</span>.
          </div>
        )}

        {/* Controles */}
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1.5">Quais conversas</label>
              <select
                value={opcao}
                onChange={e => setOpcao(e.target.value as OpcaoDia)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                {opcoes.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <button
              onClick={verificar}
              disabled={!extPronta || lendo}
              className="px-5 py-2.5 bg-rose-700 hover:bg-rose-800 disabled:opacity-40 text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              {lendo ? 'Lendo o WhatsApp…' : leitura ? 'Verificar de novo' : 'Verificar WhatsApp'}
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none w-fit">
            <input type="checkbox" checked={enviarDiscord} onChange={e => setEnviarDiscord(e.target.checked)} className="accent-rose-700 w-4 h-4" />
            Enviar resumo no Discord ao verificar
          </label>
          <p className="text-xs text-gray-400">
            Deixe o WhatsApp Web aberto e carregado neste Chrome. Conversas arquivadas e grupos ficam de fora.
          </p>
        </div>

        {erro && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {erro.texto}
            {erro.diag && (
              <details className="mt-2 text-xs text-red-500">
                <summary className="cursor-pointer">Detalhes técnicos</summary>
                <pre className="mt-1 whitespace-pre-wrap">{JSON.stringify(erro.diag, null, 2)}</pre>
              </details>
            )}
          </div>
        )}

        {/* Resultado */}
        {leitura && resultado && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-gray-700 mr-1">{janela.rotulo}</span>
              {CHECKS.map(c => (
                <span key={c.chave} className={`text-xs font-medium px-2.5 py-1 rounded-full border ${
                  resultado[c.chave].length ? 'bg-white border-gray-200 text-gray-700' : 'bg-gray-50 border-gray-100 text-gray-400'
                }`}>
                  {c.emoji} {c.titulo}: {resultado[c.chave].length}
                </span>
              ))}
            </div>

            {discord && discord.opcao === opcao ? (
              <p className={`text-xs ${discord.status.startsWith('Resumo') ? 'text-emerald-700' : 'text-amber-700'}`}>{discord.status}</p>
            ) : (
              <button
                onClick={() => enviarResumo(resultado, janela.rotulo, leitura.em, true, opcao)}
                className="self-start text-xs text-gray-500 underline underline-offset-2 hover:text-rose-700"
              >
                Enviar este resumo no Discord
              </button>
            )}

            {totalPendencias === 0 && (
              <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-sm text-gray-500 shadow-sm">
                Nenhuma pendência nesse período. 🎉
              </div>
            )}

            {CHECKS.filter(c => resultado[c.chave].length > 0).map(c => (
              <div key={c.chave} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b border-gray-100">
                  <h2 className="text-sm font-semibold text-gray-900">{c.emoji} {c.titulo} ({resultado[c.chave].length})</h2>
                  <p className="text-xs text-gray-500">{c.descricao}</p>
                </div>
                <ul className="divide-y divide-gray-50">
                  {resultado[c.chave].map(i => (
                    <li key={`${c.chave}-${i.conversaId}`} className="px-5 py-3 flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-sm font-medium text-gray-900">{i.nome || 'Sem nome'}</span>
                          {i.telefone ? (
                            <span className="text-xs text-gray-500 font-mono">
                              {formatarTelefone(i.telefone).slice(0, -4)}<strong className="text-gray-900">{i.telefone.slice(-4)}</strong>
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">telefone não identificado</span>
                          )}
                          <span className="text-xs text-rose-700">{haQuanto(i.quando, leitura.em)}</span>
                        </div>
                        {i.trecho && <Trecho texto={i.trecho} />}
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        {i.telefone && (
                          <button onClick={() => copiar(i.telefone)} className="text-xs text-gray-500 border border-gray-200 rounded-lg px-2.5 py-1 hover:bg-gray-50">
                            Copiar nº
                          </button>
                        )}
                        <button onClick={() => abrir(i)} className="text-xs text-emerald-700 border border-emerald-200 bg-emerald-50 rounded-lg px-2.5 py-1 hover:bg-emerald-100">
                          Abrir
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <p className="text-xs text-gray-400">
              Lido às {leitura.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}:{' '}
              {leitura.conversas.length} conversa{leitura.conversas.length !== 1 ? 's' : ''} dos últimos 7 dias
              {leitura.semTelefone > 0 && ` · ${leitura.semTelefone} sem telefone identificado`}.
              Trocar o período acima recalcula na hora, sem ler de novo.
            </p>
          </>
        )}
      </div>

      {aviso && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 bg-gray-900 text-white text-sm rounded-xl shadow-xl">
          {aviso}
        </div>
      )}
    </div>
  )
}

// Mensagem em até 3 linhas; clique para ver inteira
function Trecho({ texto }: { texto: string }) {
  const [aberto, setAberto] = useState(false)
  const longo = texto.length > 160 || texto.split('\n').length > 3
  return (
    <div className="mt-1">
      <p className={`text-xs text-gray-600 whitespace-pre-line break-words bg-gray-50 border-l-2 border-gray-200 rounded-r px-2 py-1 ${aberto ? '' : 'line-clamp-3'}`}>
        {texto}
      </p>
      {longo && (
        <button onClick={() => setAberto(a => !a)} className="text-[11px] text-rose-700 hover:underline mt-0.5">
          {aberto ? 'mostrar menos' : 'ver mensagem inteira'}
        </button>
      )}
    </div>
  )
}
