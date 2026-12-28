import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, ChartNoAxesColumn, LayoutDashboard, Plus, Settings } from 'lucide-react'
import { useMemo, useState } from 'react'
import { db, wipe } from './lib/db'
import { today } from './lib/dates'
import { loadDemo } from './lib/demo'
import { detectBills, manualToBill } from './lib/recurring'
import type { CategoryId } from './lib/types'
import { fixedIncome } from './lib/spend'
import { Add, type Kind } from './ui/Add'
import { Bills } from './ui/Bills'
import { Data } from './ui/Data'
import { Logo } from './ui/Logo'
import { Movements } from './ui/Movements'
import { Spending } from './ui/Spending'
import { Welcome } from './ui/Welcome'

const TABS = [
  ['gastos', 'Gastos', ChartNoAxesColumn], ['recibos', 'Recibos', LayoutDashboard],
  ['movimientos', 'Movimientos', ArrowLeftRight], ['datos', 'Datos', Settings],
] as const
export type Tab = (typeof TABS)[number][0]
export interface Filter { month: string | null; category: CategoryId | '' }

export function App() {
  const [tab, setTab] = useState<Tab>('gastos')
  const [filter, setFilter] = useState<Filter>({ month: null, category: '' })
  const [adding, setAdding] = useState<Kind | null>(null)
  const data = useLiveQuery(async () => {
    const [movements, overrides, manual, demo, income] = await Promise.all([
      db.movements.orderBy('date').reverse().toArray(), db.overrides.toArray(), db.manualBills.toArray(), db.meta.get('demo'), db.meta.get('income'),
    ])
    return { movements, overrides, manual, demo: !!demo, income: income && Number(income.value) }
  }, [])
  const now = today()
  const derived = useMemo(() => {
    if (!data) return null
    // Hasta qué día llegan los datos: lo apuntado a mano no demuestra que el banco esté al día.
    const last = data.movements.find(m => !m.manual && m.date <= now)?.date ?? data.movements.find(m => m.date <= now)?.date ?? now
    const bills = [...detectBills(data.movements, data.overrides, last), ...data.manual.map(b => manualToBill(b, now))]
    return { asOf: last, bills, income: fixedIncome(data.movements, last, data.income) }
  }, [data, now])

  if (!data || !derived) return null
  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0) }
  const empty = !data.movements.length && !data.manual.length
  return (
    <div className="app">
      <div className="brand"><Logo size={34} />Saldito</div>
      <nav aria-label="Secciones">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} className={'tab ' + id} aria-current={tab === id ? 'page' : undefined}
            onClick={() => { if (id === 'movimientos') setFilter({ month: null, category: '' }); go(id) }}><Icon aria-hidden />{label}</button>
        ))}
        <button className="add" onClick={() => setAdding(tab === 'recibos' ? 'bill' : 'out')}><Plus aria-hidden /><span>Apuntar</span></button>
      </nav>
      <main>
        {data.demo && (
          <div className="demo" role="status">
            <span>Son datos de ejemplo</span>
            <button className="link" onClick={async () => { await wipe(); go('datos') }}>Usar los míos</button>
          </div>
        )}
        {empty && data.income == null && tab !== 'datos' ? <Welcome onImport={() => go('datos')} onDemo={loadDemo} />
          : tab === 'recibos' ? <Bills bills={derived.bills} asOf={derived.asOf} now={now} overrides={data.overrides} />
          : tab === 'gastos' ? <Spending movements={data.movements} bills={derived.bills} income={derived.income} asOf={derived.asOf} now={now} onExtra={() => setAdding('in')}
              onOpen={(month, category) => { setFilter({ month, category }); go('movimientos') }} />
          : tab === 'movimientos' ? <Movements movements={data.movements} filter={filter} onFilter={setFilter} now={now} />
          : <Data count={data.movements.length} asOf={derived.asOf} demo={data.demo} onDone={() => go('gastos')} />}
      </main>
      {adding && <Add now={now} kind={adding} onClose={() => setAdding(null)} />}
    </div>
  )
}
