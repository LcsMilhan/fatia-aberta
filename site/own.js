// A parte da tela que cuida dos perfis próprios: guardar neste aparelho, preencher, testar e levar a outro.
import {
  accept,
  backup,
  baseOf,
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
} from './custom.js'
import { EngineError } from './engine.js'
import { Cancelled } from './estimate.js'
import { SAVED } from './pose.js'
import { GENERIC, presetsOf, printerOf } from './profile.js'
import { explain } from './report.js'

/** @typedef {import('./custom.js').Custom} Custom */

const MEMORY = 'fatia-aberta.perfis'
const fresh = () =>
  `proprio-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => n.toString(16).padStart(2, '0')).join('')}`

/** Os arquivos da base, com os campos do vendedor por cima. @param {Custom} profile */
async function presets(profile) {
  const base = baseOf(profile)
  const files = await presetsOf(base?.id ?? GENERIC, base ? undefined : profile.values.material)
  // Outro material parte do genérico dele: refrigeração e retração da base são do material antigo.
  if (base && base.material !== profile.values.material)
    files[2] = (await presetsOf(GENERIC, profile.values.material))[2]
  return configure(profile, files)
}
/** @param {Custom} profile */
export const nameOf = ({ values }) =>
  [values.maker, values.model]
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(' ') || 'Perfil sem nome'

/** @param {string} tag @param {Record<string, string>} [set] @param {string} [text] */
function make(tag, set = {}, text = '') {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(set)) element.setAttribute(name, value)
  element.textContent = text
  return element
}

/**
 * @param {{ root: HTMLElement, estimate: ReturnType<typeof import('./estimate.js').createEstimator>, changed: () => void, stop: () => void }} options
 * `changed` avisa que um perfil mudou, e `stop` interrompe o cálculo em andamento.
 */
