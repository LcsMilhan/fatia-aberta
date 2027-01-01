import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  accept,
  backup,
  blank,
  check,
  configure,
  copyFrom,
  edit,
  FIELDS,
  merge,
  pending,
  refusedField,
  restore,
  review,
  STEPS,
  sample,
  situation,
  toPrinter,
} from '../site/custom.js'
import { ENGINE } from '../site/engine.js'
import { GENERIC, PRINTERS, printerOf } from '../site/profile.js'

/** @param {string} id */
const presets = (id) =>
  ['machine', 'process', id === GENERIC ? 'PLA' : 'filament'].map((type) =>
    JSON.parse(readFileSync(new URL(`../site/perfis/${id}/${type}.json`, import.meta.url), 'utf8')),
  )
/** @param {string} id */
const printer = (id) => {
  const found = printerOf(id)
  assert(found, id)
  return found
}
const a1 = printer('bambu-a1-0.4-pla-0.20')
/** Uma impressora de mesa pequena, montada pelo vendedor. */
const own = {
  ...{ maker: 'Oficina', model: 'Caseira 1', firmware: 'klipper', x: '235', y: '230', z: '240' },
  ...{ nozzle: '0.6', material: 'PETG', density: '1.27', nozzleTemp: '245', bedTemp: '75' },
  ...{ flow: '0.95', maxFlow: '15', layer: '0.3', firstLayer: '0.3', width: '0.65' },
  ...{ walls: '3', top: '4', bottom: '4', infill: '20', support: 'normal(auto)' },
  ...{ outerSpeed: '80', innerSpeed: '120', infillSpeed: '150', topSpeed: '70' },
  ...{ firstSpeed: '40', travelSpeed: '250', acceleration: '3000', outerAcceleration: '1500' },
  ...{ maxSpeed: '300', maxAccelerationX: '5000', maxAccelerationY: '4000' },
}
/** @param {import('../site/custom.js').Custom} profile @param {Record<string, string>} values */
const typed = (profile, values) =>
  Object.entries(values).reduce((p, [id, value]) => edit(p, id, value), profile)
/** @param {import('../site/custom.js').Custom} profile */
const reviewed = (profile) => STEPS.reduce((p, _, i) => review(p, i, true), profile)

test('do zero, todos os campos estão vazios e a lista diz o que falta', () => {
  const profile = blank('proprio-00000001')
  assert.equal(profile.base, null)
  const { missing, errors, ready } = check(profile)
  assert.equal(ready, false)
  assert.equal(missing.length, FIELDS.length)
  assert.deepEqual(errors, {})
  assert.equal(situation(profile), 'incompleto')
  // Um rascunho pela metade guarda o que foi digitado.
  const half = edit(edit(profile, 'maker', 'Oficina'), 'x', '12')
  assert.equal(half.values.x, '12')
  assert.match(check(half).errors.x, /de 50 a 1\.000 mm/)
  assert.equal(check(half).missing.length, FIELDS.length - 2)
  assert.equal(half.version, 1)
})

test('uma cópia traz os valores da base, com a origem, e espera a revisão', () => {
  for (const base of PRINTERS) {
    const copy = copyFrom('proprio-00000002', base, presets(base.id))
    assert.deepEqual(copy.base, { id: base.id, revision: base.revision })
    // O nome é do vendedor: a cópia não se apresenta como a impressora de fábrica.
    assert.deepEqual(check(copy).missing, ['Fabricante', 'Modelo'], base.id)
    assert.deepEqual(check(copy).errors, {}, base.id)
    assert.equal(pending(copy).length, FIELDS.length - 2, base.id)
  }
  const copy = typed(copyFrom('proprio-00000002', a1, presets(a1.id)), { maker: 'Eu', model: 'A' })
  assert.equal(check(copy).ready, false)
  assert.equal(situation(copy), 'incompleto')
  const done = reviewed(copy)
  assert.equal(check(done).ready, true)
  assert.deepEqual(pending(done), [])
  assert.equal(situation(done), 'por-testar')
  // Mudar um valor desfaz a revisão do passo dele, e só dele.
  const changed = edit(done, 'nozzle', '0.6')
  assert.deepEqual(changed.reviewed, [true, false, true])
})

test('uma cópia sem mudanças dá ao motor os mesmos valores da base', () => {
  for (const { id } of PRINTERS) {
    const base = presets(id)
    const copy = copyFrom('proprio-00000003', printer(id), base)
    const made = configure(typed(copy, { maker: 'Eu', model: 'A' }), base)
    for (const [i, config] of made.entries()) assert.deepEqual(config, base[i], `${id} ${i}`)
  }
})

