// O que a página diz sobre o resultado, os avisos e as falhas do motor, e o texto para copiar.

import { UNPROVEN } from './custom.js'
import { CRASHED, ENGINE, EngineError, OUT_OF_MEMORY, StartError } from './engine.js'
import { TimedOut } from './estimate.js'
import { angles } from './pose.js'
import { printerText } from './profile.js'

/** Muda quando uma linha do texto muda de nome, de unidade ou de sentido. Veja docs/formato.md. */
export const FORMAT = 1

/** @type {Record<string, { code: string, text: string }>} */
const known = {
  bed_temperature_too_high_than_filament: {
    code: 'mesa-quente',
    text: 'A mesa deste perfil é quente para PLA. Se a impressora for fechada, abra a tampa ou a porta para o bico não entupir.',
  },
  need_support_on: {
    code: 'falta-suporte',
    text: 'Há partes da peça no ar, sem apoio. Marque “Usar suporte” ou mude a face de apoio.',
  },
  empty_gcode_layers: {
    code: 'camadas-vazias',
    text: 'Algumas camadas ficaram vazias. O modelo pode ter partes soltas ou finas demais para o bico.',
  },
  replace_init_empty_layers: {
    code: 'camadas-vazias',
    text: 'As primeiras camadas ficaram vazias. Confira se a base do modelo encosta na mesa.',
  },
  // O motor já calculou com o limite: não há o que corrigir na peça.
  adjusted: {
    code: 'ajuste-do-perfil',
    text: 'O perfil pede um ajuste que esta impressora não usa, e o motor o limitou ou ignorou. O tempo e o peso já contam com isso.',
  },
  gcode_overlap: {
    code: 'caminhos-cruzados',
    text: 'Os caminhos de duas peças se cruzam. Calcule com menos cópias.',
  },
}

/** Trata do vídeo da impressão, e não da peça, do tempo nem do peso. */
const ignored = 'not_support_traditional_timelapse'

/** O aviso genérico do motor sobre um valor do perfil que ele mesmo corrige. */
const adjusted = /exceeds the printer's maximum|precise wall option will be ignored/i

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
    const read = known[adjusted.test(message) ? 'adjusted' : kind] ?? {
      code: slug(kind) || 'outro',
      text: `Aviso do motor, em inglês: ${message}`,
    }
    if (!out.has(read.code)) out.set(read.code, read)
  }
  return [...out.values()]
}

const noMemory =
  'Faltou memória neste aparelho. Feche outras abas e tente com menos cópias, ou use um computador.'
export const noBrowser =
  'Este navegador não consegue abrir o motor. Atualize-o ou abra a página no Chrome, Edge, Firefox ou Safari mais recente. No iPhone, o Modo de Bloqueio também pode impedir o cálculo. Se não der, use o fatiador do computador.'

/** Por que o motor não abriu. O motivo só vem no texto em inglês dele. @param {StartError} error */
function explainStart({ cause }) {
  const why = cause instanceof Error ? cause.message : ''
  if (/enough memory/i.test(why)) return noMemory
  if (/different builds/i.test(why)) return noBrowser
  return 'O motor não abriu. Confira a internet e tente de novo. O primeiro uso baixa cerca de 4 MB.'
}

/** @param {unknown} error */
export function explain(error) {
  if (error instanceof TimedOut)
    return 'O cálculo passou de 60 segundos e foi interrompido. Tente com menos cópias ou menos detalhes, ou use o fatiador do computador para esta peça.'
  if (error instanceof StartError) return explainStart(error)
  if (!(error instanceof EngineError))
    return 'O cálculo falhou por um motivo que a página não conhece. Recarregue e tente de novo.'
  // O código -100 serve para várias recusas: esta só se reconhece pelo texto.
  if (/empty first layer/i.test(error.message))
    return 'Quase nada da peça encosta na mesa, e a primeira camada ficou vazia. Mude a face de apoio ou marque “Usar suporte”.'
  switch (error.code) {
    case OUT_OF_MEMORY:
      return noMemory
    case CRASHED:
      return 'O motor parou ou não informou o tempo e o peso. Tente de novo ou use o fatiador do computador para esta peça.'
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

/** @param {import('./estimate.js').Estimate} estimate */
export const profileName = ({ printer, support }) =>
  `${printerText(printer)}${support ? ', com suporte' : ''}${printer.custom ? `. ${UNPROVEN}` : ''}`

/** Como o tempo ficou diante do OrcaSlicer de computador nas peças de teste. @param {number[]} gap A menor e a maior diferença, em %. */
export function gapText([low, high]) {
  const less = low < -1 ? `até ${-low}% menor` : ''
  const more = high > 1 ? `até ${high}% maior` : ''
  const off = [less, more].filter(Boolean).join(' ou ')
  return off
    ? `${off} que no OrcaSlicer do computador`
    : 'quase igual ao do OrcaSlicer do computador'
}

/** O que o tempo conta antes da peça. A macro de início de algumas impressoras não diz quanto demora. @param {number} prep */
export const prepText = (prep) =>
  prep >= 90
    ? `O tempo inclui cerca de ${Math.round(prep / 60)} minutos de preparação da impressora.`
    : 'O tempo quase não conta o aquecimento e o nivelamento, porque o perfil não diz quanto eles demoram. Some os da sua impressora.'

/** A escala em porcentagem, com ponto decimal. @param {number} scale */
const percent = (scale) => +(scale * 100).toFixed(4)

/** O texto curto para levar a outro programa. @param {import('./estimate.js').Estimate} estimate */
export const summary = ({ printer, seconds, grams, copies, support, warnings, piece }) =>
  [
    `fatia-aberta: ${FORMAT}`,
    `segundos: ${Math.round(seconds)}`,
    `gramas por mesa: ${grams.toFixed(2)}`,
    `copias: ${copies}`,
    `perfil: ${printer.id} r${printer.revision}${support ? ' + suporte' : ''}`,
    `motor: ${ENGINE.name} ${ENGINE.version}`,
    `avisos: ${
      readWarnings(warnings)
        .map((w) => w.code)
        .join(', ') || 'nenhum'
    }`,
    `medidas: ${piece.size.map((n) => n.toFixed(2)).join(' x ')}`,
    `triangulos: ${piece.triangles}`,
    `posicao: ${piece.pose.name}`,
    ...(piece.pose.name === 'ajustada' ? [`giro: ${angles(piece.pose.turn).join(' x ')}`] : []),
    ...(piece.pose.scale === 1 ? [] : [`escala: ${percent(piece.pose.scale)}`]),
    `malha: ${piece.code}`,
    `impressora: ${printer.maker} ${printer.model}`,
    `bico: ${printer.nozzle}`,
    `material: ${printer.material}`,
    `camada: ${printer.layer}`,
    ...(printer.custom ? ['validacao: nao-validado', `base: ${printer.origin}`] : []),
  ].join('\n')
