// Cliente do Muon3D pelo protocolo 2 dele, por mensagens a um Web Worker.
// https://github.com/Muon-3D/muon3d-slicer-engine/blob/v0.6.0-m1.9/docs/PROTOCOL.md
import { deadline } from './deadline.js'

export const ENGINE = { name: 'Muon3D', version: '0.6.0-m1.9' }

/** Tempo sem chegar nada antes de desistir de um início, em ms. */
const SILENCE = 20_000
/** Tempo entre o fim do download e o motor pronto. Num celular rápido, leva menos de 1 s. */
const START = 10_000

/** Códigos do protocolo. Os negativos são recusas do OrcaSlicer. */
export const CRASHED = 1
export const OUT_OF_MEMORY = 2

export class EngineError extends Error {
  /** @param {string} message @param {number} code */
  constructor(message, code) {
    super(message)
    this.code = code
  }
}
/** O motor não abriu: rede, memória, navegador ou uma linha auxiliar que nunca carregou. */
export class StartError extends Error {}

/**
 * O navegador tem o que a página usa para calcular. O Modo de Bloqueio do iPhone pode desligar o
 * WebAssembly, e um navegador antigo não junta dois sinais de cancelamento.
 */
export const supported = () =>
  typeof WebAssembly === 'object' && typeof AbortSignal.any === 'function'

/** @typedef {'mt' | 'st'} Variant */
/** @typedef {{ kind: string, message: string }} Warning */
/** @typedef {{ percent: number, message: string }} Progress */
/** @typedef {{ stats: { printTimeSeconds: number | null, filamentG: number | null }, warnings: Warning[], heapBytes?: number }} SliceResult */
/** @typedef {Record<string, string | string[]>} Config */
/** @typedef {{ id: string, revision: number, custom?: string, plate: string, presets: () => Promise<any[]> }} Profile Máquina, processo e filamento, na ordem de `presets`. */
/** @typedef {Awaited<ReturnType<typeof open>>} Engine */

const load = async (/** @type {string} */ path) => {
  const response = await fetch(new URL(path, import.meta.url))
  if (!response.ok) throw Error(`${path}: ${response.status}`)
  return response.json()
}

/**
 * Abre o motor uma vez. `signal` encerra o Worker a qualquer momento, inclusive durante o início.
 * @param {{ variant: Variant, signal: AbortSignal, onDownload?: (share: number | null) => void }} options
 */
