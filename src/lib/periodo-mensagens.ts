// Períodos padrão dos templates de mensagem.
// O studio atende de segunda a sábado: "dia de atendimento" pula domingo
// (D+1 no sábado é segunda; D-1 na segunda é sábado).
// Datas em horário local do navegador, no formato AAAA-MM-DD.

import type { RegraPeriodoTemplate, RelatorioTemplate, MensagemTemplate } from '@/types'

export interface Periodo { inicio: string; fim: string }

export const REGRAS_PERIODO: { value: RegraPeriodoTemplate; label: string; descricao: string }[] = [
  { value: 'hoje',            label: 'Hoje',             descricao: 'o dia de hoje (na segunda, inclui o domingo)' },
  { value: 'd+1',             label: 'D+1',              descricao: 'próximo dia de atendimento (sábado → segunda)' },
  { value: 'd+2',             label: 'D+2',              descricao: 'segundo dia de atendimento à frente' },
  { value: 'd-1',             label: 'D-1',              descricao: 'último dia de atendimento (segunda → sábado)' },
  { value: 'semana_anterior', label: 'Semana anterior',  descricao: 'seg a sáb da semana passada, fechada' },
  { value: 'semana_atual',    label: 'Semana atual',     descricao: 'seg a sáb desta semana' },
  { value: 'proxima_semana',  label: 'Próxima semana',   descricao: 'seg a sáb da semana que vem' },
  { value: 'mes_anterior',    label: 'Mês anterior',     descricao: 'do dia 1 ao último dia do mês passado' },
  { value: 'mes_atual',       label: 'Mês atual',        descricao: 'do dia 1 ao último dia deste mês' },
  { value: 'proximo_mes',     label: 'Próximo mês',      descricao: 'do dia 1 ao último dia do mês que vem' },
]

export const RELATORIOS: { value: RelatorioTemplate; label: string; codigo?: string }[] = [
  { value: '0051',    label: '0051 · Agendamentos',  codigo: '0051' },
  { value: '0001',    label: '0001 · Aniversariantes', codigo: '0001' },
  { value: 'arquivo', label: 'Arquivo manual (CRM, outros)' },
]

export const STATUS_OPCOES = [
  'Agendado', 'Confirmado', 'Aguardando', 'Em Atendimento', 'Pago', 'Finalizado', 'Faltou', 'Cancelado', 'Recuperacao',
]

// Template antigo sem relatório definido: aniversário usa o 0001, o resto o 0051
export function relatorioDoTemplate(t: Pick<MensagemTemplate, 'relatorio' | 'categoria'> | null | undefined): RelatorioTemplate {
  if (t?.relatorio) return t.relatorio
  return t?.categoria === 'aniversario' ? '0001' : '0051'
}

// ── Datas ────────────────────────────────────────────────────────────────

export function chave(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function deChave(k: string): Date {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function somar(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

function hojeLocal(): Date {
  const n = new Date()
  return new Date(n.getFullYear(), n.getMonth(), n.getDate())
}

const ehDomingo = (d: Date) => d.getDay() === 0

// n-ésimo dia de atendimento a partir de `d` (n > 0 para frente, n < 0 para trás)
function diaDeAtendimento(d: Date, n: number): Date {
  const passo = n > 0 ? 1 : -1
  let x = d
  for (let i = 0; i < Math.abs(n); i++) {
    x = somar(x, passo)
    while (ehDomingo(x)) x = somar(x, passo)
  }
  return x
}

// Segunda-feira da semana de trabalho de `d` (domingo conta como véspera da semana seguinte)
function segundaDaSemana(d: Date): Date {
  const dow = d.getDay()
  return dow === 0 ? somar(d, 1) : somar(d, 1 - dow)
}

export function calcularPeriodo(regra: RegraPeriodoTemplate, ref: Date = hojeLocal()): Periodo {
  const hoje = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate())
  const unico = (d: Date) => ({ inicio: chave(d), fim: chave(d) })
  const semana = (seg: Date) => ({ inicio: chave(seg), fim: chave(somar(seg, 5)) })
  const mes = (delta: number) => {
    const ini = new Date(hoje.getFullYear(), hoje.getMonth() + delta, 1)
    const fim = new Date(hoje.getFullYear(), hoje.getMonth() + delta + 1, 0)
    return { inicio: chave(ini), fim: chave(fim) }
  }

  switch (regra) {
    case 'hoje':
      return hoje.getDay() === 1 ? { inicio: chave(somar(hoje, -1)), fim: chave(hoje) } : unico(hoje)
    case 'd+1': return unico(diaDeAtendimento(hoje, 1))
    case 'd+2': return unico(diaDeAtendimento(hoje, 2))
    case 'd-1': return unico(diaDeAtendimento(hoje, -1))
    case 'semana_anterior': {
      // Domingo: a semana que acabou de fechar; outros dias: a semana passada
      const seg = ehDomingo(hoje) ? somar(hoje, -6) : somar(segundaDaSemana(hoje), -7)
      return semana(seg)
    }
    case 'semana_atual':   return semana(segundaDaSemana(hoje))
    case 'proxima_semana': return semana(somar(segundaDaSemana(hoje), 7))
    case 'mes_anterior':   return mes(-1)
    case 'mes_atual':      return mes(0)
    case 'proximo_mes':    return mes(1)
  }
}

// ── Rótulos ──────────────────────────────────────────────────────────────

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export function rotuloDia(k: string): string {
  const d = deChave(k)
  return `${DIAS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function rotuloPeriodo(p: Periodo): string {
  return p.inicio === p.fim ? rotuloDia(p.inicio) : `${rotuloDia(p.inicio)} a ${rotuloDia(p.fim)}`
}

export function regraLabel(regra: RegraPeriodoTemplate | null | undefined): string {
  return REGRAS_PERIODO.find(r => r.value === regra)?.label ?? 'Sem padrão'
}

// ── Filtro por período ───────────────────────────────────────────────────

// "dd/mm/aaaa" → "AAAA-MM-DD" (ou null)
export function dataBRparaChave(s: string): string | null {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

// Dentro do período? Aniversário compara só dia/mês (aceita virada de ano, ex.: 28/12 a 03/01).
export function dataNoPeriodo(dataBR: string, p: Periodo, modo: 'data' | 'aniversario'): boolean {
  const k = dataBRparaChave(dataBR)
  if (!k) return false
  if (modo === 'data') return k >= p.inicio && k <= p.fim
  const md = k.slice(5)
  const ini = p.inicio.slice(5)
  const fim = p.fim.slice(5)
  // Período de um ano ou mais pega todo mundo
  if (deChave(p.fim).getTime() - deChave(p.inicio).getTime() >= 365 * 86_400_000) return true
  return ini <= fim ? md >= ini && md <= fim : md >= ini || md <= fim
}
