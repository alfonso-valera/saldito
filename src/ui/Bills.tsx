import { useEffect, useState } from 'react'
import { monthOf, showLong, showMonth, showRelative } from '../lib/dates'
import { db } from '../lib/db'
import { brief, euros } from '../lib/money'
import { mosaic } from '../lib/mosaic'
import { CADENCES, duesIn, perMonth, perYear, rhythmOf, RHYTHMS, type Bill, type Rhythm } from '../lib/recurring'
import type { Override } from '../lib/types'
import { BillSheet } from './BillSheet'
import { Calendar } from './Calendar'
import { Block, CatIcon, morph, Segmented, WIDE } from './common'

const GROUPS: Rhythm[] = ['mes', 'año', 'varios']

function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches)
  useEffect(() => {
    const q = matchMedia(WIDE), f = () => setWide(q.matches)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [])
  return wide
}

export function Bills({ bills, asOf, now, overrides }: { bills: Bill[]; asOf: string; now: string; overrides: Override[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const [period, setPeriod] = useState<'mes' | 'año'>('mes')
  const [view, setView] = useState<'bloques' | 'calendario'>('bloques')
  const wide = useWide()

  const active = bills.filter(b => b.active).sort((a, b) => perMonth(b) - perMonth(a))
  const ended = bills.filter(b => !b.active).sort((a, b) => b.charges.at(-1)!.date.localeCompare(a.charges.at(-1)!.date))
  const cost = period === 'mes' ? perMonth : perYear
  const total = active.reduce((s, b) => s + cost(b), 0)
  const groups = GROUPS.map(g => {
    const list = active.filter(b => rhythmOf(b.cadence) === g)
    return { g, list, tiles: mosaic(list.map(perMonth), g === 'mes'), sum: Math.round(list.reduce((s, b) => s + (g === 'mes' ? perMonth(b) : perYear(b)), 0)) }
  }).filter(x => x.list.length)
  const spread = active.filter(b => b.cadence > 1).reduce((s, b) => s + perMonth(b), 0)
  const left = duesIn(monthOf(now), bills, now).filter(d => d.state !== 'paid').reduce((s, d) => s + d.amount, 0)
  const next = active.filter(b => b.nextDate >= now).sort((a, b) => a.nextDate.localeCompare(b.nextDate))[0]
  const current = bills.find(b => b.key === open)
  const ignored = overrides.filter(o => o.state === 'ignored')

  return (
    <div className="split">
      <div className="stack">
        <header className="hero">
          <div className="row-head"><p>Pagos fijos</p>
            <Segmented label="Periodo" value={period} onChange={setPeriod} options={[['mes', 'Al mes'], ['año', 'Al año']]} /></div>
          <h1 className="num">{euros(Math.round(total))}</h1>
          {period === 'mes' && spread > 0 && <p className="muted">Cuenta también lo que no es mensual, repartido: {euros(Math.round(spread))} al mes.</p>}
          {next && <p>{left > 0 ? <>Este mes faltan <strong className="num">{euros(left)}</strong>. </> : 'Este mes ya está todo cobrado. '}
            Lo próximo es {next.name}, {showRelative(next.nextDate, now)}.</p>}
        </header>
        {!wide && <Segmented label="Vista" value={view} onChange={setView} options={[['bloques', 'Bloques'], ['calendario', 'Calendario']]} />}
        {(wide || view === 'bloques') && <>
          {active.length ? (
            groups.map(({ g, list, tiles, sum }) => (
            <section key={g} className="stack tight">
            <div className="row-head"><h2>{RHYTHMS[g]}</h2><span className="muted num">{euros(sum)} {g === 'mes' ? 'al mes' : 'al año'}</span></div>
            <div className="mosaic">
              {list.map((b, i) => {
                const up = b.change && b.change.to > b.change.from ? b.change.to - b.change.from : 0
                const amount = brief(b.amount)
                return <Block key={b.key} {...tiles[i]} category={b.category} name={b.name} amount={(b.variable ? '≈ ' : '') + amount} pressed={open === b.key}
                  note={g === 'mes' ? undefined : `${g === 'varios' ? CADENCES[b.cadence].toLowerCase() + ', ' : ''}en ${showMonth(monthOf(b.nextDate))}`} badge={up ? '+' + brief(up) : undefined}
                  label={`${b.name}, ${amount}, ${CADENCES[b.cadence].toLowerCase()}${up ? `, ha subido ${euros(up)}` : ''}`}
                  onOpen={el => morph(el, () => setOpen(b.key))} />
              })}
            </div>
            </section>
            ))
          ) : <p className="muted">Aún no se repite ningún pago. Importa al menos tres meses de movimientos, o añade un pago fijo con el botón +.</p>}
          {ended.length > 0 && (
            <details><summary>Han dejado de llegar ({ended.length})</summary>
              <ul className="rows">{ended.map(b => (
                <li key={b.key}><button onClick={() => setOpen(b.key)}><CatIcon category={b.category} />
                  <span>{b.name}<small>último el {showLong(b.charges.at(-1)!.date)}</small></span><span className="num">{euros(b.amount)}</span></button></li>
              ))}</ul>
            </details>
          )}
          {ignored.length > 0 && (
            <details><summary>Marcados como «no es un pago fijo» ({ignored.length})</summary>
              <ul className="plain">{ignored.map(o => (
                <li key={o.key}><span>{o.name ?? o.key.split('#')[0]}</span><button onClick={() => db.overrides.delete(o.key)}>Volver a incluir</button></li>
              ))}</ul>
            </details>
          )}
        </>}
      </div>
      {(wide || view === 'calendario') && <Calendar bills={bills} asOf={asOf} now={now} onOpen={setOpen} />}
      {current && <BillSheet bill={current} onClose={() => setOpen(null)} />}
    </div>
  )
}
