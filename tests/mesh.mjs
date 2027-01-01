// Malhas de teste feitas por código: triângulos consecutivos, três pontos XYZ por face, em mm.

const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d]
const center = (loop) => [0, 1, 2].map((k) => loop.reduce((s, p) => s + p[k], 0) / loop.length)

/** Contornos com o mesmo número de pontos, do fundo ao fim, ligados por faixas e tampados nas pontas. */
export function loft(loops) {
  const out = []
  const first = loops[0],
    last = loops.at(-1),
    n = first.length
  const a = center(first),
    b = center(last)
  if (n === 4) out.push(...quad(...first.toReversed()), ...quad(...last))
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    if (n !== 4) out.push(...a, ...first[j], ...first[i], ...b, ...last[i], ...last[j])
    for (let k = 1; k < loops.length; k++)
      out.push(...quad(loops[k - 1][i], loops[k - 1][j], loops[k][j], loops[k][i]))
  }
  return Float32Array.from(out)
}

/** Triângulos planos (pares XY, sentido anti-horário) levantados de z = 0 até a altura. */
export function prism(flat, height) {
  const out = [],
    edges = new Map()
  const key = (p) => `${Math.fround(p[0])},${Math.fround(p[1])}`
  for (const [a, b, c] of flat) {
    out.push(...a, height, ...b, height, ...c, height, ...a, 0, ...c, 0, ...b, 0)
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      // Uma aresta com o par contrário é interna. A que sobra vira parede.
      if (!edges.delete(`${key(q)}|${key(p)}`)) edges.set(`${key(p)}|${key(q)}`, [p, q])
    }
  }
  for (const [p, q] of edges.values())
    out.push(...quad([...p, 0], [...q, 0], [...q, height], [...p, height]))
  return Float32Array.from(out)
}

/** Relevo de `nx` por `ny` células sobre uma base plana. */
export function relief(width, depth, nx, ny, height) {
  const out = []
  const at = (i, j) => {
    const x = (width * i) / nx - width / 2,
      y = (depth * j) / ny - depth / 2
    return [x, y, height(x, y)]
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      out.push(...quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)))
  const edge = []
  for (let i = 0; i < nx; i++) edge.push(at(i, 0))
  for (let j = 0; j < ny; j++) edge.push(at(nx, j))
  for (let i = nx; i > 0; i--) edge.push(at(i, ny))
  for (let j = ny; j > 0; j--) edge.push(at(0, j))
  const floor = ([x, y]) => [x, y, 0]
  edge.forEach((p, i) => {
    const q = edge[(i + 1) % edge.length]
    out.push(...quad(floor(p), floor(q), q, p), 0, 0, 0, ...floor(q), ...floor(p))
  })
  return Float32Array.from(out)
}

export function move(mesh, x, y) {
  return mesh.map((n, i) => (i % 3 === 0 ? n + x : i % 3 === 1 ? n + y : n))
}

/** Placa de 3 mm salva em pé, como sai de um programa com Y para cima: só uma quina toca a mesa. */
export function standing() {
  const flat = prism(
    [
      [
        [0, 0],
        [40, 45],
        [0, 60],
      ],
      [
        [0, 0],
        [0, 60],
        [-40, 45],
      ],
    ],
    3,
  )
  return flat.map((_, i) => [flat[i], -flat[i + 1], flat[i - 1]][i % 3])
}
/** Caixa com as medidas dadas. */
export function block([x, y, z]) {
  const at = (h) => [
    [0, 0, h],
    [x, 0, h],
    [x, y, h],
    [0, y, h],
  ]
  return loft([at(0), at(z)])
}
/** Lâmina de 60 mm em pé, com a largura dada, e uma aba larga em cima dela. */
export function blade(width) {
  const box = (y, z) => [
    [-30, -y / 2, z],
    [30, -y / 2, z],
    [30, y / 2, z],
    [-30, y / 2, z],
  ]
  return loft([box(width, 0), box(width, 5), box(10, 5), box(10, 8)])
}
/** A malha girada em torno de X e depois de Y, em radianos. */
export function tilt(mesh, a, b) {
  const out = new Float32Array(mesh.length)
  for (let i = 0; i < mesh.length; i += 3) {
    const [x, y, z] = mesh.subarray(i, i + 3)
    const v = y * Math.cos(a) - z * Math.sin(a),
      w = y * Math.sin(a) + z * Math.cos(a)
    out.set([x * Math.cos(b) + w * Math.sin(b), v, w * Math.cos(b) - x * Math.sin(b)], i)
  }
  return out
}

/** O que a malha tem de fato, já em precisão simples, como no STL. */
export function inspect(mesh) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity],
    edges = new Map()
  let volume = 0
  for (let i = 0; i < mesh.length; i += 9) {
    const p = [0, 3, 6].map((k) => mesh.subarray(i + k, i + k + 3))
    const [a, b, c] = p
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6
    for (let k = 0; k < 3; k++) {
      for (let d = 0; d < 3; d++) {
        min[d] = Math.min(min[d], p[k][d])
        max[d] = Math.max(max[d], p[k][d])
      }
      const from = p[k].join(),
        to = p[(k + 1) % 3].join()
      const twin = `${to}|${from}`,
        left = edges.get(twin) ?? 0
      if (left > 1) edges.set(twin, left - 1)
      else if (left) edges.delete(twin)
      else edges.set(`${from}|${to}`, (edges.get(`${from}|${to}`) ?? 0) + 1)
    }
  }
  return { faces: mesh.length / 9, open: edges.size, volume, min, max }
}

/** STL binário com normais calculadas e cabeçalho sem data, para o mesmo caso dar os mesmos bytes. */
export function stl(mesh, name = 'caso') {
  const faces = mesh.length / 9,
    bytes = new Uint8Array(84 + faces * 50),
    view = new DataView(bytes.buffer)
  bytes.set(new TextEncoder().encode(`Fatia Aberta ${name}`).subarray(0, 80))
  view.setUint32(80, faces, true)
  for (let f = 0; f < faces; f++) {
    const p = mesh.subarray(f * 9, f * 9 + 9),
      u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]],
      v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      size = Math.hypot(...n) || 1
    for (let k = 0; k < 3; k++) view.setFloat32(84 + f * 50 + k * 4, n[k] / size, true)
    for (let k = 0; k < 9; k++) view.setFloat32(96 + f * 50 + k * 4, p[k], true)
  }
  return bytes
}
