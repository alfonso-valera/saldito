import { addDays, daysInMonth, iso } from './dates'
import { parseCents } from './money'
import { normalize } from './categories'
import type { RawMovement } from './types'

export type Cell = string | number | boolean | null | undefined
export type Grid = Cell[][]
export interface Mapping { header: number; date: number; name: number; extra: number; amount: number; credit: number }
export interface ParseResult { movements: RawMovement[]; skipped: number }

const ALIASES = {
  date: ['FECHA', 'FECHA OPERACION', 'F. OPERACION', 'FECHA DE OPERACION', 'DATA', 'DATE', 'FECHA CONTABLE', 'FECHA VALOR', 'F. VALOR'],
  name: ['MOVIMIENTO', 'CONCEPTO', 'DESCRIPCION', 'MOVIMENT', 'CONCEPTE', 'DETALLE', 'DESCRIPTION'],
  extra: ['MAS DATOS', 'MES DADES', 'OBSERVACIONES', 'INFORMACION ADICIONAL', 'CONCEPTO COMPLEMENTARIO', 'REFERENCIA'],
  amount: ['IMPORTE', 'IMPORT', 'IMPORTE (EUR)', 'IMPORTE (€)', 'IMPORTE EUR', 'AMOUNT', 'CARGO', 'GASTOS', 'GASTO', 'DEBE', '(-) CARGOS'],
  credit: ['ABONO', 'INGRESO', 'INGRESOS', 'HABER', '(+) ABONOS'],
}

export function parseDate(v: Cell): string | null {
  if (typeof v === 'number') return v > 20000 && v < 80000 ? addDays('1899-12-30', Math.floor(v)) : null
  if (typeof v !== 'string') return null
  const s = v.trim()
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)
  let y, mo, d
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]]
  else {
    m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})\b/.exec(s)
    if (!m) return null
    ;[d, mo, y] = [+m[1], +m[2], +m[3]]
    if (y < 100) y += 2000
  }
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo) ? iso(y, mo, d) : null
}

/** Busca la fila de cabecera; los bancos ponen antes títulos, IBAN, etc. */
export function detectMapping(grid: Grid): Mapping | null {
  for (let r = 0; r < Math.min(grid.length, 40); r++) {
    const cells = (grid[r] ?? []).map(c => normalize(String(c ?? '')).replace(/:$/, ''))
    const find = (k: keyof typeof ALIASES) => {
      for (const a of ALIASES[k]) { const i = cells.indexOf(a); if (i >= 0) return i }
      return -1
    }
    const m = { header: r, date: find('date'), name: find('name'), extra: find('extra'), amount: find('amount'), credit: find('credit') }
    if (m.date >= 0 && m.name >= 0 && (m.amount >= 0 || m.credit >= 0)) return m
  }
  return null
}

export function applyMapping(grid: Grid, m: Mapping): ParseResult {
  const movements: RawMovement[] = []
  let skipped = 0
  for (const row of grid.slice(m.header + 1)) {
    if (!row || row.every(c => c == null || c === '')) continue
    const date = parseDate(row[m.date])
    const main = m.amount >= 0 ? parseCents(row[m.amount]) : null
    const credit = m.credit >= 0 ? parseCents(row[m.credit]) : null
    // Con columnas separadas de cargo y abono, el cargo puede venir sin signo.
    const amount = m.credit < 0 ? main : credit ? Math.abs(credit) : main != null ? -Math.abs(main) : null
    if (!date || amount == null) { skipped++; continue }
    if (amount === 0) continue
    const text = (i: number) => (i >= 0 ? String(row[i] ?? '').replace(/\s+/g, ' ').trim() : '')
    movements.push({ date, amount, name: text(m.name) || text(m.extra) || 'Sin concepto', extra: text(m.extra) })
  }
  return { movements, skipped }
}

export function parseCsv(text: string): Grid {
  const src = text.replace(/^\ufeff/, '')
  const head = src.split(/\r?\n/).slice(0, 20).join('\n')
  const count = (d: string) => head.split(d).length
  const delim = [';', '\t', ','].reduce((a, b) => (count(b) > count(a) ? b : a))
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row) }
  return rows
}

export function decodeText(buf: ArrayBuffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf) }
  catch { return new TextDecoder('windows-1252').decode(buf) }
}

export async function readGrid(file: File): Promise<Grid> {
  const buf = await file.arrayBuffer()
  if (/\.pdf$/i.test(file.name)) return (await import('./pdf')).readPdf(buf)
  if (/\.(csv|txt|tsv)$/i.test(file.name)) return parseCsv(decodeText(buf))
  const XLSX = await import('xlsx') // pesa bastante: solo se carga al importar
  const wb = XLSX.read(buf, { raw: true })
  const grids = wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) as Grid)
  return grids.find(g => detectMapping(g)) ?? grids.find(g => g.length) ?? []
}

/**
 * Separa lo nuevo de lo ya guardado. Primero por identificador; lo que sobra se empareja por fecha e importe,
 * porque el mismo movimiento puede llegar con otro concepto en PDF y en Excel.
 */
export function findNew<T extends { id: string; date: string; amount: number }>(rows: T[], saved: { id: string; date: string; amount: number }[]) {
  const byId = new Map(saved.map(s => [s.id, s]))
  const rest = rows.filter(r => !byId.delete(r.id))
  const spare = new Map<string, number>()
  for (const s of byId.values()) spare.set(s.date + '|' + s.amount, (spare.get(s.date + '|' + s.amount) ?? 0) + 1)
  return rest.filter(r => {
    const k = r.date + '|' + r.amount, n = spare.get(k) ?? 0
    if (n) spare.set(k, n - 1)
    return !n
  })
}

/**
 * Identificadores deterministas: reimportar un extracto que se solapa no duplica nada,
 * y dos cafés idénticos el mismo día siguen siendo dos.
 */
export function withIds(rows: RawMovement[]) {
  const seen = new Map<string, number>()
  return rows.map(r => {
    const k = [r.date, r.amount, normalize(r.name), normalize(r.extra)].join('|')
    const n = seen.get(k) ?? 0
    seen.set(k, n + 1)
    return { ...r, id: `${k}|${n}` }
  })
}
