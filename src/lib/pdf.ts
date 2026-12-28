import type { Grid } from './importer'

export interface TextItem { str: string; x: number; y: number }
/** Error cuyo mensaje se puede enseñar tal cual. */
export class ReadError extends Error {}

const LINE = /^(.*?)\s*(\d{2}\/\d{2}\/\d{4})\s+([-−]?[\d.]+,\d{2})\s*€?\s+([-−]?[\d.]+,\d{2})\s*€?$/
const cents = (s: string) => Math.round(Number(s.replace('−', '-').replace(/\./g, '').replace(',', '.')) * 100)

/** Convierte el texto de cada página del extracto (Concepto, Fecha, Importe, Saldo) en una tabla. */
export function statementGrid(pages: TextItem[][]): Grid {
  const rows: string[][] = []
  for (const items of pages) {
    const lines: { y: number; items: TextItem[] }[] = []
    for (const it of items) {
      if (!it.str.trim()) continue
      const line = lines.find(l => Math.abs(l.y - it.y) < 3)
      if (line) line.items.push(it)
      else lines.push({ y: it.y, items: [it] })
    }
    lines.sort((a, b) => b.y - a.y) // en un PDF la vertical crece hacia arriba
    for (const l of lines) {
      const m = LINE.exec(l.items.sort((a, b) => a.x - b.x).map(i => i.str.trim()).join(' '))
      if (m) rows.push(m.slice(1))
    }
  }
  if (!rows.length) throw new ReadError('No encuentro movimientos en este PDF. Prueba a descargarlo en Excel.')
  // Cada saldo debe salir del siguiente más el importe. Si no cuadra, falta alguna línea y el gasto saldría mal.
  const ok = (newestFirst: boolean) => rows.every((r, i) => {
    const before = rows[newestFirst ? i + 1 : i - 1]
    return !before || cents(before[3]) + cents(r[2]) === cents(r[3])
  })
  if (!ok(true) && !ok(false)) throw new ReadError('Los saldos de este PDF no cuadran, así que podría faltar algún movimiento. Descárgalo en Excel.')
  return [['Concepto', 'Fecha', 'Importe', 'Saldo'], ...rows]
}

export async function readPdf(buf: ArrayBuffer): Promise<Grid> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: buf })
  try {
    const doc = await task.promise
    const pages: TextItem[][] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const { items } = await (await doc.getPage(i)).getTextContent()
      pages.push(items.flatMap(t => ('str' in t ? [{ str: t.str, x: t.transform[4], y: t.transform[5] }] : [])))
    }
    return statementGrid(pages)
  } finally { await task.destroy() }
}
