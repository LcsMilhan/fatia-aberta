// O perfil que o vendedor monta para uma impressora fora da lista: campos, revisão, versão e o que vai ao motor.
import { ENGINE } from './engine.js'
import { PRINTERS } from './profile.js'
import { measure } from './stl.js'

/**
 * @typedef {{ id: string, step: number, label: string, where: string, unit?: string, whole?: boolean,
 *   range?: [number, number], options?: Record<string, string>, long?: number }} Field
 * @typedef {{ version: number, engine: string, ok: boolean, message?: string }} Tested O que o motor respondeu a uma versão do perfil.
 * @typedef {{ id: string, version: number, base: { id: string, revision: number } | null, values: Record<string, string>,
 *   inherited: string[], reviewed: boolean[], tested: Tested | null }} Custom Os valores ficam como foram digitados.
 * @typedef {import('./engine.js').Config} Config
 */

export const STEPS = [
  'Máquina e volume útil',
  'Bico e filamento',
  'Processo e limites de movimento',
]
/** Todo perfil próprio é mostrado assim. Calcular ou imprimir uma vez não muda isso. */
export const UNPROVEN = 'Perfil personalizado · não validado em oficina'

const speed = /** @type {const} */ ({ unit: 'mm/s', range: [1, 1000] })
const force = /** @type {const} */ ({ unit: 'mm/s²', range: [50, 100_000] })
/** @type {Field[]} */
export const FIELDS = [
  { id: 'maker', step: 0, label: 'Fabricante', long: 40, where: 'Na etiqueta da impressora' },
  { id: 'model', step: 0, label: 'Modelo', long: 40, where: 'Na etiqueta da impressora' },
  {
    ...{ id: 'firmware', step: 0, label: 'Firmware', where: 'Impressora › Informações básicas' },
    options: { marlin: 'Marlin', marlin2: 'Marlin 2', klipper: 'Klipper' },
  },
  ...['Largura da mesa (X)', 'Profundidade da mesa (Y)', 'Altura máxima (Z)'].map(
    (label, i) =>
      /** @type {Field} */ ({
        ...{ id: 'xyz'[i], step: 0, label, unit: 'mm', range: [50, 1000] },
        where: `Impressora › Informações básicas › ${i < 2 ? 'Área de impressão' : 'Altura de impressão'}`,
      }),
  ),
  {
    ...{ id: 'nozzle', step: 1, label: 'Bico', unit: 'mm', range: [0.1, 2] },
    where: 'Impressora › Extrusora › Diâmetro do bico',
  },
  {
    ...{ id: 'material', step: 1, label: 'Material', where: 'Filamento › Tipo' },
    options: { PLA: 'PLA', PETG: 'PETG', ABS: 'ABS', ASA: 'ASA', TPU: 'TPU' },
  },
  {
    ...{ id: 'density', step: 1, label: 'Densidade', unit: 'g/cm³', range: [0.8, 3] },
    where: 'Filamento › Densidade, ou na embalagem do rolo',
  },
  {
    ...{ id: 'nozzleTemp', step: 1, label: 'Temperatura do bico', unit: '°C', range: [150, 350] },
    where: 'Filamento › Temperatura de impressão',
  },
  {
    ...{ id: 'bedTemp', step: 1, label: 'Temperatura da mesa', unit: '°C', range: [0, 120] },
    where: 'Filamento › Temperatura da mesa',
  },
  {
    ...{ id: 'flow', step: 1, label: 'Fluxo', range: [0.5, 1.5] },
    where: 'Filamento › Taxa de fluxo. 1 é 100%',
  },
  {
    ...{ id: 'maxFlow', step: 1, label: 'Vazão máxima', unit: 'mm³/s', range: [1, 100] },
    where: 'Filamento › Velocidade volumétrica máxima',
  },
  {
    ...{ id: 'layer', step: 2, label: 'Altura da camada', unit: 'mm', range: [0.04, 1.6] },
    where: 'Processo › Qualidade',
  },
  {
    ...{ id: 'firstLayer', step: 2, label: 'Altura da primeira camada', unit: 'mm' },
    ...{ range: [0.04, 1.6], where: 'Processo › Qualidade' },
  },
  {
    ...{ id: 'width', step: 2, label: 'Largura da linha', unit: 'mm', range: [0.07, 4] },
    where: 'Processo › Qualidade › Largura da linha',
  },
  {
    ...{ id: 'walls', step: 2, label: 'Paredes', range: [1, 20], whole: true },
    where: 'Processo › Resistência',
  },
  {
    ...{ id: 'top', step: 2, label: 'Camadas de cima', range: [0, 50], whole: true },
    where: 'Processo › Resistência',
  },
  {
    ...{ id: 'bottom', step: 2, label: 'Camadas de baixo', range: [0, 50], whole: true },
    where: 'Processo › Resistência',
  },
  {
    ...{ id: 'infill', step: 2, label: 'Preenchimento', unit: '%', range: [0, 100] },
    where: 'Processo › Resistência',
  },
  {
    ...{ id: 'support', step: 2, label: 'Tipo de suporte', where: 'Processo › Suporte' },
    options: { 'normal(auto)': 'Em grade', 'tree(auto)': 'Em árvore' },
  },
  ...Object.entries({
    outerSpeed: 'Parede externa',
    innerSpeed: 'Parede interna',
    infillSpeed: 'Velocidade do preenchimento',
    topSpeed: 'Superfície de cima',
    firstSpeed: 'Primeira camada',
    travelSpeed: 'Deslocamento',
  }).map(
    ([id, label]) =>
      /** @type {Field} */ ({ id, step: 2, label, ...speed, where: 'Processo › Velocidade' }),
  ),
  ...Object.entries({
    acceleration: 'Aceleração normal',
    outerAcceleration: 'Aceleração da parede externa',
  }).map(
    ([id, label]) =>
      /** @type {Field} */ ({
        ...{ id, step: 2, label, ...force, where: 'Processo › Velocidade › Aceleração' },
      }),
  ),
  {
    ...{ id: 'maxSpeed', step: 2, label: 'Velocidade máxima em X e Y', unit: 'mm/s' },
    ...{ range: [10, 2000], where: 'Impressora › Movimento' },
  },
  ...['X', 'Y'].map(
    (axis) =>
      /** @type {Field} */ ({
        ...{ id: `maxAcceleration${axis}`, step: 2, label: `Aceleração máxima em ${axis}` },
        ...{ ...force, where: 'Impressora › Movimento' },
      }),
  ),
]

