import { describe, expect, it } from 'vitest'
import { categorize } from './categories'
import { applyMapping, detectMapping, findNew, withIds } from './importer'
import { statementGrid } from './pdf'
import { spendOf } from './spend'
import type { Movement } from './types'

// Datos inventados con la forma del extracto de CaixaBank.
const line = (y: number, ...c: string[]) => c.map((str, i) => ({ str, x: 80 + i * 150, y }))
const page = [...line(700, 'IBAN: ES00', 'Saldo disponible: 9,00€'), ...line(650, 'Concepto', 'Fecha', 'Importe', 'Saldo'),
  ...line(600, 'BIZUM ENVIADO', '30/11/2026', '-20,00€', '1.080,00€'), ...line(560, 'NOMINA (TRF)', '26/11/2026', '1.000,00€', '1.100,00€'), ...line(20, '1/2')]
const page2 = [...line(650, 'Concepto', 'Fecha', 'Importe', 'Saldo'), ...line(600, 'TIENDA 10', '25/11/2026', '-5,50€', '100,00€')]

describe('PDF de CaixaBank', () => {
  it('une páginas y descarta cabeceras', () => {
    const g = statementGrid([page, page2])
    expect(applyMapping(g, detectMapping(g)!)).toEqual({ skipped: 0, movements: [
      { date: '2026-11-30', amount: -2000, name: 'BIZUM ENVIADO', extra: '' },
      { date: '2026-11-26', amount: 100000, name: 'NOMINA (TRF)', extra: '' },
      { date: '2026-11-25', amount: -550, name: 'TIENDA 10', extra: '' }] })
  })
  it('se niega a importar si falta una línea', () => {
    expect(() => statementGrid([page.filter(i => i.y !== 560), page2])).toThrow(/no cuadran/)
    expect(() => statementGrid([[]])).toThrow(/No encuentro/)
  })
})
describe('duplicados entre formatos', () => {
  const r = (name: string) => ({ date: '2026-11-25', amount: -1000, name, extra: '' })
  it('reconoce el mismo movimiento con otro concepto', () => expect(findNew(withIds([r('BAR')]), withIds([r('COMPRA BAR')]))).toEqual([]))
  it('conserva otro del mismo importe y día', () => expect(findNew(withIds([r('OTRO'), r('BAR')]), withIds([r('BAR')])).map(x => x.name)).toEqual(['OTRO']))
})
describe('cómo cuenta cada cosa', () => {
  it.each([
    ['parte de nomina', -1000, 'traspasos'], ['NOMINA (TRF)', 1000, 'nomina'], ['TRASPASO PROPIO', 20, 'traspasos'],
    ['DEVOLUCION COMPRA', 10, 'compras'], ['PLAZA CINEMAS', -2, 'ocio'], ['METRO CIUDAD', -1, 'transporte'],
    ['GASOLINERA X', -10, 'transporte'], ['GOOGLE *GOOGLE*ON', -5, 'suscripciones'],
  ] as const)('%s', (n, a, c) => expect(categorize(n, '', a)).toBe(c))
  it('un Bizum recibido resta del gasto', () => {
    const b = (id: string, amount: number) => ({ id, amount, category: 'bizum' }) as Movement
    expect(spendOf([b('a', -6000), b('b', 4000)], new Set()).total).toBe(2000)
  })
})
