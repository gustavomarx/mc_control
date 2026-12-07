// Checagens do atendimento no WhatsApp: só regras, sem IA.
// Os dados vêm da mc_extension (lista de conversas do WhatsApp Web) e ficam só na memória
// do navegador. Nada aqui grava texto de conversa em lugar nenhum.

export interface MensagemWa {
  deMim: boolean
  t: number        // segundos (epoch)
  tipo: string
  texto: string    // até 300 caracteres (texto ou legenda)
}

export interface ConversaWa {
  id: string           // id interno do WhatsApp (para abrir a conversa)
  nome: string         // nome salvo ou nome do perfil da cliente ('' se não tiver)
  telefone: string     // só dígitos, com DDI (ex.: 5548999991234) ou '' se não deu para descobrir
  naoLidas: number     // -1 = marcada como não lida
  t: number            // última atividade (segundos)
  mensagens: MensagemWa[]  // últimas mensagens carregadas, em ordem
}

export type OpcaoDia = 'hoje_meio_dia' | 'hoje' | 'ontem' | 'dia_2' | 'dia_3' | 'dia_4' | 'dia_5' | 'dia_6' | '7dias'

export interface Janela {
  opcao: OpcaoDia
  rotulo: string
  inicio: number           // segundos
  fim: number              // segundos
  esperaMin: number        // segundos que a cliente precisa estar esperando para contar
  incluirEsquecidas: boolean
}

export type Check = 'sem_resposta' | 'comprovante' | 'pergunta' | 'esquecida' | 'retorno' | 'nao_lida'

export interface ItemCheck {
  conversaId: string
  nome: string
  telefone: string
  final4: string
  quando: number     // segundos: mensagem que motivou o alerta
  trecho: string     // prévia curta da mensagem (só na tela)
}

export const CHECKS: { chave: Check; emoji: string; titulo: string; descricao: string }[] = [
  { chave: 'sem_resposta', emoji: '🔴', titulo: 'Sem resposta',               descricao: 'A última mensagem é da cliente e ninguém respondeu' },
  { chave: 'comprovante',  emoji: '💳', titulo: 'Comprovante sem retorno',    descricao: 'Pedimos o comprovante e a cliente não respondeu' },
  { chave: 'pergunta',     emoji: '🟣', titulo: 'Pergunta sem resposta',      descricao: 'Fomos os últimos a falar, com uma pergunta, e a cliente não respondeu' },
  { chave: 'esquecida',    emoji: '🟠', titulo: 'Esquecidas (até 7 dias)',     descricao: 'A cliente falou antes de hoje e ficou sem resposta' },
  { chave: 'retorno',      emoji: '🟡', titulo: 'Retorno prometido',          descricao: 'Dissemos que íamos retornar e a cliente não voltou a falar' },
  { chave: 'nao_lida',     emoji: '🔵', titulo: 'Não lidas',                  descricao: 'Conversa com mensagem não lida' },
]

const PALAVRA_COMPROVANTE = /comprovante/i
// Assinatura do estúdio (ex.: "*Simone | Studio Meus Cílios*"): mensagem nossa, mesmo que
// o WhatsApp Web não a marque como enviada por nós (mensagens da Simone em outro computador)
const ASSINATURA_STUDIO = /\*[^*\n]*studio\s+meus\s+c[ií]lios[^*\n]*\*|^\s*studio\s+meus\s+c[ií]lios/i
const ehPergunta = (texto: string) => texto.replace(/https?:\/\/\S+/gi, '').includes('?')
const ehFigurinha = (m: MensagemWa) => m.tipo === 'sticker'
const PROMESSA = /\b(vou (verificar|ver|checar|confirmar|consultar|olhar)|te (aviso|retorno|confirmo|falo|mando|envio)|j[áa] te (retorno|aviso|falo|confirmo|chamo)|retorno (em breve|j[áa]|assim)|assim que (eu )?(souber|tiver|conseguir|verificar|confirmar)|vou te (retornar|avisar|chamar|mandar|enviar)|aguarda (s[óo] )?um (pouquinho|momento|minuto))/i

const DIA = 86_400
const DIAS_SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']

function inicioDoDia(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

const seg = (d: Date) => Math.floor(d.getTime() / 1000)

function ddmm(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Opções iguais à barra lateral do WhatsApp: Hoje, Ontem, depois os dias da semana
export function opcoesDia(agora = new Date()): { value: OpcaoDia; label: string }[] {
  const hoje = inicioDoDia(agora)
  const ops: { value: OpcaoDia; label: string }[] = [
    { value: 'hoje_meio_dia', label: 'Hoje · meio-dia (esperando há mais de 30 min)' },
    { value: 'hoje',          label: 'Hoje · fim do dia' },
    { value: 'ontem',         label: `Ontem (${ddmm(new Date(hoje.getTime() - DIA * 1000))})` },
  ]
  for (let n = 2; n <= 6; n++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - n)
    ops.push({ value: `dia_${n}` as OpcaoDia, label: `${DIAS_SEMANA[d.getDay()]} (${ddmm(d)})` })
  }
  ops.push({ value: '7dias', label: 'Últimos 7 dias' })
  return ops
}

// Antes das 15h sugere o meio-dia; depois, o fim do dia
export function opcaoSugerida(agora = new Date()): OpcaoDia {
  return agora.getHours() < 15 ? 'hoje_meio_dia' : 'hoje'
}

export function janelaDe(opcao: OpcaoDia, agora = new Date()): Janela {
  const hoje = inicioDoDia(agora)
  const label = opcoesDia(agora).find(o => o.value === opcao)?.label ?? opcao
  const diaN = (n: number) => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - n)
  switch (opcao) {
    case 'hoje_meio_dia':
      return { opcao, rotulo: `Meio-dia · ${ddmm(hoje)}`, inicio: seg(hoje), fim: seg(agora), esperaMin: 30 * 60, incluirEsquecidas: true }
    case 'hoje':
      return { opcao, rotulo: `Fim do dia · ${ddmm(hoje)}`, inicio: seg(hoje), fim: seg(agora), esperaMin: 0, incluirEsquecidas: true }
    case '7dias':
      return { opcao, rotulo: `Últimos 7 dias (${ddmm(diaN(6))} a ${ddmm(hoje)})`, inicio: seg(diaN(6)), fim: seg(agora), esperaMin: 0, incluirEsquecidas: false }
    default: {
      const n = opcao === 'ontem' ? 1 : Number(opcao.split('_')[1])
      const d = diaN(n)
      return { opcao, rotulo: label, inicio: seg(d), fim: seg(d) + DIA - 1, esperaMin: 0, incluirEsquecidas: false }
    }
  }
}

