import { describe, expect, it } from 'vitest'
import { categorize, merchantKey } from './categories'
import { chargeRhythms, fixedIncome, incomeOf, spendOf } from './spend'
import { detectBills } from './recurring'
import type { Movement } from './types'

const mv = (date: string, e: number, name: string): Movement => ({
  id: date + name + e, date, amount: Math.round(e * 100), name, extra: '', merchant: merchantKey(name, ''),
  category: categorize(name, '', e), manual: false,
})
const pay = (from: number, to: number, e = 2000) => Array.from({ length: to - from + 1 }, (_, i) => mv(`2026-${String(from + i).padStart(2, '0')}-28`, e, 'NOMINA'))

describe('gasto', () => {
  it('separa fijo y resto, resta devoluciones e ignora traspasos e ingresos', () => {
    const ms = [mv('2026-01-05', -10, 'NETFLIX'), mv('2026-02-05', -10, 'NETFLIX'), mv('2026-03-05', -10, 'NETFLIX'),
      mv('2026-03-07', -50, 'AMAZON'), mv('2026-03-09', 20, 'AMAZON'), mv('2026-03-10', -500, 'TRASPASO'), mv('2026-03-28', 2000, 'NOMINA')]
    const s = spendOf(ms.filter(m => m.date > '2026-03'), chargeRhythms(detectBills(ms, [], '2026-03-28')))
    expect(s).toMatchObject({ total: 4000, fixed: 1000, rest: 3000 })
    expect(s.byCategory.get('compras')).toBe(3000)
  })
})
describe('ingresos', () => {
  it('detecta la nómina y una paga extra no la infla', () => {
    const ms = [...pay(1, 6), mv('2026-06-15', 2000, 'NOMINA')]
    const f = fixedIncome(ms, '2026-06-28')
    expect(f.monthly).toBe(200000)
    expect(incomeOf('2026-06', ms, f, '2026-06')).toEqual({ fixed: 200000, extra: 200000 })
  })
  it('en el mes actual cuenta el fijo aunque no haya llegado', () => {
    const ms = [...pay(1, 5), mv('2026-06-03', 50, 'REGALO')], f = fixedIncome(ms, '2026-06-10')
    expect(incomeOf('2026-06', ms, f, '2026-06')).toEqual({ fixed: 200000, extra: 5000 })
  })
  it('un sueldo antiguo más bajo se respeta en su mes', () => {
    const ms = [...pay(1, 2, 1800), ...pay(3, 8, 2000)], f = fixedIncome(ms, '2026-08-28')
    expect(incomeOf('2026-01', ms, f, '2026-08')).toEqual({ fixed: 180000, extra: 0 })
  })
  it('recoge una subida de sueldo y no toma ingresos sueltos por fijos', () => {
    const ms = [...pay(1, 4, 1800), ...pay(5, 6, 1950), mv('2026-05-02', 300, 'VENTA BICI'), mv('2026-06-02', 40, 'PREMIO')]
    expect(fixedIncome(ms, '2026-06-28').monthly).toBe(195000)
    expect(fixedIncome(pay(1, 2), '2026-06-28').monthly).toBe(0)
  })
  it('manda lo que ponga el usuario', () => {
    const f = fixedIncome(pay(1, 4), '2026-04-28', 150000)
    expect(f).toMatchObject({ monthly: 150000, detected: 200000, manual: true })
    expect(incomeOf('2026-03', [], f, '2026-04').fixed).toBe(150000)
  })
})

describe('mensual y anual', () => {
  const ms = [...[1, 2, 3].map(m => mv(`2026-0${m}-05`, -10, 'NETFLIX')), mv('2025-03-10', -300, 'MAPFRE'), mv('2026-03-12', -310, 'MAPFRE'), mv('2026-03-20', -7, 'KIOSKO')]
  it('separa lo de cada mes, lo de cada año y el día a día', () => {
    const s = spendOf(ms.filter(m => m.date > '2026-03'), chargeRhythms(detectBills(ms, [], '2026-03-28')))
    expect(s.byRhythm).toEqual({ mes: 1000, año: 31000, varios: 0, suelto: 700 })
    expect(s.fixed + s.rest).toBe(s.total)
  })
  it('hace caso a quien usa la app: un pago suelto puede ser anual y un recibo dejar de serlo', () => {
    const o = [{ key: merchantKey('KIOSKO', ''), state: 'confirmed' as const, cadence: 12 as const }, { key: merchantKey('NETFLIX', ''), state: 'ignored' as const }]
    const s = spendOf(ms.filter(m => m.date > '2026-03'), chargeRhythms(detectBills(ms, o, '2026-03-28')))
    expect(s.byRhythm).toEqual({ mes: 0, año: 31700, varios: 0, suelto: 1000 })
  })
})
