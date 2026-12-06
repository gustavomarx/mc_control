'use client'

// Ponte com a mc_extension para baixar relatórios do AVEC sem a pessoa exportar na mão.
// Mesmo protocolo da tela de Importações:
//   página  → MC_AVEC_IMPORT { relatorios: [{ key, codigo }], inicio, fim, mcUrl }
//   extensão abre o relatório no AVEC, aplica o período, baixa o XLSX e chama
//   window.__mcImport(key, file, { inicio, fim }) nesta mesma aba
//   status chega por MC_AVEC_STATUS (extract → upload → complete | error)

import { useCallback, useEffect, useRef, useState } from 'react'
import { traduzirErroAvec, AVEC_LOGIN_URL } from '@/lib/erros-avec'

export interface PassoAvec {
  id: string
  icone: string
  texto: string
  estado: 'loading' | 'done' | 'error' | 'msg'
  link?: { href: string; texto: string }  // ex.: "Entrar no AVEC" quando falta login
}

function passoErro(prefixo: string, erro: string | undefined): Partial<PassoAvec> {
  const t = traduzirErroAvec(erro)
  return {
    icone: '❌', estado: 'error',
    texto: t.semLogin ? t.texto : `${prefixo}${t.texto}`,
    ...(t.semLogin ? { link: { href: AVEC_LOGIN_URL, texto: 'Entrar no AVEC ↗' } } : {}),
  }
}

type OnArquivo = (key: string, file: File, opts?: { inicio: string; fim: string }) => Promise<void>

export function useExtensaoAvec(onArquivo: OnArquivo) {
  const [extensaoOk, setExtensaoOk] = useState(false)
  const [rodando, setRodando] = useState(false)
  const [passos, setPassos] = useState<PassoAvec[]>([])
  const onArquivoRef = useRef(onArquivo)
  const rotulosRef = useRef<Record<string, string>>({})

  useEffect(() => { onArquivoRef.current = onArquivo })

  useEffect(() => {
    const rotulo = (key: string) => rotulosRef.current[key] ?? key

    function onMessage(e: MessageEvent) {
      if (e.source !== window) return
      if (e.data?.type === 'MC_EXTENSION_READY') { setExtensaoOk(true); return }
      if (e.data?.type !== 'MC_AVEC_STATUS') return

      const m = e.data.detail as { phase?: string; state?: string; key?: string; error?: string }
      if (m.phase === 'complete' || m.phase === 'error') setRodando(false)

      setPassos(prev => {
        const upd = (id: string, p: Partial<PassoAvec>) => prev.map(s => s.id === id ? { ...s, ...p } : s)
        const k = m.key ?? ''
        if (m.phase === 'extract' && m.state === 'loading')
          return prev.some(s => s.id === `ext-${k}`) ? prev : [...prev, { id: `ext-${k}`, icone: '⏳', texto: `Baixando ${rotulo(k)} do AVEC`, estado: 'loading' }]
        if (m.phase === 'extract' && m.state === 'done') return upd(`ext-${k}`, { icone: '✅', estado: 'done', texto: `${rotulo(k)} baixado do AVEC` })
        if (m.phase === 'extract' && m.state === 'error') return upd(`ext-${k}`, passoErro(`${rotulo(k)}: `, m.error ?? 'falha no AVEC'))
        if (m.phase === 'upload' && k && m.state === 'loading') return [...prev, { id: `upl-${k}`, icone: '⏳', texto: 'Lendo a planilha', estado: 'loading' }]
        if (m.phase === 'upload' && k && m.state === 'done') return upd(`upl-${k}`, { icone: '✅', estado: 'done', texto: 'Planilha lida' })
        if (m.phase === 'upload' && k && m.state === 'error') return upd(`upl-${k}`, passoErro('Erro ao ler: ', m.error))
        if (m.phase === 'error') {
          // "Nenhum arquivo foi extraído" depois de uma falha de login é redundante
          if (prev.some(s => s.link)) return prev
          return [...prev, { id: '__erro', texto: '', ...passoErro('', m.error) } as PassoAvec]
        }
        return prev
      })
    }

    const w = window as unknown as Record<string, unknown>
    w.__mcImport = (key: string, file: File, opts?: { inicio: string; fim: string }) => onArquivoRef.current(key, file, opts)
    window.addEventListener('message', onMessage)
    window.postMessage({ type: 'MC_EXTENSION_PROBE' }, '*')
    return () => {
      window.removeEventListener('message', onMessage)
      delete w.__mcImport
    }
  }, [])

  const importar = useCallback((rel: { key: string; codigo: string; rotulo: string }, inicio: string, fim: string) => {
    rotulosRef.current[rel.key] = rel.rotulo
    setPassos([{ id: `ext-${rel.key}`, icone: '⏳', texto: `Baixando ${rel.rotulo} do AVEC`, estado: 'loading' }])
    setRodando(true)
    window.postMessage({
      type: 'MC_AVEC_IMPORT',
      detail: { relatorios: [{ key: rel.key, codigo: rel.codigo }], inicio, fim, mcUrl: window.location.origin },
    }, '*')
  }, [])

  const limpar = useCallback(() => setPassos([]), [])

  return { extensaoOk, rodando, passos, importar, limpar }
}
