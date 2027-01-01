import { ENGINE, EngineError, supported } from './engine.js'
import { Cancelled, createEstimator, TimedOut } from './estimate.js'
import { arrange, BED, fits, maxCopies } from './plate.js'
import { layDown } from './pose.js'
import {
  duration,
  explain,
  grams,
  noBrowser,
  profileName,
  readWarnings,
  summary,
} from './report.js'
import { tiny } from './stl.js'

/**
 * @template {HTMLElement} [T=HTMLElement]
 * @param {string} id @returns {T}
 */
const $ = (id) => /** @type {T} */ (document.getElementById(id))
/** @type {HTMLInputElement} */
const file = $('file')
/** @type {HTMLInputElement} */
const copies = $('copies')
/** @type {HTMLInputElement} */
const support = $('support')
/** @type {HTMLInputElement} */
const flat = $('flat')
/** @type {HTMLInputElement} */
const real = $('real')
/** @type {HTMLButtonElement} */
const run = $('run')
/** @type {HTMLProgressElement} */
const bar = $('bar')
/** @type {HTMLTextAreaElement} */
const text = $('text')

const estimate = createEstimator()
/** @type {import('./stl.js').Model | null} */
let model = null
/** A peça como foi salva e deitada. A segunda só existe quando há uma face melhor e ela cabe. */
/** @type {{ saved: import('./stl.js').Model, laid: import('./stl.js').Model } | null} */
let poses = null
/** @type {Worker | null} */
let reader = null
/** @type {AbortController | null} */
let running = null

const number = (/** @type {number} */ n, digits = 1) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: digits })

/** Mostra a mensagem ou esconde o lugar dela. @param {string} id @param {string} [message] */
function say(id, message) {
  $(id).textContent = message ?? ''
  $(id).hidden = !message
}
/** @param {HTMLElement} list @param {string[]} items */
function fill(list, items) {
  list.replaceChildren(
    ...items.map((item) => {
      const li = document.createElement('li')
      li.textContent = item
      return li
    }),
  )
}

/** Um resultado só fica na tela enquanto corresponde ao que está preenchido. */
function forget() {
  running?.abort(new Cancelled())
  $('result').hidden = true
  say('failed')
  $('copied').textContent = ''
}

function checkCopies() {
  if (!model) return null
  const most = maxCopies(model.size, model.triangles)
  const wanted = Number(copies.value)
  $('copies-hint').textContent = `Cabem até ${number(most)}, com pelo menos 5 mm entre elas.`
  const valid = Number.isInteger(wanted) && wanted >= 1 && wanted <= most
  const centers = valid ? arrange(model.size, wanted, support.checked) : null
  say('copies-error', centers ? undefined : `Use um número inteiro de 1 a ${number(most)}.`)
  copies.setAttribute('aria-invalid', String(!centers))
  return centers
}

/** Libera o botão e diz o que falta. */
function refresh() {
  const centers = checkCopies()
  const unsure = !!model && !$('scale').hidden && !real.checked
  run.disabled = !centers || unsure || !supported()
  $('stage').textContent = !supported()
    ? 'Não é possível calcular neste navegador.'
    : !model
      ? 'Escolha um modelo para começar.'
      : unsure
        ? 'Confirme o tamanho da peça para calcular.'
        : centers
          ? 'Pronto para calcular.'
          : 'Corrija o número de cópias para calcular.'
}

/** Mostra as medidas da peça na posição escolhida. @param {import('./stl.js').Model} chosen */
function pose(chosen) {
  model = chosen
  for (const [i, axis] of ['x', 'y', 'z'].entries())
    $(`size-${axis}`).textContent = `${number(chosen.size[i], 2)} mm`
}

