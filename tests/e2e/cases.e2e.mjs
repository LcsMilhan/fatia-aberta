import { expect, test } from '@playwright/test'
import { control, trials } from '../cases.mjs'
import { calculate, choose, detail, measured, read, upload } from './page.mjs'

for (const { id, name, at, support } of [control, ...trials])
  test(`${id} (${name}) dá o tempo e o peso medidos`, async ({ page, browserName }) => {
    await page.goto('/')
    await choose(page, id)
    await calculate(page)
    expect(await read(page)).toEqual({
      'fatia-aberta': '1',
      segundos: String(measured[id].seconds),
      'gramas por mesa': measured[id].grams.toFixed(2),
      copias: String(at?.length ?? 1),
      perfil: `bambu-a1-0.4-pla-0.20 r1${support ? ' + suporte' : ''}`,
      motor: 'Muon3D 0.6.0-m1.9',
      avisos: 'mesa-quente',
      medidas: measured[id].size.map((n) => n.toFixed(2)).join(' x '),
      triangulos: String(measured[id].faces),
      posicao: 'salva',
      malha: expect.stringMatching(/^[0-9a-f]{12}$/),
      impressora: 'Bambu Lab A1',
      bico: '0.4',
      material: 'PLA',
      camada: '0.2',
    })
    expect(await detail(page, 'Modo')).toBe(
      browserName === 'webkit' ? 'uma linha' : 'várias linhas',
    )
  })

const refusals = {
  N1: /incompleto/,
  N2: /coordenada inválida/,
  N3: /não tem volume/,
  N6: /limite é 550\.000/,
}
for (const [id, reason] of Object.entries(refusals))
  test(`${id} é recusado antes do motor`, async ({ page }) => {
    const asked = []
    page.on('request', (r) => asked.push(new URL(r.url()).pathname))
    await page.goto('/')
    await page.getByLabel('Escolher arquivo STL').setInputFiles(upload(id))
    await expect(page.locator('#refused')).toHaveText(reason)
    await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
    expect(asked.filter((path) => path.startsWith('/motor/'))).toEqual([])
  })

test('N4 e N5: o motor recusa peça fora da mesa e cópias sobrepostas', async ({ page }) => {
  await page.goto('/')
  // A página centraliza a peça e separa as cópias. Aqui as malhas vão ao motor já fora do lugar.
  const said = await page.evaluate(async () => {
    const { start } = await import('/engine.js')
    const { place } = await import('/plate.js')
    const { explain } = await import('/report.js')
    const { readStl, measure } = await import('/stl.js')
    const lines = ['solid cubo']
    const p = (i) => [i & 1 ? 20 : 0, i & 2 ? 20 : 0, i & 4 ? 20 : 0].join(' ')
    for (const face of [
      '021',
      '123',
      '456',
      '576',
      '014',
      '154',
      '263',
      '367',
      '042',
      '246',
      '135',
      '375',
    ])
      lines.push('facet', ...[...face].map((c) => `vertex ${p(Number(c))}`), 'endfacet')
    const cube = measure(
      readStl(new TextEncoder().encode([...lines, 'endsolid'].join('\n')).buffer),
    )
    const { presetsOf, PRINTERS } = await import('/profile.js')
    const [printer] = PRINTERS
    const profile = { ...printer, presets: () => presetsOf(printer.id) }
    const { engine } = await start({ signal: new AbortController().signal })
    const refused = (centers) =>
      engine.slice(place(cube, centers, printer.bed), { profile, support: false }).then(
        () => 'aceitou',
        (error) => `${error.code} ${explain(error)}`,
      )
    return [
      cube.closed,
      await refused([[125, 0]]),
      await refused([
        [0, 0],
        [10, 5],
      ]),
    ]
  })
  expect(said[0]).toBe(true)
  expect(said[1]).toMatch(/^-50 .*fora da área/)
  expect(said[2]).toMatch(/^-101 .*perto demais/)
})
