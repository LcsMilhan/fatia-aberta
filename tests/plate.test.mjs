import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange, BED, maxCopies, place } from '../site/plate.js'
import { MAX_TRIANGLES, measure } from '../site/stl.js'
import { trials } from './cases.mjs'

const sizes = [
  [40, 20, 3],
  [90, 60, 35],
  [256, 256, 1],
  [130, 10, 5],
  [12.5, 7, 100],
]
test('toda quantidade que cabe fica dentro da mesa e separada por 5 mm ou mais', () => {
  for (const size of sizes) {
    const most = maxCopies(size, 12)
    for (const copies of new Set([1, 2, 3, Math.ceil(most / 2), most])) {
      if (copies > most) continue
      const centers = arrange(size, copies)
      assert(centers)
      assert.equal(centers.length, copies)
      for (const [x, y] of centers) {
        assert(Math.abs(x) + size[0] / 2 <= BED.x / 2 + 1e-9)
        assert(Math.abs(y) + size[1] / 2 <= BED.y / 2 + 1e-9)
      }
      for (const [i, a] of centers.entries())
        for (const b of centers.slice(i + 1)) {
          const apart = [0, 1].some((k) => Math.abs(a[k] - b[k]) >= size[k] + 5 - 1e-9)
          assert(apart, `${size} × ${copies}`)
        }
    }
    assert.equal(arrange(size, most + 1), null)
  }
})

test('os casos com cópias saem nas mesmas posições em que foram medidos', () => {
  for (const trial of trials.filter((t) => t.at))
    assert.deepEqual(arrange(measure(trial.mesh()).size, trial.at.length), trial.at)
})

test('o limite de triângulos vale para a mesa inteira', () => {
  assert.equal(maxCopies([10, 10, 10], MAX_TRIANGLES / 2), 2)
})

test('a peça vai ao centro e encosta na mesa', () => {
  const [cube] = place(
    { positions: Float32Array.of(-5, 10, 7, 5, 30, 17), min: [-5, 10, 7], size: [10, 20, 10] },
    [[0, 0]],
  )
  assert.deepEqual([...cube], [123, 118, 0, 133, 138, 10])
})
test('com suporte, as cópias ficam a 20 mm enquanto cabem, e mais perto quando a mesa enche', () => {
  const size = [60, 16, 15]
  const between = (/** @type {number} */ copies) => {
    const ys = [...new Set((arrange(size, copies, true) ?? []).map(([, y]) => y))]
    return ys[1] - ys[0] - size[1]
  }
  assert.equal(between(2), 20)
  assert.equal(between(21), 20)
  assert.equal(between(22), 10)
  assert.equal(between(maxCopies(size, 12)), 5)
  assert.equal(arrange(size, maxCopies(size, 12) + 1, true), null)
})
