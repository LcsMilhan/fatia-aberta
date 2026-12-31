import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findFlat, layDown } from '../site/pose.js'
import { measure } from '../site/stl.js'
import { control, trials } from './cases.mjs'
import { blade, inspect, loft, standing, tilt } from './mesh.mjs'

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
  const flat = findFlat(model)
  assert(flat)
  assert.equal(flat.loose, true)
  const laid = layDown(model, flat.down)
  assert.deepEqual(round(laid.size), [80, 60, 3])
  // Girar não espelha nem deforma a peça.
  const [before, after] = [inspect(model.positions), inspect(laid.positions)]
  assert.equal(after.open, 0)
  assert(Math.abs(after.volume - before.volume) < 0.05 && after.volume > 0)
  assert.deepEqual([laid.triangles, laid.closed], [model.triangles, true])
  // Já deitada, não há face melhor.
  assert.equal(findFlat(laid), null)
})

test('vale para uma face em qualquer ângulo', () => {
  const model = measure(tilt(standing(), 0.7, 0.4))
  const flat = findFlat(model)
  assert(flat)
  assert.equal(+layDown(model, flat.down).size[2].toFixed(2), 3)
})

test('um apoio mais fino que a linha impressa não conta, e um pouco mais largo conta', () => {
  // Medido no motor: uma lâmina de 0,5 mm deixa a primeira camada vazia, e uma de 0,6 mm, não.
  for (const [width, loose] of /** @type {const} */ ([
    [0.2, true],
    [0.5, true],
    [0.6, false],
  ])) {
    const flat = findFlat(measure(blade(width)))
    assert(flat)
    assert.equal(flat.loose, loose, String(width))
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
  const flat = findFlat(model)
  assert(flat)
  // Ela tem um apoio pequeno: a escolha fica com quem usa.
  assert.equal(flat.loose, false)
  const { positions } = layDown(model, flat.down)
  const widest = [...positions].filter((_, i) => i % 3 === 2 && positions[i - 2] > 19.9)
  assert.equal(Math.max(...widest) - inspect(positions).min[2] < 0.001, true)
  assert(inspect(positions).volume > 0)
})

test('os casos de referência já têm apoio, e girar é no máximo uma opção', () => {
  for (const trial of [control, ...trials]) {
    const flat = findFlat(measure(trial.mesh()))
    // A caixa alta tem um lado maior que o fundo, e a mesa em T, um tampo maior que o pé.
    if (!['C2', 'S1', 'S2'].includes(trial.id)) assert.equal(flat, null, trial.id)
    assert(!flat?.loose, trial.id)
  }
})

test('uma bola não tem face plana', () => {
  assert.equal(findFlat(measure(ball(20))), null)
})

test('uma face invertida na malha não muda o lado', () => {
  const mesh = standing()
  const flipped = mesh.slice()
  for (let i = 0; i < mesh.length; i += 9) {
    flipped.set(mesh.subarray(i, i + 3), i + 3)
    flipped.set(mesh.subarray(i + 3, i + 6), i)
  }
  const model = measure(flipped)
  const flat = findFlat(model)
  assert(flat)
  assert.deepEqual(round(layDown(model, flat.down).size), [80, 60, 3])
})
