import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { Filter } from '../App'
import { CATEGORIES, normalize, prettyName } from '../lib/categories'
import { monthOf, showDay, showLong, showMonthYear } from '../lib/dates'
import { db, setCategory } from '../lib/db'
import { familyOf, iconOf } from '../lib/families'
import { signed } from '../lib/money'
import { spentBy } from '../lib/spend'
import { RHYTHMS, type Bill, type Rhythm } from '../lib/recurring'
import type { Cadence, CategoryId, Movement } from '../lib/types'
import { CadencePicker, CategoryPicker, CatIcon, Sheet } from './common'

const PAGE = 150

export function Movements({ movements, bills, rhythms, filter, onFilter, now, triage }: { movements: Movement[]; bills: Bill[]; rhythms: Map<string, Rhythm>; filter: Filter; onFilter: (f: Filter) => void; now: string; triage: ReactNode }) {
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<string | null>(null)
  const months = useMemo(() => [...new Set(movements.map(m => monthOf(m.date)))], [movements])
  const cats = useMemo(() => {
    const n = new Map<CategoryId, number>()
    for (const m of movements) n.set(m.category, (n.get(m.category) ?? 0) + 1)
    return [...n].sort((a, b) => b[1] - a[1]).map(([c]) => c)
  }, [movements])
  const chips = filter.category && !cats.includes(filter.category) ? [filter.category, ...cats] : cats
  const needle = normalize(q)
  const found = movements.filter(m =>
    (!filter.month || m.date.startsWith(filter.month)) && (!filter.category || m.category === filter.category) &&
    (!filter.rhythm || (spentBy(m) !== 0 && (rhythms.get(m.id) ?? 'suelto') === filter.rhythm)) &&
    (!needle || normalize(m.name + ' ' + m.extra).includes(needle)))
  const days: [string, Movement[]][] = []
  for (const m of found.slice(0, limit)) {
    if (days.at(-1)?.[0] === m.date) days.at(-1)![1].push(m)
    else days.push([m.date, [m]])
  }
  const current = movements.find(m => m.id === open)
  return (
    <div className="split list">
      <div className="stack tight filters">
        <h1>Movimientos</h1>
        <input type="search" aria-label="Buscar" placeholder="Buscar comercio o concepto" value={q} onChange={e => { setQ(e.target.value); setLimit(PAGE) }} />
        <div className="chips" role="group" aria-label="Filtros">
          <select aria-label="Mes" value={filter.month ?? ''} onChange={e => onFilter({ ...filter, month: e.target.value || null })}>
            <option value="">Todos los meses</option>
            {[...new Set([...(filter.month ? [filter.month] : []), ...months])].map(m => <option key={m} value={m}>{m.length === 4 ? `Todo ${m}` : showMonthYear(m)}</option>)}
          </select>
          <select aria-label="Cada cuánto se paga" value={filter.rhythm ?? ''} onChange={e => onFilter({ ...filter, rhythm: (e.target.value || undefined) as Rhythm | undefined })}>
            <option value="">Mensuales y anuales</option>
            {(['mes', 'año', 'varios', 'suelto'] as const).map(k => <option key={k} value={k}>{RHYTHMS[k]}</option>)}
          </select>
          {chips.map(c => (
            <button key={c} aria-pressed={filter.category === c} onClick={() => onFilter({ ...filter, category: filter.category === c ? '' : c })}>
              <CatIcon category={c} />{CATEGORIES[c]}</button>
          ))}
        </div>
        {filter.category === 'otros' && triage}
        <p className="muted">{found.length} {found.length === 1 ? 'movimiento' : 'movimientos'}, suman <span className="num">{signed(found.reduce((s, m) => s + m.amount, 0))}</span></p>
      </div>
      <div>
        {!found.length && <p className="muted">{movements.length ? 'Ningún movimiento coincide con los filtros.' : 'Aún no hay movimientos.'}</p>}
        {days.map(([d, ms]) => (
          <section key={d} className="day-group">
            <h3>{showDay(d)}{d.slice(0, 4) !== now.slice(0, 4) && ` de ${d.slice(0, 4)}`}</h3>
            <ul className="rows">{ms.map(m => (
              <li key={m.id}><button onClick={() => setOpen(m.id)}>
                <CatIcon category={m.category} />
                <span>{prettyName(m.name)}<small>{CATEGORIES[m.category]}{rhythms.has(m.id) && ', ' + RHYTHMS[rhythms.get(m.id)!].toLowerCase()}{m.manual && ', a mano'}</small></span>
                <span className={'num' + (m.amount > 0 ? ' in' : '')}>{signed(m.amount)}</span>
              </button></li>
            ))}</ul>
          </section>
        ))}
        {found.length > limit && <button onClick={() => setLimit(limit + PAGE)}>Ver más</button>}
      </div>
      {current && <Detail key={current.id} m={current} bill={bills.find(b => b.charges.some(c => c.id === current.id))} siblings={movements.filter(x => x.merchant === current.merchant).length} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Detail({ m, bill, siblings, onClose }: { m: Movement; bill?: Bill; siblings: number; onClose: () => void }) {
  const [cat, setCat] = useState(m.category)
  const [all, setAll] = useState(true)
  const [cadence, setCadence] = useState<Cadence | 0>(bill?.cadence ?? 0)
  const Icon = iconOf(cat)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (cat !== m.category) await setCategory(m, cat, all)
    if (cadence !== (bill?.cadence ?? 0)) {
      const key = bill?.key ?? m.merchant, name = bill?.name ?? prettyName(m.name)
      await db.overrides.put(cadence ? { key, state: 'confirmed', cadence, name } : { key, state: 'ignored', name })
    }
    onClose()
  }
  return (
    <Sheet side title={prettyName(m.name)} onClose={onClose} head={
      <div className="bill-head" data-f={familyOf(cat)}>
        <Icon aria-hidden /><h2>{prettyName(m.name)}</h2><p className="big num">{signed(m.amount)}</p><p>{showLong(m.date)}</p>
      </div>
    }>
      {m.extra && <p className="muted">{m.extra}</p>}
      <form className="fields" onSubmit={save}>
        <div><span className="lbl">Categoría</span><CategoryPicker value={cat} onChange={setCat} income={m.amount > 0} /></div>
        {cat !== m.category && (
          <label className="check"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />
            Usarla siempre para este comercio{siblings > 1 && ` (${siblings} movimientos)`}</label>
        )}
        {m.amount < 0 && (
          <div><span className="lbl">Cada cuánto se paga</span><CadencePicker once value={cadence} onChange={setCadence} />
            {cadence !== (bill?.cadence ?? 0) && !bill && siblings > 1 && <p className="muted">Se aplicará a los {siblings} movimientos de este comercio.</p>}</div>
        )}
        <div className="actions">
          <button className="primary">Guardar</button>
          {m.manual && <button type="button" className="danger" onClick={async () => { await db.movements.delete(m.id); onClose() }}>Eliminar movimiento</button>}
        </div>
      </form>
    </Sheet>
  )
}
