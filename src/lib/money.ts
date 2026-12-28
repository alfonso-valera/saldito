// El dinero se guarda en céntimos enteros para no arrastrar errores de decimales.
const f = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as Intl.NumberFormatOptions)
export const euros = (cents: number) => f.format(cents / 100)
export const signed = (cents: number) => (cents > 0 ? '+' : '') + euros(cents)

/** Lee "-1.234,56", "1,234.56", "12,3 €", "(45,00)", "45,00-" o un número. null si no es un importe. */
export function parseCents(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null
  if (typeof v !== 'string') return null
  let s = v.replace(/[\s\u00a0\u202f]|€|EUR/gi, '').replace(/[−–]/g, '-')
  let neg = false
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1) }
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1) }
  if (/^[+-]/.test(s)) { if (s[0] === '-') neg = !neg; s = s.slice(1) }
  if (!/^\d[\d.,]*$/.test(s)) return null
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.')
  let dec = -1
  if (c >= 0 && d >= 0) dec = Math.max(c, d)
  else {
    const p = Math.max(c, d)
    // Un único separador seguido de 3 cifras son miles ("1.234"); si no, decimales.
    if (p >= 0 && s.indexOf(s[p]) === p && s.length - p - 1 !== 3) dec = p
  }
  const int = (dec >= 0 ? s.slice(0, dec) : s).replace(/[.,]/g, '')
  const frac = dec >= 0 ? s.slice(dec + 1) : ''
  const n = Math.round(Number(`${int || 0}.${frac || 0}`) * 100)
  return Number.isFinite(n) ? (neg && n ? -n : n) : null
}
const whole = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' } as Intl.NumberFormatOptions)
/** Para espacios pequeños: sin céntimos desde 100 € o si son cero. */
export const brief = (cents: number) => (Math.abs(cents) >= 10000 || cents % 100 === 0 ? whole : f).format(cents / 100)