export function createOwn({ root, estimate, changed, stop }) {
  /** @type {Custom[]} */
  let profiles = []
  let stored = true
  const load = () => {
    try {
      profiles = restore(localStorage.getItem(MEMORY) ?? '') ?? []
    } catch {
      stored = false
    }
  }
  /** Lê de novo antes de gravar: outra aba pode ter mudado outro perfil. @param {(all: Custom[]) => Custom[]} change */
  function save(change) {
    if (stored) load()
    profiles = change(profiles)
    try {
      localStorage.setItem(MEMORY, backup(profiles))
      stored = true
    } catch {
      stored = false
    }
  }
  load()

  /** @type {AbortController | null} */
  let testing = null
  let message = ''
  /** O perfil aberto para edição. */
  let open = ''
  const find = (/** @type {string} */ id) => profiles.find((p) => p.id === id) ?? null
  /** @param {Custom} next */
  function put(next) {
    save((all) =>
      all.some((p) => p.id === next.id)
        ? all.map((p) => (p.id === next.id ? next : p))
        : [...all, next],
    )
    changed()
  }

  /** O que falta para o perfil calcular. @param {Custom} profile */
  function state(profile) {
    const { missing, errors } = check(profile)
    const wrong = FIELDS.filter((f) => errors[f.id]).map((f) => f.label)
    const steps = profile.reviewed.flatMap((done, i) => (done ? [] : [i + 1]))
    const list = (/** @type {string[]} */ names) =>
      names.length > 6
        ? `${names.slice(0, 6).join(', ')} e mais ${names.length - 6}`
        : names.join(', ')
    if (missing.length) return `Falta preencher: ${list(missing)}.`
    if (wrong.length) return `Corrija: ${list(wrong)}.`
    if (steps.length)
      return `Falta conferir ${steps.length > 1 ? 'os passos' : 'o passo'} ${steps.join(', ').replace(/, (\d)$/, ' e $1')}.`
    switch (situation(profile)) {
      case 'por-testar':
        return 'Tudo preenchido e conferido. Falta o teste no motor.'
      case 'recusado': {
        const said = profile.tested?.message ?? ''
        const field = refusedField(said)
        return `O motor recusou este perfil${field ? `. Confira o campo ${field.label}` : ''}. Ele respondeu, em inglês: ${said} Enquanto isso, use o tempo e o peso do fatiador do computador.`
      }
      default:
        return 'O motor aceitou este perfil. Ele continua sem validação em oficina.'
    }
  }

  /** Atualiza avisos, marcas e botões sem recriar os campos, para o foco não se perder. */
  function refresh() {
    const profile = find(open)
    if (!profile) return
    const { errors, ready } = check(profile)
    const base = baseOf(profile)
    const waiting = new Set(pending(profile).map((f) => f.id))
    for (const { id } of FIELDS) {
      const input = root.querySelector(`#own-${id}`)
      const error = root.querySelector(`#own-${id}-error`)
      const mark = root.querySelector(`#own-${id}-from`)
      if (!input || !error || !mark) continue
      input.setAttribute('aria-invalid', String(!!errors[id]))
      error.textContent = errors[id] ?? ''
      error.toggleAttribute('hidden', !errors[id])
      mark.toggleAttribute('hidden', !waiting.has(id))
      mark.textContent = `Valor da ${base?.maker} ${base?.model}, por conferir.`
    }
    for (const box of root.querySelectorAll('[data-review]'))
      if (box instanceof HTMLInputElement)
        box.checked = profile.reviewed[Number(box.dataset.review)]
    const test = root.querySelector('#own-test')
    if (test instanceof HTMLButtonElement) {
      test.disabled = !ready || !!testing
      test.hidden = situation(profile) === 'aceito'
    }
    const status = root.querySelector('#own-status')
    const text = testing ? message : message || state(profile)
    if (status && status.textContent !== text) status.textContent = text
    root.querySelector('#own-unstored')?.toggleAttribute('hidden', stored)
  }

  /** @param {(profile: Custom) => Custom} change */
  function update(change) {
    const profile = find(open)
    if (!profile) return
    const next = change(profile)
    if (next === profile) return
    testing?.abort(new Cancelled())
    message = ''
    put(next)
    refresh()
  }

  async function test() {
    const profile = find(open)
    if (!profile || testing || !check(profile).ready) return
    stop()
    const control = new AbortController()
    testing = control
    message = 'Abrindo o motor…'
    refresh()
    /** @type {{ ok: boolean, message?: string } | null} */
    let answer = null
    try {
      const model = sample()
      const printer = toPrinter(profile, baseOf(profile))
      await estimate(
        {
          ...{ printer, model, presets: () => presets(profile), support: false },
          pose: { name: 'salva', turn: SAVED, scale: 1 },
          centers: [[0, 0]],
        },
        {
          signal: control.signal,
          onStage: ({ kind }) => {
            if (kind === 'slice') message = 'Calculando um cubo de 20 mm com este perfil…'
            refresh()
          },
        },
      )
      answer = { ok: true }
      message = ''
    } catch (error) {
      // Só uma recusa do motor diz algo do perfil. Falta de rede ou de memória pede outra tentativa.
      if (error instanceof EngineError && error.code < 0) {
        answer = { ok: false, message: error.message }
        message = ''
      } else message = error instanceof Cancelled ? '' : explain(error)
    } finally {
      if (testing === control) testing = null
    }
    const now = find(profile.id)
    // Uma mudança durante o teste vale por outra versão, e a resposta não é dela.
    if (answer && now && JSON.stringify(now.values) === JSON.stringify(profile.values))
      put(accept(now, answer))
    refresh()
  }

  /** @param {import('./custom.js').Field} field @param {Custom} profile */
  function input(field, profile) {
    const { id, label, unit, options, where, whole } = field
    const box = make('div')
    const common = {
      id: `own-${id}`,
      'aria-describedby': `own-${id}-hint own-${id}-error own-${id}-from`,
    }
    const control = /** @type {HTMLInputElement | HTMLSelectElement} */ (
      options
        ? make('select', common)
        : make('input', {
            ...common,
            ...(field.long
              ? { type: 'text', maxlength: String(field.long), autocomplete: 'off' }
              : { type: 'number', step: whole ? '1' : 'any', inputmode: 'decimal' }),
          })
    )
    if (options && control instanceof HTMLSelectElement) {
      control.add(new Option('Escolha', ''))
      for (const [value, name] of Object.entries(options)) control.add(new Option(name, value))
    }
    control.value = profile.values[id] ?? ''
    control.addEventListener('input', () => update((p) => edit(p, id, control.value)))
    box.append(
      make('label', { for: `own-${id}` }, `${label}${unit ? ` (${unit})` : ''}`),
      control,
      make('p', { id: `own-${id}-hint`, class: 'hint' }, where),
      make('p', { id: `own-${id}-from`, class: 'mark' }),
      make('p', { id: `own-${id}-error`, class: 'alert', role: 'alert' }),
    )
    return box
  }

  /** Mostra os três passos de um perfil, ou fecha. @param {string} id */
  function show(id) {
    const profile = find(id)
    testing?.abort(new Cancelled())
    message = ''
    open = profile ? id : ''
    root.hidden = !profile
    root.replaceChildren()
    if (!profile) return
    const base = baseOf(profile)
    root.append(
      make('h3', { id: 'own-title', tabindex: '-1' }, 'Perfil da sua impressora'),
      make(
        'p',
        { class: 'hint' },
        `${base ? `Cópia da ${base.maker} ${base.model}, revisão ${profile.base?.revision}.` : 'Feito do zero.'} Procure cada valor no seu fatiador. Os caminhos são os do OrcaSlicer e do Bambu Studio. O que não é perguntado, como resfriamento e retração, ${base ? 'continua como na base' : 'usa os valores genéricos do OrcaSlicer'}.`,
      ),
    )
    for (const [step, title] of STEPS.entries()) {
      const set = make('fieldset')
      const fields = make('div', { class: 'fields two' })
      fields.append(...FIELDS.filter((f) => f.step === step).map((f) => input(f, profile)))
      const done = make('div', { class: 'check' })
      const box = make('input', {
        type: 'checkbox',
        id: `own-step-${step}`,
        'data-review': String(step),
      })
      box.addEventListener('change', () =>
        update((p) => review(p, step, /** @type {HTMLInputElement} */ (box).checked)),
      )
      done.append(box, make('label', { for: `own-step-${step}` }, 'Conferi os valores deste passo'))
      set.append(make('legend', {}, `${step + 1}. ${title}`), fields, done)
      root.append(set)
    }
    const actions = make('div', { class: 'actions' })
    const run = make('button', { type: 'button', id: 'own-test' }, 'Testar no motor')
    run.addEventListener('click', test)
    const close = make('button', { type: 'button', class: 'quiet', id: 'own-close' }, 'Fechar')
    close.addEventListener('click', () => {
      show('')
      document.getElementById('own-edit')?.focus()
    })
    actions.append(run, close)
    root.append(
      make('p', { id: 'own-status', role: 'status' }),
      actions,
      make(
        'p',
        { id: 'own-unstored', class: 'alert', role: 'alert' },
        'Este navegador não guardou o perfil. Salve uma cópia dos perfis antes de fechar a página.',
      ),
    )
    refresh()
  }

  return {
    all: () => profiles,
    find,
    show,
    state,
    refresh,
    /** A impressora de um perfil, com o que o motor recebe. @param {string} id */
    use(id) {
      const profile = find(id)
      if (!profile) return null
      const { errors, missing } = check(profile)
      const sized = ['x', 'y', 'z'].every((f) => profile.values[f]?.trim() && !errors[f])
      return {
        printer: sized ? toPrinter(profile, baseOf(profile)) : null,
        presets: () => presets(profile),
        ready: situation(profile) === 'aceito',
        filled: !missing.length && !Object.keys(errors).length,
        status: state(profile),
      }
    },
    /** Cria um rascunho, do zero ou de uma impressora da lista. @param {string} baseId */
    async create(baseId) {
      const base = printerOf(baseId)
      const profile = base ? copyFrom(fresh(), base, await presetsOf(base.id)) : blank(fresh())
      put(profile)
      return profile.id
    },
    /** @param {string} id */
    remove(id) {
      if (open === id) show('')
      save((all) => all.filter((p) => p.id !== id))
      changed()
    },
    text: () => backup(profiles),
    /** Junta os perfis de uma cópia. @param {string} text @returns {number | null} Quantos entraram, ou null se o arquivo não serve. */
    add(text) {
      const copied = restore(text)
      if (!copied) return null
      const before = profiles.length
      save((all) => merge(all, copied, fresh))
      changed()
      return profiles.length - before
    },
  }
}
