import Dexie, { type Table } from 'dexie'
import { INCOME } from './families'
import { categorize, merchantKey, rulesMap } from './categories'
import { findNew, withIds } from './importer'
import { takesRule } from './triage'
import type { CategoryId, ManualBill, MerchantRule, Movement, Override, RawMovement } from './types'

class SalditoDB extends Dexie {
  movements!: Table<Movement, string>
  rules!: Table<MerchantRule, string>
  overrides!: Table<Override, string>
  manualBills!: Table<ManualBill, string>
  meta!: Table<{ key: string; value: string }, string>
  constructor() {
    super('saldito')
    this.version(1).stores({ movements: 'id, date, merchant', rules: 'merchant', overrides: 'key', manualBills: 'id', meta: 'key' })
  }
}
export const db = new SalditoDB()

// crypto.randomUUID no existe fuera de https/localhost.
export const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)

async function enrich(rows: (RawMovement & { id: string })[], manual: boolean): Promise<Movement[]> {
  const learned = rulesMap(await db.rules.toArray())
  return rows.map(r => {
    const merchant = merchantKey(r.name, r.extra)
    return { ...r, merchant, manual, category: categorize(r.name, r.extra, r.amount, merchant, learned) }
  })
}

export async function splitNew(rows: RawMovement[]) {
  const all = withIds(rows)
  // Los datos de ejemplo se borran al importar, así que no cuentan como repetidos.
  if (await db.meta.get('demo')) return { fresh: all, known: 0 }
  if (!all.length) return { fresh: all, known: 0 }
  const dates = all.map(r => r.date).sort()
  const saved = await db.movements.where('date').between(dates[0], dates.at(-1)!, true, true).filter(m => !m.manual).toArray()
  const fresh = findNew(all, saved)
  return { fresh, known: all.length - fresh.length }
}

export async function importMovements(rows: RawMovement[]) {
  if (await db.meta.get('demo')) await wipe()
  const { fresh } = await splitNew(rows)
  await db.movements.bulkPut(await enrich(fresh, false))
  // Pide al navegador que no borre los datos si le falta espacio.
  await navigator.storage?.persist?.().catch(() => false)
  return fresh.length
}

export async function addManual(r: RawMovement, category: CategoryId | '') {
  const [m] = await enrich([{ ...r, id: 'm-' + newId() }], true)
  // Un ingreso apuntado a mano es un ingreso, aunque el concepto suene a comercio.
  const auto = r.amount > 0 && !INCOME.includes(m.category) ? 'otros_ingresos' : m.category
  await db.movements.put({ ...m, category: category || auto })
}

/** Ingreso fijo mensual puesto por el usuario; null vuelve al detectado. */
export async function setFixedIncome(cents: number | null) {
  if (cents == null) await db.meta.delete('income')
  else await db.meta.put({ key: 'income', value: String(cents) })
}

export async function setCategory(m: Movement, category: CategoryId, all: boolean) {
  if (!all) return void (await db.movements.update(m.id, { category }))
  await db.transaction('rw', db.movements, db.rules, async () => {
    await db.rules.put({ merchant: m.merchant, category })
    await db.movements.where('merchant').equals(m.merchant).modify({ category })
  })
}

export interface Undo { merchant: string; rule?: MerchantRule; before: [string, CategoryId][] }
/** Clasifica un comercio para siempre y devuelve cómo estaba. */
export const classify = (merchant: string, category: CategoryId): Promise<Undo> =>
  db.transaction('rw', db.movements, db.rules, async () => {
    const rule = await db.rules.get(merchant)
    const ms = (await db.movements.where('merchant').equals(merchant).toArray()).filter(takesRule)
    await db.rules.put({ merchant, category })
    // Dejarlo sin categoría no convierte sus abonos en gasto negativo.
    if (category !== 'otros') await db.movements.bulkPut(ms.map(m => ({ ...m, category })))
    return { merchant, rule, before: ms.map(m => [m.id, m.category]) }
  })
export const unclassify = (u: Undo) =>
  db.transaction('rw', db.movements, db.rules, async () => {
    if (u.rule) await db.rules.put(u.rule)
    else await db.rules.delete(u.merchant)
    for (const [id, category] of u.before) await db.movements.update(id, { category })
  })

const TABLES = ['movements', 'rules', 'overrides', 'manualBills'] as const
export async function wipe() {
  await db.transaction('rw', db.tables, () => Promise.all(db.tables.map(t => t.clear())))
}
export async function exportBackup() {
  const data: Record<string, unknown> = { app: 'saldito', version: 1 }
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  data.income = (await db.meta.get('income'))?.value
  return JSON.stringify(data)
}
export type Backup = Record<(typeof TABLES)[number], unknown[]> & { income?: string }
export function readBackup(text: string): Backup {
  let d: any
  try { d = JSON.parse(text) } catch { throw new Error('El archivo no es una copia de Saldito.') }
  if (d?.app !== 'saldito' || d.version !== 1 || !TABLES.every(t => Array.isArray(d[t])))
    throw new Error('El archivo no es una copia de Saldito.')
  if (!d.movements.every((m: any) => typeof m?.id === 'string' && /^\d{4}-\d\d-\d\d$/.test(m.date) && Number.isInteger(m.amount) && typeof m.merchant === 'string'))
    throw new Error('La copia está dañada: hay movimientos incompletos.')
  if (d.income != null && !/^\d+$/.test(d.income)) throw new Error('La copia está dañada: el ingreso fijo no es válido.')
  return d
}
export async function restoreBackup(b: Backup) {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
    for (const t of TABLES) await db.table(t).bulkPut(b[t])
    if (b.income) await db.meta.put({ key: 'income', value: b.income })
  })
}
