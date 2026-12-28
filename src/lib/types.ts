export type CategoryId =
  | 'vivienda' | 'suministros' | 'telefonia' | 'suscripciones' | 'seguros' | 'supermercado'
  | 'restaurantes' | 'transporte' | 'compras' | 'salud' | 'ocio' | 'educacion' | 'impuestos'
  | 'prestamos' | 'comisiones' | 'efectivo' | 'bizum' | 'nomina' | 'otros_ingresos' | 'traspasos' | 'otros'

export interface Movement {
  id: string
  date: string
  amount: number // céntimos; negativo = gasto
  name: string
  extra: string
  merchant: string // clave normalizada para agrupar
  category: CategoryId
  manual: boolean
}
export type RawMovement = Pick<Movement, 'date' | 'amount' | 'name' | 'extra'>

/** Meses entre cobros. */
export type Cadence = 1 | 2 | 3 | 6 | 12

/** Decisión del usuario sobre un grupo detectado, o sobre un comercio entero. */
export interface Override { key: string; state: 'ignored' | 'confirmed'; cadence?: Cadence; name?: string }
export interface MerchantRule { merchant: string; category: CategoryId }
/** Recibo apuntado a mano que aún no aparece en los movimientos. */
export interface ManualBill { id: string; name: string; amount: number; cadence: Cadence; nextDate: string; category?: CategoryId }
