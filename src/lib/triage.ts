import type { CategoryId, MerchantRule, Movement } from './types'

export interface Unknown { merchant: string; name: string; total: number; movements: Movement[] }

/** Comercios que nadie ha clasificado, con el que más dinero suma primero. Una regla «otros» es una decisión: no se vuelve a preguntar. */
export function unknownMerchants(movements: Movement[], rules: MerchantRule[]): Unknown[] {
  const decided = new Set(rules.filter(r => r.category === 'otros').map(r => r.merchant))
  const groups = new Map<string, Unknown>()
  for (const m of movements) {
    if (m.category !== 'otros' || m.amount >= 0 || decided.has(m.merchant)) continue
    const g = groups.get(m.merchant) ?? { merchant: m.merchant, name: m.name, total: 0, movements: [] }
    g.total -= m.amount
    g.movements.push(m)
    groups.set(m.merchant, g)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || a.merchant.localeCompare(b.merchant))
}

/** Lo que cambia al clasificar un comercio. Un abono suyo sin clasificar es una devolución; lo corregido a mano no se toca. */
export const takesRule = (m: Movement) => m.category === 'otros' || (m.category === 'otros_ingresos' && !m.manual)

/** Las del día a día primero, siempre en el mismo sitio. */
export const CHOICES: CategoryId[] = [
  'restaurantes', 'supermercado', 'compras', 'ocio', 'transporte', 'salud', 'suscripciones', 'telefonia', 'vivienda',
  'suministros', 'seguros', 'educacion', 'impuestos', 'prestamos', 'comisiones', 'efectivo', 'bizum', 'traspasos',
]
