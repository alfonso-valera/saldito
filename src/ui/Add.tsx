import { useState, type FormEvent } from 'react'
import { addManual, db, newId } from '../lib/db'
import { parseCents } from '../lib/money'
import { CADENCES } from '../lib/recurring'
import type { Cadence, CategoryId } from '../lib/types'
import { CategoryPicker, Segmented, Sheet } from './common'

export type Kind = 'out' | 'in' | 'bill'

/** Una sola hoja para apuntar gasto, ingreso o recibo. */
export function Add({ now, kind: first, onClose }: { now: string; kind: Kind; onClose: () => void }) {
  const [kind, setKind] = useState(first)
  const [cat, setCat] = useState<CategoryId | ''>('')
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const cents = Math.abs(parseCents(f.get('amount')) ?? 0)
    const name = String(f.get('name')).trim(), date = String(f.get('date'))
    if (!cents) return setError('Escribe un importe, por ejemplo 12,50.')
    if (kind === 'bill')
      await db.manualBills.put({ id: 'b-' + newId(), name, amount: cents, cadence: Number(f.get('cadence')) as Cadence, nextDate: date, category: cat || undefined })
    else await addManual({ date, name, extra: '', amount: kind === 'in' ? cents : -cents }, cat)
    onClose()
  }
  return (
    <Sheet title="Apuntar" onClose={onClose}>
      <form className="fields" onSubmit={submit}>
        <Segmented label="Tipo" value={kind} onChange={k => { setKind(k); if ((k === 'in') !== (kind === 'in')) setCat('') }}
          options={[['out', 'Gasto'], ['in', 'Ingreso'], ['bill', 'Pago fijo']]} />
        <label className="amount-field"><span className="sr">Importe en euros</span>
          <input name="amount" inputMode="decimal" autoComplete="off" required placeholder="0,00" data-autofocus onChange={() => setError('')} /><span aria-hidden>€</span></label>
        {error && <p className="error" role="alert">{error}</p>}
        <label>{kind === 'bill' ? 'Nombre' : 'Concepto'}<input name="name" required maxLength={60} pattern=".*\S.*" autoComplete="off" /></label>
        <div><span className="lbl">Categoría {!cat && kind !== 'bill' && <small>se elige sola si no marcas ninguna</small>}</span>
          <CategoryPicker value={cat} onChange={c => setCat(c === cat ? '' : c)} income={kind === 'in'} /></div>
        <div className="pair">
          <label>{kind === 'bill' ? 'Próximo cobro' : 'Fecha'}<input key={kind === 'bill' ? 'b' : 'm'} name="date" type="date" required defaultValue={now} max={kind === 'bill' ? undefined : now} /></label>
          {kind === 'bill' && <label>Se cobra<select name="cadence" defaultValue="12">{Object.entries(CADENCES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
        </div>
        <button className="primary">{kind === 'bill' ? 'Añadir pago fijo' : kind === 'in' ? 'Añadir ingreso' : 'Añadir gasto'}</button>
      </form>
    </Sheet>
  )
}
