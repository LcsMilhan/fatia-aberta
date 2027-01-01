// Distribui as cópias na mesa. O motor recebe cada uma já no lugar.
import { MAX_TRIANGLES } from './stl.js'

/** @typedef {import('./profile.js').Bed} Bed */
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

/**
 * Leva o conjunto para fora da zona proibida: fica no centro ou encosta num dos lados da mesa.
 * @param {[number, number][]} centers @param {number[]} size @param {Bed} bed @returns {[number, number][] | null}
 */
function avoid(centers, [x, y], bed) {
  if (!bed.blocked.length) return centers
  const reach = (/** @type {number} */ k, /** @type {number} */ side, /** @type {number} */ own) =>
    (side - own) / 2 - Math.max(...centers.map((c) => c[k]))
  const [right, back] = [reach(0, bed.x, x), reach(1, bed.y, y)]
  for (const [dx, dy] of [
    [0, 0],
    [right, 0],
    [-right, 0],
    [0, back],
    [right, back],
    [-right, back],
  ]) {
    const moved = centers.map(([cx, cy]) => /** @type {[number, number]} */ ([cx + dx, cy + dy]))
    const clear = moved.every(([cx, cy]) => {
      const [left, front] = [bed.x / 2 + cx - x / 2, bed.y / 2 + cy - y / 2]
      return bed.blocked.every(
        ([x0, y0, x1, y1]) => left >= x1 || left + x <= x0 || front >= y1 || front + y <= y0,
      )
    })
    if (clear) return moved
  }
  return null
}

/** @param {number[]} size @param {Bed} bed */
export const fits = (size, bed) => size[2] <= bed.z && arrange(size, 1, false, bed) !== null

/** Quantas cópias cabem, pela área e pelo limite de triângulos. @param {number[]} size @param {number} triangles @param {Bed} bed */
export function maxCopies(size, triangles, bed) {
  const gap = Math.min(...GAPS)
  const area = fitting(bed.x, size[0], gap) * fitting(bed.y, size[1], gap)
  let most = Math.min(area, Math.floor(MAX_TRIANGLES / triangles))
  // A zona proibida tira alguns lugares da conta.
  while (bed.blocked.length && most > 0 && !arrange(size, most, false, bed)) most--
  return most
}

/**
 * O centro de cada cópia a partir do centro da mesa, no arranjo mais compacto, ou null se não cabem.
 * @param {number[]} size @param {number} copies @param {boolean} support @param {Bed} bed @returns {[number, number][] | null}
 */
export function arrange(size, copies, support, bed) {
  const [x, y] = size
  for (const gap of support ? SUPPORT_GAPS : GAPS) {
    /** @type {{ side: number, centers: [number, number][] } | null} */
    let best = null
    for (let columns = 1; columns <= copies; columns++) {
      const rows = Math.ceil(copies / columns)
      const width = along(columns, x, gap)
      const depth = along(rows, y, gap)
      if (width > bed.x || depth > bed.y) continue
      const side = Math.max(width, depth)
      if (best && side >= best.side) continue
      const centers = avoid(
        Array.from({ length: copies }, (_, i) => [
          ((i % columns) - (columns - 1) / 2) * (x + gap),
          (Math.floor(i / columns) - (rows - 1) / 2) * (y + gap),
        ]),
        size,
        bed,
      )
      if (centers) best = { side, centers }
    }
    if (best) return best.centers
  }
  return null
}

/**
 * A peça apoiada na mesa, uma malha por cópia. A orientação não muda.
 * @param {Pick<import('./stl.js').Model, 'positions' | 'min' | 'size'>} model @param {[number, number][]} centers @param {Bed} bed
 */
export function place({ positions, min, size }, centers, bed) {
  return centers.map(([x, y]) => {
    const shift = [
      bed.x / 2 + x - (min[0] + size[0] / 2),
      bed.y / 2 + y - (min[1] + size[1] / 2),
      -min[2],
    ]
    return positions.map((n, i) => n + shift[i % 3])
  })
}