test('cada campo chega ao motor no lugar certo', () => {
  for (const base of [GENERIC, a1.id, 'bambu-lab-p1s-0.4-pla-0.20']) {
    const start = base === GENERIC ? blank('p') : copyFrom('p', printer(base), presets(base))
    const before = presets(base)
    const [machine, process, filament] = configure(typed(start, own), before)
    assert.deepEqual(machine.printable_area, ['0x0', '235x0', '235x230', '0x230'])
    assert.equal(machine.printable_height, '240')
    assert.equal(machine.gcode_flavor, 'klipper')
    assert.deepEqual(new Set(machine.nozzle_diameter), new Set(['0.6']))
    assert.equal(machine.machine_max_acceleration_y[0], '4000')
    // Uma mesa menor que a da base não recebe a rotina de início dela, que andaria fora da mesa.
    assert.equal(machine.machine_start_gcode, 'G28')
    assert.equal(process.layer_height, '0.3')
    assert.equal(process.sparse_infill_density, '20%')
    for (const key of Object.keys(process).filter((k) => k.endsWith('line_width')))
      if (key !== 'bridge_line_width') assert.equal(process[key], '0.65', key)
    assert.equal([process.outer_wall_speed].flat()[0], '80')
    assert.deepEqual(filament.filament_type, ['PETG'])
    assert.deepEqual(new Set(filament.filament_density), new Set(['1.27']))
    assert.deepEqual(new Set(filament.textured_plate_temp), new Set(['75']))
    // Uma lista continua com o tamanho que o perfil da base usa.
    for (const [i, config] of [machine, process, filament].entries())
      for (const [key, value] of Object.entries(config))
        if (Array.isArray(before[i][key]) && key !== 'printable_area' && key !== 'bed_exclude_area')
          assert.equal(value.length, before[i][key].length, key)
  }
})

test('a zona proibida da base continua enquanto cabe na mesa digitada', () => {
  const p1s = printer('bambu-lab-p1s-0.4-pla-0.20')
  const copy = copyFrom('p', p1s, presets(p1s.id))
  assert.deepEqual(toPrinter(copy, p1s).bed.blocked, p1s.bed.blocked)
  const cc = printer('elegoo-centauri-carbon-0.4-pla-0.20')
  const small = edit(copyFrom('p', cc, presets(cc.id)), 'x', '200')
  assert.deepEqual(toPrinter(small, cc).bed.blocked, [])
  assert.deepEqual(configure(small, presets(cc.id))[0].bed_exclude_area, [])
})

test('os limites físicos e as combinações impossíveis são recusados no campo', () => {
  const ok = reviewed(typed(blank('p'), own))
  assert.deepEqual(check(ok).errors, {})
  assert.equal(check(ok).ready, true)
  /** @type {[string, string, string, RegExp][]} */
  const wrong = [
    ['layer', '0.5', 'layer', /até 0,48 mm, que é 80% do bico/],
    ['width', '0.3', 'width', /de 0,45 a 1,2 mm/],
    ['outerSpeed', '400', 'outerSpeed', /maior que a velocidade máxima/],
    ['acceleration', '9000', 'acceleration', /maior que a aceleração máxima/],
    ['walls', '2.5', 'walls', /número inteiro/],
    ['density', '0', 'density', /de 0,8 a 3/],
    ['infill', '140', 'infill', /de 0 a 100/],
    ['firmware', 'repetier', 'firmware', /lista/],
    ['model', 'x'.repeat(41), 'model', /até 40/],
  ]
  for (const [id, value, where, reason] of wrong) {
    const { errors, ready } = check(reviewed(edit(ok, id, value)))
    assert.match(errors[where] ?? '', reason, id)
    assert.equal(ready, false, id)
  }
})

test('o nome da impressora não leva controle nem inversão da leitura', () => {
  const named = (/** @type {string} */ model) => check(typed(blank('p'), { ...own, model }))
  for (const model of ['Ender‑3 São José (2ª) + Ø', 'プリンター', ' K1 '])
    assert.equal(named(model).errors.model, undefined, model)
  for (const model of ['K1\u202Er', 'K1\u0007', 'K1\n2'])
    assert.equal(named(model).errors.model, 'Use só letras, números e sinais comuns.')
  const spaced = typed(blank('p'), { ...own, model: ' Sa\u0303o 1 ' })
  assert.equal(toPrinter(spaced, null).model, 'S\u00e3o 1')
})

