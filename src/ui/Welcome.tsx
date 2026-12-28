import { ArrowRight } from 'lucide-react'
import { mosaic } from '../lib/mosaic'
import type { CategoryId } from '../lib/types'
import { Block } from './common'
import { Logo } from './Logo'

const SAMPLE: [CategoryId, string, number, string][] = [
  ['vivienda', 'Alquiler', 720, '720 €'], ['suministros', 'Luz', 76, '≈ 76 €'], ['ocio', 'Gimnasio', 40, '40 €'],
  ['seguros', 'Seguro del coche', 27, '27 €'], ['suscripciones', 'Música', 12, '12 €'], ['telefonia', 'Fibra', 25, '25 €'],
]
export function Welcome({ onStart, onDemo }: { onStart: () => void; onDemo: () => void }) {
  const tiles = mosaic(SAMPLE.map(s => s[2]))
  return (
    <section className="split welcome">
      <div className="stack">
        <Logo size={88} animated />
        <h1>Cuánto gastas, de un vistazo</h1>
        <p>Trae los movimientos de tu banco y Saldito te dice cuánto gastas al mes y al año, en qué, y qué pagos se repiten.</p>
        <div className="actions">
          <button className="primary big-button" onClick={onStart}>Empezar<ArrowRight aria-hidden /></button>
          <button className="big-button" onClick={onDemo}>Ver un ejemplo</button>
        </div>
        <p className="muted">Nada sale de este dispositivo.</p>
      </div>
      <figure><div className="mosaic">{SAMPLE.map(([c, n, , a], i) => <Block key={n} {...tiles[i]} category={c} name={n} amount={a} />)}</div>
        <figcaption className="muted">Ejemplo de cómo se verán</figcaption></figure>
    </section>
  )
}
