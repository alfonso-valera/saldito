import { CATEGORIES } from '../lib/categories'
import { showLong, showShort } from '../lib/dates'
import { db } from '../lib/db'
import { familyOf, iconOf } from '../lib/families'
import { euros } from '../lib/money'
import { CADENCES, perYear, type Bill } from '../lib/recurring'
import type { Cadence, Override } from '../lib/types'
import { CategoryPicker, Sheet } from './common'

export function BillSheet({ bill: b, onClose }: { bill: Bill; onClose: () => void }) {
  const last = b.charges.slice(-12), max = Math.max(...last.map(c => c.amount), 1)
  const Icon = iconOf(b.category)
  const save = (o: Partial<Override>) => db.overrides.put({ key: b.key, state: 'confirmed', cadence: b.cadence, name: b.name, ...o })
  const extra = b.change ? Math.round(((b.change.to - b.change.from) * 12) / b.cadence) : 0
  return (
    <Sheet side title={b.name} onClose={onClose} head={
      <div className="bill-head" data-f={familyOf(b.category)}>
        <Icon aria-hidden />
        <h2>{b.name}</h2>
        <p className="big num">{b.variable && '≈ '}{euros(b.amount)}</p>
        <p>{CADENCES[b.cadence]}</p>
      </div>
    }>
      {b.change && (
        <p className="note"><strong>{b.change.to > b.change.from ? 'Subió' : 'Bajó'} de {euros(b.change.from)} a {euros(b.change.to)}</strong> el {showLong(b.change.date)}. Son {euros(Math.abs(extra))} {extra > 0 ? 'más' : 'menos'} al año.</p>
      )}
      <dl>
        <div><dt>{b.active ? 'Próximo cobro' : 'Último cobro'}</dt><dd>{showLong(b.active ? b.nextDate : b.charges.at(-1)!.date)}</dd></div>
        <div><dt>Al año</dt><dd>{euros(Math.round(perYear(b)))}</dd></div>
      </dl>
      {b.variable && <p className="muted">El importe cambia en cada cobro, así que se usa la media de los tres últimos.</p>}
      {last.length > 0 && (
        <table className="history" data-f={familyOf(b.category)}>
          <caption>{last.length === 1 ? 'Último cobro' : `Últimos ${last.length} cobros`}</caption>
          <tbody>{[...last].reverse().map(c => (
            <tr key={c.id}><th scope="row">{showShort(c.date)} {c.date.slice(0, 4)}</th>
              <td className="bar" aria-hidden><i style={{ width: `${(c.amount / max) * 100}%` }} /></td>
              <td className="num">{euros(c.amount)}</td></tr>
          ))}</tbody>
        </table>
      )}
      {b.manual ? (
        <div className="fields">
          <div><span className="lbl">Categoría</span><CategoryPicker income={false} value={b.category} onChange={c => db.manualBills.update(b.key, { category: c })} /></div>
          <button className="danger" onClick={async () => { await db.manualBills.delete(b.key); onClose() }}>Eliminar recibo</button>
        </div>
      ) : (
        <form key={b.key} className="fields" onSubmit={async e => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('name')).trim(); if (v) await save({ name: v }); onClose() }}>
          <h3>Corregir</h3>
          <label>Nombre<input name="name" defaultValue={b.name} required maxLength={60} /></label>
          <label>Se cobra<select value={b.cadence} onChange={e => save({ cadence: Number(e.target.value) as Cadence })}>
            {Object.entries(CADENCES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <p className="muted">Categoría: {CATEGORIES[b.category]}. Se cambia desde cualquiera de sus movimientos.</p>
          <div className="actions">
            <button className="primary">Guardar nombre</button>
            <button type="button" onClick={async () => { await save({ state: 'ignored' }); onClose() }}>No es un recibo</button>
          </div>
        </form>
      )}
    </Sheet>
  )
}
