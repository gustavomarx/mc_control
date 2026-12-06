'use client'

// Caixa de período: botão com o período atual que abre a lista de opções
// (Hoje, D+1, Semana anterior, ..., Outro período) com Aplicar / Cancelar.

import { useEffect, useRef, useState } from 'react'
import type { RegraPeriodoTemplate } from '@/types'
import { type Periodo, REGRAS_PERIODO, calcularPeriodo, rotuloPeriodo } from '@/lib/periodo-mensagens'

export type RegraUI = RegraPeriodoTemplate | 'personalizado'

interface Props {
  regra: RegraUI
  periodo: Periodo
  regraPadrao: RegraPeriodoTemplate | null   // marcada com ★ (padrão do template)
  onAplicar: (regra: RegraUI, periodo: Periodo) => void
}

const FONT = "'Jost', sans-serif"

export default function SeletorPeriodo({ regra, periodo, regraPadrao, onAplicar }: Props) {
  const [aberto, setAberto] = useState(false)
  const [pendRegra, setPendRegra] = useState<RegraUI>(regra)
  const [pend, setPend] = useState<Periodo>(periodo)
  const caixaRef = useRef<HTMLDivElement>(null)

  function abrir() {
    setPendRegra(regra)
    setPend(periodo)
    setAberto(true)
  }

  // Fecha ao clicar fora ou apertar Esc (= cancelar)
  useEffect(() => {
    if (!aberto) return
    function fora(e: MouseEvent) {
      if (caixaRef.current && !caixaRef.current.contains(e.target as Node)) setAberto(false)
    }
    function esc(e: KeyboardEvent) { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  function escolher(r: RegraPeriodoTemplate) {
    setPendRegra(r)
    setPend(calcularPeriodo(r))
  }

  function editarData(campo: 'inicio' | 'fim', valor: string) {
    if (!valor) return
    setPend(p => {
      const novo = { ...p, [campo]: valor }
      if (novo.inicio > novo.fim) { if (campo === 'inicio') novo.fim = valor; else novo.inicio = valor }
      return novo
    })
  }

  function aplicar() {
    onAplicar(pendRegra, pend)
    setAberto(false)
  }

  const nomeRegra = (r: RegraUI) => r === 'personalizado' ? 'Outro período' : REGRAS_PERIODO.find(x => x.value === r)?.label ?? r

  const item = (ativo: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, width: '100%',
    padding: '8px 12px', borderRadius: 6, border: 'none', cursor: 'pointer', textAlign: 'left',
    fontFamily: FONT, fontSize: 13, fontWeight: ativo ? 600 : 500,
    background: ativo ? 'linear-gradient(135deg, var(--rose-gold) 0%, #b87f56 100%)' : 'var(--cream)',
    color: ativo ? '#fff' : 'var(--bordeaux-mid)',
    transition: 'background .12s',
  })

  return (
    <div ref={caixaRef} style={{ position: 'relative', display: 'inline-block' }}>
      {/* Botão com o período atual */}
      <button
        onClick={() => (aberto ? setAberto(false) : abrir())}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 9, padding: '8px 12px',
          background: '#fff', border: `1.5px solid ${aberto ? 'var(--rose-gold)' : 'var(--beige)'}`, borderRadius: 8,
          fontFamily: FONT, fontSize: 13, color: 'var(--text)', cursor: 'pointer',
          boxShadow: aberto ? '0 0 0 3px rgba(201,149,107,.14)' : 'none',
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="var(--rose-gold)" strokeWidth={2} width={15} height={15}>
          <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span><strong style={{ fontWeight: 600, color: 'var(--bordeaux-mid)' }}>{nomeRegra(regra)}</strong> · {rotuloPeriodo(periodo)}</span>
        <svg viewBox="0 0 24 24" fill="currentColor" width={12} height={12} style={{ color: 'var(--warm-gray)', transform: aberto ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
          <path d="M7 10l5 5 5-5z" />
        </svg>
      </button>

      {/* Lista de opções */}
      {aberto && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 60, width: 290,
          background: '#fff', border: '1px solid var(--beige)', borderRadius: 10, padding: 8,
          boxShadow: '0 10px 30px rgba(74,18,40,.18)', display: 'flex', flexDirection: 'column', gap: 4,
        }}>
          {REGRAS_PERIODO.map(r => {
            const ativo = pendRegra === r.value
            return (
              <button key={r.value} title={r.descricao} onClick={() => escolher(r.value)} style={item(ativo)}>
                <span>{r.label}{r.value === regraPadrao ? ' ★' : ''}</span>
                <span style={{ fontSize: 11, fontWeight: 500, opacity: ativo ? .9 : .6, whiteSpace: 'nowrap' }}>
                  {rotuloPeriodo(calcularPeriodo(r.value))}
                </span>
              </button>
            )
          })}
          <button onClick={() => setPendRegra('personalizado')} style={item(pendRegra === 'personalizado')}>
            <span>Outro período</span>
          </button>

          {pendRegra === 'personalizado' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 2px 2px' }}>
              <input type="date" value={pend.inicio} onChange={e => editarData('inicio', e.target.value)}
                style={{ flex: 1, minWidth: 0, border: '1.5px solid var(--beige)', borderRadius: 6, padding: '6px 6px', fontSize: 12, fontFamily: FONT, color: 'var(--text)' }} />
              <span style={{ fontSize: 11, color: 'var(--warm-gray)' }}>até</span>
              <input type="date" value={pend.fim} onChange={e => editarData('fim', e.target.value)}
                style={{ flex: 1, minWidth: 0, border: '1.5px solid var(--beige)', borderRadius: 6, padding: '6px 6px', fontSize: 12, fontFamily: FONT, color: 'var(--text)' }} />
            </div>
          )}

          {regraPadrao && (
            <p style={{ fontSize: 11, color: 'var(--warm-gray)', fontFamily: FONT, margin: '2px 4px 0' }}>★ padrão do template</p>
          )}

          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <button onClick={aplicar} style={{
              flex: 1, padding: '9px 0', border: 'none', borderRadius: 6, cursor: 'pointer',
              background: 'linear-gradient(135deg, var(--bordeaux-mid) 0%, var(--bordeaux-dark) 100%)',
              color: 'var(--rose-gold-light)', fontFamily: FONT, fontSize: 13, fontWeight: 600,
            }}>
              Aplicar
            </button>
            <button onClick={() => setAberto(false)} style={{
              flex: 1, padding: '9px 0', border: '1.5px solid var(--beige)', borderRadius: 6, cursor: 'pointer',
              background: '#fff', color: 'var(--warm-gray)', fontFamily: FONT, fontSize: 13, fontWeight: 600,
            }}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
