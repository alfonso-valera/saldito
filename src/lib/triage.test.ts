import { describe, expect, it } from 'vitest'
import { categorize, merchantKey, rulesMap } from './categories'
import { EXPENSE } from './families'
import { CHOICES, takesRule, unknownMerchants } from './triage'
import type { Movement } from './types'

const mv = (date: string, e: number, name: string, over: Partial<Movement> = {}): Movement => ({
  id: date + name + e, date, amount: Math.round(e * 100), name, extra: '', merchant: merchantKey(name, ''),
  category: categorize(name, '', e), manual: false, ...over,
})
const ms = [mv('2026-03-05', -5, 'LOS ARCOS'), mv('2026-03-04', -30, 'TRAMALLOL'), mv('2026-03-03', -4, 'LOS ARCOS'), mv('2026-03-02', -50, 'MERCADONA'), mv('2026-03-01', 9, 'ALGUIEN')]

describe('clasificar comercios', () => {
  it('agrupa lo no reconocido por comercio, de más a menos dinero', () => {
    expect(unknownMerchants(ms, []).map(g => [g.name, g.total, g.movements.length])).toEqual([['TRAMALLOL', 3000, 1], ['LOS ARCOS', 900, 2]])
  })
  it('no vuelve a preguntar por lo que se decidió dejar sin categoría', () => {
    expect(unknownMerchants(ms, [{ merchant: 'TRAMALLOL', category: 'otros' }]).map(g => g.name)).toEqual(['LOS ARCOS'])
  })
  it('una regla vale para los movimientos que lleguen después', () => {
    const learned = rulesMap([{ merchant: ms[0].merchant, category: 'restaurantes' }])
    expect(categorize('LOS ARCOS', '', -700, merchantKey('LOS ARCOS', ''), learned)).toBe('restaurantes')
  })
  it('respeta lo ya clasificado y los ingresos apuntados a mano', () => {
    expect(ms.map(takesRule)).toEqual([true, true, true, false, true])
    expect(takesRule(mv('2026-03-01', 9, 'ALGUIEN', { manual: true }))).toBe(false)
  })
  it('ofrece todas las categorías de gasto una sola vez', () => {
    expect([...CHOICES].sort()).toEqual(EXPENSE.filter(c => c !== 'otros').sort())
  })
})
