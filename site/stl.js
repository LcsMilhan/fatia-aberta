// Lê um STL e recusa, antes do motor, o que ele aceitaria calado ou não saberia explicar.

/** Limite medido na mesa inteira: acima dele, o cálculo passa de um minuto em celular. */
export const MAX_TRIANGLES = 550_000
/** Um STL de texto ocupa cerca de cinco vezes o binário. */
export const MAX_BYTES = 180 * 2 ** 20

const HEADER = 84
const RECORD = 50

/** Uma recusa com o texto que vai para a tela. */
export class Refused extends Error {}

const many = (/** @type {number} */ n) => n.toLocaleString('pt-BR')
const tooMany = (/** @type {number} */ n) =>
  new Refused(
    `A malha tem ${many(n)} triângulos, e o limite é ${many(MAX_TRIANGLES)}. Reduza os detalhes no programa em que o modelo foi feito.`,
  )
const truncated = () =>
  new Refused(
    'O arquivo está incompleto: há menos triângulos do que ele declara. Exporte ou baixe de novo.',
  )

/** @param {DataView} view @param {number} faces */
function readBinary(view, faces) {
  const positions = new Float32Array(faces * 9)
  for (let f = 0; f < faces; f++) {
    // Os 12 primeiros bytes são a normal, que o motor calcula de novo.
    const at = HEADER + f * RECORD + 12
    for (let k = 0; k < 9; k++) positions[f * 9 + k] = view.getFloat32(at + k * 4, true)
  }
  return positions
}

/** @param {string} text */
function readText(text) {
  /** @type {number[]} */
  const out = []
  // Um número ilegível vira NaN e é recusado junto com os não finitos.
  for (const [, x, y, z] of text.matchAll(/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)) {
    out.push(Number(x), Number(y), Number(z))
    if (out.length > MAX_TRIANGLES * 9) throw tooMany(Math.ceil(out.length / 9))
  }
  const facets = text.match(/\bendfacet\b/gi)?.length ?? 0
  if (!out.length) throw new Refused('O arquivo não tem triângulos. Confira se é mesmo um STL.')
  if (out.length !== facets * 9 || !/\bendsolid\b/i.test(text)) throw truncated()
  return Float32Array.from(out)
}

/** Três pontos XYZ por triângulo, em mm. @param {ArrayBuffer} buffer */
export function readStl(buffer) {
  if (buffer.byteLength > MAX_BYTES)
    throw new Refused('O arquivo passa de 180 MB. Exporte em STL binário ou com menos detalhes.')
  const view = new DataView(buffer)
  const declared = buffer.byteLength >= HEADER ? view.getUint32(80, true) : 0
  const start = new TextDecoder('latin1').decode(buffer.slice(0, 1024))
  // Um binário também pode começar com “solid”: o tamanho declarado decide.
  const fits = declared > 0 && buffer.byteLength === HEADER + declared * RECORD
  if (!fits && /^\s*solid\b/i.test(start) && /\b(facet|endsolid)\b/i.test(start))
    return readText(new TextDecoder().decode(buffer))
  if (buffer.byteLength < HEADER)
    throw new Refused('O arquivo está vazio ou incompleto. Confira se é mesmo um STL.')
  if (!declared) throw new Refused('O arquivo não tem triângulos. Confira se é mesmo um STL.')
  if (buffer.byteLength < HEADER + declared * RECORD) throw truncated()
  if (declared > MAX_TRIANGLES) throw tooMany(declared)
  return readBinary(view, declared)
}

/**
 * Soma de cada aresta num sentido menos a soma no outro. Dá zero quando toda aresta tem o par
 * contrário, sem guardar as arestas, o que caberia mal na memória de um celular.
 * @param {Float32Array} positions
 */
function closed(positions) {
  const bits = new Uint32Array(positions.buffer, positions.byteOffset, positions.length)
  const corner = (/** @type {number} */ i) => {
    let h = 0x9e3779b9
    for (let k = 0; k < 3; k++) {
      // Zero negativo e zero são o mesmo ponto.
      const word = positions[i + k] === 0 ? 0 : bits[i + k]
      h = Math.imul(h ^ word, 0x85ebca6b)
      h ^= h >>> 15
    }
    return h
  }
  const edge = (/** @type {number} */ a, /** @type {number} */ b) => {
    const h = Math.imul(a ^ 0x5bd1e995, 0xc2b2ae35) + Math.imul(b, 0x27d4eb2f)
    return Math.imul(h ^ (h >>> 13), 0x165667b1)
  }
  let sum = 0
  for (let i = 0; i < positions.length; i += 9) {
    const a = corner(i)
    const b = corner(i + 3)
    const c = corner(i + 6)
    sum = (sum + edge(a, b) - edge(b, a) + edge(b, c) - edge(c, b) + edge(c, a) - edge(a, c)) | 0
  }
  return sum === 0
}

/**
 * Tamanho que pede confirmação. O STL não diz a unidade: uma peça de até 25 cm exportada em polegadas,
 * ou de até 10 cm em centímetros, aparece com menos de 10 mm.
 * @param {number[]} size
 */
export const tiny = (size) => Math.max(...size) < 10

/** Código curto que reconhece a mesma malha. Veja docs/formato.md. @param {Float32Array} positions */
export async function identify(positions) {
  const hash = await crypto.subtle.digest('SHA-256', new Float32Array(positions))
  return Array.from(new Uint8Array(hash, 0, 6), (n) => n.toString(16).padStart(2, '0')).join('')
}

/** @typedef {{ positions: Float32Array, triangles: number, min: number[], size: number[], closed: boolean }} Mesh */
/** @typedef {Mesh & { code: string }} Model A malha lida de um arquivo, com o código dela. */

/** Mede a malha e recusa a que não tem como virar peça. @param {Float32Array} positions @returns {Mesh} */
export function measure(positions) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i++) {
    const n = positions[i]
    // O motor aceita uma coordenada assim sem avisar e devolve um resultado de outra peça.
    if (!Number.isFinite(n))
      throw new Refused('A malha tem uma coordenada inválida. Repare o modelo ou exporte de novo.')
    const k = i % 3
    if (n < min[k]) min[k] = n
    if (n > max[k]) max[k] = n
  }
  const size = max.map((n, k) => n - min[k])
  let area = 0
  for (let i = 0; i < positions.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = positions.subarray(i, i + 9)
    const u = [bx - ax, by - ay, bz - az]
    const v = [cx - ax, cy - ay, cz - az]
    area += Math.hypot(
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    )
  }
  if (area === 0 || size.some((n) => n === 0))
    throw new Refused('O modelo não tem volume: é plano ou só tem linhas. Confira o arquivo.')
  return { positions, triangles: positions.length / 9, min, size, closed: closed(positions) }
}
