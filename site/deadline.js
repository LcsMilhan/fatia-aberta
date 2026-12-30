const TICK = 250

/**
 * Prazo que só conta o tempo com a página ativa: um celular bloqueado congela a página e o motor
 * juntos, e a pausa não pode valer como demora do cálculo.
 * @param {number} limit em ms @param {() => void} expire
 */
export function deadline(limit, expire) {
  let left = limit
  let last = performance.now()
  const timer = setInterval(() => {
    const now = performance.now()
    left -= Math.min(now - last, 4 * TICK)
    last = now
    if (left > 0) return
    clearInterval(timer)
    expire()
  }, TICK)
  return {
    /** Recomeça a contar, com outro limite se for dado. */
    restart(next = limit) {
      left = next
      last = performance.now()
    },
    left: () => left,
    stop: () => clearInterval(timer),
  }
}
