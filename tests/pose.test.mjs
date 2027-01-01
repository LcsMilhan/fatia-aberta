import assert from 'node:assert/strict'
import { test } from 'node:test'
import { angles, facing, findFaces, SAVED, sameTurn, transform, turned } from '../site/pose.js'
import { measure } from '../site/stl.js'
import { control, trials } from './cases.mjs'
import { blade, block, inspect, loft, standing, tilt } from './mesh.mjs'

const laid = (/** @type {import('../site/stl.js').Mesh} */ model) =>
  transform(model, facing(findFaces(model).faces[0].down))
const round = (/** @type {number[]} */ list) => list.map((n) => +n.toFixed(2) + 0)
const ball = (/** @type {number} */ r) =>
  loft(
    Array.from({ length: 31 }, (_, k) => {
      const t = (Math.PI * (k + 0.2)) / 31.4
      return Array.from({ length: 48 }, (_, i) => {
        const a = (2 * Math.PI * i) / 48
        return [r * Math.sin(t) * Math.cos(a), r * Math.sin(t) * Math.sin(a), -r * Math.cos(t)]
      })
    }),
  )

test('a peça salva em pé, apoiada numa ponta, deita na maior face plana', () => {
  const model = measure(standing())
  assert.deepEqual(round(model.size), [80, 3, 60])
  const { better, loose } = findFaces(model)
  assert.deepEqual([better, loose], [true, true])
  const flat = laid(model)
  assert.deepEqual(round(flat.size), [80, 60, 3])
  // Girar não espelha nem deforma a peça.
  const [before, after] = [inspect(model.positions), inspect(flat.positions)]
  assert.equal(after.open, 0)
  assert(Math.abs(after.volume - before.volume) < 0.05 && after.volume > 0)
  assert.deepEqual([flat.triangles, flat.closed], [model.triangles, true])
  // Já deitada, não há face melhor.
  assert.equal(findFaces(flat).better, false)
})

test('vale para uma face em qualquer ângulo', () => {
  const model = measure(tilt(standing(), 0.7, 0.4))
  assert.equal(+laid(model).size[2].toFixed(2), 3)
})

test('um apoio mais fino que a linha impressa não conta, e um pouco mais largo conta', () => {
  // Medido no motor: uma lâmina de 0,5 mm deixa a primeira camada vazia, e uma de 0,6 mm, não.
  for (const [width, loose] of /** @type {const} */ ([
    [0.2, true],
    [0.5, true],
    [0.6, false],
  ])) {
    assert.equal(findFaces(measure(blade(width))).loose, loose, String(width))
  }
})

test('de cabeça para baixo, a peça vira meia volta', () => {
  const cone = loft([
    [
      [-1, -1, 0],
      [1, -1, 0],
      [1, 1, 0],
      [-1, 1, 0],
    ],
    [
      [-20, -20, 30],
      [20, -20, 30],
      [20, 20, 30],
      [-20, 20, 30],
    ],
  ])
  const model = measure(cone)
  // Ela tem um apoio pequeno: a escolha fica com quem usa.
  const { better, loose } = findFaces(model)
  assert.deepEqual([better, loose], [true, false])
  const { positions } = laid(model)
  const widest = [...positions].filter((_, i) => i % 3 === 2 && positions[i - 2] > 19.9)
  assert.equal(Math.max(...widest) - inspect(positions).min[2] < 0.001, true)
  assert(inspect(positions).volume > 0)
})

test('os casos de referência já têm apoio, e girar é no máximo uma opção', () => {
  for (const trial of [control, ...trials]) {
    const { better, loose } = findFaces(measure(trial.mesh()))
    // A caixa alta tem um lado maior que o fundo, e a mesa em T, um tampo maior que o pé.
    if (!['C2', 'S1', 'S2'].includes(trial.id)) assert.equal(better, false, trial.id)
    assert.equal(loose, false, trial.id)
  }
})

test('uma bola não tem face plana', () => {
  assert.deepEqual(findFaces(measure(ball(20))), { faces: [], better: false, loose: false })
})

test('uma face invertida na malha não muda o lado', () => {
  const mesh = standing()
  const flipped = mesh.slice()
  for (let i = 0; i < mesh.length; i += 9) {
    flipped.set(mesh.subarray(i, i + 3), i + 3)
    flipped.set(mesh.subarray(i + 3, i + 6), i)
  }
  const model = measure(flipped)
  assert.deepEqual(round(laid(model).size), [80, 60, 3])
})

test('oferece as outras faces em que a peça para, da maior para a menor', () => {
  // A caixa de 60 × 40 × 20 mm, salva sobre a maior face, tem mais cinco lados.
  const { faces, better } = findFaces(measure(block([60, 40, 20])))
  assert.equal(better, false)
  assert.deepEqual(
    faces.map(({ area }) => Math.round(area)),
    [2400, 1200, 1200, 800, 800],
  )
  assert.deepEqual(faces.map(({ down }) => down.map((n) => n + 0).join()).sort(), [
    '-1,0,0',
    '0,-1,0',
    '0,0,1',
    '0,1,0',
    '1,0,0',
  ])
})

test('girar em passos muda as medidas, e quatro quartos de volta devolvem a peça', () => {
  const model = measure(block([60, 40, 20]))
  const x = turned(SAVED, 'x', 90)
  assert.deepEqual(transform(model, x).size, [60, 20, 40])
  assert.deepEqual(transform(model, turned(x, 'z', 90)).size, [20, 60, 40])
  const around = [1, 2, 3].reduce((turn) => turned(turn, 'x', 90), x)
  assert(sameTurn(around, SAVED))
  assert.deepEqual(transform(model, around).positions, model.positions)
  // Na diagonal, uma barra de 300 mm passa a caber nos 256 mm da mesa.
  const bar = transform(measure(block([300, 20, 5])), turned(SAVED, 'z', 45))
  assert.deepEqual(round(bar.size), [226.27, 226.27, 5])
})

test('girar não espelha a peça', () => {
  const model = measure(standing())
  const before = inspect(model.positions).volume
  for (const axis of /** @type {const} */ (['x', 'y', 'z'])) {
    const after = inspect(transform(model, turned(SAVED, axis, 30)).positions)
    assert(Math.abs(after.volume - before) < 0.05 && after.open === 0, axis)
  }
})

test('o tamanho multiplica as três medidas', () => {
  const model = measure(block([8, 6, 4]))
  const inches = transform(model, SAVED, 25.4)
  assert.deepEqual(round(inches.size), [203.2, 152.4, 101.6])
  assert.equal(inches.triangles, model.triangles)
  assert.deepEqual(model.size, [8, 6, 4])
  // Sem mudança nenhuma, a malha é a do arquivo.
  assert.equal(transform(model, SAVED).positions, model.positions)
})

test('os ângulos refazem a posição', () => {
  const ways = [
    SAVED,
    turned(SAVED, 'x', 90),
    turned(SAVED, 'y', 90),
    turned(turned(SAVED, 'y', 90), 'z', 45),
    turned(turned(turned(SAVED, 'x', 30), 'y', -75), 'z', 165),
    facing([0.6, 0, -0.8]),
    facing([0, 0, 1]),
  ]
  for (const turn of ways) {
    const [x, y, z] = angles(turn)
    const again = turned(turned(turned(SAVED, 'x', x), 'y', y), 'z', z)
    for (let i = 0; i < 9; i++) assert(Math.abs(again[i] - turn[i]) < 0.002, String([x, y, z]))
  }
  assert.deepEqual(angles(turned(SAVED, 'x', 90)), [90, 0, 0])
})