async function open({ variant, signal, onDownload }) {
  signal.throwIfAborted()
  const stuck = new AbortController()
  const watch = deadline(SILENCE, () => stuck.abort(new StartError('O motor não respondeu.')))
  const either = AbortSignal.any([signal, stuck.signal])
  /** @type {Worker | null} */
  let worker = null
  let ready = false
  /** @type {Map<number, { resolve: (value: any) => void, reject: (reason: unknown) => void, onProgress?: (p: Progress) => void }>} */
  const waiting = new Map()
  const end = (/** @type {unknown} */ reason) => {
    watch.stop()
    worker?.terminate()
    worker = null
    for (const call of waiting.values()) call.reject(reason)
    waiting.clear()
  }
  const abort = () => end(either.reason)
  either.addEventListener('abort', abort)
  try {
    const base = `./motor/${ENGINE.version}/`
    const stopped = new Promise((_, reject) => {
      either.addEventListener('abort', () => reject(either.reason))
    })
    const manifest = await Promise.race([load(`${base}manifest.json`), stopped])
    watch.restart()
    const started = new Worker(new URL(`${base}${manifest.host.file}`, import.meta.url), {
      type: 'module',
    })
    worker = started
    started.onerror = () =>
      end(
        ready
          ? new EngineError('O motor parou.', CRASHED)
          : new StartError('O motor não carregou.'),
      )
    started.onmessage = ({ data }) => {
      if (data.kind === 'state' && data.state.state === 'loading') {
        const { loadedBytes, totalBytes, done } = data.state
        watch.restart(done ? START : SILENCE)
        onDownload?.(totalBytes ? Math.min(1, loadedBytes / totalBytes) : null)
        return
      }
      const call = waiting.get(data.id)
      if (!call) return
      if (data.kind === 'progress') return call.onProgress?.(data.progress)
      if (data.kind === 'result') call.resolve(data.result)
      else if (data.kind === 'error')
        call.reject(new EngineError(data.error.message, data.error.code))
      else return
      waiting.delete(data.id)
    }
    let last = 0
    /**
     * @param {string} op @param {object} params
     * @param {{ transfer?: Transferable[], onProgress?: (p: Progress) => void }} [options]
     * @returns {Promise<any>}
     */
    const ask = (op, params, { transfer = [], onProgress } = {}) =>
      new Promise((resolve, reject) => {
        if (!worker) return reject(new EngineError('O motor foi encerrado.', CRASHED))
        const id = ++last
        waiting.set(id, { resolve, reject, onProgress })
        worker.postMessage({ v: 2, id, op, params }, transfer)
      })
    await ask('hello', { protocol: { major: 2 }, client: { name: 'fatia-aberta', version: '1' } })
    await ask('load', { variant })
    /** O perfil pronto para o motor, lido uma vez só. */
    /** @type {Map<string, Config[]>} */
    const profiles = new Map()
    /** @param {Profile} profile @returns {Promise<Config[]>} */
    const configs = async ({ id, revision, custom = '', presets }) => {
      const key = `${id} r${revision} ${custom}`
      let found = profiles.get(key)
      if (!found) {
        // O perfil pode ser de um OrcaSlicer mais novo que o do motor, que traduz os nomes que mudaram.
        const normal = await ask('profiles.normalize', {
          presets: (await presets()).map((config) => ({ type: config.type, config })),
        })
        found = normal.presets.map((/** @type {any} */ p) => p.config)
        profiles.set(key, /** @type {Config[]} */ (found))
      }
      return /** @type {Config[]} */ (found)
    }
    watch.stop()
    ready = true
    return {
      variant,
      alive: () => worker !== null,
      /**
       * Fatia uma mesa. As malhas já vêm no lugar e são entregues ao motor, sem cópia.
       * @param {Float32Array[]} pieces @param {{ profile: Profile, support: boolean, onProgress?: (p: Progress) => void }} options
       * @returns {Promise<SliceResult>}
       */
      slice: async (pieces, { profile, support, onProgress }) => {
        const [machine, process, filament] = await configs(profile)
        return ask(
          'slice',
          {
            configs: {
              machine,
              process: {
                ...process,
                curr_bed_type: profile.plate,
                enable_support: support ? '1' : '0',
              },
              filaments: [filament],
            },
            objects: pieces.map((positions, i) => ({
              name: `peca-${i + 1}`,
              mesh: { positions },
            })),
            output: { toolpaths: false },
          },
          { transfer: pieces.map((p) => /** @type {ArrayBuffer} */ (p.buffer)), onProgress },
        )
      },
      close: (
        reason = /** @type {unknown} */ (new EngineError('O motor foi encerrado.', CRASHED)),
      ) => end(reason),
    }
  } catch (error) {
    end(error)
    signal.throwIfAborted()
    throw error instanceof StartError
      ? error
      : new StartError('O motor não abriu.', { cause: error })
  } finally {
    // Daqui em diante, quem usa o motor decide quando encerrá-lo.
    either.removeEventListener('abort', abort)
  }
}

/**
 * O Safari e todo navegador de iPhone. Neles, o cálculo com várias linhas às vezes derruba a página
 * inteira, por um defeito do compilador de WebAssembly do WebKit. Veja docs/precisao.md.
 */
const webkit = () => navigator.vendor.startsWith('Apple')

/**
 * Abre o motor com várias linhas, tenta de novo e, se persistir, usa o modo de uma linha.
 * @param {{ signal: AbortSignal, single?: boolean, onAttempt?: (attempt: number, variant: Variant) => void, onDownload?: (share: number | null) => void }} options
 */
export async function start({ signal, single = false, onAttempt, onDownload }) {
  /** @type {Variant[]} */
  const attempts =
    single || webkit() || !globalThis.crossOriginIsolated ? ['st', 'st'] : ['mt', 'mt', 'st']
  for (let i = 0; ; i++) {
    const variant = attempts[i]
    onAttempt?.(i + 1, variant)
    try {
      return { engine: await open({ variant, signal, onDownload }), attempt: i + 1 }
    } catch (error) {
      if (signal.aborted || i === attempts.length - 1) throw error
    }
  }
}