/** @param {import('./stl.js').Model} saved @param {import('./pose.js').Flat | null} found @param {string} name */
function accept(saved, found, name) {
  if (!fits(saved.size)) {
    const fix =
      Math.max(...saved.size) > 1000
        ? 'O tamanho parece errado: confira se o modelo foi exportado em milímetros.'
        : 'Gire ou divida o modelo e exporte de novo.'
    say(
      'refused',
      `A peça mede ${saved.size.map((n) => number(n)).join(' × ')} mm e não cabe na mesa de ${BED.x} × ${BED.y} × ${BED.z} mm. ${fix}`,
    )
    return
  }
  const laid = found && layDown(saved, found.down)
  poses = laid && fits(laid.size) ? { saved, laid } : null
  // Sem apoio, o motor recusaria a posição salva: a página já começa com a peça deitada.
  flat.checked = !!poses && !!found?.loose
  pose(poses && flat.checked ? poses.laid : saved)
  $('pose').hidden = !poses
  $('flat-hint').textContent = found?.loose
    ? 'A peça foi salva quase sem encostar na mesa. Desmarque para calcular como ela foi salva, com suporte.'
    : 'A peça foi salva sobre um lado menor. Confira em que posição você vai imprimir: ela muda o tempo e o peso.'
  $('name').textContent = name
  $('triangles').textContent = number(saved.triangles)
  const notes = poses
    ? []
    : ['A peça é calculada na posição em que foi salva, com a base encostada na mesa.']
  if (!saved.closed)
    notes.push(
      'A malha tem furos ou faces invertidas. O motor tenta corrigir, mas o tempo e o peso podem sair errados.',
    )
  fill($('model-notes'), notes)
  real.checked = false
  $('scale').hidden = !tiny(saved.size)
  $('real-hint').textContent =
    `O maior lado tem ${number(Math.max(...saved.size), 2)} mm. O STL não diz a unidade, e um modelo em polegadas ou centímetros aparece pequeno assim. Nesse caso, exporte de novo em milímetros.`
  $('model').hidden = false
}

/** @param {File} chosen */
function open(chosen) {
  reader?.terminate()
  forget()
  model = null
  poses = null
  $('model').hidden = true
  say('refused')
  $('copies-hint').textContent = ''
  say('copies-error')
  $('reading').textContent = 'Lendo o arquivo…'
  refresh()
  const worker = new Worker(new URL('./stl-worker.js', import.meta.url), { type: 'module' })
  reader = worker
  const done = (
    /** @type {{ model?: import('./stl.js').Model, flat?: import('./pose.js').Flat | null, refused?: string }} */ read,
  ) => {
    worker.terminate()
    if (reader !== worker) return
    reader = null
    $('reading').textContent = ''
    // O leitor é baixado a cada arquivo, e com a página aberta ele pode ser de outra versão.
    if (read.model && !read.model.code)
      say(
        'refused',
        'A página mudou de versão enquanto estava aberta. Recarregue e escolha o arquivo de novo.',
      )
    else if (read.model) accept(read.model, read.flat ?? null, chosen.name)
    else say('refused', read.refused)
    refresh()
  }
  worker.onmessage = ({ data }) => done(data)
  worker.onerror = () =>
    done({ refused: 'Não foi possível ler o arquivo. Recarregue a página e tente de novo.' })
  worker.postMessage(chosen)
}

/** Repetida em cada etapa do início, para o aviso não sumir quando o download recomeça. */
let retry = ''

/** @param {import('./estimate.js').Stage} stage */
function show(stage) {
  let label = ''
  /** @type {number | null} */
  let percent = null
  if (stage.kind === 'start') {
    const slow = stage.variant === 'st' ? ', no modo mais lento' : ''
    retry = stage.attempt > 1 ? `O motor demorou a abrir. Tentativa ${stage.attempt}${slow}…` : ''
    label = retry || 'Abrindo o motor…'
  } else if (stage.kind === 'download') {
    label = retry || 'Baixando e abrindo o motor. Só demora na primeira vez.'
    percent = stage.share === null ? null : stage.share * 100
  } else {
    $('download').hidden = true
    label = stage.percent < 80 ? 'Fatiando a peça…' : 'Somando tempo e filamento…'
    percent = stage.percent
  }
  // O leitor de tela só ouve quando a etapa muda, e não a cada ponto da barra.
  if ($('stage').textContent !== label) $('stage').textContent = label
  if (percent === null) bar.removeAttribute('value')
  else bar.value = percent
}

