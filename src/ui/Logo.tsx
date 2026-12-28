/** Cartera con dos tarjetas y cierre de color. El cuerpo usa el color del texto; los huecos, el del fondo. */
export function Logo({ size = 32, animated = false }: { size?: number; animated?: boolean }) {
  const gap = { stroke: 'var(--bg)', paintOrder: 'stroke' } as const
  return (
    <svg className={animated ? 'animated' : undefined} width={size} height={size} viewBox="2 -1 65 65" aria-hidden>
      <g className="cards" strokeWidth={3.2} {...gap}>
        <g><rect x="22" y="6" width="34" height="28" rx="5" fill="#d752b5" transform="rotate(10 39 20)" /></g>
        <g><rect x="9" y="10" width="36" height="28" rx="5" fill="#dfae17" transform="rotate(-8 27 24)" /></g>
      </g>
      <rect x="4" y="25" width="56" height="33" rx="10" fill="currentColor" strokeWidth={3.2} {...gap} />
      <rect x="40" y="34.5" width="24" height="14" rx="7" fill="#4dcf9f" strokeWidth={4.4} {...gap} />
      <circle cx="47.5" cy="41.5" r="2.8" fill="var(--bg)" />
    </svg>
  )
}
