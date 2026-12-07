'use client'

// Conversa com a mc_extension por postMessage (o content script content_mc.js faz a ponte).
//   detectarExtensao() → MC_EXTENSION_PROBE / MC_EXTENSION_READY { versao }
//   pedirExtensao(acao, detalhe) → MC_EXT_REQUEST { id, acao, detalhe } / MC_EXT_RESPONSE { id, resposta }

export function detectarExtensao(timeoutMs = 1500): Promise<{ instalada: boolean; versao: string | null }> {
  return new Promise(resolve => {
    const fim = (r: { instalada: boolean; versao: string | null }) => {
      window.removeEventListener('message', onMsg)
      clearTimeout(timer)
      resolve(r)
    }
    function onMsg(e: MessageEvent) {
      if (e.source !== window || e.data?.type !== 'MC_EXTENSION_READY') return
      fim({ instalada: true, versao: typeof e.data.versao === 'string' ? e.data.versao : null })
    }
    window.addEventListener('message', onMsg)
    const timer = setTimeout(() => fim({ instalada: false, versao: null }), timeoutMs)
    window.postMessage({ type: 'MC_EXTENSION_PROBE' }, '*')
  })
}

// "1.7" >= "1.6"
export function versaoMinima(versao: string | null, minima: string): boolean {
  if (!versao) return false
  const a = versao.split('.').map(Number)
  const b = minima.split('.').map(Number)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return true
}

export function pedirExtensao<T>(acao: string, detalhe: Record<string, unknown> = {}, timeoutMs = 60_000): Promise<T> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return new Promise((resolve, reject) => {
    const fim = () => { window.removeEventListener('message', onMsg); clearTimeout(timer) }
    function onMsg(e: MessageEvent) {
      if (e.source !== window || e.data?.type !== 'MC_EXT_RESPONSE' || e.data.id !== id) return
      fim()
      resolve(e.data.resposta as T)
    }
    window.addEventListener('message', onMsg)
    const timer = setTimeout(() => { fim(); reject(new Error('A extensão não respondeu. Confira se ela está atualizada e ativa.')) }, timeoutMs)
    window.postMessage({ type: 'MC_EXT_REQUEST', id, acao, detalhe }, '*')
  })
}