// Desde quando a extensão precisa trazer conversas (cobre o pior caso: 7 dias + folga)
export function desdeParaLeitura(agora = new Date()): number {
  return seg(inicioDoDia(agora)) - 7 * DIA
}

function item(c: ConversaWa, m: { t: number; texto: string } | null, t: number): ItemCheck {
  return {
    conversaId: c.id,
    nome: c.nome,
    telefone: c.telefone,
    final4: c.telefone.slice(-4),
    quando: t,
    // Texto como veio da extensão (até 300 caracteres), mantendo as quebras de linha
    trecho: (m?.texto ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
  }
}

export function analisar(conversas: ConversaWa[], janela: Janela, agora = new Date()): Record<Check, ItemCheck[]> {
  const r: Record<Check, ItemCheck[]> = { sem_resposta: [], comprovante: [], pergunta: [], esquecida: [], retorno: [], nao_lida: [] }
  const agoraS = seg(agora)
  const inicioHoje = seg(inicioDoDia(agora))
  const dentro = (t: number) => t >= janela.inicio && t <= janela.fim
  // Na janela e esperando o mínimo (meio-dia: 30 min)
  const conta = (t: number) => dentro(t) && agoraS - t >= janela.esperaMin

  for (const c of conversas) {
    const todas = [...c.mensagens].sort((a, b) => a.t - b.t)
    // Figurinha não conta: nem como mensagem da cliente, nem como nossa
    const msgs = todas
      .filter(m => !ehFigurinha(m))
      .map(m => (m.deMim || !ASSINATURA_STUDIO.test(m.texto) ? m : { ...m, deMim: true }))
    const ultima = msgs[msgs.length - 1]

    // Não lida: ignora se tudo o que está sem ler é figurinha (-1 = marcada como não lida à mão)
    const naoLidasSoFigurinha = c.naoLidas > 0 && todas.length >= c.naoLidas && todas.slice(-c.naoLidas).every(ehFigurinha)
    if (c.naoLidas !== 0 && !naoLidasSoFigurinha && dentro(c.t)) r.nao_lida.push(item(c, ultima ?? null, c.t))
    if (!ultima) continue

    if (!ultima.deMim) {
      // Cliente falou por último
      if (conta(ultima.t)) r.sem_resposta.push(item(c, ultima, ultima.t))
      else if (janela.incluirEsquecidas && ultima.t < inicioHoje && ultima.t >= inicioHoje - 7 * DIA) r.esquecida.push(item(c, ultima, ultima.t))
      continue
    }

    // Nós falamos por último: olha nossas mensagens depois da última fala da cliente
    const nossas: MensagemWa[] = []
    for (let i = msgs.length - 1; i >= 0 && msgs[i].deMim; i--) nossas.unshift(msgs[i])
    const daMaisNova = [...nossas].reverse()

    // 1) Pedido de comprovante tem prioridade (costuma vir com "?")
    const comp = daMaisNova.find(m => PALAVRA_COMPROVANTE.test(m.texto))
    if (comp) {
      if (conta(comp.t)) r.comprovante.push(item(c, comp, comp.t))
      continue
    }
    // 2) Pergunta x promessa: vale a mais recente (pergunta → a cliente deve; promessa → nós devemos)
    const chave = daMaisNova.find(m => PROMESSA.test(m.texto) || ehPergunta(m.texto))
    if (!chave || !conta(chave.t)) continue
    if (PROMESSA.test(chave.texto)) r.retorno.push(item(c, chave, chave.t))
    else r.pergunta.push(item(c, chave, chave.t))
  }

  for (const k of Object.keys(r) as Check[]) r[k].sort((a, b) => a.quando - b.quando)
  return r
}

// ── Formatação ───────────────────────────────────────────────────────────

export function haQuanto(t: number, agora = new Date()): string {
  const s = Math.max(0, Math.floor(agora.getTime() / 1000) - t)
  if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`
  if (s < DIA) return `há ${Math.floor(s / 3600)}h`
  const d = Math.floor(s / DIA)
  return `há ${d} dia${d > 1 ? 's' : ''}`
}

// "Ana Paula Souza" → "Ana S." (para o Discord)
export function nomeCurto(nome: string): string {
  const partes = nome.replace(/[^\p{L}\s'-]/gu, ' ').trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return 'Sem nome'
  if (partes.length === 1) return partes[0].slice(0, 20)
  return `${partes[0].slice(0, 20)} ${partes[partes.length - 1][0].toUpperCase()}.`
}

// 5548999991234 → (48) 99999-1234
export function formatarTelefone(tel: string): string {
  const t = tel.startsWith('55') && tel.length >= 12 ? tel.slice(2) : tel
  if (t.length === 11) return `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`
  if (t.length === 10) return `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`
  return tel ? `+${tel}` : ''
}
