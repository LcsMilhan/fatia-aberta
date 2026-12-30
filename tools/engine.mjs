import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('..', import.meta.url))
/** A versão distribuída, de onde ela vem e os arquivos que a página usa. */
export const engine = JSON.parse(
  readFileSync(new URL('../engine/engine.json', import.meta.url), 'utf8'),
)
export const engineFolder = fileURLToPath(new URL('../engine/files/', import.meta.url))
