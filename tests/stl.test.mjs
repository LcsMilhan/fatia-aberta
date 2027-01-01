import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { identify, MAX_TRIANGLES, measure, readStl, tiny } from '../site/stl.js'
import { control, negatives, trials } from './cases.mjs'
import { stl } from './mesh.mjs'

const measured = JSON.parse(readFileSync(new URL('measured.json', import.meta.url), 'utf8'))
/** @param {Uint8Array} bytes */
const read = (bytes) => measure(readStl(Uint8Array.from(bytes).buffer))
/** @param {string} id */
const negative = (id) => {
  const found = negatives.find((n) => n.id === id)
  assert(found)
  return found.file()
}
/** @param {Float32Array} mesh */
const text = (mesh) => {
  const lines = ['solid caso']
  for (let i = 0; i < mesh.length; i += 9) {
    lines.push('facet normal 0 0 0', 'outer loop')
    for (let k = 0; k < 9; k += 3)
      lines.push(`vertex ${[...mesh.subarray(i + k, i + k + 3)].join(' ')}`)
    lines.push('endloop', 'endfacet')
  }
  return new TextEncoder().encode([...lines, 'endsolid caso', ''].join('\n'))
}

for (const trial of [control, ...trials])
  test(`${trial.id} é lido com as medidas e a malha fechada`, () => {
    const model = read(stl(trial.mesh(), trial.name))
    const expected = measured[trial.id]
    assert.equal(model.triangles, expected.faces)
    assert.deepEqual(
      model.size.map((n) => +n.toFixed(3)),
      expected.size,
    )
    assert.equal(model.closed, true)
  })

test('o STL de texto dá a mesma malha do binário', () => {
  const mesh = control.mesh()
  assert.deepEqual(readStl(text(mesh).buffer), mesh)
})

test('o código da malha é o mesmo no texto e no binário, e muda com a peça', async () => {
  const mesh = control.mesh()
  const code = await identify(mesh)
  assert.match(code, /^[0-9a-f]{12}$/)
  assert.equal(await identify(readStl(text(mesh).buffer)), code)
  assert.notEqual(await identify(mesh.map((n) => n * 2)), code)
})

test('uma peça de até 10 mm pede confirmação: pode ter saído em polegadas ou centímetros', () => {
  const inches = read(stl(control.mesh().map((n) => n / 25.4)))
  assert.equal(tiny(inches.size), true)
  assert.equal(tiny([9.9, 2, 2]), true)
  assert.equal(tiny([10, 2, 2]), false)
})

test('um binário que começa com “solid” é lido como binário', () => {
  const bytes = stl(control.mesh())
  bytes.set(new TextEncoder().encode('solid facet'))
  assert.equal(read(bytes).triangles, 12)
})

test('uma malha sem uma face é lida e marcada como aberta', () => {
  assert.equal(read(stl(control.mesh().slice(9))).closed, false)
})

test('uma face invertida também conta como malha com defeito', () => {
  const mesh = control.mesh()
  mesh.set([...mesh.subarray(3, 6), ...mesh.subarray(0, 3)])
  assert.equal(read(stl(mesh)).closed, false)
})

test('N1: arquivo truncado é recusado, binário ou de texto', () => {
  assert.throws(() => read(negative('N1')), /incompleto/)
  const whole = text(control.mesh())
  assert.throws(() => read(whole.slice(0, whole.length * 0.6)), /incompleto/)
})
test('N2: coordenada não finita é recusada, binária ou de texto', () => {
  assert.throws(() => read(negative('N2')), /coordenada inválida/)
  for (const bad of ['nan', 'inf', '1e99', 'abc']) {
    const broken = new TextDecoder()
      .decode(text(control.mesh()))
      .replace(/vertex \S+/, `vertex ${bad}`)
    assert.throws(() => read(new TextEncoder().encode(broken)), /coordenada inválida/)
  }
})
test('N3: malha sem área é recusada', () => {
  assert.throws(() => read(negative('N3')), /não tem volume/)
})
test('N6: triângulos demais são recusados', () => {
  assert.throws(() => read(negative('N6')), /limite é 550\.000/)
  assert(MAX_TRIANGLES < 557_000)
})
test('o que não é STL é recusado com orientação', () => {
  for (const bytes of [
    new Uint8Array(),
    new Uint8Array(200),
    new TextEncoder().encode('solid vazio\nendsolid vazio\n'),
  ])
    assert.throws(() => read(bytes), /Confira se é mesmo um STL/)
  assert.throws(() => read(new TextEncoder().encode('G1 X10 Y10\n'.repeat(50))), /incompleto/)
})
