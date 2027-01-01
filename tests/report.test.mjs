import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ENGINE, EngineError, StartError } from '../site/engine.js'
import { SAVED, turned } from '../site/pose.js'
import { PRINTERS } from '../site/profile.js'
import { duration, explain, gapText, prepText, readWarnings, summary } from '../site/report.js'
import { headersFor, parseHeaders } from '../tools/headers.mjs'

const text = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const run = { variant: /** @type {const} */ ('mt'), attempt: 1, ms: 1, startMs: 1, heap: null }
/** @type {import('../site/estimate.js').Pose} */
const pose = { name: 'salva', turn: SAVED, scale: 1 }
const piece = { code: '0123456789ab', size: [90, 60.004, 35.5], triangles: 28, pose }

const [printer] = PRINTERS

test('o texto para copiar segue o formato 1', () => {
  const warnings = [
    { kind: 'need_support_on', message: 'x' },
    { kind: 'Algo Novo!', message: 'Something\nnew: here' },
    { kind: 'need_support_on', message: 'y' },
  ]
  assert.equal(
    summary({
      printer,
      seconds: 4900,
      grams: 20.8,
      copies: 2,
      support: true,
      warnings,
      piece,
      run,
    }),
    [
      'fatia-aberta: 1',
      'segundos: 4900',
      'gramas por mesa: 20.80',
      'copias: 2',
      'perfil: bambu-a1-0.4-pla-0.20 r1 + suporte',
      'motor: Muon3D 0.6.0-m1.9',
      'avisos: falta-suporte, algo-novo-',
      'medidas: 90.00 x 60.00 x 35.50',
      'triangulos: 28',
      'posicao: salva',
      'malha: 0123456789ab',
      'impressora: Bambu Lab A1',
      'bico: 0.4',
      'material: PLA',
      'camada: 0.2',
    ].join('\n'),
  )
  const plain = { printer, seconds: 1, grams: 1, copies: 1, support: false, warnings: [], run }
  const posed = (/** @type {Partial<import('../site/estimate.js').Pose>} */ change) =>
    summary({ ...plain, piece: { ...piece, pose: { ...pose, ...change } } })
  // O perfil próprio diz que não foi validado e de onde veio.
  const own = { ...printer, id: 'proprio-0000000a', revision: 3, custom: '{}', origin: 'nenhuma' }
  assert.match(
    summary({ ...plain, piece, printer: own }),
    /perfil: proprio-0000000a r3\n(.*\n)+camada: 0.2\nvalidacao: nao-validado\nbase: nenhuma$/,
  )
  assert.match(
    posed({ name: 'maior-face' }),
    /\navisos: nenhum\n(.*\n)+posicao: maior-face\nmalha: /,
  )
  // O giro e a escala só aparecem quando existem.
  assert.match(
    posed({ name: 'ajustada', turn: turned(turned(SAVED, 'x', 90), 'z', -45), scale: 25.4 }),
    /\nposicao: ajustada\ngiro: 90 x 0 x -45\nescala: 2540\nmalha: /,
  )
  assert.match(posed({ scale: 0.333 }), /\nposicao: salva\nescala: 33.3\nmalha: /)
})

test('um aviso desconhecido aparece com o texto original', () => {
  assert.match(readWarnings([{ kind: 'novo', message: 'Look out' }])[0].text, /inglês: Look out/)
})

test('o aviso sobre filmar a impressão não aparece, porque não muda a estimativa', () => {
  const kind = 'not_support_traditional_timelapse'
  assert.deepEqual(readWarnings([{ kind, message: 'Enabling traditional timelapse' }]), [])
})

test('cada recusa do motor tem uma orientação', () => {
  assert.match(explain(new EngineError('', -50)), /fora da área/)
  assert.match(explain(new EngineError('', -101)), /perto demais/)
  assert.match(explain(new EngineError('', 2)), /memória/)
  const empty =
    "One object has an empty first layer and can't be printed. Please Cut the bottom or enable supports."
  assert.match(explain(new EngineError(empty, -100)), /Quase nada da peça encosta na mesa/)
  assert.doesNotMatch(explain(new EngineError(empty, -100)), /layer|código/)
  assert.match(explain(new EngineError('Outra coisa', -100)), /-100.*Outra coisa/)
  assert.match(explain(new EngineError('odd', -999)), /-999.*odd/)
  assert.match(explain(new EngineError('O motor parou.', 1)), /não informou o tempo e o peso/)
})

