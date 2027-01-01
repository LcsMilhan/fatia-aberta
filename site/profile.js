// O perfil de impressão: qual impressora, o que ela imprime e de onde vêm os valores para o motor.
import { PRINTERS } from './perfis/catalogo.js'

/**
 * @typedef {{ x: number, y: number, z: number, blocked: number[][] }} Bed Área útil, em mm. Cada zona proibida é [x0, y0, x1, y1], a partir do canto.
 * @typedef {{
 *   id: string, revision: number, maker: string, model: string, nozzle: number, material: string, filament: string,
 *   layer: number, walls: number, infill: number, tree: boolean, plate: string, bed: Bed, prep: number,
 *   gap: { plain: number[], support: number[] } | null, custom?: string, origin?: string,
 * }} Printer `prep` é a preparação que o perfil conta no tempo, em segundos. `gap` é a menor e a maior diferença no tempo diante do OrcaSlicer, em %, medida sem e com suporte. Um perfil próprio não tem. `custom` são os valores dele, e `origin`, a base de que veio.
 */

export { PRINTERS }
/** Pasta com os valores genéricos do OrcaSlicer, de onde parte um perfil do zero. */
export const GENERIC = 'generico-0.4'
/** A impressora pelo código exato. Um nome parecido nunca serve. @param {string} id */
export const printerOf = (id) => PRINTERS.find((p) => p.id === id) ?? null

/** Os três arquivos do perfil: máquina, processo e filamento. @param {string} id @param {string} [filament] @returns {Promise<any[]>} */
export const presetsOf = (id, filament = 'filament') =>
  Promise.all(
    ['machine', 'process', filament].map(async (type) => {
      const response = await fetch(new URL(`./perfis/${id}/${type}.json`, import.meta.url))
      if (!response.ok) throw Error(`${id}/${type}: ${response.status}`)
      return response.json()
    }),
  )

/** @param {number} n */
export const decimal = (n, digits = 1) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: 2 })
/** Os outros modelos do mesmo fabricante com o nome parecido, que o vendedor pode confundir. @param {Printer} printer */
export const alike = ({ id, maker, model }) =>
  PRINTERS.filter(
    (p) => p.id !== id && p.maker === maker && p.model.split(' ')[0] === model.split(' ')[0],
  ).map((p) => p.model)
/** @param {Printer} printer */
export const printerText = ({ maker, model, nozzle, material, layer }) =>
  `${maker} ${model}, bico de ${decimal(nozzle)} mm, ${material}, camada de ${decimal(layer, 2)} mm`
