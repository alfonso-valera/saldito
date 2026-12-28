import { useLiveQuery } from 'dexie-react-hooks'
import { FileUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { showLong, today } from '../lib/dates'
import { db, exportBackup, importMovements, readBackup, restoreBackup, splitNew, wipe, type Backup } from '../lib/db'
import { applyMapping, detectMapping, readGrid, type Grid, type Mapping } from '../lib/importer'
import { ReadError } from '../lib/pdf'
import { signed } from '../lib/money'
import type { RawMovement } from '../lib/types'
import { Sheet } from './common'

interface Preview { file: string; rows: RawMovement[]; fresh: number; known: number; skipped: number }

export function Data({ count, asOf, demo, file, onDone }: { count: number; asOf: string; demo: boolean; file: File | null; onDone: () => void }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [manual, setManual] = useState<{ file: string; grid: Grid } | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const [restoring, setRestoring] = useState<Backup | null>(null)
  const [wiping, setWiping] = useState(false)
  const backupDate = useLiveQuery(() => db.meta.get('backup'), [])

  async function show(file: string, grid: Grid, mapping: Mapping) {
    const { movements, skipped } = applyMapping(grid, mapping)
    if (!movements.length) return setError(`No hay movimientos con fecha e importe en ${file}.`)
    const { fresh, known } = await splitNew(movements)
    setManual(null)
    setPreview({ file, rows: movements, fresh: fresh.length, known, skipped })
  }
  async function pick(file?: File) {
    if (!file) return
    setError(''); setMessage(''); setPreview(null); setManual(null)
    try {
      const grid = await readGrid(file)
      if (!grid.length) return setError(`${file.name} está vacío.`)
      const mapping = detectMapping(grid)
      if (mapping) await show(file.name, grid, mapping)
      else setManual({ file: file.name, grid })
    } catch (e) {
      if (e instanceof ReadError) return setError(e.message)
      console.error(e)
      setError(`No se ha podido leer ${file.name}. Prueba a descargarlo de nuevo en Excel o CSV.`)
    }
  }
  // Archivo elegido en los primeros pasos.
  const given = useRef<File | null>(null)
  useEffect(() => { if (file && given.current !== file) { given.current = file; void pick(file) } })
  async function download() {
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `saldito-copia-${today()}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    await db.meta.put({ key: 'backup', value: today() })
  }
  const dates = preview?.rows.map(r => r.date).sort()

  return (
    <div className="data">
      <h1>Datos</h1>
      <section className="card">
        <h2>Importar movimientos</h2>
        <p className="muted">{count && !demo ? `Tienes ${count} movimientos, hasta el ${showLong(asOf)}. ` : ''}En la app de CaixaBank, usa «Extraer movimientos», elige las fechas y descárgalo en Excel o PDF. Cuantos más meses, mejor: los pagos anuales solo se detectan con dos cobros. Si repites días no se duplica nada.</p>
        <label className={'drop' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}>
          <input type="file" accept=".xls,.xlsx,.csv,.txt,.pdf" onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />
          <FileUp aria-hidden /><strong>Elegir archivo</strong><span>o arrástralo aquí (Excel, PDF o CSV)</span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {manual && <Mapper {...manual} onReady={m => show(manual.file, manual.grid, m)} />}
        {preview && dates && (
          <div className="preview">
            <h3>{preview.fresh ? `${preview.fresh} movimientos nuevos` : 'No hay nada nuevo'}</h3>
            <p className="muted">Del {showLong(dates[0])} al {showLong(dates.at(-1)!)}.
              {preview.known > 0 && ` ${preview.known} ya los tenías.`}
              {preview.skipped > 0 && ` ${preview.skipped} filas sin fecha o importe válidos se quedan fuera.`}</p>
            <ul className="plain">{preview.rows.slice(0, 4).map((r, i) => <li key={i}><span>{r.name}<small>{showLong(r.date)}</small></span><span className="num">{signed(r.amount)}</span></li>)}</ul>
            <div className="actions">
              {preview.fresh > 0 && <button className="primary" onClick={async () => { await importMovements(preview.rows); setPreview(null); onDone() }}>Importar {preview.fresh}</button>}
              <button onClick={() => setPreview(null)}>Descartar</button>
            </div>
          </div>
        )}
      </section>
      <section className="card">
        <h2>Copia de seguridad</h2>
        <p className="muted">Todo se guarda solo en este navegador; si borras sus datos, se pierde. La copia sirve también para llevártelo a otro dispositivo. No va cifrada, así que guárdala en un sitio tuyo.
          {backupDate && ` Última copia: ${showLong(backupDate.value)}.`}</p>
        <div className="actions">
          <button disabled={demo} onClick={download}>Descargar copia</button>
          <label className="button">Restaurar copia<input type="file" accept=".json" onChange={async e => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f) return
            setError(''); setMessage('')
            try { setRestoring(readBackup(await f.text())) } catch (x) { setError((x as Error).message) }
          }} /></label>
        </div>
      </section>
      <section className="card">
        <h2>Borrar todo</h2>
        <button className="danger" onClick={() => setWiping(true)}>Borrar todos los datos</button>
      </section>
      {restoring && (
        <Sheet title="Restaurar copia" onClose={() => setRestoring(null)}>
          <p>La copia tiene {restoring.movements.length} movimientos. Sustituirá a los {count} que hay ahora en este dispositivo.</p>
          <button className="primary" onClick={async () => { await restoreBackup(restoring); setRestoring(null); setMessage('Copia restaurada.') }}>Sustituir por la copia</button>
        </Sheet>
      )}
      {wiping && (
        <Sheet title="Borrar todos los datos" onClose={() => setWiping(false)}>
          <p>Se borrarán {count} movimientos, tus pagos fijos y tus categorías de este dispositivo. No se puede deshacer sin una copia.</p>
          <button className="danger" onClick={async () => { await wipe(); setWiping(false); setMessage('Datos borrados.') }}>Borrar todo</button>
        </Sheet>
      )}
    </div>
  )
}

/** Si no se reconocen las columnas, el usuario las señala. */
function Mapper({ file, grid, onReady }: { file: string; grid: Grid; onReady: (m: Mapping) => void }) {
  const [m, setM] = useState<Mapping>({ header: -1, date: -1, name: -1, extra: -1, amount: -1, credit: -1 })
  const width = Math.min(12, Math.max(...grid.slice(0, 40).map(r => r?.length ?? 0)))
  const sample = grid.filter(r => r?.some(c => c != null && c !== '')).slice(0, 8)
  const col = (k: keyof Mapping, label: string, optional = false) => (
    <label>{label}<select value={m[k]} onChange={e => setM({ ...m, [k]: Number(e.target.value) })}>
      <option value={-1}>{optional ? 'No hay' : 'Elegir'}</option>
      {Array.from({ length: width }, (_, i) => <option key={i} value={i}>Columna {i + 1}</option>)}</select></label>
  )
  return (
    <div className="preview">
      <h3>Dime qué hay en cada columna</h3>
      <p className="muted">No reconozco el formato de {file}. Estas son sus primeras filas:</p>
      <div className="scroll"><table>
        <thead><tr>{Array.from({ length: width }, (_, i) => <th key={i}>{i + 1}</th>)}</tr></thead>
        <tbody>{sample.map((r, i) => <tr key={i}>{Array.from({ length: width }, (_, j) => <td key={j}>{String(r[j] ?? '')}</td>)}</tr>)}</tbody>
      </table></div>
      <div className="fields">
        {col('date', 'Fecha')}{col('name', 'Concepto')}{col('amount', 'Importe (o cargos)')}{col('credit', 'Abonos, si van aparte', true)}{col('extra', 'Más datos', true)}
        <button className="primary" disabled={m.date < 0 || m.name < 0 || m.amount < 0} onClick={() => onReady(m)}>Continuar</button>
      </div>
    </div>
  )
}
