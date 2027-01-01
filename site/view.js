// Desenha a mesa e as peças num canvas comum, sem WebGL. A câmera só muda o desenho.

/** @typedef {'mesa' | 'cima' | 'perto'} Camera */
/** @typedef {{ positions: Float32Array, min: number[], size: number[] }} Solid */

/** De onde se olha: giro em torno da mesa e inclinação, em graus. */
const ANGLES = { mesa: [-30, 32], cima: [0, 90], perto: [-30, 32] }
/** Espaço vazio em volta do desenho, em pontos. */
const EDGE = 14

/** @param {string} color Cor já resolvida pelo navegador. @returns {number[]} */
const channels = (color) =>
  (color.match(/[\d.]+/g) ?? ['128', '128', '128']).slice(0, 3).map(Number)

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ solid: Solid, centers: [number, number][], bed: import('./profile.js').Bed, camera: Camera }} scene
 */
export function draw(canvas, { solid, centers, bed, camera }) {
  const context = canvas.getContext('2d')
  if (!context) return
  const { width, height } = canvas
  const style = getComputedStyle(canvas)
  const [turn, tilt] = ANGLES[camera].map((n) => (n * Math.PI) / 180)
  const [ct, st, ci, si] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)]
  /** Direita, para cima e para perto de quem olha. @param {number} x @param {number} y @param {number} z */
  const look = (x, y, z) => {
    const back = -x * st + y * ct
    return [x * ct + y * st, back * si + z * ci, z * si - back * ci]
  }
  const [sx, sy, sz] = solid.size
  const around = (/** @type {number[][]} */ points) => {
    const seen = points.map(([x, y, z]) => look(x, y, z))
    const side = (/** @type {number} */ k) => seen.map((p) => p[k])
    return [0, 1].flatMap((k) => [Math.min(...side(k)), Math.max(...side(k))])
  }
  const box = (/** @type {number} */ cx, /** @type {number} */ cy) =>
    [-1, 1].flatMap((i) =>
      [-1, 1].flatMap((j) => [0, sz].map((z) => [cx + (i * sx) / 2, cy + (j * sy) / 2, z])),
    )
  const corners = [
    [-bed.x / 2, -bed.y / 2, 0],
    [bed.x / 2, -bed.y / 2, 0],
    [bed.x / 2, bed.y / 2, 0],
    [-bed.x / 2, bed.y / 2, 0],
  ]
  const pieces = centers.flatMap(([x, y]) => box(x, y))
  const [left, right, low, high] = around(camera === 'perto' ? box(0, 0) : [...corners, ...pieces])
  const scale = Math.min(
    (width - 2 * EDGE) / (right - left || 1),
    (height - 2 * EDGE) / (high - low || 1),
  )
  const middle = [width / 2 - ((left + right) / 2) * scale, height / 2 + ((low + high) / 2) * scale]
  const at = (/** @type {number[]} */ p) => {
    const [x, y] = look(p[0], p[1], p[2])
    return [middle[0] + x * scale, middle[1] - y * scale]
  }

  context.clearRect(0, 0, width, height)
  const line = (/** @type {number[][]} */ points) => {
    context.beginPath()
    for (const [i, p] of points.map(at).entries())
      i ? context.lineTo(p[0], p[1]) : context.moveTo(p[0], p[1])
  }
  // A mesa: a área útil inteira, com uma linha a cada 50 mm.
  line(corners)
  context.closePath()
  context.fillStyle = style.backgroundColor
  context.fill()
  context.strokeStyle = style.borderTopColor
  context.lineWidth = 1
  for (let n = 50; n < bed.x; n += 50) {
    line([
      [n - bed.x / 2, -bed.y / 2, 0],
      [n - bed.x / 2, bed.y / 2, 0],
    ])
    context.stroke()
  }
  for (let n = 50; n < bed.y; n += 50) {
    line([
      [-bed.x / 2, n - bed.y / 2, 0],
      [bed.x / 2, n - bed.y / 2, 0],
    ])
    context.stroke()
  }
  // Onde a impressora não imprime.
  context.fillStyle = style.color
  context.globalAlpha = 0.35
  for (const [x0, y0, x1, y1] of bed.blocked) {
    line(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ].map(([x, y]) => [x - bed.x / 2, y - bed.y / 2, 0]),
    )
    context.closePath()
    context.fill()
  }
  line(corners)
  context.closePath()
  context.lineWidth = 2
  context.strokeStyle = style.color
  context.globalAlpha = 0.6
  context.stroke()
  context.globalAlpha = 1

  // Uma peça é pintada uma vez, ponto a ponto, e repetida no lugar de cada cópia.
  const [pl, pr, pb, pt] = around(box(0, 0))
  const w = Math.min(2 * width, Math.ceil((pr - pl) * scale) + 2)
  const h = Math.min(2 * height, Math.ceil((pt - pb) * scale) + 2)
  const sprite = document.createElement('canvas')
  sprite.width = w
  sprite.height = h
  const paint = sprite.getContext('2d')
  if (!paint) return
  const image = paint.createImageData(w, h)
  const pixels = new Uint32Array(image.data.buffer)
  const near = new Float32Array(w * h).fill(-Infinity)
  const ink = channels(style.color)
  const { positions: p, min } = solid
  const base = [min[0] + sx / 2, min[1] + sy / 2, min[2]]
  const spot = new Float64Array(9)
  for (let f = 0; f < p.length; f += 9) {
    for (let v = 0; v < 9; v += 3) {
      const [x, y, z] = look(p[f + v] - base[0], p[f + v + 1] - base[1], p[f + v + 2] - base[2])
      spot[v] = (x - pl) * scale + 1
      spot[v + 1] = (pt - y) * scale + 1
      spot[v + 2] = z
    }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = spot
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (!area) continue
    // A luz vem de cima e da esquerda. O lado de dentro de uma face invertida também recebe luz.
    const [ux, uy, uz] = [bx - ax, ay - by, (bz - az) * scale]
    const [vx, vy, vz] = [cx - ax, ay - cy, (cz - az) * scale]
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const sign = normal[2] < 0 ? -1 : 1
    const lit =
      (sign * (-0.35 * normal[0] + 0.7 * normal[1] + 0.62 * normal[2])) / Math.hypot(...normal)
    const shade = 0.5 + 0.5 * Math.max(0, lit)
    const color =
      (255 << 24) |
      ((ink[2] * shade) << 16) |
      (((ink[1] * shade) & 255) << 8) |
      ((ink[0] * shade) & 255)
    const [x0, x1] = [
      Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
      Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) + 0.5)),
    ]
    const [y0, y1] = [
      Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
      Math.min(h - 1, Math.floor(Math.max(ay, by, cy) + 0.5)),
    ]
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const b = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area
        const c = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area
        if (b < 0 || c < 0 || b + c > 1) continue
        const z = az + b * (bz - az) + c * (cz - az)
        const i = y * w + x
        if (z <= near[i]) continue
        near[i] = z
        pixels[i] = color
      }
  }
  paint.putImageData(image, 0, 0)
  const order = centers
    .map(([x, y]) => ({ x, y, depth: look(x, y, 0)[2] }))
    .sort((a, b) => a.depth - b.depth)
  for (const { x, y } of camera === 'perto' ? [{ x: 0, y: 0 }] : order) {
    const [cx, cy] = at([x, y, 0])
    context.drawImage(sprite, cx + pl * scale - 1, cy - pt * scale - 1)
  }
}
