import {
  ArrowDownLeft, ArrowLeftRight, Banknote, Briefcase, Car, CirclePlay, GraduationCap, HandCoins, HeartPulse, House,
  Landmark, Percent, Receipt, Shield, ShoppingBag, ShoppingCart, Smartphone, Ticket, Utensils, Wifi, Zap, type LucideIcon,
} from 'lucide-react'
import type { CategoryId } from './types'

/** Cada familia es un color (variable --f-… en styles.css). El orden es fijo en toda la app. */
export const FAMILIES = ['vivienda', 'suministros', 'ocio', 'seguros', 'comida', 'transporte', 'compras', 'neutro'] as const
export type Family = (typeof FAMILIES)[number]

const MAP: Record<CategoryId, [Family, LucideIcon]> = {
  vivienda: ['vivienda', House],
  suministros: ['suministros', Zap], telefonia: ['suministros', Wifi],
  suscripciones: ['ocio', CirclePlay], ocio: ['ocio', Ticket],
  seguros: ['seguros', Shield], salud: ['seguros', HeartPulse],
  supermercado: ['comida', ShoppingCart], restaurantes: ['comida', Utensils],
  transporte: ['transporte', Car],
  compras: ['compras', ShoppingBag], educacion: ['compras', GraduationCap],
  impuestos: ['neutro', Landmark], prestamos: ['neutro', HandCoins], comisiones: ['neutro', Percent],
  efectivo: ['neutro', Banknote], bizum: ['neutro', Smartphone], nomina: ['neutro', Briefcase],
  otros_ingresos: ['neutro', ArrowDownLeft], traspasos: ['neutro', ArrowLeftRight], otros: ['neutro', Receipt],
}
export const familyOf = (c: CategoryId): Family => (MAP[c] ?? MAP.otros)[0]
export const iconOf = (c: CategoryId): LucideIcon => (MAP[c] ?? MAP.otros)[1]

export const INCOME: CategoryId[] = ['nomina', 'otros_ingresos', 'bizum', 'traspasos']
export const EXPENSE = (Object.keys(MAP) as CategoryId[]).filter(c => c !== 'nomina' && c !== 'otros_ingresos')
