import { loft, move, prism, relief, stl } from './mesh.mjs'

/** Área útil da Bambu Lab A1, em mm. */
export const bed = { x: 256, y: 256, z: 256 }

const box = (x, y, z) => [
  [-x / 2, -y / 2, z],
  [x / 2, -y / 2, z],
  [x / 2, y / 2, z],
  [-x / 2, y / 2, z],
]

export const control = {
  id: 'C0',
  name: 'cubo-20',
  family: 'controle',
  mesh: () => cube(),
}

const ring = (r, z, n = 96) =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n
    return [r * Math.cos(t), r * Math.sin(t), z]
  })
/** Caixa aberta em cima. */
const tray = (x, y, z, wall) =>
  loft([
    box(x, y, 0),
    box(x, y, z),
    box(x - 2 * wall, y - 2 * wall, z),
    box(x - 2 * wall, y - 2 * wall, wall),
  ])

/** Placa de células quadradas. Todas têm 32 pontos no contorno, para as vizinhas casarem. */
function drilled(columns, rows, cell, height, hole) {
  const flat = [],
    n = 32
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const x = (i + 0.5 - columns / 2) * cell,
        y = (j + 0.5 - rows / 2) * cell,
        r = hole(i, j)
      const rim = Array.from({ length: n }, (_, k) => {
        const side = Math.floor(k / 8),
          along = ((k % 8) / 8 - 0.5) * cell,
          h = cell / 2
        const [u, v] = [
          [h, along],
          [-along, h],
          [-h, -along],
          [along, -h],
        ][side]
        return [x + u, y + v]
      })
      const inner = rim.map(([px, py]) => {
        const t = Math.atan2(py - y, px - x)
        return [x + r * Math.cos(t), y + r * Math.sin(t)]
      })
      for (let k = 0; k < n; k++) {
        const m = (k + 1) % n
        if (r) flat.push([inner[k], rim[k], rim[m]], [inner[k], rim[m], inner[m]])
        else flat.push([[x, y], rim[k], rim[m]])
      }
    }
  return prism(flat, height)
}

function gear(teeth, root, tip, hole, height) {
  const flat = [],
    steps = 8,
    n = teeth * steps
  // Cada dente sobe, fica no topo, desce e fica no fundo.
  const shape = [0, 0.5, 1, 1, 1, 0.5, 0, 0]
  const at = (r, i) => {
    const t = (2 * Math.PI * i) / n
    return [r * Math.cos(t), r * Math.sin(t)]
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const r = (k) => root + (tip - root) * shape[k % steps]
    const a = at(hole, i),
      b = at(r(i), i),
      c = at(r(j), j),
      d = at(hole, j)
    flat.push([a, b, c], [a, c, d])
  }
  return prism(flat, height)
}

/** Vaso ondulado de parede fina, com fundo. */
function vase(height, wall) {
  const n = 144,
    floor = 1.6
  const curve = (z, less) =>
    Array.from({ length: n }, (_, i) => {
      const t = (2 * Math.PI * i) / n
      const r = 26 + 7 * Math.sin((z / height) * Math.PI * 1.3) + 1.2 * Math.cos(12 * t) - less
      return [r * Math.cos(t), r * Math.sin(t), z]
    })
  const outside = Array.from({ length: 91 }, (_, k) => curve((height * k) / 90, 0))
  const inside = Array.from({ length: 60 }, (_, k) =>
    curve(height - ((height - floor) * k) / 59, wall),
  )
  return loft([...outside, ...inside])
}

const wave = (x, y) =>
  2.5 + 1.5 * Math.sin((2 * Math.PI * 4 * x) / 90) * Math.sin((2 * Math.PI * 4 * y) / 90)
const grid = (columns, rows, step) =>
  Array.from({ length: columns * rows }, (_, i) => [
    ((i % columns) - (columns - 1) / 2) * step[0],
    (Math.floor(i / columns) - (rows - 1) / 2) * step[1],
  ])
const tag = () => drilled(4, 2, 10, 3, (i, j) => (i === 0 && j === 0 ? 2.5 : 0))

/** Os doze trabalhos válidos, dois por família. */
export const trials = [
  { id: 'P1', name: 'chaveiro', family: 'brindes', mesh: tag },
  {
    id: 'P2',
    name: 'medalha',
    family: 'brindes',
    mesh: () => loft([ring(15, 0), ring(15, 4), ring(13, 4), ring(13, 3)]),
  },
  { id: 'C1', name: 'caixa-fina', family: 'caixas', mesh: () => tray(90, 60, 35, 1.2) },
  // A peça alta com poucos triângulos.
  { id: 'C2', name: 'caixa-alta', family: 'caixas', mesh: () => tray(50, 50, 200, 1.2) },
  { id: 'F1', name: 'placa-furada', family: 'furos', mesh: () => drilled(5, 3, 16, 6, () => 2.5) },
  { id: 'F2', name: 'engrenagem', family: 'furos', mesh: () => gear(20, 16, 20, 4, 8) },
  { id: 'D1', name: 'vaso-ondulado', family: 'curvas', mesh: () => vase(90, 1.6) },
  // A peça baixa de alta resolução.
  { id: 'D2', name: 'relevo', family: 'curvas', mesh: () => relief(90, 90, 300, 300, wave) },
  {
    id: 'S1',
    name: 'mesa-em-t',
    family: 'suporte',
    support: true,
    mesh: () => loft([box(20, 20, 0), box(20, 20, 30), box(80, 30, 30), box(80, 30, 36)]),
  },
  {
    id: 'S2',
    name: 'cogumelo',
    family: 'suporte',
    support: true,
    mesh: () => loft([ring(15, 0), ring(15, 25), ring(35, 25), ring(35, 31)]),
  },
  { id: 'M1', name: 'chaveiros', family: 'copias', at: grid(2, 3, [50, 30]), mesh: tag },
  {
    id: 'M2',
    name: 'caixinhas',
    family: 'copias',
    at: grid(2, 2, [40, 40]),
    mesh: () => tray(30, 30, 20, 1.2),
  },
]

const cube = () => loft([box(20, 20, 0), box(20, 20, 20)])
const broken = (change) => () => change(cube())

/** Seis entradas com um defeito cada. `file` é o arquivo como chegaria à página. */
export const negatives = [
  {
    id: 'N1',
    name: 'stl-truncado',
    file: () => {
      const bytes = stl(cube())
      return bytes.slice(0, bytes.length * 0.6)
    },
  },
  {
    id: 'N2',
    name: 'coordenada-nao-finita',
    mesh: broken((m) => m.with(4, Number.NaN)),
  },
  // As faces do cubo achatadas sobre uma linha.
  { id: 'N3', name: 'sem-area', mesh: broken((m) => m.map((n, i) => (i % 3 ? 0 : n))) },
  { id: 'N4', name: 'fora-da-mesa', at: [[125, 0]], mesh: cube },
  {
    id: 'N5',
    name: 'copias-sobrepostas',
    at: [
      [0, 0],
      [10, 5],
    ],
    mesh: cube,
  },
  {
    id: 'N6',
    name: 'faces-demais',
    mesh: () => relief(90, 90, 525, 525, wave),
  },
].map((n) => ({ file: () => stl(n.mesh(), n.name), ...n }))

/** Cópias da peça já nas coordenadas da mesa, com a origem no canto frontal esquerdo. */
export function plate({ mesh, at = [[0, 0]] }) {
  const piece = mesh()
  return at.map(([x, y]) => move(piece, bed.x / 2 + x, bed.y / 2 + y))
}