const first = (/** @type {string | string[] | undefined} */ value) => [value].flat()[0] ?? ''
const text = (/** @type {number} */ n) => String(+n.toFixed(4))

/** Os valores dos campos num perfil pronto. @param {Config[]} presets @returns {Record<string, string>} */
export function valuesOf([machine, process, filament]) {
  const corner = [machine.printable_area].flat()[2]?.split('x') ?? ['', '']
  const nozzle = Number.parseFloat(first(machine.nozzle_diameter))
  const number = (/** @type {string | string[] | undefined} */ value) =>
    text(Number.parseFloat(first(value)))
  const width = first(process.line_width)
  const plate = first(filament.textured_plate_temp) || first(filament.hot_plate_temp)
  return {
    firmware: first(machine.gcode_flavor),
    ...{ x: corner[0], y: corner[1], z: number(machine.printable_height), nozzle: text(nozzle) },
    material: first(filament.filament_type),
    density: number(filament.filament_density),
    nozzleTemp: number(filament.nozzle_temperature),
    bedTemp: number(plate),
    flow: number(filament.filament_flow_ratio),
    maxFlow: number(filament.filament_max_volumetric_speed),
    layer: number(process.layer_height),
    firstLayer: number(process.initial_layer_print_height),
    width: width.endsWith('%')
      ? text((nozzle * Number.parseFloat(width)) / 100)
      : number(process.line_width),
    walls: number(process.wall_loops),
    top: number(process.top_shell_layers),
    bottom: number(process.bottom_shell_layers),
    infill: number(process.sparse_infill_density),
    support: first(process.support_type),
    outerSpeed: number(process.outer_wall_speed),
    innerSpeed: number(process.inner_wall_speed),
    infillSpeed: number(process.sparse_infill_speed),
    topSpeed: number(process.top_surface_speed),
    firstSpeed: number(process.initial_layer_speed),
    travelSpeed: number(process.travel_speed),
    acceleration: number(process.default_acceleration),
    outerAcceleration: number(process.outer_wall_acceleration),
    maxSpeed: number(machine.machine_max_speed_x),
    maxAccelerationX: number(machine.machine_max_acceleration_x),
    maxAccelerationY: number(machine.machine_max_acceleration_y),
  }
}

