export type Size = 'l' | 'm' | 's'
export interface Tile { size: Size; span: number }

/**
 * Tamaño de cada bloque en una rejilla de 6 columnas. Recibe los costes de mayor a menor.
 * Son tres escalones, no una proporción: grande desde el 20 % del total, mediano desde el 4 %.
 * Con `lead` a falso ninguno es grande, para los grupos secundarios.
 * El ancho se reparte para que ninguna fila quede coja.
 */
export function mosaic(costs: number[], lead = true): Tile[] {
  const total = costs.reduce((s, c) => s + c, 0) || 1
  const large = lead && costs.length ? Math.max(1, Math.min(2, costs.filter(c => c / total >= 0.2).length)) : 0
  let medium = costs.slice(large).filter(c => c / total >= 0.04).length
  if (medium % 2) medium += large + medium < costs.length ? 1 : -1
  const small = costs.length - large - medium
  // Las filas finales que no llenan tres columnas se reparten de dos en dos; solo queda ancho un pequeño único.
  const loose = small % 3 === 1 && small > 1 ? 4 : small % 3
  const wide = loose === 1 ? 6 : 3
  return costs.map((_, i) => {
    if (i < large) return { size: 'l', span: 6 }
    if (i < large + medium) return { size: 'm', span: 3 }
    return { size: 's', span: i >= costs.length - loose ? wide : 2 }
  })
}
