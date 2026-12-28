import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { CATEGORIES } from '../lib/categories'
import { shiftMonth, showMonthYear } from '../lib/dates'
import { EXPENSE, familyOf, iconOf, INCOME } from '../lib/families'
import type { Size } from '../lib/mosaic'
import { CADENCES } from '../lib/recurring'
import type { Cadence, CategoryId } from '../lib/types'

export const WIDE = '(min-width: 1080px)'

/** Hoja inferior en el móvil. En pantallas anchas, ventana centrada o, con `side`, panel lateral que no bloquea el resto. */
export function Sheet({ title, onClose, side, head, children }: { title: string; onClose: () => void; side?: boolean; head?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const drag = useRef<number | null>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    if (d.open) return
    if (side && matchMedia(WIDE).matches) d.show()
    else d.showModal()
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [side])
  useEffect(() => {
    // Un panel no modal no se cierra solo con Escape.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !ref.current?.matches(':modal') && !document.querySelector('dialog:modal')) ref.current?.close() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  const down = (e: PointerEvent) => {
    if (matchMedia(WIDE).matches || (e.target as Element).closest('button')) return
    drag.current = e.clientY
    e.currentTarget.setPointerCapture(e.pointerId)
    ref.current!.style.transition = 'none'
  }
  const move = (e: PointerEvent) => {
    if (drag.current != null) ref.current!.style.transform = `translateY(${Math.max(0, e.clientY - drag.current)}px)`
  }
  const up = (e: PointerEvent) => {
    if (drag.current == null) return
    const far = e.type === 'pointerup' && e.clientY - drag.current > 90
    drag.current = null
    ref.current!.style.transition = ''
    if (far) ref.current!.close()
    else ref.current!.style.transform = ''
  }
  return (
    <dialog ref={ref} className={'sheet' + (side ? ' side' : '')} aria-label={title} onClose={onClose}
      onClick={e => { if (e.target === ref.current && ref.current.matches(':modal')) ref.current.close() }}>
      <div className="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {head ?? <h2>{title}</h2>}
        <button className="icon close" aria-label="Cerrar" onClick={() => ref.current!.close()}><X /></button>
      </div>
      <div className="sheet-body">{children}</div>
    </dialog>
  )
}

/** El bloque pulsado se transforma en la cabecera de su detalle, si el navegador y el usuario lo permiten. */
export function morph(from: HTMLElement, update: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('dialog[open]')) return update()
  from.style.viewTransitionName = 'bill'
  document.startViewTransition(() => { from.style.viewTransitionName = ''; flushSync(update) })
}

export function CatIcon({ category }: { category: CategoryId }) {
  const Icon = iconOf(category)
  return <span className="cat" data-f={familyOf(category)} aria-hidden><Icon /></span>
}

export interface BlockProps { category: CategoryId; name: string; amount: string; size: Size; span: number; note?: string; badge?: string; label?: string; pressed?: boolean; onOpen?: (el: HTMLElement) => void }
export function Block({ category, name, amount, size, span, note, badge, label, pressed, onOpen }: BlockProps) {
  const Icon = iconOf(category)
  const body = <>
    <span className="top"><Icon aria-hidden />{badge && <span className="badge num">{badge}</span>}</span>
    <span className="name">{name}</span>
    <span className="amount num">{amount}{note && <small>{note}</small>}</span>
  </>
  const common = { className: `block ${size}`, 'data-f': familyOf(category), style: { gridColumn: `span ${span}` } }
  return onOpen ? <button {...common} aria-label={label} aria-pressed={pressed} onClick={e => onOpen(e.currentTarget)}>{body}</button> : <div {...common}>{body}</div>
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([id, text]) => <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  )
}

export function CategoryPicker({ value, onChange, income }: { value: CategoryId | ''; onChange: (c: CategoryId) => void; income: boolean }) {
  const base = income ? INCOME : EXPENSE
  const list = value && !base.includes(value) ? [value, ...base] : base
  return (
    <div className="picker" role="group" aria-label="Categoría">
      {list.map(c => (
        <button type="button" key={c} aria-pressed={value === c} onClick={() => onChange(c)}><CatIcon category={c} />{CATEGORIES[c]}</button>
      ))}
    </div>
  )
}

const ORDER: Cadence[] = [1, 12, 2, 3, 6]
/** 0 es un gasto del día a día, que no se repite. */
export function CadencePicker({ value, onChange, once }: { value: Cadence | 0; onChange: (c: Cadence | 0) => void; once?: boolean }) {
  return (
    <div className="cadences" role="group" aria-label="Cada cuánto se paga">
      {[...(once ? [0 as const] : []), ...ORDER].map(c => (
        <button type="button" key={c} aria-pressed={value === c} onClick={() => onChange(c)}>{c ? CADENCES[c] : 'Día a día'}</button>
      ))}
    </div>
  )
}

export function MonthNav({ month, onChange, max }: { month: string; onChange: (m: string) => void; max?: string }) {
  return (
    <div className="month-nav">
      <button className="icon" aria-label="Mes anterior" onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft /></button>
      <h2 aria-live="polite">{showMonthYear(month)}</h2>
      <button className="icon" aria-label="Mes siguiente" disabled={!!max && month >= max} onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight /></button>
    </div>
  )
}