/** Um perfil do zero, com tudo por preencher. @param {string} id @returns {Custom} */
export const blank = (id) => ({
  ...{ id, version: 1, base: null, values: {}, inherited: [], tested: null },
  reviewed: STEPS.map(() => false),
})
/**
 * Uma cópia de uma impressora da lista. Fabricante e modelo ficam com o vendedor.
 * @param {string} id @param {import('./profile.js').Printer} base @param {Config[]} presets @returns {Custom}
 */
export function copyFrom(id, base, presets) {
  const values = valuesOf(presets)
  return {
    ...blank(id),
    ...{ base: { id: base.id, revision: base.revision }, values, inherited: Object.keys(values) },
  }
}

const accepted = (/** @type {Custom} */ p) =>
  p.tested?.ok === true && p.tested.version === p.version

/** Muda um campo. Num perfil já aceito, nasce outra versão. @param {Custom} profile @param {string} id @param {string} value @returns {Custom} */
export function edit(profile, id, value) {
  const field = FIELDS.find((f) => f.id === id)
  if (!field || (profile.values[id] ?? '') === value) return profile
  return {
    ...profile,
    version: profile.version + (accepted(profile) ? 1 : 0),
    values: { ...profile.values, [id]: value },
    inherited: profile.inherited.filter((i) => i !== id),
    reviewed: profile.reviewed.map((done, i) => done && i !== field.step),
    tested: null,
  }
}
/** @param {Custom} profile @param {number} step @param {boolean} done @returns {Custom} */
export const review = (profile, step, done) => ({
  ...profile,
  reviewed: profile.reviewed.map((was, i) => (i === step ? done : was)),
})
/** Os campos que ainda têm o valor da base num passo não conferido. @param {Custom} profile */
export const pending = ({ inherited, reviewed }) =>
  FIELDS.filter((f) => inherited.includes(f.id) && !reviewed[f.step])

const br = (/** @type {number} */ n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 })
/** @param {number} low @param {number} high @param {string} [unit] */
const between = (low, high, unit) => `Use de ${br(low)} a ${br(high)}${unit ? ` ${unit}` : ''}.`

/** Letras de qualquer alfabeto, números e sinais: o nome vai para o texto copiado e é lido por outro programa. */
const plain = /^[\p{L}\p{N}\p{P}\p{S} ]+$/u
const tidy = (/** @type {string | undefined} */ name) => (name ?? '').trim().normalize('NFC')
/** O que falta e o que não serve, campo a campo. @param {Custom} profile */
export function check({ values, reviewed }) {
  /** @type {Record<string, string>} */
  const errors = {}
  const missing = []
  const n = (/** @type {string} */ id) => Number(values[id])
  for (const { id, label, unit, range, options, whole, long } of FIELDS) {
    const value = (values[id] ?? '').trim()
    if (!value) missing.push(label)
    else if (long && value.length > long) errors[id] = `Use até ${long} letras.`
    else if (long && !plain.test(tidy(value)))
      errors[id] = 'Use só letras, números e sinais comuns.'
    else if (options && !Object.hasOwn(options, value)) errors[id] = 'Escolha uma opção da lista.'
    else if (range) {
      const typed = Number(value)
      if (!(typed >= range[0] && typed <= range[1])) errors[id] = between(...range, unit)
      else if (whole && !Number.isInteger(typed)) errors[id] = 'Use um número inteiro.'
    }
  }
  const good = (/** @type {string[]} */ ...ids) =>
    ids.every((id) => (values[id] ?? '').trim() && !errors[id])
  for (const id of ['layer', 'firstLayer'])
    if (good(id, 'nozzle') && n(id) > n('nozzle') * 0.8 + 1e-9)
      errors[id] = `Use até ${br(n('nozzle') * 0.8)} mm, que é 80% do bico.`
  if (good('width', 'nozzle')) {
    const [low, high] = [n('nozzle') * 0.75, n('nozzle') * 2]
    if (n('width') < low - 1e-9 || n('width') > high + 1e-9)
      errors.width = between(low, high, 'mm, para este bico')
  }
  for (const id of ['outerSpeed', 'innerSpeed', 'infillSpeed', 'topSpeed', 'firstSpeed'])
    if (good(id, 'maxSpeed') && n(id) > n('maxSpeed'))
      errors[id] = 'É maior que a velocidade máxima em X e Y.'
  for (const id of ['acceleration', 'outerAcceleration'])
    if (
      good(id, 'maxAccelerationX', 'maxAccelerationY') &&
      n(id) > Math.max(n('maxAccelerationX'), n('maxAccelerationY'))
    )
      errors[id] = 'É maior que a aceleração máxima em X e em Y.'
  const ready = !missing.length && !Object.keys(errors).length && reviewed.every(Boolean)
  return { errors, missing, ready }
}