test('cada falha ao abrir o motor diz o que fazer', () => {
  /** @param {string} message */
  const failed = (message) => explain(new StartError('', { cause: new EngineError(message, 3) }))
  assert.match(failed('engine-st.wasm could not be downloaded.'), /Confira a internet/)
  assert.match(
    failed('The engine files are incomplete or come from different builds.'),
    /navegador/,
  )
  assert.match(failed('This browser does not have enough memory free for it.'), /Faltou memória/)
  assert.match(explain(new StartError('O motor não respondeu.')), /Confira a internet/)
})

test('a duração é escrita por extenso', () => {
  assert.equal(duration(59.6), '1 min 0 s')
  assert.equal(duration(3605), '1 h 0 min 5 s')
  assert.equal(duration(9489), '2 h 38 min 9 s')
})

test('página, motor, perfil e cabeçalhos citam a mesma versão', () => {
  const { version } = JSON.parse(text('engine/engine.json'))
  assert.equal(version, ENGINE.version)
  for (const { id, revision } of PRINTERS)
    assert.ok(text(`site/perfis/${id}/README.md`).includes(`revisão ${revision}`), id)
  // A licença dá direito à fonte de cada perfil distribuído.
  for (const { id } of PRINTERS)
    assert.ok(text('site/licencas/index.html').includes(`/perfis/${id}/machine.json`), id)
  const versions = (path) => new Set(text(path).match(/\d+\.\d+\.\d+-m[\d.]*\d/g))
  assert.deepEqual([...versions('site/_headers')], [version])
  assert.deepEqual([...versions('site/licencas/index.html')], [version])
})

test('os cabeçalhos liberam as várias linhas e fecham a página em si mesma', () => {
  const rules = parseHeaders(text('site/_headers'))
  const home = headersFor(rules, '/')
  assert.equal(home['Cross-Origin-Opener-Policy'], 'same-origin')
  assert.equal(home['Cross-Origin-Embedder-Policy'], 'require-corp')
  assert.match(home['Content-Security-Policy'], /connect-src 'self';/)
  assert.equal(home['Cache-Control'], undefined)
  assert.match(headersFor(rules, '/motor/1/a.wasm')['Cache-Control'], /immutable/)
})

test('a página diz quanto o tempo de cada impressora se afasta do fatiador do computador', () => {
  assert.equal(gapText([0, 4]), 'até 4% maior que no OrcaSlicer do computador')
  assert.equal(gapText([-5, 2]), 'até 5% menor ou até 2% maior que no OrcaSlicer do computador')
  assert.equal(gapText([-1, 1]), 'quase igual ao do OrcaSlicer do computador')
  const cases = JSON.parse(text('tests/printers.json'))
  assert.deepEqual(
    Object.keys(cases),
    PRINTERS.map((p) => p.id),
  )
  // Uma impressora só entra na lista se o peso acompanha o do OrcaSlicer, e o tempo fica perto.
  for (const { id, gap } of PRINTERS) {
    for (const [name, [, grams, , reference]] of Object.entries(cases[id].cases))
      assert(Math.abs(grams / reference - 1) < 0.02, `${id} ${name}`)
    assert(Math.min(...gap.plain, ...gap.support) >= -12, id)
    assert(Math.max(...gap.plain, ...gap.support) <= 17, id)
  }
})

test('o tempo diz se conta a preparação da impressora', () => {
  assert.match(prepText(375), /inclui cerca de 6 minutos/)
  assert.match(prepText(49), /quase não conta o aquecimento/)
})

test('o ajuste que o motor já corrigiu não aparece em inglês', () => {
  const message = "The jerk setting exceeds the printer's maximum jerk (machine_max_jerk_x)."
  const [read] = readWarnings([{ kind: 'validation', message }])
  assert.equal(read.code, 'ajuste-do-perfil')
  assert.equal(readWarnings([{ kind: 'validation', message: 'Other' }])[0].code, 'validation')
})
