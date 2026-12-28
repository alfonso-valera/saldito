import { addMonths, daysBetween, monthOf, parts } from './dates'
import { prettyName } from './categories'
import type { Cadence, CategoryId, ManualBill, Movement, Override } from './types'

export interface Charge { id: string; date: string; amount: number }
export interface Bill {
  key: string
  merchant: string
  name: string
  category: CategoryId
  cadence: Cadence
  charges: Charge[] // de más antiguo a más reciente; importes positivos
  amount: number // próximo importe esperado
  variable: boolean
  day: number
  nextDate: string
  /** Último cambio de precio de un recibo de importe fijo, si fue hace menos de un año. */
  change: { from: number; to: number; date: string } | null
  active: boolean
  confirmed: boolean
  manual: boolean
}

export const CADENCES: Record<Cadence, string> = { 1: 'Cada mes', 2: 'Cada 2 meses', 3: 'Cada 3 meses', 6: 'Cada 6 meses', 12: 'Cada año' }
const RANGES: [Cadence, number, number][] = [[1, 24, 38], [2, 52, 70], [3, 80, 102], [6, 165, 200], [12, 345, 385]]
/** Categorías donde repetirse casi nunca significa que sea un recibo. */
const HABITS = new Set<CategoryId>(['supermercado', 'restaurantes', 'efectivo', 'bizum', 'traspasos', 'transporte', 'compras'])
const BILLS = new Set<CategoryId>(['suministros', 'telefonia', 'suscripciones', 'seguros', 'vivienda', 'prestamos', 'impuestos'])

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), h = s.length >> 1
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}
const same = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.max(a, b) * 0.01)

function cadenceOf(charges: Charge[]): Cadence | null {
  const gaps = charges.slice(1).map((c, i) => daysBetween(charges[i].date, c.date))
  if (!gaps.length) return null
  const mid = median(gaps)
  const hit = RANGES.find(([, lo, hi]) => mid >= lo && mid <= hi)
  if (!hit) return null
  const ok = gaps.filter(g => {
    // Un cobro que falta (mes sin importar) no rompe la serie.
    const n = Math.max(1, Math.round(g / (hit[0] * 30.44)))
    return Math.abs(g - n * hit[0] * 30.44) <= 8 + (hit[0] > 3 ? 12 : 0)
  }).length
  return ok / gaps.length >= 0.75 ? hit[0] : null
}

function looksLikeBill(charges: Charge[], category: CategoryId): Cadence | null {
  const cadence = cadenceOf(charges)
  if (!cadence) return null
  const amounts = charges.map(c => c.amount), mid = median(amounts)
  const spread = Math.max(...amounts.map(a => Math.abs(a - mid))) / mid
  const known = BILLS.has(category)
  if (HABITS.has(category)) return charges.length >= 3 && spread <= 0.02 ? cadence : null
  if (charges.length >= 3) return known || spread <= 0.35 ? cadence : null
  return spread <= (known ? 0.5 : 0.03) ? cadence : null
}

/** Separa cobros distintos del mismo comercio (dos pólizas, varias cuotas de Apple...). */
function clusters(charges: Charge[]): Charge[][] {
  const groups: Charge[][] = []
  for (const c of charges) {
    const g = groups.filter(g => Math.abs(g.at(-1)!.amount - c.amount) / c.amount <= 0.12)
      .sort((a, b) => Math.abs(a.at(-1)!.amount - c.amount) - Math.abs(b.at(-1)!.amount - c.amount))[0]
    if (g) g.push(c)
    else groups.push([c])
  }
  return groups
}