/** @typedef {'incompleto' | 'por-testar' | 'recusado' | 'aceito'} Situation */
/** @param {Custom} profile @returns {Situation} */
export function situation(profile) {
  if (!check(profile).ready) return 'incompleto'
  const { tested, version } = profile
  if (tested?.version !== version || tested.engine !== ENGINE.version) return 'por-testar'
  return tested.ok ? 'aceito' : 'recusado'
}
/** Guarda a resposta do motor a esta versão. @param {Custom} profile @param {{ ok: boolean, message?: string }} answer @returns {Custom} */
export const accept = (profile, answer) => ({
  ...profile,
  tested: { version: profile.version, engine: ENGINE.version, ...answer },
})

/** O motor responde em inglês. O campo que ele recusou, quando o texto diz qual é. @param {string} message */
export function refusedField(message) {
  const known = {
    layer: /layer height/i,
    width: /line width|extrusion width/i,
    nozzle: /nozzle diameter/i,
    bedTemp: /bed temperature|plate temp/i,
    nozzleTemp: /nozzle temperature/i,
    x: /printable area|bed shape/i,
    z: /printable height|maximum height/i,
    support: /support/i,
  }
  const id = Object.entries(known).find(([, pattern]) => pattern.test(message))?.[0]
  return FIELDS.find((f) => f.id === id) ?? null
}

/** @param {Custom} profile @param {import('./profile.js').Printer | null} base @returns {import('./profile.js').Printer} */
export function toPrinter({ id, version, values, base: origin }, base) {
  const n = (/** @type {string} */ field) => Number(values[field])
  const [x, y] = [n('x'), n('y')]
  return {
    ...{ id, revision: version, custom: JSON.stringify(values) },
    origin: origin ? `${origin.id} r${origin.revision}` : 'nenhuma',
    ...{ maker: tidy(values.maker), model: tidy(values.model) },
    ...{ nozzle: n('nozzle'), material: values.material ?? '', filament: values.material ?? '' },
    ...{ layer: n('layer'), walls: n('walls'), infill: n('infill') },
    tree: values.support === 'tree(auto)',
    plate: base?.plate ?? 'High Temp Plate',
    bed: {
      ...{ x, y, z: n('z') },
      // Numa mesa menor, a zona da base cairia fora dela.
      blocked: (base?.bed.blocked ?? []).filter(([, , x1, y1]) => x1 <= x && y1 <= y),
    },
    prep: base && x >= base.bed.x && y >= base.bed.y ? base.prep : 0,
    gap: null,
  }
}

/** O cubo de 20 mm do teste de um perfil. */
export function sample() {
  const corner = (/** @type {number} */ i) => [i & 1 ? 20 : 0, i & 2 ? 20 : 0, i & 4 ? 20 : 0]
  const faces = '021 123 456 576 014 154 263 367 042 246 135 375'
  const points = [...faces.replaceAll(' ', '')].flatMap((i) => corner(Number(i)))
  return { ...measure(Float32Array.from(points)), code: 'teste' }
}

