import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrange, fits, maxCopies, place } from '../site/plate.js'
import { PRINTERS } from '../site/profile.js'
import { MAX_TRIANGLES, measure } from '../site/stl.js'
import { trials } from './cases.mjs'

const bedOf = (/** @type {string} */ model) => {
  const found = PRINTERS.find((p) => p.model === model)
  assert(found, model)
  return found.bed
}
const BED = bedOf('A1')

const sizes = [
  [40, 20, 3],
  [90, 60, 35],
  [256, 256, 1],
  [130, 10, 5],
  [12.5, 7, 100],
]
test('toda quantidade que cabe fica dentro da mesa e separada por 5 mm ou mais', () => {
  for (const size of sizes) {
    const most = maxCopies(size, 12, BED)
    for (const copies of new Set([1, 2, 3, Math.ceil(most / 2), most])) {
      if (copies > most) continue
      const centers = arrange(size, copies, false, BED)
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
    assert.equal(arrange(size, most + 1, false, BED), null)
  }
})

test('os casos com cópias saem nas mesmas posições em que foram medidos', () => {
  for (const trial of trials.filter((t) => t.at))
    assert.deepEqual(arrange(measure(trial.mesh()).size, trial.at.length, false, BED), trial.at)
})

test('o limite de triângulos vale para a mesa inteira', () => {
  assert.equal(maxCopies([10, 10, 10], MAX_TRIANGLES / 2, BED), 2)
})

test('a peça vai ao centro e encosta na mesa', () => {
  const [cube] = place(
    { positions: Float32Array.of(-5, 10, 7, 5, 30, 17), min: [-5, 10, 7], size: [10, 20, 10] },
    [[0, 0]],
    BED,
  )
  assert.deepEqual([...cube], [123, 118, 0, 133, 138, 10])
})
test('com suporte, as cópias ficam a 20 mm enquanto cabem, e mais perto quando a mesa enche', () => {
  const size = [60, 16, 15]
  const between = (/** @type {number} */ copies) => {
    const ys = [...new Set((arrange(size, copies, true, BED) ?? []).map(([, y]) => y))]
    return ys[1] - ys[0] - size[1]
  }
  assert.equal(between(2), 20)
  assert.equal(between(21), 20)
  assert.equal(between(22), 10)
  assert.equal(between(maxCopies(size, 12, BED)), 5)
  assert.equal(arrange(size, maxCopies(size, 12, BED) + 1, true, BED), null)
})

test('cada impressora tem a própria mesa', () => {
  const mini = bedOf('A1 mini')
  assert.equal(fits([200, 20, 5], BED), true)
  assert.equal(fits([200, 20, 5], mini), false)
  assert.equal(fits([20, 20, 200], mini), false)
  assert(maxCopies([40, 20, 3], 12, mini) < maxCopies([40, 20, 3], 12, BED))
  const [cube] = place(
    { positions: Float32Array.of(0, 0, 0), min: [0, 0, 0], size: [10, 10, 10] },
    [[0, 0]],
    mini,
  )
  assert.deepEqual([...cube], [85, 85, 0])
})

test('nenhuma cópia fica na zona em que a impressora não imprime', () => {
  for (const model of ['P1S', 'Centauri Carbon']) {
    const bed = bedOf(model)
    assert.equal(bed.blocked.length, 1)
    for (const size of sizes) {
      const most = maxCopies(size, 12, bed)
      assert.equal(fits(size, bed), most > 0, `${model} ${size}`)
      for (const copies of new Set([1, 2, Math.ceil(most / 2), most])) {
        if (copies > most || !copies) continue
        const centers = arrange(size, copies, false, bed)
        assert.equal(centers?.length, copies, `${model} ${size} × ${copies}`)
        for (const [cx, cy] of centers ?? []) {
          const [x, y] = [cx + bed.x / 2, cy + bed.y / 2]
          const box = [x - size[0] / 2, y - size[1] / 2, x + size[0] / 2, y + size[1] / 2]
          assert(Math.min(...box) >= -1e-9 && box[2] <= bed.x + 1e-9 && box[3] <= bed.y + 1e-9)
          for (const [x0, y0, x1, y1] of bed.blocked)
            assert(box[0] >= x1 || box[2] <= x0 || box[1] >= y1 || box[3] <= y0, `${model} ${size}`)
        }
      }
    }
  }
  // A peça da mesa inteira não cabe na P1S, e uma que ocupa quase tudo é empurrada para o lado livre.
  const bed = bedOf('P1S')
  assert.equal(fits([256, 256, 1], bed), false)
  assert.deepEqual(arrange([230, 250, 1], 1, false, bed), [[13, 0]])
})
