import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { arrange } from '../../site/plate.js'
import { PRINTERS } from '../../site/profile.js'
import { bed as area } from '../cases.mjs'
import { loft, stl } from '../mesh.mjs'
import { calculate, read } from './page.mjs'

/** A Bambu Lab A1, em que o suporte foi medido. */
const bed = { ...area, blocked: [] }
const [{ id }] = PRINTERS

const box = (x, y, z) => [
  [-x / 2, -y / 2, z],
  [x / 2, -y / 2, z],
  [x / 2, y / 2, z],
  [-x / 2, y / 2, z],
]
/** Um pé estreito com um tampo por cima, que precisa de suporte. */
const table = (x, y) => [...loft([box(14, 14, 0), box(14, 14, 12), box(x, y, 12), box(x, y, 15)])]

/**
 * O que é impresso em cada mesa, pelo G-code: o canto de cada trecho de peça e de suporte. A página
 * não pede o G-code ao motor, e por isso o teste troca essa opção.
 */
async function printed(page, mesh, centers) {
  const source = readFileSync(new URL('../../site/engine.js', import.meta.url), 'utf8')
  const asking = source.replace('toolpaths: false', 'toolpaths: false, gcode: true')
  expect(asking).not.toBe(source)
  await page.route('**/engine.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: asking }),
  )
  await page.goto('/')
  return page.evaluate(
    async ({ mesh, centers, id, bed }) => {
      const { start } = await import('/engine.js')
      const { place } = await import('/plate.js')
      const { measure } = await import('/stl.js')
      const { presetsOf, printerOf } = await import('/profile.js')
      const printer = printerOf(id)
      const { engine } = await start({ signal: new AbortController().signal })
      const model = measure(Float32Array.from(mesh))
      const { gcode, warnings } = await engine.slice(place(model, centers, bed), {
        profile: { ...printer, presets: () => presetsOf(printer.id) },
        support: true,
      })
      engine.close()
      const text = typeof gcode === 'string' ? gcode : new TextDecoder().decode(gcode)
      const at = { X: 0, Y: 0 }
      const reach = {}
      let part = ''
      for (const line of text.split('\n')) {
        part = line.match(/^; ?FEATURE: ?(.+)/)?.[1].trim() ?? part
        if (!/^G[123] /.test(line)) continue
        for (const [, axis, n] of line.matchAll(/([XY])(-?[\d.]+)/g)) at[axis] = Number(n)
        // As rotinas de início e fim da impressora limpam o bico fora da mesa.
        if (part === 'Custom' || !/E\.?\d/.test(line)) continue
        reach[part] ??= { min: [1e9, 1e9], max: [-1e9, -1e9] }
        const { min, max } = reach[part]
        for (const [k, n] of [at.X, at.Y].entries()) {
          min[k] = Math.min(min[k], n)
          max[k] = Math.max(max[k], n)
        }
      }
      return { reach, warnings: warnings.map((w) => w.kind) }
    },
    { mesh, centers, id, bed },
  )
}

test('o suporte de uma peça no canto não sai da mesa', async ({ page }) => {
  const size = [120, 16]
  const free = await printed(page, table(...size), [[0, 0]])
  const corner = await printed(page, table(...size), [
    [(bed.x - size[0]) / 2, (bed.y - size[1]) / 2],
  ])
  // Longe da borda, a árvore se espalha para fora da peça. É isso que a borda precisa cortar.
  expect(free.reach.Support.max[1]).toBeGreaterThan(bed.y / 2 + size[1] / 2 + 3)
  expect(Object.keys(corner.reach)).toContain('Support')
  for (const { min, max } of Object.values(corner.reach)) {
    expect(Math.min(...min)).toBeGreaterThanOrEqual(0)
    expect(max[0]).toBeLessThanOrEqual(bed.x)
    expect(max[1]).toBeLessThanOrEqual(bed.y)
  }
})

test('o suporte cabe na peça que ocupa a mesa de ponta a ponta', async ({ page }) => {
  const { reach } = await printed(page, table(bed.x, 20), [[0, 0]])
  expect(reach.Support.max[0]).toBeGreaterThan(bed.x - 5)
  for (const { min, max } of Object.values(reach)) {
    expect(min[0]).toBeGreaterThanOrEqual(0)
    expect(max[0]).toBeLessThanOrEqual(bed.x)
  }
})

test('o suporte de uma cópia não entra na outra, ou a recusa diz o que fazer', async ({ page }) => {
  const size = [60, 16, 15]
  const { reach, warnings } = await printed(page, table(60, 16), arrange(size, 2, true, bed))
  expect(Object.keys(reach)).toContain('Support')
  expect(warnings).not.toContain('gcode_overlap')
  // Com a mesa cheia elas ficam mais perto. Aqui os suportes se cruzam, e o motor não aceita.
  const refused = await printed(page, table(60, 16), arrange(size, 2, false, bed)).catch(
    (e) => e.message,
  )
  expect(refused).toContain('gcode path conflicts')
  expect(
    await page.evaluate(async () => {
      const { EngineError } = await import('/engine.js')
      return (await import('/report.js')).explain(
        new EngineError('Found gcode path conflicts', -101),
      )
    }),
  ).toContain('ou os suportes delas')
})

test('na página, duas peças baixas com suporte ficam longe o bastante para o motor aceitar', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByLabel('Escolher arquivo STL').setInputFiles({
    name: 'mesa.stl',
    mimeType: 'model/stl',
    buffer: Buffer.from(stl(Float32Array.from(table(60, 16)))),
  })
  await page.getByLabel('Lado apoiado na mesa').selectOption('salva')
  await page.getByLabel('Usar suporte').check()
  await page.getByLabel('Cópias na mesa').fill('2')
  await calculate(page)
  expect((await read(page)).copias).toBe('2')
})
