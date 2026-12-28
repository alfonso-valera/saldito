import { describe, expect, it } from 'vitest'
import { CATEGORIES } from './categories'
import { EXPENSE, FAMILIES, familyOf, iconOf, INCOME } from './families'
import { mosaic } from './mosaic'
import { manualToBill } from './recurring'
import type { CategoryId } from './types'

describe('familias', () => {
  it('toda categoría tiene familia, icono y se puede elegir', () => {
    for (const c of Object.keys(CATEGORIES) as CategoryId[]) {
      expect(FAMILIES).toContain(familyOf(c))
      expect(iconOf(c)).toBeTruthy()
      expect([...INCOME, ...EXPENSE]).toContain(c)
    }
  })
  it('los recibos a mano antiguos, sin categoría, siguen valiendo', () => {
    const old = { id: 'x', name: 'IBI', amount: 1, cadence: 12 as const, nextDate: '2027-01-01' }
    expect(manualToBill(old, '2026-12-28').category).toBe('otros')
    expect(manualToBill({ ...old, category: 'impuestos' }, '2026-12-28').category).toBe('impuestos')
  })
})
describe('mosaico', () => {
  it('ninguna fila queda a medias, haya los recibos que haya', () => {
    for (let n = 0; n <= 40; n++)
      for (const costs of [Array(n).fill(10), Array.from({ length: n }, (_, i) => 900 / (i + 1) ** 2), Array.from({ length: n }, (_, i) => 100 - i)]) {
        let col = 0
        const tiles = mosaic(costs)
        expect(tiles).toHaveLength(n)
        for (const t of tiles) { col += t.span; expect(col).toBeLessThanOrEqual(6); if (col === 6) col = 0 }
        expect(col).toBe(0)
      }
  })
})
