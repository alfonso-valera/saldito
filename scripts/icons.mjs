// Genera los iconos de la app a partir de la misma geometría que src/ui/Logo.tsx.
// Uso: node scripts/icons.mjs
import { crc32, deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const INK = '#141a26', PAPER = '#ffffff'
// [x, y, ancho, alto, radio, color, giro en grados, hueco alrededor] sobre un lienzo de 64
const SHAPES = [
  [22, 6, 34, 28, 5, '#d752b5', 10, 1.6],
  [9, 10, 36, 28, 5, '#dfae17', -8, 1.6],
  [4, 25, 56, 33, 10, PAPER, 0, 1.6],
  [40, 34.5, 24, 14, 7, '#4dcf9f', 0, 2.2],
]
const DOT = [44.7, 38.7, 5.6, 5.6, 2.8, INK, 0, 0]
// Cada pieza lleva debajo su silueta algo mayor, del color del fondo: es el hueco que las separa.
const layers = [...SHAPES, DOT].flatMap(([x, y, w, h, r, c, a, g]) => [[x - g, y - g, w + 2 * g, h + 2 * g, r + g, INK, a], [x, y, w, h, r, c, a]])

const inside = ([x, y, w, h, r, , a], qx, qy) => {
  const t = (-a * Math.PI) / 180, mx = x + w / 2, my = y + h / 2
  const px = mx + (qx - mx) * Math.cos(t) - (qy - my) * Math.sin(t)
  const py = my + (qx - mx) * Math.sin(t) + (qy - my) * Math.cos(t)
  const dx = Math.max(x + r - px, px - (x + w - r), 0), dy = Math.max(y + r - py, py - (y + h - r), 0)
  return dx * dx + dy * dy <= r * r
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
function png(file, n, scale) {
  const K = 4, stride = n * 3 + 1, raw = Buffer.alloc(n * stride), cx = 34, cy = 31
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const sum = [0, 0, 0]
    for (let i = 0; i < K * K; i++) {
      const px = (((x + ((i % K) + .5) / K) * 64) / n - 32) / scale + cx
      const py = (((y + (Math.floor(i / K) + .5) / K) * 64) / n - 32) / scale + cy
      let c = INK
      for (const s of layers) if (inside(s, px, py)) c = s[5]
      rgb(c).forEach((v, k) => { sum[k] += v })
    }
    sum.forEach((v, k) => { raw[y * stride + 1 + x * 3 + k] = Math.round(v / K / K) })
  }
  const chunk = (t, d) => {
    const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4)
    l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b))
    return Buffer.concat([l, b, c])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}
png('public/icon-192.png', 192, .8)
png('public/icon-512.png', 512, .8)
png('public/icon-maskable-512.png', 512, .66) // cabe en el círculo seguro de Android

// Favicon: casi a sangre y sin el punto del cierre, para que aguante a 16 px.
const rects = layers.slice(0, -2).map(([x, y, w, h, r, c, a]) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"${a ? ` transform="rotate(${a} ${x + w / 2} ${y + h / 2})"` : ''}/>`).join('')
writeFileSync('public/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${INK}"/><g transform="translate(32 32) scale(.86) translate(-34 -31)">${rects}</g></svg>\n`)
