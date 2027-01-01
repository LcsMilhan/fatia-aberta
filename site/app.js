import { situation, UNPROVEN } from './custom.js'
import { ENGINE, EngineError, supported } from './engine.js'
import { Cancelled, createEstimator, TimedOut } from './estimate.js'
import { createOwn, nameOf } from './own.js'
import { arrange, fits, maxCopies } from './plate.js'
import { facing, SAVED, sameTurn, transform, turned } from './pose.js'
import { alike, decimal, PRINTERS, presetsOf, printerOf } from './profile.js'
import {
  duration,
  explain,
  gapText,
  grams,
  noBrowser,
  prepText,
  profileName,
  readWarnings,
  summary,
} from './report.js'
import { tiny } from './stl.js'
import { draw } from './view.js'

/**
 * @template {HTMLElement} [T=HTMLElement]
 * @param {string} id @returns {T}
 */
const $ = (id) => /** @type {T} */ (document.getElementById(id))
/** @type {HTMLSelectElement} */
const printers = $('printer')
/** @type {HTMLInputElement} */
const mine = $('mine')
/** @type {HTMLInputElement} */
const verified = $('verified')
/** @type {HTMLSelectElement} */
const base = $('base')
/** @type {HTMLButtonElement} */
const saveCopy = $('own-save')
/** @type {HTMLInputElement} */
const file = $('file')
/** @type {HTMLInputElement} */
const copies = $('copies')
/** @type {HTMLInputElement} */
const support = $('support')
/** @type {HTMLCanvasElement} */
const view = $('view')
/** @type {HTMLSelectElement} */
const camera = $('camera')
/** @type {HTMLSelectElement} */
const face = $('face')
/** @type {HTMLSelectElement} */
const step = $('step')
/** @type {HTMLInputElement} */
const percent = $('percent')
/** @type {HTMLButtonElement} */
const undo = $('undo')
/** @type {HTMLInputElement} */
const real = $('real')
/** @type {HTMLButtonElement} */
const run = $('run')
/** @type {HTMLProgressElement} */
const bar = $('bar')
/** @type {HTMLTextAreaElement} */
const text = $('text')

const estimate = createEstimator()
/** A impressora escolhida. Nenhuma vale por outra, e sem escolha não há cálculo. */
/** @type {import('./profile.js').Printer | null} */
let printer = null
/** O que o motor recebe dela: os arquivos da lista ou o perfil do vendedor. */
let presets = async () => /** @type {any[]} */ ([])
/** Opção de quem não achou a impressora. */
const UNLISTED = 'nova'
/** O arquivo escolhido: a malha dele e os lados em que ela para na mesa. */
/** @type {{ saved: import('./stl.js').Model } & import('./pose.js').Faces | null} */
let chosen = null
/** @typedef {{ turn: import('./pose.js').Turn, scale: number }} State */
/** @type {State} */
let state = { turn: SAVED, scale: 1 }
/** O que **Desfazer** devolve, do mais antigo ao mais novo. */
/** @type {State[]} */
let past = []
/** A peça na posição e no tamanho atuais. */
/** @type {import('./stl.js').Model | null} */
let model = null
/** O tamanho está sendo digitado. */
let typing = false
/** @type {Worker | null} */
let reader = null
/** @type {AbortController | null} */
let running = null

const number = (/** @type {number} */ n, digits = 1) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: digits })

/** A impressora confirmada fica neste aparelho. Sem armazenamento, a escolha vale só nesta visita. */
const MEMORY = 'fatia-aberta.impressora'
const remembered = () => {
  try {
    return localStorage.getItem(MEMORY) ?? ''
  } catch {
    return ''
  }
}
/** @param {string} id */
function remember(id) {
  try {
    localStorage.setItem(MEMORY, id)
  } catch {
    // Nada a fazer: a pessoa escolhe de novo na próxima visita.
  }
}

