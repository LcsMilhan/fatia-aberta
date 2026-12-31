// Acha a maior face plana em que a peça para na mesa e deita a peça nela.

/** @typedef {[number, number, number]} Vector */
/** @typedef {{ down: Vector, loose: boolean }} Flat `down` aponta para a mesa. `loose`: a posição salva não tem apoio. */

/** Distância do plano da mesa em que uma face ainda conta como apoiada, em mm. */
const TOUCH = 0.05
/** Direções examinadas a fundo, das que somam mais área. */
const CANDIDATES = 24
/** Largura média do apoio abaixo da qual a primeira camada sai vazia no motor, em mm. Veja docs/precisao.md. */
const FOOTING = 0.55
/** Um apoio com mais faces que isto é grande, e somar o contorno dele custaria memória. */
const MANY = 20_000

/** Produto vetorial dos lados da face que começa em `i`: a direção dela, com o dobro da área. @param {Float32Array} p @param {number} i */
function cross(p, i) {
  const ux = p[i + 3] - p[i]
  const uy = p[i + 4] - p[i + 1]
  const uz = p[i + 5] - p[i + 2]
  const vx = p[i + 6] - p[i]
  const vy = p[i + 7] - p[i + 1]
  const vz = p[i + 8] - p[i + 2]
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
}
/** @param {Float32Array} positions @param {number} face */
function normal(positions, face) {
  const side = cross(positions, face * 9)
  const length = Math.hypot(...side)
  // Um resto de arredondamento inclinaria a peça alguns milésimos.
  return side.map((n) => (Math.abs(n / length) < 1e-6 ? 0 : n / length))
}
/**
 * As faces que encostam na mesa com `down` para baixo, e a área delas.
 * @param {Float32Array} positions @param {Float64Array} areas @param {number[]} down
 */
function contact(positions, areas, [dx, dy, dz]) {
  let lowest = -Infinity
  for (let i = 0; i < positions.length; i += 3) {
    const depth = positions[i] * dx + positions[i + 1] * dy + positions[i + 2] * dz
    if (depth > lowest) lowest = depth
  }
  const touches = (/** @type {number} */ i) =>
    positions[i] * dx + positions[i + 1] * dy + positions[i + 2] * dz >= lowest - TOUCH
  /** @type {number[]} */
  const faces = []
  let area = 0
  for (let f = 0; f < areas.length; f++) {
    if (!touches(f * 9) || !touches(f * 9 + 3) || !touches(f * 9 + 6)) continue
    faces.push(f)
    area += areas[f]
  }
  return { faces, area }
}
/**
 * O apoio é mais fino que a linha impressa. Uma tira tem de largura o dobro da área dividido pelo contorno.
 * @param {Float32Array} positions @param {{ faces: number[], area: number }} footing
 */
function tooThin(positions, { faces, area }) {
  if (faces.length > MANY) return false
  /** @type {Map<string, number>} */
  const edges = new Map()
  for (const f of faces) {
    const corners = [0, 3, 6].map((k) => positions.subarray(f * 9 + k, f * 9 + k + 3))
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % 3]
      const key = [a.join(), b.join()].sort().join('|')
      const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      // Uma aresta de duas faces é interna. A que aparece uma vez só é o contorno.
      if (!edges.delete(key)) edges.set(key, length)
    })
  }
  const outline = [...edges.values()].reduce((sum, n) => sum + n, 0)
  return !outline || (2 * area) / outline < FOOTING
}

/**
 * A maior face plana, se for bem maior que o apoio da posição salva. Nula quando não há ganho.
 * @param {Pick<import('./stl.js').Model, 'positions'>} model @returns {Flat | null}
 */
export function findFlat({ positions }) {
  const faces = positions.length / 9
  const areas = new Float64Array(faces)
  /** Direções parecidas somadas: a área delas e a maior face, que dá a direção exata. */
  /** @type {Map<number, { area: number, largest: number, face: number }>} */
  const groups = new Map()
  let total = 0
  for (let f = 0, i = 0; f < faces; f++, i += 9) {
    const [x, y, z] = cross(positions, i)
    const length = Math.hypot(x, y, z)
    if (!length) continue
    const area = length / 2
    areas[f] = area
    total += area
    // Lados opostos ficam juntos, e os dois são examinados: uma face invertida não atrapalha.
    let [qx, qy, qz] = [x, y, z].map((n) => Math.round((n / length) * 100))
    if (qx < 0 || (qx === 0 && (qy < 0 || (qy === 0 && qz < 0)))) [qx, qy, qz] = [-qx, -qy, -qz]
    const key = (qx * 201 + qy) * 201 + qz
    const group = groups.get(key)
    if (!group) groups.set(key, { area, largest: area, face: f })
    else {
      group.area += area
      if (area > group.largest) {
        group.largest = area
        group.face = f
      }
    }
  }
  const saved = contact(positions, areas, [0, 0, -1])
  let best = { area: 0, down: /** @type {Vector} */ ([0, 0, -1]) }
  const ranked = [...groups.values()].sort((a, b) => b.area - a.area).slice(0, CANDIDATES)
  for (const { area, face } of ranked) {
    // Um grupo menor que o melhor apoio não tem como superá-lo.
    if (area < best.area) break
    const down = normal(positions, face)
    for (const sign of [1, -1]) {
      const side = /** @type {Vector} */ (down.map((n) => n * sign))
      const { area: touching } = contact(positions, areas, side)
      if (touching > best.area) best = { area: touching, down: side }
    }
  }
  // As facetas de uma bola também são planas, mas a peça não para nelas.
  if (best.area < total * 0.01 || best.area < saved.area * 1.5) return null
  return { down: best.down, loose: tooThin(positions, saved) }
}

/**
 * A peça girada até `down` apontar para a mesa, com as medidas novas.
 * @param {import('./stl.js').Model} model @param {Vector} down @returns {import('./stl.js').Model}
 */
export function layDown(model, [x, y, z]) {
  // Giro mais curto de `down` até (0, 0, −1). O sentido oposto não tem um só: meia volta em X.
  const c = -z
  const k = c > -0.999999 ? 1 / (1 + c) : 0
  const turn = k
    ? [1 - x * x * k, -x * y * k, x, -x * y * k, 1 - y * y * k, y, -x, -y, c]
    : [1, 0, 0, 0, -1, 0, 0, 0, -1]
  const positions = new Float32Array(model.positions.length)
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i += 3)
    for (let r = 0; r < 3; r++) {
      const n =
        turn[r * 3] * model.positions[i] +
        turn[r * 3 + 1] * model.positions[i + 1] +
        turn[r * 3 + 2] * model.positions[i + 2]
      positions[i + r] = n
      if (positions[i + r] < min[r]) min[r] = positions[i + r]
      if (positions[i + r] > max[r]) max[r] = positions[i + r]
    }
  return { ...model, positions, min, size: max.map((n, r) => n - min[r]) }
}
