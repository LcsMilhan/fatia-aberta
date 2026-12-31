import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ENGINE, EngineError, PROFILE } from '../site/engine.js'
import { duration, explain, readWarnings, summary } from '../site/report.js'
import { headersFor, parseHeaders } from '../tools/headers.mjs'

const text = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const run = { variant: /** @type {const} */ ('mt'), attempt: 1, ms: 1, startMs: 1, heap: null }

test('o texto para copiar segue o formato 1', () => {
  const warnings = [
    { kind: 'need_support_on', message: 'x' },
    { kind: 'Algo Novo!', message: 'Something\nnew: here' },
    { kind: 'need_support_on', message: 'y' },
  ]
  assert.equal(
    summary({ seconds: 4900, grams: 20.8, copies: 2, support: true, warnings, run }),
    [
      'fatia-aberta: 1',
      'segundos: 4900',
      'gramas por mesa: 20.80',
      'copias: 2',
      'perfil: bambu-a1-0.4-pla-0.20 r1 + suporte',
      'motor: Muon3D 0.6.0-m1.9',
      'avisos: falta-suporte, algo-novo-',
    ].join('\n'),
  )
  assert.match(
    summary({ seconds: 1, grams: 1, copies: 1, support: false, warnings: [], run }),
    /avisos: nenhum$/,
  )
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
})

test('a duração é escrita por extenso', () => {
  assert.equal(duration(59.6), '1 min 0 s')
  assert.equal(duration(3605), '1 h 0 min 5 s')
  assert.equal(duration(9489), '2 h 38 min 9 s')
})

test('página, motor, perfil e cabeçalhos citam a mesma versão', () => {
  const { version } = JSON.parse(text('engine/engine.json'))
  assert.equal(version, ENGINE.version)
  assert.ok(text(`site/perfis/${PROFILE.id}/README.md`).includes(`revisão ${PROFILE.revision}`))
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