/** Mostra a mensagem ou esconde o lugar dela. @param {string} id @param {string} [message] */
function say(id, message) {
  $(id).textContent = message ?? ''
  $(id).hidden = !message
}
/** @param {HTMLElement} list @param {Record<string, string>} facts */
function table(list, facts) {
  list.replaceChildren(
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
  verified.checked = false
  say('failed')
  $('copied').textContent = ''
}

/** Os perfis que o vendedor montou. Uma mudança neles refaz a lista e o que está na tela. */
const own = createOwn({
  ...{ root: $('own'), estimate, stop: forget },
  changed: () => {
    fillPrinters(printers.value)
    usePrinter(printers.value)
  },
})
/** A impressora pode calcular: a da lista foi confirmada, ou o motor aceitou o perfil próprio. */
const usable = () => (printer?.custom ? own.use(printer.id)?.ready === true : mine.checked)

/** O tamanho digitado, ou null se não serve. */
function readScale() {
  const typed = Number(percent.value)
  const valid = percent.value.trim() !== '' && typed >= 0.1 && typed <= 100_000
  say(
    'percent-error',
    valid ? undefined : 'Use um número maior que zero. 100 é o tamanho do arquivo.',
  )
  percent.setAttribute('aria-invalid', String(!valid))
  return valid ? typed / 100 : null
}

/** A peça cabe na mesa da impressora escolhida. */
const placed = () => !!model && !!printer && fits(model.size, printer.bed)

function checkCopies() {
  if (!model || !printer || !placed()) {
    $('copies-hint').textContent = ''
    say('copies-error')
    return null
  }
  const most = maxCopies(model.size, model.triangles, printer.bed)
  const wanted = Number(copies.value)
  $('copies-hint').textContent = `Cabem até ${number(most)}, com pelo menos 5 mm entre elas.`
  const valid = Number.isInteger(wanted) && wanted >= 1 && wanted <= most
  const centers = valid ? arrange(model.size, wanted, support.checked, printer.bed) : null
  say('copies-error', centers ? undefined : `Use um número inteiro de 1 a ${number(most)}.`)
  copies.setAttribute('aria-invalid', String(!centers))
  return centers
}

/** Diz por que a peça não cabe na mesa. */
function checkSize() {
  if (!model || !printer || placed()) return say('unfit')
  const { x, y, z, blocked } = printer.bed
  say(
    'unfit',
    `A peça mede ${model.size.map((n) => number(n)).join(' × ')} mm e não cabe na mesa de ${x} × ${y} × ${z} mm${blocked.length ? ', que tem um canto em que a impressora não imprime' : ''}. ${
      Math.max(...model.size) > 1000
        ? 'O tamanho parece errado: confira se o modelo foi exportado em milímetros.'
        : 'Gire a peça ou diminua o tamanho.'
    }`,
  )
}

/** Monta a lista: as impressoras por fabricante, os perfis próprios e a saída de quem não achou a sua. @param {string} chosen */
function fillPrinters(chosen) {
  const group = (/** @type {string} */ label, /** @type {HTMLOptionElement[]} */ options) => {
    const element = document.createElement('optgroup')
    element.label = label
    element.append(...options)
    return element
  }
  const listed = [...new Set(PRINTERS.map((p) => p.maker))].map((maker) =>
    group(
      maker,
      PRINTERS.filter((p) => p.maker === maker).map(
        (p) => new Option(`${maker} ${p.model}, bico de ${decimal(p.nozzle)} mm`, p.id),
      ),
    ),
  )
  const profiles = own
    .all()
    .map(
      (p) =>
        new Option(
          `${nameOf(p)}, ${situation(p) === 'aceito' ? 'não validado' : 'rascunho'}`,
          p.id,
        ),
    )
  printers.replaceChildren(
    new Option('Escolha na lista', ''),
    ...(profiles.length ? [group('Meus perfis', profiles)] : []),
    ...listed,
    new Option('Minha impressora não aparece', UNLISTED),
  )
  printers.value = chosen
  // Um perfil apagado não está mais na lista, e nenhum outro entra no lugar dele.
  if (printers.selectedIndex < 0) printers.value = ''
  /** @type {HTMLButtonElement} */
  saveCopy.disabled = !profiles.length
}

/** Troca a impressora. O resultado da outra deixa de valer, e a nova precisa ser confirmada. @param {string} id */
function usePrinter(id) {
  forget()
  const profile = own.find(id)
  const mineNow = own.use(id)
  printer = mineNow ? mineNow.printer : printerOf(id)
  presets = mineNow ? mineNow.presets : () => presetsOf(id)
  mine.checked = false
  $('unlisted').hidden = id !== UNLISTED
  // Quem usa uma impressora da lista não precisa passar por isto.
  $('own-copy').hidden = id !== UNLISTED && !own.all().length
  $('profile').hidden = !printer && !profile
  $('confirm').hidden = $('own-actions').hidden = false
  $(profile ? 'confirm' : 'own-actions').hidden = true
  say('unproven', profile ? UNPROVEN : undefined)
  $('no-bed').textContent = profile
    ? 'Preencha o tamanho da mesa para ver a peça nela.'
    : 'Escolha a impressora para ver a peça na mesa dela.'
  table(
    $('profile-facts'),
    printer
      ? {
          Impressora: `${printer.maker} ${printer.model}`.trim() || 'Sem nome',
          Bico: printer.nozzle ? `${decimal(printer.nozzle)} mm` : 'Falta preencher',
          'Mesa útil': `${printer.bed.x} × ${printer.bed.y} × ${printer.bed.z} mm`,
          Material: printer.material || 'Falta preencher',
          Camada: printer.layer ? `${decimal(printer.layer, 2)} mm` : 'Falta preencher',
        }
      : {},
  )
  if (profile) $('profile-hint').textContent = mineNow?.status ?? ''
  else if (printer) {
    const { maker, model, nozzle, filament, walls, infill, gap } = printer
    const others = alike(printer)
    $('profile-hint').textContent =
      `Com os valores de fábrica do OrcaSlicer: ${walls} paredes, preenchimento de ${infill}% e ${filament}.${gap ? ` Nas peças de teste sem suporte, o tempo saiu ${gapText(gap.plain)}.` : ''}${others.length ? ` Este perfil não serve para: ${others.join(', ')}.` : ''}`
    $('mine-label').textContent = `É a minha: ${maker} ${model}, com bico de ${decimal(nozzle)} mm`
  }
  if (printer)
    $('support-hint').textContent =
      `${printer.tree ? 'Em árvore' : 'Em grade'}, nas partes sem apoio.${printer.gap ? ` Nas peças de teste com suporte, o tempo saiu ${gapText(printer.gap.support)}.` : ''}`
  refresh()
}

/** Libera o botão, diz o que falta e redesenha a mesa. */
function refresh() {
  checkSize()
  const centers = checkCopies()
  const sized = !model || readScale() !== null
  const unsure = !!model && !$('scale').hidden && !real.checked
  const ready = !!centers && sized && !unsure && usable()
  const profile = own.find(printers.value)
  run.disabled = !ready || !supported()
  $('stage').textContent = !supported()
    ? 'Não é possível calcular neste navegador.'
    : printers.value === UNLISTED
      ? 'Crie o perfil da sua impressora, ou use o fatiador do computador.'
      : !printer && !profile
        ? 'Escolha a impressora para começar.'
        : !usable()
          ? profile
            ? 'Termine o perfil da sua impressora para calcular.'
            : 'Confirme a impressora para calcular.'
          : !model
            ? 'Escolha um modelo para calcular.'
            : !sized
              ? 'Corrija o tamanho da peça para calcular.'
              : !placed()
                ? 'Gire a peça ou mude o tamanho para calcular.'
                : unsure
                  ? 'Confirme o tamanho da peça para calcular.'
                  : centers
                    ? 'Pronto para calcular.'
                    : 'Corrija o número de cópias para calcular.'
  paint(centers ?? [[0, 0]])
}

/** @param {[number, number][]} centers */
function paint(centers) {
  for (const id of ['view', 'camera-row']) $(id).hidden = !printer
  $('no-bed').hidden = !!printer
  if (!model || !printer) return
  const { bed } = printer
  const many = centers.length > 1 ? `${number(centers.length)} peças` : 'Uma peça'
  const size = model.size.map((n) => number(n)).join(' × ')
  view.setAttribute(
    'aria-label',
    `${many} de ${size} mm na mesa de ${bed.x} × ${bed.y} mm.${bed.blocked.length ? ' A área marcada é onde a impressora não imprime.' : ''}`,
  )
  draw(view, {
    ...{ solid: model, centers, bed },
    camera: /** @type {import('./view.js').Camera} */ (camera.value),
  })
}

/** O nome da posição: a do arquivo, a da maior face ou outra. @returns {import('./estimate.js').Pose['name']} */
function position() {
  if (sameTurn(state.turn, SAVED)) return 'salva'
  return chosen?.better && sameTurn(state.turn, facing(chosen.faces[0].down))
    ? 'maior-face'
    : 'ajustada'
}

/** Põe a peça numa posição e num tamanho. O resultado anterior deixa de valer. @param {State} next */
function pose(next) {
  if (!chosen) return
  forget()
  state = next
  const { saved, faces } = chosen
  const before = model?.size
  model = transform(saved, state.turn, state.scale)
  for (const [i, axis] of ['x', 'y', 'z'].entries())
    $(`size-${axis}`).textContent = `${number(model.size[i], 2)} mm`
  undo.disabled = past.length === 0
  const side = sameTurn(state.turn, SAVED)
    ? 'salva'
    : String(faces.findIndex(({ down }) => sameTurn(state.turn, facing(down))))
  // Uma posição girada à mão só aparece na lista enquanto é a atual.
  face.querySelector('[value="-1"]')?.remove()
  if (side === '-1') face.add(new Option('Girada por você', '-1'))
  face.value = side
  const longest = Math.max(...model.size)
  if (before?.some((n, i) => n !== model?.size[i])) real.checked = false
  $('scale').hidden = !tiny(model.size)
  $('real-hint').textContent =
    `O maior lado tem ${number(longest, 2)} mm. O STL não diz a unidade, e um modelo em polegadas ou centímetros aparece pequeno assim. Se for o caso, mude o tamanho para 2540% (polegadas) ou 1000% (centímetros).`
  refresh()
}

/** Uma mudança que **Desfazer** devolve. @param {State} next */
function change(next) {
  past.push(state)
  pose(next)
}

/** @param {import('./stl.js').Model} saved @param {import('./pose.js').Faces} found @param {string} name */
function accept(saved, found, name) {
  chosen = { saved, ...found }
  past = []
  typing = false
  percent.value = '100'
  real.checked = false
  const area = (/** @type {number} */ n) =>
    n < 100 ? `${number(n, 0)} mm²` : `${number(n / 100)} cm²`
  face.replaceChildren(
    new Option('Como foi salva', 'salva'),
    ...found.faces.map(
      (f, i) =>
        new Option(
          `${found.better && !i ? 'Maior face plana' : 'Outra face'}, ${area(f.area)}`,
          `${i}`,
        ),
    ),
  )
  $('flat-hint').textContent = found.loose
    ? 'A peça foi salva quase sem encostar na mesa, e a página a deitou na maior face plana. Para calcular como ela foi salva, mude o lado apoiado e use suporte.'
    : found.better
      ? 'A peça foi salva sobre um lado menor. Confira em que posição você vai imprimir: ela muda o tempo e o peso.'
      : 'A posição muda o tempo e o peso. Deixe como você vai imprimir.'
  $('name').textContent = name
  $('triangles').textContent = number(saved.triangles)
  fill(
    $('model-notes'),
    saved.closed
      ? []
      : [
          'A malha tem furos ou faces invertidas. O motor tenta corrigir, mas o tempo e o peso podem sair errados.',
        ],
  )
  $('model').hidden = false
  // Sem apoio, o motor recusaria a posição salva: a página já começa com a peça deitada.
  pose({ turn: found.loose ? facing(found.faces[0].down) : SAVED, scale: 1 })
}

/** @param {File} picked */
function open(picked) {
  reader?.terminate()
  forget()
  model = null
  chosen = null
  $('model').hidden = true
  say('refused')
  $('copies-hint').textContent = ''
  say('copies-error')
  $('reading').textContent = 'Lendo o arquivo…'
  refresh()
  const worker = new Worker(new URL('./stl-worker.js', import.meta.url), { type: 'module' })
  reader = worker
  const done = (
    /** @type {{ model?: import('./stl.js').Model, faces?: import('./pose.js').Faces, refused?: string }} */ read,
  ) => {
    worker.terminate()
    if (reader !== worker) return
    reader = null
    $('reading').textContent = ''
    // O leitor é baixado a cada arquivo, e com a página aberta ele pode ser de outra versão.
    if (read.model && !(read.model.code && read.faces))
      say(
        'refused',
        'A página mudou de versão enquanto estava aberta. Recarregue e escolha o arquivo de novo.',
      )
    else if (read.model && read.faces) accept(read.model, read.faces, picked.name)
    else say('refused', read.refused)
    refresh()
  }
  worker.onmessage = ({ data }) => done(data)
  worker.onerror = () =>
    done({ refused: 'Não foi possível ler o arquivo. Recarregue a página e tente de novo.' })
  worker.postMessage(picked)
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

const where = {
  salva: '',
  'maior-face': ', na maior face plana',
  ajustada: ', na posição escolhida',
}

/** @param {import('./estimate.js').Estimate} estimate */
function present(estimate) {
  $('time').textContent = duration(estimate.seconds)
  $('weight').textContent = grams(estimate.grams)
  $('plate').textContent =
    `${estimate.copies === 1 ? 'Uma peça' : `${number(estimate.copies)} peças`} na mesa${estimate.support ? ', com suporte incluído no peso' : ''}${where[estimate.piece.pose.name]}${estimate.piece.pose.scale === 1 ? '' : `, com ${number(estimate.piece.pose.scale * 100, 4)}% do tamanho do arquivo`}. ${prepText(estimate.printer.prep)}`
  const warnings = readWarnings(estimate.warnings).map((w) => w.text)
  fill($('warnings'), warnings.length ? warnings : ['Nenhum aviso.'])
  text.value = summary(estimate)
  const { variant, attempt, ms, startMs, heap, repeated } = estimate.run
  const facts = {
    Perfil: profileName(estimate),
    Motor: `${ENGINE.name} ${ENGINE.version}`,
    Modo: variant === 'mt' ? 'várias linhas' : 'uma linha',
    'Início do motor':
      startMs < 1 ? 'já estava aberto' : `${number(startMs / 1000)} s, tentativa ${attempt}`,
    Cálculo: `${number(ms / 1000)} s${repeated ? ', feito antes nesta visita' : ''}`,
    'Memória do motor': heap ? `${number(heap / 2 ** 20, 0)} MiB` : 'não informada',
  }
  table($('details'), facts)
  const { printer: used } = estimate
  $('verify').hidden = !used.custom
  $('take').hidden = !!used.custom
  $('verify-unproven').textContent = UNPROVEN
  $('verified-hint').textContent =
    `Confira antes de usar: ${used.maker} ${used.model}, bico de ${decimal(used.nozzle)} mm, ${used.material}, peça de ${estimate.piece.size.map((n) => number(n)).join(' × ')} mm, ${duration(estimate.seconds)} e ${grams(estimate.grams)}. Qualquer mudança pede outra conferência.`
  $('result').hidden = false
  $('result-title').focus()
}

async function calculate() {
  const centers = checkCopies()
  if (running || !model || !printer || !centers) return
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
    const job = {
      ...{ printer, presets, model, centers, support: support.checked },
      pose: { ...state, name: position() },
    }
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

printers.addEventListener('change', () => {
  own.show('')
  usePrinter(printers.value)
  // O perfil próprio já foi conferido, e a impressora da lista ainda vai ser.
  if (own.find(printers.value)) remember(printers.value)
})
mine.addEventListener('change', () => {
  if (printer) remember(mine.checked ? printer.id : '')
  forget()
  refresh()
})
verified.addEventListener('change', () => {
  $('take').hidden = !verified.checked
})
$('create').addEventListener('click', async () => {
  say('create-failed')
  try {
    const id = await own.create(base.value)
    printers.value = id
    remember(id)
    usePrinter(id)
    own.show(id)
    $('own-title').focus()
  } catch {
    say(
      'create-failed',
      'Não foi possível baixar os valores dessa impressora. Confira a internet e tente de novo.',
    )
  }
})
$('own-edit').addEventListener('click', () => {
  own.show(printers.value)
  $('own-title').focus()
})
/** O segundo toque apaga. Sair do botão desiste. */
let sure = false
const remove = $('own-remove')
const calm = () => {
  sure = false
  remove.textContent = 'Apagar perfil'
}
remove.addEventListener('blur', calm)
remove.addEventListener('click', () => {
  if (!sure) {
    sure = true
    remove.textContent = 'Apagar mesmo? Não dá para desfazer'
    return
  }
  calm()
  remember('')
  own.remove(printers.value)
  printers.focus()
})
saveCopy.addEventListener('click', () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([own.text()], { type: 'application/json' }))
  link.download = 'perfis-fatia-aberta.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  $('own-copied').textContent =
    'Cópia salva. No outro aparelho, escolha “Minha impressora não aparece” e abra o arquivo.'
})
/** @type {HTMLInputElement} */
const copyFile = $('own-open')
copyFile.addEventListener('change', async () => {
  const [picked] = copyFile.files ?? []
  copyFile.value = ''
  if (!picked) return
  // Um arquivo de perfis tem poucos KB. Um maior não é ele.
  const added = picked.size < 1_000_000 ? own.add(await picked.text()) : null
  $('own-copied').textContent =
    added === null
      ? 'Este arquivo não é uma cópia de perfis da Fatia Aberta.'
      : added === 0
        ? 'Os perfis deste arquivo já estão aqui.'
        : `${added === 1 ? 'Um perfil entrou' : `${added} perfis entraram`} em Meus perfis.`
})
// Enter num campo do perfil não calcula a peça.
$('own').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault()
})
file.addEventListener('change', () => {
  const [chosen] = file.files ?? []
  // Limpar permite escolher o mesmo arquivo de novo, depois de corrigido.
  file.value = ''
  if (chosen) open(chosen)
})
face.addEventListener('change', () => {
  const side = chosen?.faces[Number(face.value)]
  typing = false
  change({ ...state, turn: side ? facing(side.down) : SAVED })
})
for (const button of document.querySelectorAll('[data-turn]'))
  button.addEventListener('click', () => {
    const axis = /** @type {'x' | 'y' | 'z'} */ (/** @type {HTMLElement} */ (button).dataset.turn)
    typing = false
    change({ ...state, turn: turned(state.turn, axis, Number(step.value)) })
  })
percent.addEventListener('input', () => {
  const scale = readScale()
  // O valor de um campo inválido não vale, e o resultado na tela também não.
  if (scale === null) {
    forget()
    refresh()
    return
  }
  // Uma digitação inteira volta de uma vez só.
  if (typing) pose({ ...state, scale })
  else change({ ...state, scale })
  typing = true
})
percent.addEventListener('blur', () => {
  typing = false
})
undo.addEventListener('click', () => {
  const last = past.pop()
  if (!last) return
  typing = false
  percent.value = String(+(last.scale * 100).toFixed(4))
  pose(last)
  // O botão desligado perderia o foco.
  if (undo.disabled) face.focus()
})
// A câmera e as cores só mudam o desenho: o resultado continua valendo.
const redraw = () => paint(checkCopies() ?? [[0, 0]])
camera.addEventListener('change', redraw)
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw)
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
base.append(...PRINTERS.map((p) => new Option(`Copiar a ${p.maker} ${p.model}`, p.id)))
// Uma impressora que saiu da lista precisa ser escolhida de novo.
fillPrinters(remembered())
usePrinter(printers.value)
mine.checked = !!printerOf(printers.value)
refresh()
