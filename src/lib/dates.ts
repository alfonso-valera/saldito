// Las fechas son siempre texto ISO (AAAA-MM-DD), sin zonas horarias.
const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
export const parts = (s: string) => s.split('-').map(Number) as [number, number, number]
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
export function today() {
  const d = new Date()
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate())
}
export function dayNumber(s: string) {
  const [y, m, d] = parts(s)
  return Date.UTC(y, m - 1, d) / 86400000
}
export const daysBetween = (a: string, b: string) => dayNumber(b) - dayNumber(a)
export function addDays(s: string, n: number) {
  return new Date((dayNumber(s) + n) * 86400000).toISOString().slice(0, 10)
}
/** Suma meses conservando el día deseado (31 ene + 1 mes = 28 feb; + 2 = 31 mar). */
export function addMonths(s: string, n: number, day = parts(s)[2]) {
  const [y, m] = parts(s)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12), nm = (total % 12) + 1
  return iso(ny, nm, Math.min(day, daysInMonth(ny, nm)))
}
export const monthOf = (s: string) => s.slice(0, 7)
export const shiftMonth = (month: string, n: number) => monthOf(addMonths(month + '-01', n))

const at = (s: string) => new Date(dayNumber(s) * 86400000)
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-ES', { ...o, timeZone: 'UTC' })
const fShort = fmt({ day: 'numeric', month: 'short' })
const fLong = fmt({ day: 'numeric', month: 'long', year: 'numeric' })
const fDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const fMonth = fmt({ month: 'long' })
const fMonthYear = fmt({ month: 'long', year: 'numeric' })
export const showShort = (s: string) => fShort.format(at(s))
export const showLong = (s: string) => fLong.format(at(s))
export const showDay = (s: string) => fDay.format(at(s))
export const showMonth = (m: string) => fMonth.format(at(m + '-01'))
export const showMonthYear = (m: string) => fMonthYear.format(at(m + '-01'))
export function showRelative(s: string, now: string) {
  const n = daysBetween(now, s)
  return n === 0 ? 'hoy' : n === 1 ? 'mañana' : `el ${showShort(s)}`
}
