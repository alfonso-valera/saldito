import { Check, Undo2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { CATEGORIES, prettyName } from '../lib/categories'
import { showLong } from '../lib/dates'
import { classify, unclassify, type Undo } from '../lib/db'
import { euros } from '../lib/money'
import { CHOICES, type Unknown } from '../lib/triage'
import type { CategoryId } from '../lib/types'
import { CatIcon, Sheet } from './common'

type Step = { name: string; text: string } & ({ undo: Undo } | { skipped: string })

/** Un comercio cada vez: un toque lo clasifica, lo recuerda y pasa al siguiente. */
export function Triage({ unknown, onClose }: { unknown: Unknown[]; onClose: () => void }) {
  const [steps, setSteps] = useState<Step[]>([])
  const busy = useRef(false)
  const skipped = new Set(steps.flatMap(s => ('skipped' in s ? [s.skipped] : [])))
  const left = unknown.filter(g => !skipped.has(g.merchant))
  const g = left[0], last = steps.at(-1)
  const sorted = steps.length - skipped.size

  // Un segundo toque por error no debe clasificar el comercio siguiente.
  async function once(fn: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    try { await fn() } finally { setTimeout(() => { busy.current = false }, 250) }
  }
  const pick = (c: CategoryId) => once(async () => {
    const undo = await classify(g.merchant, c)
    setSteps(s => [...s, { name: prettyName(g.name), text: CATEGORIES[c], undo }])
  })
  const skip = () => once(async () => setSteps(s => [...s, { name: prettyName(g.name), text: 'para luego', skipped: g.merchant }]))
  const back = () => once(async () => {
    if (last && 'undo' in last) await unclassify(last.undo)
    setSteps(s => s.slice(0, -1))
  })

  return (
    <Sheet title="Clasificar comercios" onClose={onClose}>
      {g ? (
        <>
          <div className="asking" aria-live="polite">
            <p className="muted">{left.length === 1 ? 'Es el último' : `Quedan ${left.length}`}</p>
            <h3>{prettyName(g.name)}</h3>
            <p><strong className="num">{euros(g.total)}</strong> <span className="muted">{g.movements.length === 1 ? showLong(g.movements[0].date) : `en ${g.movements.length} pagos, el último el ${showLong(g.movements[0].date)}`}</span></p>
          </div>
          <div className="choices" role="group" aria-label="Categoría">
            {CHOICES.map(c => <button key={c} onClick={() => pick(c)}><CatIcon category={c} />{CATEGORIES[c]}</button>)}
          </div>
          <div className="pair">
            <button onClick={skip}>Ahora no</button>
            <button onClick={() => pick('otros')}>Dejar sin categoría</button>
          </div>
        </>
      ) : (
        <div className="asking" role="status">
          <h3>{skipped.size ? 'Por ahora, nada más' : 'Todo clasificado'}</h3>
          <p className="muted">{sorted > 0 && `${sorted === 1 ? 'Has clasificado 1 comercio' : `Has clasificado ${sorted} comercios`}. Los próximos pagos irán solos a su sitio. `}
            {skipped.size > 0 && (skipped.size === 1 ? 'Has dejado 1 para luego.' : `Has dejado ${skipped.size} para luego.`)}</p>
        </div>
      )}
      {last && <button className="undo" onClick={back}><Undo2 aria-hidden /><span>Deshacer: {last.name}, {last.text}</span></button>}
      {!g && <button className="primary" onClick={onClose}><Check aria-hidden />Hecho</button>}
    </Sheet>
  )
}

export function TriageCard({ unknown, onOpen }: { unknown: Unknown[]; onOpen: () => void }) {
  if (!unknown.length) return null
  const total = unknown.reduce((s, g) => s + g.total, 0)
  return (
    <button className="triage-card" onClick={onOpen}>
      <CatIcon category="otros" />
      <span>{unknown.length === 1 ? 'Clasifica 1 comercio' : `Clasifica ${unknown.length} comercios`}<small>No sé qué son. Suman {euros(total)} en total</small></span>
    </button>
  )
}