/** @param {Custom} profile */
export const baseOf = ({ base }) => (base && PRINTERS.find((p) => p.id === base.id)) || null

/**
 * Os três arquivos para o motor: os da base, com os campos que o vendedor mudou.
 * @param {Custom} profile @param {Config[]} presets @returns {Config[]}
 */
export function configure(profile, presets) {
  const { values } = profile
  const [machine, process, filament] = presets.map((config) => ({ ...config }))
  const base = valuesOf(presets)
  const changed = (/** @type {string} */ id) =>
    !!values[id] &&
    (FIELDS.find((f) => f.id === id)?.range
      ? Number(values[id]) !== Number(base[id])
      : values[id] !== base[id])
  /** Escreve no lugar do valor da base. Uma lista continua com o mesmo tamanho. */
  const put = (
    /** @type {Config} */ config,
    /** @type {string[]} */ keys,
    /** @type {string} */ value,
  ) => {
    for (const key of keys) {
      const was = config[key]
      config[key] = Array.isArray(was) ? Array(Math.max(1, was.length)).fill(value) : value
    }
  }
  /** @type {[string, Config, string[]][]} */
  const direct = [
    ['firmware', machine, ['gcode_flavor']],
    ['z', machine, ['printable_height']],
    ['nozzle', machine, ['nozzle_diameter', 'printer_variant']],
    ['maxSpeed', machine, ['machine_max_speed_x', 'machine_max_speed_y']],
    ['maxAccelerationX', machine, ['machine_max_acceleration_x']],
    ['maxAccelerationY', machine, ['machine_max_acceleration_y']],
    ['material', filament, ['filament_type']],
    ['density', filament, ['filament_density']],
    ['nozzleTemp', filament, ['nozzle_temperature', 'nozzle_temperature_initial_layer']],
    [
      'bedTemp',
      filament,
      Object.keys(filament).filter((k) => /_plate_temp(_initial_layer)?$/.test(k)),
    ],
    ['flow', filament, ['filament_flow_ratio']],
    ['maxFlow', filament, ['filament_max_volumetric_speed']],
    ['layer', process, ['layer_height']],
    ['firstLayer', process, ['initial_layer_print_height']],
    [
      'width',
      process,
      Object.keys(process).filter((k) => k.endsWith('line_width') && k !== 'bridge_line_width'),
    ],
    ['walls', process, ['wall_loops']],
    ['top', process, ['top_shell_layers']],
    ['bottom', process, ['bottom_shell_layers']],
    ['support', process, ['support_type']],
    ['outerSpeed', process, ['outer_wall_speed']],
    ['innerSpeed', process, ['inner_wall_speed']],
    ['infillSpeed', process, ['sparse_infill_speed', 'internal_solid_infill_speed']],
    ['topSpeed', process, ['top_surface_speed']],
    ['firstSpeed', process, ['initial_layer_speed', 'initial_layer_infill_speed']],
    ['travelSpeed', process, ['travel_speed']],
    [
      'acceleration',
      process,
      ['default_acceleration', 'inner_wall_acceleration', 'travel_acceleration'],
    ],
    ['outerAcceleration', process, ['outer_wall_acceleration', 'top_surface_acceleration']],
  ]
  for (const [id, config, keys] of direct) {
    const typed = Number(values[id])
    if (changed(id)) put(config, keys, Number.isNaN(typed) ? values[id] : text(typed))
  }
  if (changed('infill')) put(process, ['sparse_infill_density'], `${text(Number(values.infill))}%`)
  if (changed('nozzle')) {
    put(machine, ['min_layer_height'], text(Number(values.nozzle) * 0.2))
    put(machine, ['max_layer_height'], text(Number(values.nozzle) * 0.8))
  }
  // O que a página não pergunta não pode passar do que o vendedor informou.
  const cap = (/** @type {RegExp} */ keys, /** @type {number} */ limit) => {
    for (const [key, value] of Object.entries(process))
      if (keys.test(key) && Array.isArray(value))
        process[key] = value.map((v) => (/%$/.test(v) || !(Number(v) > limit) ? v : text(limit)))
  }
  if (changed('infillSpeed') || changed('innerSpeed'))
    cap(
      /^(gap_infill|support|support_interface|bridge|internal_bridge)_speed$/,
      Math.max(Number(values.innerSpeed), Number(values.infillSpeed)),
    )
  if (changed('acceleration'))
    cap(/_acceleration$/, Math.max(Number(values.acceleration), Number(values.outerAcceleration)))
  const [x, y] = [Number(values.x), Number(values.y)]
  if (changed('x') || changed('y')) {
    machine.printable_area = ['0x0', `${text(x)}x0`, `${text(x)}x${text(y)}`, `0x${text(y)}`]
    const zone = [machine.bed_exclude_area].flat().filter(Boolean)
    if (zone.some((p) => p.split('x').some((v, k) => Number(v) > [x, y][k])))
      machine.bed_exclude_area = []
  }
  // A rotina de início da base é feita para a mesa dela, e a do zero não conhece a impressora.
  if (!profile.base || x < Number(base.x) || y < Number(base.y)) {
    machine.machine_start_gcode = 'G28'
    machine.machine_end_gcode = 'M104 S0\nM140 S0'
  }
  return [machine, process, filament]
}

