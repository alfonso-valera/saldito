import { useState } from 'react'
import { daysInMonth, dayNumber, iso, monthOf, parts, showDay, showMonth, showShort } from '../lib/dates'
import { familyOf } from '../lib/families'
import { euros } from '../lib/money'
import { duesIn, type Bill, type Due } from '../lib/recurring'
import { CatIcon, MonthNav } from './common'

const STATE = { paid: 'Cobrado', due: 'Por llegar', unconfirmed: 'Sin confirmar' }
const sum = (ds: Due[]) => ds.reduce((s, d) => s + d.amount, 0)

export function Calendar({ bills, asOf, now, onOpen }: { bills: Bill[]; asOf: string; now: string; onOpen: (key: string) => void }) {
  const [month, setMonth] = useState(monthOf(now))
  const [day, setDay] = useState<string | null>(null)
  const dues = duesIn(month, bills, now)
  const left = dues.filter(d => d.state !== 'paid')
  const shown = day ? dues.filter(d => d.date === day) : dues
  const [y, m] = parts(month + '-01')
  const offset = (dayNumber(month + '-01') + 3) % 7 // 1-1-1970 fue jueves; la semana empieza en lunes
  return (
    <section className="calendar" aria-label="Calendario de pagos fijos">
      <MonthNav month={month} onChange={v => { setMonth(v); setDay(null) }} />
      <div className="cal">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => <span key={d} className="wd" aria-hidden>{d}</span>)}
        {Array.from({ length: offset }, (_, i) => <span key={'o' + i} />)}
        {Array.from({ length: daysInMonth(y, m) }, (_, i) => {
          const date = iso(y, m, i + 1), ds = dues.filter(d => d.date === date)
          const today = date === now ? ' today' : ''
          if (!ds.length) return <span key={date} className={'day' + today}>{i + 1}</span>
          const state = (['due', 'unconfirmed', 'paid'] as const).find(s => ds.some(d => d.state === s))!
          const what = ds.map(d => `${d.bill.name}, ${euros(d.amount)}, ${STATE[d.state].toLowerCase()}`).join('; ')
          return (
            <button key={date} className={`day ${state}${today}`} data-f={familyOf(ds[0].bill.category)} aria-pressed={day === date} title={what}
              aria-label={`${showDay(date)}: ${what}`} onClick={() => setDay(day === date ? null : date)}>
              {i + 1}{ds.length > 1 && <small>{ds.length}</small>}
            </button>
          )
        })}
      </div>
      <p className="legend"><i className="k paid" />Cobrado<i className="k due" />Por llegar
        {left.some(d => d.state === 'unconfirmed') && <><i className="k unconfirmed" />Sin confirmar</>}</p>
      <div className="row-head">
        <h3>{day ? showDay(day) : left.length ? <>Faltan {euros(sum(left))}</> : dues.length ? 'Todo cobrado' : `Sin pagos fijos en ${showMonth(month)}`}</h3>
        {day ? <button className="link" onClick={() => setDay(null)}>Ver todo el mes</button>
          : dues.length > 0 && <span className="muted num">{euros(sum(dues))} en total</span>}
      </div>
      <ul className="rows">
        {shown.map((d, i) => (
          <li key={i}><button onClick={() => onOpen(d.bill.key)}>
            <CatIcon category={d.bill.category} />
            <span>{d.bill.name}<small>{showShort(d.date)}, {STATE[d.state].toLowerCase()}</small></span>
            <span className="num">{d.state !== 'paid' && d.bill.variable && '≈ '}{euros(d.amount)}</span>
          </button></li>
        ))}
      </ul>
      {left.some(d => d.state === 'unconfirmed') && (
        <p className="muted">«Sin confirmar» ya debería haber llegado. Tus movimientos acaban el {showShort(asOf)}: importa los más recientes para confirmarlo.</p>
      )}
    </section>
  )
}
