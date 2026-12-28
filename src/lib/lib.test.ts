import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { categorize, merchantKey } from './categories'
import { addMonths } from './dates'
import { applyMapping, detectMapping, parseCsv, parseDate, readGrid, withIds } from './importer'
import { parseCents } from './money'
import { detectBills, duesIn, manualToBill, perMonth } from './recurring'
import type { Movement } from './types'

const mv = (date: string, euros: number, name: string, extra = ''): Movement => {
  const merchant = merchantKey(name, extra), amount = Math.round(euros * 100)
  return { id: `${date}${name}${euros}`, date, amount, name, extra, merchant, category: categorize(name, extra, amount), manual: false }
}
const monthly = (name: string, amounts: number[], day = '05', from = 1) =>
  amounts.map((a, i) => mv(`2026-${String(from + i).padStart(2, '0')}-${day}`, -a, name))

describe('importes y fechas', () => {
  it.each([
    ['-1.234,56', -123456], ['1,234.56', 123456], ['12,3 €', 1230], ['−45,00EUR', -4500], ['1.234', 123400],
    ['1.234.567', 123456700], ['(10,00)', -1000], ['7,50-', -750], ['+3', 300], [-19.99, -1999], ['Saldo', null], ['', null],
  ])('%s', (v, r) => expect(parseCents(v)).toBe(r))
  it('fechas', () => {
    expect(parseDate('05/03/2026')).toBe('2026-03-05')
    expect(parseDate('31/02/2026')).toBeNull()
    expect(parseDate(46023)).toBe('2026-01-01')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2026-02-28', 1, 31)).toBe('2026-03-31')
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15')
  })
})

describe('importación', () => {
  const head = ['Fecha', 'Fecha valor', 'Movimiento', 'Más datos', 'Importe', 'Saldo']
  it('CSV con preámbulo, comillas y punto y coma', () => {
    const g = parseCsv(`Movimientos de la cuenta;;;;;\r\n${head.join(';')}\r\n05/03/2026;05/03/2026;"BAR ""PEPE""; S.L.";;-12,50EUR;1.000,00EUR\r\n`)
    expect(applyMapping(g, detectMapping(g)!)).toEqual({ skipped: 0, movements: [{ date: '2026-03-05', amount: -1250, name: 'BAR "PEPE"; S.L.', extra: '' }] })
  })
  it.each(['xls', 'xlsx'] as const)('archivo %s con fechas numéricas', async type => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Movimientos'], [], head, [46023, 46023, 'NETFLIX', 'x', -13.99, 100]]), 'Hoja')
    const g = await readGrid(new File([XLSX.write(wb, { type: 'array', bookType: type })], `m.${type}`))
    expect(applyMapping(g, detectMapping(g)!).movements).toEqual([{ date: '2026-01-01', amount: -1399, name: 'NETFLIX', extra: 'x' }])
  })
  it('columnas separadas de cargo y abono', () => {
    const g = [['Fecha', 'Concepto', 'Cargo', 'Abono'], ['01/01/2026', 'A', '5,00', ''], ['01/01/2026', 'B', '', '7,00']]
    expect(applyMapping(g, detectMapping(g)!).movements.map(m => m.amount)).toEqual([-500, 700])
  })
  it('los solapes no duplican, los repetidos reales se conservan', () => {
    const cafe = { date: '2026-01-01', amount: -150, name: 'BAR', extra: '' }
    const a = withIds([cafe]), b = withIds([cafe, cafe])
    expect(b[0].id).toBe(a[0].id)
    expect(new Set(b.map(x => x.id)).size).toBe(2)
  })
  it('clave de comercio estable entre recibos', () => {
    expect(merchantKey('RECIBO IBERDROLA CLIENTES 00012345', '')).toBe(merchantKey('IBERDROLA CLIENTES, S.A.U.', 'ref 9'))
  })
})

describe('recibos', () => {
  it('detecta la subida de una suscripción', () => {
    const [b, ...rest] = detectBills(monthly('NETFLIX.COM', [12.99, 12.99, 12.99, 14.99]), [], '2026-04-20')
    expect(rest).toEqual([])
    expect(b).toMatchObject({ cadence: 1, amount: 1499, variable: false, nextDate: '2026-05-05', active: true, change: { from: 1299, to: 1499, date: '2026-04-05' } })
  })
  it('trata la luz como variable, sin avisar de subida', () => {
    const [b] = detectBills(monthly('IBERDROLA', [40, 62, 55, 48]), [], '2026-04-20')
    expect(b).toMatchObject({ variable: true, change: null, amount: 5500 })
  })
  it('no confunde el súper ni gastos sueltos con recibos', () => {
    const ms = [...['02', '09', '15', '23'].flatMap((d, i) => monthly('MERCADONA', [50 + i, 61, 48], d)), mv('2026-01-10', -30, 'FERRETERIA'), mv('2026-02-10', -80, 'FERRETERIA')]
    expect(detectBills(ms, [], '2026-04-01')).toEqual([])
  })
  it('separa dos cuotas del mismo comercio', () => {
    const bills = detectBills([...monthly('APPLE.COM/BILL', [2.99, 2.99, 2.99], '03'), ...monthly('APPLE.COM/BILL', [10.99, 10.99, 10.99], '18')], [], '2026-03-20')
    expect(bills.map(b => b.amount).sort((a, b) => a - b)).toEqual([299, 1099])
  })
  it('da por terminado lo que deja de llegar, pero no si faltan datos', () => {
    const ms = monthly('NETFLIX.COM', [12.99, 12.99, 12.99])
    expect(detectBills(ms, [], '2026-06-30')[0].active).toBe(false)
    expect(detectBills(ms, [], '2026-03-10')[0].active).toBe(true)
  })
  it('anuales, ignorados y marcados a mano', () => {
    const ms = [mv('2025-02-10', -300, 'MAPFRE'), mv('2026-02-11', -330, 'MAPFRE')]
    const [b] = detectBills(ms, [], '2026-03-01')
    expect(b.cadence).toBe(12)
    expect(perMonth(b)).toBe(2750)
    expect(detectBills(ms, [{ key: 'MAPFRE', state: 'ignored' }], '2026-03-01')).toEqual([])
    expect(detectBills([ms[1]], [{ key: 'MAPFRE', state: 'confirmed', cadence: 12 }], '2026-03-01')[0].nextDate).toBe('2027-02-11')
  })
  it('cuadra el mes: pagado, sin confirmar y por llegar', () => {
    const bills = detectBills([...monthly('NETFLIX.COM', [12.99, 12.99, 12.99], '03'), ...monthly('DIGI', [10, 10], '10'), ...monthly('MOVISTAR', [30, 30], '25')], [], '2026-03-05')
    expect(duesIn('2026-03', bills, '2026-03-15').map(d => d.state)).toEqual(['paid', 'unconfirmed', 'due'])
  })
  it('un recibo manual avanza solo', () => {
    expect(manualToBill({ id: 'x', name: 'Seguro', amount: 1, cadence: 3, nextDate: '2026-01-31' }, '2026-02-10').nextDate).toBe('2026-04-30')
  })
})
