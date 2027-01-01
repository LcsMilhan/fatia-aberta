// O que a página diz sobre o resultado, os avisos e as falhas do motor, e o texto para copiar.
import { ENGINE, EngineError, OUT_OF_MEMORY, PROFILE, StartError } from './engine.js'
import { TimedOut } from './estimate.js'

/** Muda quando uma linha do texto muda de nome, de unidade ou de sentido. Veja docs/formato.md. */
export const FORMAT = 1

/** @type {Record<string, { code: string, text: string }>} */
const known = {
  bed_temperature_too_high_than_filament: {
    code: 'mesa-quente',
    text: 'A mesa a 65 °C é quente para PLA. Se a impressora estiver numa caixa fechada, abra a tampa ou a porta para o bico não entupir.',
  },
  need_support_on: {
    code: 'falta-suporte',
    text: 'Há partes da peça no ar, sem apoio. Marque “Usar suporte” ou gire o modelo antes de exportar.',
  },
  empty_gcode_layers: {
    code: 'camadas-vazias',
    text: 'Algumas camadas ficaram vazias. O modelo pode ter partes soltas ou finas demais para o bico.',
  },
  replace_init_empty_layers: {
    code: 'camadas-vazias',
    text: 'As primeiras camadas ficaram vazias. Confira se a base do modelo encosta na mesa.',
  },
  gcode_overlap: {
    code: 'caminhos-cruzados',
    text: 'Os caminhos de duas peças se cruzam. Calcule com menos cópias.',
  },
}

/** Trata do vídeo da impressão, e não da peça, do tempo nem do peso. */
const ignored = 'not_support_traditional_timelapse'

const slug = (/** @type {string} */ kind) =>
  kind
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)

/** Um aviso por código. Um que a página não conhece aparece com o texto original. @param {import('./engine.js').Warning[]} warnings */
export function readWarnings(warnings) {
  const out = new Map()
  for (const { kind, message } of warnings) {
    if (kind === ignored) continue
    const read = known[kind] ?? {
      code: slug(kind) || 'outro',
      text: `Aviso do motor, em inglês: ${message}`,
    }
    if (!out.has(read.code)) out.set(read.code, read)
  }
  return [...out.values()]
}

/** @param {unknown} error */
export function explain(error) {
  if (error instanceof TimedOut)
    return 'O cálculo passou de 60 segundos e foi interrompido. Tente com menos cópias ou menos detalhes, ou use o fatiador do computador para esta peça.'
  if (error instanceof StartError)
    return 'O motor não abriu. Confira a internet e tente de novo. O primeiro uso baixa cerca de 3 MB.'
  if (!(error instanceof EngineError))
    return 'O cálculo falhou por um motivo que a página não conhece. Recarregue e tente de novo.'
  // O código -100 serve para várias recusas: esta só se reconhece pelo texto.
  if (/empty first layer/i.test(error.message))
    return 'Quase nada da peça encosta na mesa, e a primeira camada ficou vazia. Marque “Apoiar na maior face plana”, se a opção aparecer, ou “Usar suporte”. Se não resolver, gire o modelo e exporte de novo.'
  switch (error.code) {
    case OUT_OF_MEMORY:
      return 'Faltou memória neste aparelho. Feche outras abas e tente com menos cópias, ou use um computador.'
    case -6:
      return 'O motor não conseguiu usar a malha. Repare o modelo e exporte de novo.'
    case -50:
    case -52:
    case -102:
      return 'A peça ficou fora da área de impressão. Tente com menos cópias ou uma peça menor.'
    case -63:
    case -64:
    case -101:
      return 'As cópias, ou os suportes delas, ficaram perto demais umas das outras. Tente com menos cópias.'
    default:
      return `O motor recusou o trabalho (código ${error.code}): ${error.message}`
  }
}

/** @param {number} seconds */
export function duration(seconds) {
  const whole = Math.round(seconds)
  const h = Math.floor(whole / 3600)
  const min = Math.floor((whole % 3600) / 60)
  const s = whole % 60
  return [h && `${h} h`, (h || min) && `${min} min`, `${s} s`].filter(Boolean).join(' ')
}

export const grams = (/** @type {number} */ n) =>
  `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} g`

/** @param {boolean} support */
export const profileName = (support) => `${PROFILE.name}${support ? ', com suporte' : ''}`

/** O texto curto para levar a outro programa. @param {import('./estimate.js').Estimate} estimate */
export const summary = ({ seconds, grams, copies, support, warnings }) =>
  [
    `fatia-aberta: ${FORMAT}`,
    `segundos: ${Math.round(seconds)}`,
    `gramas por mesa: ${grams.toFixed(2)}`,
    `copias: ${copies}`,
    `perfil: ${PROFILE.id} r${PROFILE.revision}${support ? ' + suporte' : ''}`,
    `motor: ${ENGINE.name} ${ENGINE.version}`,
    `avisos: ${
      readWarnings(warnings)
        .map((w) => w.code)
        .join(', ') || 'nenhum'
    }`,
  ].join('\n')