test('o perfil só calcula depois de aceito pelo motor, na versão em que foi aceito', () => {
  const ready = reviewed(typed(blank('proprio-0000000a'), own))
  const good = accept(ready, { ok: true })
  assert.equal(situation(good), 'aceito')
  assert.equal(good.version, 1)
  // Mudar um perfil aceito cria outra versão, que precisa de revisão e de outro teste.
  const next = edit(good, 'walls', '4')
  assert.equal(next.version, 2)
  assert.equal(situation(next), 'incompleto')
  assert.equal(edit(next, 'walls', '5').version, 2)
  // Reescrever o mesmo valor não muda nada.
  assert.equal(edit(good, 'walls', '3'), good)
  // Outro motor precisa aceitar de novo.
  assert.equal(
    situation({ ...good, tested: { version: 1, engine: '0.0.1', ok: true } }),
    'por-testar',
  )
  const bad = accept(ready, { ok: false, message: 'Layer height cannot exceed nozzle diameter' })
  assert.equal(situation(bad), 'recusado')
  assert.equal(good.tested?.engine, ENGINE.version)
})

test('a recusa do motor aponta o campo', () => {
  assert.equal(refusedField('Layer height cannot exceed nozzle diameter.')?.id, 'layer')
  assert.equal(refusedField('Too small line width')?.id, 'width')
  assert.equal(refusedField('Something else'), null)
})

test('a impressora do perfil leva o nome, a versão e o que o vendedor digitou', () => {
  const made = toPrinter(typed(blank('proprio-0000000a'), own), null)
  assert.equal(made.id, 'proprio-0000000a')
  assert.equal(made.revision, 1)
  assert.equal(made.origin, 'nenhuma')
  assert.notEqual(made.custom, toPrinter(typed(blank('p'), { ...own, walls: '9' }), null).custom)
  assert.equal(made.maker, 'Oficina')
  assert.deepEqual(made.bed, { x: 235, y: 230, z: 240, blocked: [] })
  assert.equal(made.nozzle, 0.6)
  assert.equal(made.material, 'PETG')
  assert.equal(made.tree, false)
  assert.equal(made.prep, 0)
})

test('a cópia dos perfis volta com a versão, a origem e o estado', () => {
  const draft = edit(copyFrom('proprio-0000000b', a1, presets(a1.id)), 'nozzle', '')
  const good = accept(reviewed(typed(blank('proprio-0000000a'), own)), { ok: true })
  const back = restore(backup([draft, good]))
  assert.deepEqual(back, [draft, good])
  assert.equal(situation(good), 'aceito')
  assert.equal(JSON.stringify(back).includes('validado'), false)
})

test('a cópia não traz nada que a página não conheça', () => {
  const good = accept(reviewed(typed(blank('proprio-0000000a'), own)), { ok: true })
  const change = (/** @type {any} */ fields) =>
    restore(JSON.stringify({ 'perfis-fatia-aberta': 1, perfis: [{ ...good, ...fields }] }))
  // Um comando de máquina no arquivo é ignorado: nenhum campo leva G-code ao motor.
  const [read] = change({ gcode: 'M500', values: { ...own, machine_start_gcode: 'M500' } }) ?? []
  assert.equal(JSON.stringify(read).includes('M500'), false)
  assert.equal(change({ id: '../a1' }), null)
  assert.equal(change({ version: 0 }), null)
  assert.equal(change({ base: { id: 'outra', revision: 1 } }), null)
  assert.equal(restore('{'), null)
  assert.equal(restore('{"perfis":[]}'), null)
  // Se a base mudou de revisão, a conferência e o teste valem de novo.
  const older = change({ base: { id: a1.id, revision: 0 } })?.[0]
  assert(older)
  assert.equal(situation(older), 'incompleto')
})

test('abrir a cópia não repete nem apaga perfis', () => {
  const a = typed(blank('proprio-0000000a'), own)
  const b = typed(blank('proprio-0000000b'), { maker: 'Outra' })
  const fresh = () => 'proprio-0000000c'
  assert.deepEqual(merge([a], [a, b], fresh), [a, b])
  const changed = edit(a, 'walls', '5')
  assert.deepEqual(merge([changed], [a], fresh), [changed, { ...a, id: 'proprio-0000000c' }])
})

test('o cubo do teste é fechado e tem 20 mm', () => {
  const { size, closed, triangles } = sample()
  assert.deepEqual({ size, closed, triangles }, { size: [20, 20, 20], closed: true, triangles: 12 })
})