/** @param {Custom[]} profiles O arquivo de cópia dos perfis, para guardar ou levar a outro aparelho. */
export const backup = (profiles) =>
  `${JSON.stringify({ 'perfis-fatia-aberta': 1, perfis: profiles }, null, 2)}\n`

/**
 * Lê um perfil guardado sem confiar nele: só ficam os campos conhecidos, como texto, e a origem que a página reconhece.
 * O estado continua o que era. Um perfil nunca volta como validado, porque esse estado não existe.
 * @param {any} saved @returns {Custom | null}
 */
function read(saved) {
  const { id, version, base, values, inherited, reviewed, tested } = Object(saved)
  if (!/^proprio-[0-9a-f]{8}$/.test(id) || !Number.isInteger(version) || version < 1) return null
  const origin = base === null ? null : PRINTERS.find((p) => p.id === Object(base).id)
  if (origin === undefined || Object(values) !== values) return null
  const known = FIELDS.flatMap(({ id: field }) =>
    typeof values[field] === 'string'
      ? [[field, values[field].replace(/\s+/g, ' ').slice(0, 60)]]
      : [],
  )
  return {
    ...{ id, version, values: Object.fromEntries(known) },
    // Se a base mudou desde então, o perfil precisa ser conferido e testado de novo.
    base: origin && { id: origin.id, revision: origin.revision },
    inherited: FIELDS.map((f) => f.id).filter((f) => [inherited].flat().includes(f)),
    reviewed: STEPS.map(
      (_, i) =>
        [reviewed].flat()[i] === true && (!origin || origin.revision === Object(base).revision),
    ),
    tested:
      Object(tested).version === version && typeof tested.engine === 'string'
        ? {
            ...{ version, engine: tested.engine.slice(0, 40), ok: tested.ok === true },
            ...(typeof tested.message === 'string'
              ? { message: tested.message.slice(0, 500) }
              : {}),
          }
        : null,
  }
}
/** Os perfis de um texto guardado, ou null se ele não é uma cópia de perfis. @param {string} text @returns {Custom[] | null} */
export function restore(text) {
  /** @type {any} */
  let file
  try {
    file = JSON.parse(text)
  } catch {
    return null
  }
  if (Object(file)['perfis-fatia-aberta'] !== 1 || !Array.isArray(file.perfis)) return null
  const profiles = file.perfis.slice(0, 50).map(read)
  return profiles.every(Boolean) ? profiles : null
}

/**
 * Junta os perfis de uma cópia aos deste aparelho. Um perfil igual não se repete, e um diferente com o
 * mesmo código entra como outro, para nenhum dos dois se perder.
 * @param {Custom[]} mine @param {Custom[]} copied @param {() => string} fresh
 */
export function merge(mine, copied, fresh) {
  const out = [...mine]
  for (const profile of copied) {
    const same = out.find((p) => p.id === profile.id)
    if (same && JSON.stringify(same) === JSON.stringify(profile)) continue
    out.push(same ? { ...profile, id: fresh() } : profile)
  }
  return out
}
