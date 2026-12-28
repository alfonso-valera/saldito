import { FileUp } from 'lucide-react'
import { Sheet } from './common'

/** Primeros pasos: del banco a la app sin pasar por otra pantalla. */
export function Start({ onFile, onManual, onClose }: { onFile: (f: File) => void; onManual: () => void; onClose: () => void }) {
  return (
    <Sheet title="Trae tus movimientos" onClose={onClose}>
      <ol className="steps">
        <li><span><strong>Abre la app de CaixaBank</strong> y, en tu cuenta, pulsa «Extraer movimientos».</span></li>
        <li><span><strong>Elige las fechas.</strong> Cuanto más atrás, mejor: con más de un año se ven también los gastos anuales.</span></li>
        <li><span><strong>Descárgalo</strong> en Excel o PDF y elígelo aquí. Antes de guardar nada verás lo que ha encontrado.</span></li>
      </ol>
      <label className="button primary big-button"><FileUp aria-hidden />Elegir archivo
        <input type="file" accept=".xls,.xlsx,.csv,.txt,.pdf" onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f) }} /></label>
      <button className="link" onClick={onManual}>Prefiero apuntarlo a mano</button>
    </Sheet>
  )
}
