import { monthOf, parts, shiftMonth } from './dates'
import { INCOME } from './families'
import { rhythmOf, type Bill, type Rhythm } from './recurring'
import type { CategoryId, Movement } from './types'

// Un Bizum recibido no es un ingreso: suele ser tu parte devuelta, así que resta del gasto.
const incomeCats = new Set<CategoryId>(INCOME.filter(c => c !== 'bizum'))
export const isIncome = (m: Movement) => m.amount > 0 && m.category !== 'traspasos' && incomeCats.has(m.category)
/** Gasto que aporta un movimiento. Una devolución o un Bizum recibido restan. */
export const spentBy = (m: Movement) => (m.category === 'traspasos' || isIncome(m) ? 0 : -m.amount)

export interface Spend { total: number; fixed: number; rest: number; byCategory: Map<CategoryId, number>; byRhythm: Record<Rhythm, number> }
export function spendOf(ms: Movement[], rhythms: Map<string, Rhythm>): Spend {
  const byCategory = new Map<CategoryId, number>()
  const byRhythm: Spend['byRhythm'] = { mes: 0, varios: 0, año: 0, suelto: 0 }
  let total = 0
  for (const m of ms) {
    const x = spentBy(m)
    if (!x) continue
    total += x
    byRhythm[rhythms.get(m.id) ?? 'suelto'] += x
    byCategory.set(m.category, (byCategory.get(m.category) ?? 0) + x)
  }
  return { total, fixed: total - byRhythm.suelto, rest: byRhythm.suelto, byCategory, byRhythm }
}
/** Qué movimientos son cobros de un recibo, y cada cuánto se paga. */
export const chargeRhythms = (bills: Bill[]) => new Map(bills.flatMap(b => b.charges.map(c => [c.id, rhythmOf(b.cadence)] as const)))

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), h = s.length >> 1
  return s.length % 2 ? s[h] : Math.round((s[h - 1] + s[h]) / 2)
}

/** Importe habitual: el de los dos últimos meses si coinciden (recoge una subida), o la mediana (descarta una paga extra). */
const steady = (xs: number[]) => {
  const [a, b] = xs.slice(-2)
  return b != null && Math.abs(a - b) <= b * 0.01 ? b : median(xs)
}

export interface FixedIncome { monthly: number; detected: number; manual: boolean; ids: Set<string> }
/** Lo que se gana de forma fija: lo que diga el usuario o, si no, lo que entra con regularidad. */
export function fixedIncome(movements: Movement[], asOf: string, manual?: number): FixedIncome {
  const groups = new Map<string, Movement[]>()
  for (const m of movements) if (isIncome(m)) groups.set(m.merchant, [...(groups.get(m.merchant) ?? []), m])
  const ids = new Set<string>()
  let detected = 0
  for (const ms of groups.values()) {
    // Se suma por meses: así una paga extra no rompe la regularidad.
    const byMonth = new Map<string, number>()
    for (const m of ms) byMonth.set(monthOf(m.date), (byMonth.get(monthOf(m.date)) ?? 0) + m.amount)
    const months = [...byMonth.keys()].sort(), recent = months.slice(-6).map(k => byMonth.get(k)!)
    const usual = steady(recent)
    const salary = ms.some(m => m.category === 'nomina')
    const [y0, m0] = parts(months[0] + '-01'), [y1, m1] = parts(months.at(-1)! + '-01')
    const span = (y1 - y0) * 12 + m1 - m0 + 1
    const regular = months.length >= 3 && months.length / span >= 0.75 && recent.filter(v => Math.abs(v - usual) <= usual * 0.15).length / recent.length >= 0.75
    if (!salary && !regular) continue
    for (const m of ms) ids.add(m.id)
    if (months.at(-1)! >= shiftMonth(monthOf(asOf), -1)) detected += usual
  }
  return { monthly: manual ?? detected, detected, manual: manual != null, ids }
}

/** Ingresos de un mes. En el actual se cuenta el fijo aunque aún no haya llegado. */
export function incomeOf(month: string, ms: Movement[], f: FixedIncome, current: string) {
  let received = 0, other = 0
  for (const m of ms) if (monthOf(m.date) === month && isIncome(m)) {
    if (f.ids.has(m.id)) received += m.amount
    else other += m.amount
  }
  const expected = month >= current || (f.manual && !received)
  const fixed = expected ? f.monthly : Math.min(received, f.monthly)
  return { fixed, extra: other + Math.max(0, received - fixed) }
}