/** @param {import('./estimate.js').Estimate} estimate */
function present(estimate) {
  $('time').textContent = duration(estimate.seconds)
  $('weight').textContent = grams(estimate.grams)
  $('plate').textContent =
    `${estimate.copies === 1 ? 'Uma peça' : `${number(estimate.copies)} peças`} na mesa${estimate.support ? ', com suporte incluído no peso' : ''}${flat.checked ? ', na maior face plana' : ''}. O tempo inclui cerca de 6 minutos de preparação da impressora.`
  const warnings = readWarnings(estimate.warnings).map((w) => w.text)
  fill($('warnings'), warnings.length ? warnings : ['Nenhum aviso.'])
  text.value = summary(estimate)
  const { variant, attempt, ms, startMs, heap, repeated } = estimate.run
  const facts = {
    Perfil: profileName(estimate.support),
    Motor: `${ENGINE.name} ${ENGINE.version}`,
    Modo: variant === 'mt' ? 'várias linhas' : 'uma linha',
    'Início do motor':
      startMs < 1 ? 'já estava aberto' : `${number(startMs / 1000)} s, tentativa ${attempt}`,
    Cálculo: `${number(ms / 1000)} s${repeated ? ', feito antes nesta visita' : ''}`,
    'Memória do motor': heap ? `${number(heap / 2 ** 20, 0)} MiB` : 'não informada',
  }
  $('details').replaceChildren(
    ...Object.entries(facts).map(([name, value]) => {
      const row = document.createElement('div')
      const dt = document.createElement('dt')
      const dd = document.createElement('dd')
      dt.textContent = name
      dd.textContent = value
      row.append(dt, dd)
      return row
    }),
  )
  $('result').hidden = false
  $('result-title').focus()
}

async function calculate() {
  const centers = checkCopies()
  if (running || !model || !centers) return
  forget()
  const control = new AbortController()
  running = control
  run.disabled = true
  $('cancel').hidden = false
  $('progress').hidden = false
  // O botão some e o foco iria para o começo da página.
  $('cancel').focus()
  let message = 'Pronto.'
  try {
    const job = { model, flat: flat.checked, centers, support: support.checked }
    const done = await estimate(job, {
      signal: control.signal,
      onStage: (stage) => {
        if (running === control) show(stage)
      },
    })
    // Uma mudança durante o cálculo cancela, e o resultado atrasado não vale mais.
    control.signal.throwIfAborted()
    present(done)
  } catch (error) {
    if (error instanceof Cancelled) message = 'Cálculo cancelado.'
    else {
      message = 'O cálculo parou.'
      say('failed', explain(error))
      if (!(error instanceof EngineError || error instanceof TimedOut)) console.error(error)
    }
  } finally {
    running = null
    const focused = document.activeElement === $('cancel')
    $('cancel').hidden = true
    $('progress').hidden = true
    refresh()
    if (model) $('stage').textContent = message
    if (focused) run.focus()
  }
}

file.addEventListener('change', () => {
  const [chosen] = file.files ?? []
  // Limpar permite escolher o mesmo arquivo de novo, depois de corrigido.
  file.value = ''
  if (chosen) open(chosen)
})
flat.addEventListener('input', () => {
  if (!poses) return
  forget()
  pose(flat.checked ? poses.laid : poses.saved)
  refresh()
})
for (const field of [copies, support, real])
  field.addEventListener('input', () => {
    forget()
    refresh()
  })
$('form').addEventListener('submit', (event) => {
  event.preventDefault()
  calculate()
})
$('cancel').addEventListener('click', () => running?.abort(new Cancelled()))
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(text.value)
    $('copied').textContent = 'Texto copiado.'
  } catch {
    text.select()
    $('copied').textContent =
      'O navegador não deixou copiar. O texto está selecionado: copie por ele.'
  }
})
// Soltar em qualquer lugar vale. Sem isso, o navegador abriria o arquivo no lugar da página.
addEventListener('dragover', (event) => {
  event.preventDefault()
  $('drop').classList.add('over')
})
addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) $('drop').classList.remove('over')
})
addEventListener('drop', (event) => {
  event.preventDefault()
  $('drop').classList.remove('over')
  const [chosen] = event.dataTransfer?.files ?? []
  if (chosen) open(chosen)
})
if (!supported()) {
  say('unsupported', noBrowser)
  $('download').hidden = true
}
refresh()