function build(key: string, ms: Movement, charges: Charge[], cadence: Cadence, asOf: string, o?: Override): Bill {
  const last = charges.at(-1)!
  const recent = charges.slice(-6)
  const steps = recent.slice(1).filter((c, i) => !same(recent[i].amount, c.amount)).length
  const variable = steps >= 2 && steps >= (recent.length - 1) / 2
  let change: Bill['change'] = null
  if (!variable)
    for (let i = charges.length - 1; i > 0; i--)
      if (!same(charges[i - 1].amount, charges[i].amount)) {
        if (daysBetween(charges[i].date, asOf) <= 365)
          change = { from: charges[i - 1].amount, to: charges[i].amount, date: charges[i].date }
        break
      }
  const l3 = charges.slice(-3)
  const day = Math.round(median(charges.slice(-6).map(c => parts(c.date)[2])))
  const nextDate = addMonths(last.date, cadence, day)
  return {
    key, merchant: ms.merchant, name: o?.name ?? prettyName(ms.name), category: ms.category, cadence, charges,
    amount: variable ? Math.round(l3.reduce((s, c) => s + c.amount, 0) / l3.length) : last.amount,
    variable, day, nextDate, change,
    // Solo se da por terminado si hay movimientos posteriores que deberían incluir el cobro.
    active: daysBetween(nextDate, asOf) <= (cadence === 1 ? 20 : 35),
    confirmed: o?.state === 'confirmed', manual: false,
  }
}

/** asOf: último día que cubren los movimientos importados, no necesariamente hoy. */
export function detectBills(movements: Movement[], overrides: Override[], asOf: string): Bill[] {
  const byKey = new Map(overrides.map(o => [o.key, o]))
  const groups = new Map<string, Movement[]>()
  for (const m of movements) if (m.amount < 0) {
    const g = groups.get(m.merchant)
    if (g) g.push(m)
    else groups.set(m.merchant, [m])
  }
  const bills: Bill[] = []
  for (const [merchant, ms] of groups) {
    ms.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    const latest = ms.at(-1)!
    const charges = ms.map(m => ({ id: m.id, date: m.date, amount: -m.amount }))
    const whole = byKey.get(merchant)
    if (whole?.state === 'ignored') continue
    if (whole?.state === 'confirmed' && whole.cadence) {
      bills.push(build(merchant, latest, charges, whole.cadence, asOf, whole))
      continue
    }
    const cadence = looksLikeBill(charges, latest.category)
    if (cadence) { bills.push(build(merchant, latest, charges, cadence, asOf, whole)); continue }
    for (const c of clusters(charges)) {
      const cad = looksLikeBill(c, latest.category)
      if (!cad) continue
      const key = `${merchant}#${c[0].id}`, o = byKey.get(key)
      if (o?.state !== 'ignored') bills.push(build(key, latest, c, o?.cadence ?? cad, asOf, o))
    }
  }
  return bills
}

export function manualToBill(b: ManualBill, now: string): Bill {
  const day = parts(b.nextDate)[2]
  let next = b.nextDate
  for (let i = 1; next < now; i++) next = addMonths(b.nextDate, i * b.cadence, day)
  return {
    key: b.id, merchant: '', name: b.name, category: b.category ?? 'otros', cadence: b.cadence, charges: [], amount: b.amount,
    variable: false, day, nextDate: next, change: null, active: true, confirmed: true, manual: true,
  }
}

/** Cómo se reparte un gasto en el tiempo. */
export type Rhythm = 'mes' | 'varios' | 'año' | 'suelto'
export const RHYTHMS: Record<Rhythm, string> = { mes: 'Cada mes', año: 'Cada año', varios: 'Cada varios meses', suelto: 'Día a día' }
export const rhythmOf = (c: Cadence): Rhythm => (c === 1 ? 'mes' : c === 12 ? 'año' : 'varios')

export const perMonth = (b: Bill) => b.amount / b.cadence
export const perYear = (b: Bill) => (b.amount * 12) / b.cadence

export interface Due { bill: Bill; date: string; amount: number; state: 'paid' | 'due' | 'unconfirmed' }

/** Todo lo que cae en un mes: cobrado, por llegar, o previsto en días que aún no se han importado. */
export function duesIn(month: string, bills: Bill[], now: string): Due[] {
  const out: Due[] = []
  for (const bill of bills) {
    for (const c of bill.charges) if (monthOf(c.date) === month) out.push({ bill, date: c.date, amount: c.amount, state: 'paid' })
    if (!bill.active) continue
    for (let i = 0; i < 60; i++) {
      const date = addMonths(bill.nextDate, i * bill.cadence, bill.day)
      if (monthOf(date) > month) break
      if (monthOf(date) === month) out.push({ bill, date, amount: bill.amount, state: date < now ? 'unconfirmed' : 'due' })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount)
}
