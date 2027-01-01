// Do modelo à estimativa: início do motor, limite de tempo, cancelamento e troca de modo.
import { deadline } from './deadline.js'
import { CRASHED, EngineError, OUT_OF_MEMORY, start } from './engine.js'
import { place } from './plate.js'

/** Limite de cada cálculo, sem contar o download do motor, em ms. */
export const LIMIT = 60_000

export class TimedOut extends Error {}
export class Cancelled extends Error {}

/** @typedef {{ kind: 'start', attempt: number, variant: 'mt' | 'st' } | { kind: 'download', share: number | null } | { kind: 'slice', percent: number }} Stage */
/** @typedef {{ name: 'salva' | 'maior-face' | 'ajustada', turn: import('./pose.js').Turn, scale: number }} Pose A posição e o tamanho: 1 é o do arquivo. */
/** @typedef {{ code: string, size: number[], triangles: number, pose: Pose }} Piece A peça calculada. */
/** @typedef {{ variant: 'mt' | 'st', attempt: number, ms: number, startMs: number, heap: number | null, repeated?: boolean }} Run */
/** @typedef {{ printer: import('./profile.js').Printer, seconds: number, grams: number, copies: number, support: boolean, warnings: import('./engine.js').Warning[], piece: Piece, run: Run }} Estimate */

const positive = (/** @type {unknown} */ n) =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null

export function createEstimator() {
  /** @type {import('./engine.js').Engine | null} */
  let engine = null
  // Uma falta de memória com várias linhas se repetiria: o modo de uma linha vale até recarregar.
  let single = false
  /** O que já foi calculado nesta visita. O motor é sempre o mesmo dela. */
  /** @type {Map<string, Estimate>} */
  const known = new Map()

  /**
   * @param {{ printer: import('./profile.js').Printer, presets: () => Promise<any[]>, model: import('./stl.js').Model, pose: Pose, centers: [number, number][], support: boolean }} job
   * @param {{ signal: AbortSignal, onStage: (stage: Stage) => void }} options
   * @returns {Promise<Estimate>}
   */
  return async function estimate(
    { printer, presets, model, pose, centers, support },
    { signal, onStage },
  ) {
    const { code, size, triangles } = model
    const key = [
      printer.id,
      printer.revision,
      printer.custom,
      code,
      pose.turn,
      pose.scale,
      centers.length,
      support,
    ].join()
    const same = known.get(key)
    if (same) return { ...same, run: { ...same.run, repeated: true } }
    let budget = LIMIT
    for (;;) {
      let attempt = 1
      const began = performance.now()
      if (!engine?.alive()) {
        const opened = await start({
          signal,
          single,
          onAttempt: (n, variant) => onStage({ kind: 'start', attempt: n, variant }),
          onDownload: (share) => onStage({ kind: 'download', share }),
        })
        engine = opened.engine
        attempt = opened.attempt
      }
      const now = engine
      const startMs = performance.now() - began
      signal.throwIfAborted()
      onStage({ kind: 'slice', percent: 0 })
      // O motor não sabe parar no meio de uma peça. Encerrar o Worker para na hora.
      const cancel = () => now.close(signal.reason)
      signal.addEventListener('abort', cancel)
      const clock = deadline(budget, () => now.close(new TimedOut()))
      const from = performance.now()
      try {
        const result = await now.slice(place(model, centers, printer.bed), {
          profile: { ...printer, presets },
          support,
          onProgress: ({ percent }) => onStage({ kind: 'slice', percent }),
        })
        const seconds = positive(result.stats.printTimeSeconds)
        const grams = positive(result.stats.filamentG)
        // Um valor ausente nunca vira zero.
        if (seconds === null || grams === null)
          throw new EngineError('O motor não informou o tempo ou o peso.', CRASHED)
        /** @type {Estimate} */
        const estimate = {
          printer,
          seconds,
          grams,
          copies: centers.length,
          support,
          warnings: result.warnings,
          piece: { code, size, triangles, pose },
          run: {
            variant: now.variant,
            attempt,
            ms: performance.now() - from,
            startMs,
            heap: result.heapBytes ?? null,
          },
        }
        known.set(key, estimate)
        return estimate
      } catch (error) {
        const fatal = error instanceof EngineError && [CRASHED, OUT_OF_MEMORY].includes(error.code)
        if (fatal) now.close()
        if (!fatal || now.variant === 'st') throw error
        single = true
        budget = clock.left()
      } finally {
        clock.stop()
        signal.removeEventListener('abort', cancel)
      }
    }
  }
}
