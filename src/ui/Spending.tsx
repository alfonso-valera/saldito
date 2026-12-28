import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { CATEGORIES } from '../lib/categories'
import { daysInMonth, monthOf, parts, shiftMonth, showMonth } from '../lib/dates'
import { setFixedIncome } from '../lib/db'
import { FAMILIES, familyOf } from '../lib/families'
import { brief, euros, parseCents, signed } from '../lib/money'
import { duesIn, RHYTHMS, type Bill, type Rhythm } from '../lib/recurring'
import { incomeOf, spendOf, type FixedIncome } from '../lib/spend'
import type { CategoryId, Movement } from '../lib/types'
import { CatIcon, MonthNav, Segmented, Sheet } from './common'

/** Portada: cuánto se gasta al mes o al año. Los ingresos van después, en segundo plano. */
export function Spending({ movements, bills, rhythms, income, asOf, now, triage, onOpen, onExtra }: {
  movements: Movement[]; bills: Bill[]; rhythms: Map<string, Rhythm>; income: FixedIncome; asOf: string; now: string; triage: ReactNode
  onOpen: (period: string, f: { category?: CategoryId; rhythm?: Rhythm }) => void; onExtra: () => void
}) {
  const [mode, setMode] = useState<'mes' | 'año'>('mes')
  const [month, setMonth] = useState(monthOf(now))
  const [editing, setEditing] = useState(false)
  const yearly = mode === 'año'
  const year = month.slice(0, 4), thisMonth = monthOf(now)
  const first = movements.length ? monthOf(movements.at(-1)!.date) : thisMonth // vienen de más reciente a más antiguo
  const period = yearly ? year : month
  const cur = movements.filter(m => m.date.startsWith(period))
  const a = spendOf(cur, rhythms)

  // Se compara con el periodo anterior hasta el mismo día, y solo si hay datos suyos desde el principio.
  const prev = yearly ? String(Number(year) - 1) : shiftMonth(month, -1)
  const open = asOf.startsWith(period)
  const cut = asOf.slice(period.length)
  const comparable = first <= (yearly ? prev + '-01' : prev) && cur.length > 0
  const b = spendOf(comparable ? movements.filter(m => m.date.startsWith(prev) && (!open || m.date.slice(period.length) <= cut)) : [], rhythms)
  const prevName = yearly ? prev : showMonth(prev)
  const day = parts(asOf)[2]
  const upTo = !open ? '' : yearly ? ' a estas alturas' : day < daysInMonth(...(parts(prev + '-01').slice(0, 2) as [number, number])) ? ` hasta el día ${day}` : ''
  const diff = a.total - b.total

  const left = !yearly && month >= thisMonth ? duesIn(month, bills, now).filter(d => d.state !== 'paid').reduce((s, d) => s + d.amount, 0) : 0
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const perMonth = yearly ? months.map(m => spendOf(cur.filter(x => monthOf(x.date) === m), rhythms)) : []
  const complete = months.filter(m => m >= first && m < monthOf(asOf))
  const average = complete.length ? perMonth.filter((_, i) => complete.includes(months[i])).reduce((s, x) => s + x.total, 0) / complete.length : 0

  const earned = (yearly ? months.filter(m => m >= first && m <= thisMonth) : [month])
    .map(m => incomeOf(m, cur, income, thisMonth)).reduce((s, x) => ({ fixed: s.fixed + x.fixed, extra: s.extra + x.extra }), { fixed: 0, extra: 0 })
  const free = earned.fixed + earned.extra - a.total - left

  const cats = [...new Set([...a.byCategory.keys(), ...b.byCategory.keys()])].sort((x, y) => (a.byCategory.get(y) ?? 0) - (a.byCategory.get(x) ?? 0))
  const max = Math.max(1, ...a.byCategory.values(), ...b.byCategory.values())
  const byFamily = FAMILIES.map(f => [f, cats.filter(c => familyOf(c) === f).reduce((s, c) => s + (a.byCategory.get(c) ?? 0), 0)] as const).filter(([, v]) => v > 0)
  const full = Math.max(1, byFamily.reduce((s, [, v]) => s + v, 0) + left)
  const pct = (v: number, of: number) => `${(Math.max(0, v) / of) * 100}%`

  return (
    <div className="split even">
      <div className="stack">
        <Segmented label="Periodo" value={mode} onChange={setMode} options={[['mes', 'Mes'], ['año', 'Año']]} />
        {yearly ? (
          <div className="month-nav">
            <button className="icon" aria-label="Año anterior" onClick={() => setMonth(shiftMonth(month, -12))}><ChevronLeft /></button>
            <h2 aria-live="polite">{year}</h2>
            <button className="icon" aria-label="Año siguiente" disabled={year >= now.slice(0, 4)} onClick={() => { const m = shiftMonth(month, 12); setMonth(m > thisMonth ? thisMonth : m) }}><ChevronRight /></button>
          </div>
        ) : <MonthNav month={month} onChange={setMonth} max={thisMonth} />}

        <header className="hero">
          <p>{period === thisMonth || period === now.slice(0, 4) ? 'Llevas gastado' : 'Gastaste'}</p>
          <h1 className="num">{euros(a.total)}</h1>
          {yearly && average > 0 && <p>De media, <strong className="num">{euros(Math.round(average))}</strong> al mes.</p>}
          {comparable && <p className="muted">{diff === 0 ? 'Lo mismo' : `${euros(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'}`} que en {prevName}{upTo}.</p>}
        </header>

        {yearly ? <YearChart months={months} data={perMonth} onPick={m => { setMonth(m); setMode('mes') }} max={thisMonth} />
          : full > 1 && <div className="flow-bar" aria-hidden>
              {byFamily.map(([f, v]) => <i key={f} data-f={f} style={{ width: pct(v, full) }} />)}
              {left > 0 && <i className="pending" style={{ width: pct(left, full) }} />}
            </div>}
        {yearly && <p className="legend"><i className="k fixed" />Recibos fijos<i className="k rest" />Día a día</p>}
        <div className="rhythms">
          {(['mes', 'año', 'varios', 'suelto'] as const).filter(k => k !== 'varios' || a.byRhythm.varios).map(k => (
            <button key={k} onClick={() => onOpen(period, { rhythm: k })}><span>{RHYTHMS[k]}</span><span className="num">{euros(a.byRhythm[k])}</span></button>
          ))}
        </div>
        {left > 0 && <p className="legend"><i className="k pending" />Aún faltan {euros(left)} de recibos este mes</p>}
      </div>

      <div className="stack">
        <section className="stack tight">
          <h2>En qué se va</h2>
          {triage}
          {cats.length ? (
            <>
              <ul className="cats">
                {cats.map(c => {
                  const x = a.byCategory.get(c) ?? 0, y = b.byCategory.get(c) ?? 0
                  return (
                    <li key={c}><button onClick={() => onOpen(period, { category: c })} data-f={familyOf(c)} title={comparable ? `Ahora ${euros(x)}. En ${prevName}, ${euros(y)}` : euros(x)}>
                      <CatIcon category={c} />
                      <span className="name">{CATEGORIES[c]}</span>
                      <span className="num">{euros(x)}</span>
                      <span className="track" aria-hidden><i style={{ width: pct(x, max) }} />{y > 0 && <u style={{ left: pct(y, max) }} />}</span>
                      <small className="num">{!comparable ? '' : y === x ? 'igual' : signed(x - y)}</small>
                    </button></li>
                  )
                })}
              </ul>
              {comparable && <p className="legend"><i className="k tick" />Lo que llevabas en {prevName}</p>}
            </>
          ) : <p className="muted">No hay gastos en {yearly ? year : showMonth(month)}.</p>}
        </section>

        <section className="card income">
          <h2>Lo que ganas</h2>
          <button className="fixed-income" onClick={() => setEditing(true)}>
            <span>Fijo al mes<small>{income.manual ? 'Puesto por ti' : income.detected ? 'Detectado en tus movimientos' : 'Aún sin poner'}</small></span>
            <span className="num">{income.monthly ? euros(income.monthly) : 'Añadir'}</span><Pencil aria-hidden />
          </button>
          <dl>
            <div><dt>Extra en {yearly ? year : showMonth(month)}</dt><dd>{euros(earned.extra)}</dd></div>
            {earned.fixed + earned.extra > 0 && <div><dt>{free >= 0 ? (period === thisMonth ? 'Te queda' : 'Te sobra') : 'Gastas de más'}</dt><dd>{euros(Math.abs(free))}</dd></div>}
          </dl>
          <button onClick={onExtra}><Plus aria-hidden />Añadir dinero extra</button>
        </section>
      </div>
      {editing && <IncomeSheet income={income} onClose={() => setEditing(false)} />}
    </div>
  )
}

