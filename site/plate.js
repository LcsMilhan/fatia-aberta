// Distribui as cópias na mesa. O motor recebe cada uma já no lugar.
import { MAX_TRIANGLES } from './stl.js'

/** Área útil da Bambu Lab A1, em mm. */
export const BED = { x: 256, y: 256, z: 256 }
/** Espaço entre as cópias, em mm. O menor só entra quando elas não cabem com o maior. */
const GAPS = [10, 5]
/**
 * O suporte se espalha para fora da peça. A 10 mm, o motor recusou 2 de 10 peças medidas porque os
 * suportes se cruzavam, e a 15 mm, nenhuma.
 */
const SUPPORT_GAPS = [20, ...GAPS]

const along = (/** @type {number} */ n, /** @type {number} */ size, /** @type {number} */ gap) =>
  n * size + (n - 1) * gap
const fitting = (
  /** @type {number} */ bed,
  /** @type {number} */ size,
  /** @type {number} */ gap,
) => Math.floor((bed + gap) / (size + gap))

/** @param {number[]} size */
export const fits = ([x, y, z]) => x <= BED.x && y <= BED.y && z <= BED.z

/** Quantas cópias cabem, pela área e pelo limite de triângulos. @param {number[]} size @param {number} triangles */
export function maxCopies([x, y], triangles) {
  const gap = Math.min(...GAPS)
  const area = fitting(BED.x, x, gap) * fitting(BED.y, y, gap)
  return Math.min(area, Math.floor(MAX_TRIANGLES / triangles))
}

/**
 * O centro de cada cópia a partir do centro da mesa, no arranjo mais compacto, ou null se não cabem.
 * @param {number[]} size @param {number} copies @param {boolean} [support] @returns {[number, number][] | null}
 */
export function arrange([x, y], copies, support = false) {
  for (const gap of support ? SUPPORT_GAPS : GAPS) {
    let best = null
    for (let columns = 1; columns <= copies; columns++) {
      const rows = Math.ceil(copies / columns)
      const width = along(columns, x, gap)
      const depth = along(rows, y, gap)
      if (width > BED.x || depth > BED.y) continue
      const side = Math.max(width, depth)
      if (!best || side < best.side) best = { side, columns, rows }
    }
    if (!best) continue
    const { columns, rows } = best
    return Array.from({ length: copies }, (_, i) => [
      ((i % columns) - (columns - 1) / 2) * (x + gap),
      (Math.floor(i / columns) - (rows - 1) / 2) * (y + gap),
    ])
  }
  return null
}

/**
 * A peça apoiada na mesa, uma malha por cópia. A orientação do arquivo não muda.
 * @param {Pick<import('./stl.js').Model, 'positions' | 'min' | 'size'>} model @param {[number, number][]} centers
 */
export function place({ positions, min, size }, centers) {
  return centers.map(([x, y]) => {
    const shift = [
      BED.x / 2 + x - (min[0] + size[0] / 2),
      BED.y / 2 + y - (min[1] + size[1] / 2),
      -min[2],
    ]
    return positions.map((n, i) => n + shift[i % 3])
  })
}
