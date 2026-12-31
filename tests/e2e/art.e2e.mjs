import { expect, test } from '@playwright/test'

/** Largura e altura de um PNG, lidas do cabeçalho dele. */
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)]

for (const path of ['/', '/licencas/', '/nao-existe'])
  test(`o ícone abre em ${path}`, async ({ page, request }) => {
    await page.goto(path)
    const icons = await page
      .locator('link[rel=icon], link[rel=apple-touch-icon]')
      .evaluateAll((all) => all.map((l) => [l.getAttribute('href'), l.getAttribute('sizes')]))
    expect(icons.map(([, sizes]) => sizes)).toEqual(['32x32', '192x192', '180x180'])
    for (const [href, sizes] of icons) {
      const response = await request.get(href)
      expect(response.headers()['content-type']).toBe('image/png')
      expect(size(await response.body()).join('x')).toBe(sizes)
    }
  })

test('o link compartilhado leva título, descrição e imagem', async ({ page, request }) => {
  await page.goto('/')
  const meta = (name) => page.locator(`meta[property="og:${name}"]`).getAttribute('content')
  expect(await meta('title')).toBe(await page.title())
  expect(await meta('description')).toBe(
    await page.locator('meta[name=description]').getAttribute('content'),
  )
  const image = new URL(await meta('image'))
  expect(image.protocol).toBe('https:')
  const response = await request.get(image.pathname)
  expect(response.headers()['content-type']).toBe('image/png')
  const body = await response.body()
  expect(size(body)).toEqual([1200, 630])
  // Aplicativos de conversa deixam de mostrar imagens pesadas.
  expect(body.length).toBeLessThan(300_000)
  expect([await meta('image:width'), await meta('image:height')]).toEqual(['1200', '630'])
})

test('o símbolo aparece ao lado do nome sem virar texto para o leitor de tela', async ({
  page,
}) => {
  await page.goto('/')
  const symbol = page.locator('.brand img')
  await expect(symbol).toHaveAttribute('alt', '')
  expect(await symbol.evaluate((img) => img.naturalWidth)).toBe(192)
})
