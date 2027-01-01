// Monta site/perfis/ a partir do pacote de perfis do motor, baixado fora do repositório:
// node tools/profiles.mjs <pasta muon3d-slicer-profiles-…>
// A lista está em tools/printers.json, e as medidas de cada impressora, em tests/printers.json.
// A soma de cada perfil é conferida com a publicada no pacote.
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { engine, root } from './engine.mjs'

const [pack] = process.argv.slice(2)
if (!pack) throw Error('Informe a pasta do pacote de perfis.')
const json = (/** @type {string} */ path) => {
  const bytes = readFileSync(path)
  return JSON.parse((path.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString())
}
const base = join(pack, 'profiles', engine.version)
const index = json(join(base, readdirSync(base).find((n) => n.startsWith('index.')) ?? ''))
const goldens = json(join(pack, 'goldens.json.gz'))
/** Descrevem o arquivo do perfil, e não a impressão. */
const metadata = new Set(
  'version name url type setting_id filament_id from description instantiation inherits renamed_from is_custom_defined'.split(
    ' ',
  ),
)
const bundles = new Map()
const bundle = (/** @type {string} */ id) => {
  const vendor = index.vendors.find((/** @type {any} */ v) => v.id === id)
  if (!bundles.has(id)) bundles.set(id, json(join(base, vendor.bundle.path)))
  return bundles.get(id)
}
/** Resolve a herança como docs/PROFILES.md do motor manda. @param {string} vendor @param {string} type @param {string} name */
function flatten(vendor, type, name) {
  const files = []
  let owner = ''
  for (let at = name, from = vendor; at; ) {
    const find = () => bundle(from).presets[type][at]
    if (!find() && type === 'filament') from = index.library
    const file = find()
    if (!file) throw Error(`Perfil ausente: ${type} ${at}`)
    owner ||= from
    files.unshift(file)
    at = file.inherits
  }
  const config = { ...index.defaults[type] }
  for (const file of files)
    for (const [key, value] of Object.entries(file)) if (!metadata.has(key)) config[key] = value
  const id = files.findLast((f) => f.filament_id)?.filament_id
  if (type === 'filament' && id) config.filament_id = id
  Object.assign(config, bundle(owner).adjust?.[type]?.[name])
  const sorted = Object.fromEntries(Object.entries(config).sort(([a], [b]) => (a < b ? -1 : 1)))
  const sum = createHash('sha256').update(JSON.stringify(sorted)).digest('hex')
  if (sum !== goldens.presets[owner][type][name]) throw Error(`Soma diferente: ${type} ${name}`)
  return { ...sorted, name, from: 'system', type }
}
/** Retângulos em que a impressora não imprime, em mm, a partir do canto da mesa. @param {string[]} points */
function zones(points) {
  const at = points.map((p) => p.split('x').map(Number))
  if (at.length < 2) return []
  const [x, y] = [0, 1].map((k) => at.map((p) => p[k]))
  const corners = at.every((p) => x.includes(p[0]) && y.includes(p[1]))
  if (at.length !== 4 || !corners || new Set(x).size !== 2 || new Set(y).size !== 2)
    throw Error(`Zona proibida que a página não sabe desenhar: ${points.join(' ')}`)
  return [[Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]]
}
const first = (/** @type {string | string[]} */ value) => Number.parseFloat([value].flat()[0])
const slug = (/** @type {string} */ text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** A menor e a maior diferença no tempo diante do OrcaSlicer de computador, em %. @param {number[][]} cases */
function gap(cases) {
  const off = cases.map(([seconds, , reference]) => (seconds / reference - 1) * 100)
  return [Math.round(Math.min(...off)), Math.round(Math.max(...off))]
}
const readme = (/** @type {any} */ p, /** @type {string} */ id) => `# Perfil ${id}, revisão 1

${p.maker} ${p.model}, com os valores de fábrica do OrcaSlicer. Gerado por \`tools/profiles.mjs\`.

| Arquivo | Perfil do OrcaSlicer |
|---|---|
| \`machine.json\` | ${p.machine} |
| \`process.json\` | ${p.process} |
| \`${p.file ?? 'filament'}.json\` | ${p.filament} |

**Origem:** \`resources/profiles/${p.vendor}\` do OrcaSlicer ${index.engine.orca.version}, commit \`${index.engine.orca.commit}\`, pelo [pacote de perfis do Muon3D ${engine.version}](https://github.com/Muon-3D/muon3d-slicer-engine/releases/tag/v${engine.version}). Os direitos são dos autores do OrcaSlicer, do Bambu Studio e dos projetos de que eles derivam.

**Licença:** AGPL-3.0, como o OrcaSlicer os distribui.

**Mudança feita na Fatia Aberta:** a herança foi resolvida num arquivo só por perfil. A soma de cada um é a publicada no pacote.

Ao calcular, a página liga \`enable_support\` quando o suporte é pedido. ${p.file ? 'Um perfil feito do zero parte destes arquivos e troca os valores que a página pergunta. Nenhum caso de teste mede este perfil sozinho.' : 'Mudar qualquer valor daqui exige subir a revisão e medir os casos de novo.'}
`

// De onde parte um perfil do zero: máquina e processo genéricos, e um filamento por material.
const generic = join(root, 'site/perfis/generico-0.4')
mkdirSync(generic, { recursive: true })
const source = { machine: 'MyMarlin 0.4 nozzle', process: '0.20mm Standard @MyMarlin' }
const materials = ['PLA', 'PETG', 'ABS', 'ASA', 'TPU']
for (const [type, name] of Object.entries(source))
  writeFileSync(
    join(generic, `${type}.json`),
    `${JSON.stringify(flatten('Custom', type, name), null, 2)}\n`,
  )
for (const material of materials)
  writeFileSync(
    join(generic, `${material}.json`),
    `${JSON.stringify(flatten('Custom', 'filament', `Generic ${material} @System`), null, 2)}\n`,
  )
writeFileSync(
  join(generic, 'README.md'),
  readme(
    {
      maker: 'Impressora',
      model: 'genérica',
      vendor: 'Custom',
      ...source,
      filament: 'Generic (material) @System',
      file: '(material)',
    },
    'generico-0.4',
  ),
)

const printers = json(join(root, 'tools/printers.json'))
const measured = json(join(root, 'tests/printers.json'))
const list = printers.map((/** @type {any} */ p) => {
  const id = p.folder ?? `${slug(`${p.maker} ${p.model}`)}-0.4-pla-0.20`
  const folder = join(root, 'site/perfis', id)
  const read = (/** @type {string} */ type) =>
    p.folder ? json(join(folder, `${type}.json`)) : flatten(p.vendor, type, p[type])
  const [machine, process, filament] = ['machine', 'process', 'filament'].map(read)
  if (!p.folder) {
    for (const preset of [process, filament])
      if (preset.compatible_printers?.length && !preset.compatible_printers.includes(p.machine))
        throw Error(`${preset.name} não serve à ${p.machine}`)
    mkdirSync(folder, { recursive: true })
    for (const preset of [machine, process, filament])
      writeFileSync(join(folder, `${preset.type}.json`), `${JSON.stringify(preset, null, 2)}\n`)
    writeFileSync(join(folder, 'README.md'), readme(p, id))
  }
  const corners = machine.printable_area.map((/** @type {string} */ c) => c.split('x').map(Number))
  const [x, y] = corners[2]
  const { prep, cases } = measured[id]
  const supported = ['S1', 'S2'].map((c) => cases[c])
  const plain = Object.entries(cases).flatMap(([c, v]) => (c.startsWith('S') ? [] : [v]))
  if (corners.length !== 4 || corners[0].join() !== '0,0') throw Error(`Mesa não retangular: ${id}`)
  return {
    id,
    revision: 1,
    maker: p.maker,
    model: p.model,
    nozzle: first(machine.nozzle_diameter),
    material: [filament.filament_type].flat()[0],
    filament: filament.name.split(' @')[0],
    layer: first(process.layer_height),
    walls: first(process.wall_loops),
    infill: first(process.sparse_infill_density),
    tree: process.support_type.startsWith('tree'),
    plate: p.maker === 'Bambu Lab' ? 'Textured PEI Plate' : 'High Temp Plate',
    bed: { x, y, z: first(machine.printable_height), blocked: zones(machine.bed_exclude_area) },
    prep,
    gap: { plain: gap(plain), support: gap(supported) },
  }
})
writeFileSync(
  join(root, 'site/perfis/catalogo.js'),
  `// Gerado por tools/profiles.mjs. Não edite à mão.\n/** @type {import('../profile.js').Printer[]} */\nexport const PRINTERS = ${JSON.stringify(list, null, 2)}\n`,
)
console.log(`${list.length} perfis em site/perfis.`)