function YearChart({ months, data, max, onPick }: { months: string[]; data: { total: number; fixed: number; rest: number }[]; max: string; onPick: (m: string) => void }) {
  const top = Math.max(1, ...data.map(d => d.total)), peak = data.findIndex(d => d.total === top)
  const h = (v: number) => ({ height: `${(Math.max(0, v) / top) * 100}%` })
  return (
    <div className="year" role="group" aria-label="Gasto de cada mes">
      {months.map((m, i) => (
        <button key={m} disabled={m > max} onClick={() => onPick(m)} title={`${showMonth(m)}: ${euros(data[i].total)}`}
          aria-label={`${showMonth(m)}: ${euros(data[i].total)}, de ellos ${euros(data[i].fixed)} en recibos fijos`}>
          <span className="col">{i === peak && data[i].total > 0 && <b className="num">{brief(Math.round(top / 100) * 100)}</b>}<i className="rest" style={h(data[i].rest)} /><i className="fixed" style={h(data[i].fixed)} /></span>
          <span>{showMonth(m)[0].toUpperCase()}</span>
        </button>
      ))}
    </div>
  )
}

function IncomeSheet({ income, onClose }: { income: FixedIncome; onClose: () => void }) {
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const n = parseCents(new FormData(e.currentTarget).get('amount'))
    if (!n || n < 0) return setError('Escribe un importe, por ejemplo 1.800.')
    await setFixedIncome(n)
    onClose()
  }
  return (
    <Sheet title="Lo que ganas fijo al mes" onClose={onClose}>
      <form className="fields" onSubmit={submit}>
        <label className="amount-field"><span className="sr">Importe en euros</span>
          <input name="amount" inputMode="decimal" autoComplete="off" required placeholder="0,00" data-autofocus onChange={() => setError('')}
            defaultValue={income.monthly ? (income.monthly / 100).toFixed(2).replace('.', ',') : ''} /><span aria-hidden>€</span></label>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="muted">Lo neto que te llega cada mes. Las pagas extra y otros ingresos van como dinero extra.</p>
        <button className="primary">Guardar</button>
        {income.manual && <button type="button" onClick={async () => { await setFixedIncome(null); onClose() }}>
          {income.detected ? `Usar lo detectado, ${euros(income.detected)}` : 'Quitar ingreso fijo'}</button>}
      </form>
    </Sheet>
  )
}
