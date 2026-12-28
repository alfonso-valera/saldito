import { addMonths, daysInMonth, iso, monthOf, parts, shiftMonth, today } from './dates'
import { db, importMovements } from './db'
import type { RawMovement } from './types'

export async function loadDemo() {
  const now = today(), rows: RawMovement[] = []
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const add = (month: string, day: number, euros: number, name: string, extra = '') => {
    const [y, m] = parts(month + '-01')
    const date = iso(y, m, Math.min(day, daysInMonth(y, m)))
    if (date <= now) rows.push({ date, amount: Math.round(euros * 100), name, extra })
  }
  for (let i = 14; i >= 0; i--) {
    const m = shiftMonth(monthOf(now), -i), month = parts(m + '-01')[1]
    add(m, 28, 2140.35, 'NOMINA EMPRESA EJEMPLO')
    add(m, 1, -720, 'ALQUILER PISO')
    add(m, 4, i > 4 ? -12.99 : -14.99, 'NETFLIX.COM')
    add(m, 9, i > 7 ? -10.99 : -11.99, 'SPOTIFY')
    add(m, 12, -38.9, 'RECIBO DIGI SPAIN TELECOM', `Ref 88${i}1200`)
    add(m, 17, -(46 + 28 * Math.abs(Math.cos((month * Math.PI) / 12)) + rnd() * 9), 'RECIBO IBERDROLA CLIENTES', `Ref 99${i}3400`)
    if (month % 2) add(m, 20, -(31 + rnd() * 7), 'AGUAS MUNICIPALES')
    add(m, 27, -2.99, 'APPLE.COM/BILL')
    add(m, 29, -29.9, 'BASIC-FIT SPAIN')
    if (i > 5) add(m, 15, -8.99, 'DISNEY PLUS')
    if (i === 13 || i === 1) add(m, 22, i === 1 ? -318.4 : -287.15, 'MAPFRE SEGURO COCHE')
    for (const d of [3, 8, 14, 19, 25]) add(m, d + Math.floor(rnd() * 3), -(24 + rnd() * 52), 'MERCADONA')
    for (let k = 0; k < 6; k++) add(m, 1 + Math.floor(rnd() * 28), -(6 + rnd() * 34), ['BAR LA ESQUINA', 'GLOVO', 'PANADERIA SOL'][k % 3])
    add(m, 6 + Math.floor(rnd() * 15), -(38 + rnd() * 20), 'REPSOL E.S. CENTRO')
    add(m, 5 + Math.floor(rnd() * 20), -(15 + rnd() * 70), 'AMAZON.ES')
  }
  await importMovements(rows)
  await db.manualBills.put({ id: 'demo-ibi', name: 'IBI', amount: 24600, cadence: 12, nextDate: addMonths(now, 3), category: 'impuestos' })
  await db.meta.put({ key: 'demo', value: '1' })
}
