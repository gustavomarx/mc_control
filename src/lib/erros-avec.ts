// Traduz os erros técnicos da mc_extension ao baixar relatórios do AVEC.
//
// Sem login, o AVEC redireciona admin.avec.beauty → www.avec.app (tela de login). A extensão
// não tem permissão nesse domínio e o Chrome devolve:
//   Cannot access contents of url "https://www.avec.app/". Extension manifest must request permission to access this host.

export const AVEC_LOGIN_URL = 'https://admin.avec.beauty/admin'

const SINAIS_SEM_LOGIN = [
  /avec\.app/i,
  /cannot access contents of (url|the page)/i,
  /must request permission to access/i,
]

export function traduzirErroAvec(erro: string | undefined | null): { texto: string; semLogin: boolean } {
  const e = (erro ?? '').trim()
  if (SINAIS_SEM_LOGIN.some(r => r.test(e))) {
    return {
      texto: 'Você não está logado no AVEC. Entre no AVEC neste Chrome e tente de novo.',
      semLogin: true,
    }
  }
  return { texto: e || 'Erro desconhecido', semLogin: false }
}
