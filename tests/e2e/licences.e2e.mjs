import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const engine = JSON.parse(
  readFileSync(new URL('../../engine/engine.json', import.meta.url), 'utf8'),
)
const manifest = JSON.parse(
  readFileSync(new URL('../../engine/files/manifest.json', import.meta.url), 'utf8'),
)

test('as licenças e a fonte da versão distribuída estão a um clique', async ({ page, request }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Licenças e código-fonte' }).click()
  const links = await page
    .locator('main a')
    .evaluateAll((all) => all.map((a) => a.getAttribute('href')))
  for (const path of links.filter((href) => href.startsWith('/'))) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    if (/LICENSE|NOTICE|\.md$/.test(path))
      expect(response.headers()['content-type'], path).toBe('text/plain; charset=utf-8')
  }
  for (const name of ['LICENSE', 'NOTICE', 'SOURCE.md', 'THIRD-PARTY-NOTICES.md'])
    expect(links).toContain(`/motor/${engine.version}/${name}`)
  // Os endereços da página são os que o próprio motor declara.
  const { source, orca } = manifest
  for (const part of [source.bundle, source.orca, source.thirdParty])
    expect(links).toContain(part.url)
  // A cópia guardada neste repositório é a da mesma versão.
  expect(links).toContain(
    `https://github.com/LcsMilhan/fatia-aberta/releases/tag/fonte-motor-${engine.version}`,
  )
  expect(links).toContain(`${source.url}/tree/${source.commit}`)
  expect(links).toContain(`${orca.repository}/tree/${orca.commit}`)
})

test('um endereço errado responde 404', async ({ page }) => {
  const response = await page.goto('/motor/9.9.9/engine-mt.wasm')
  expect(response.status()).toBe(404)
  await expect(page.getByRole('link', { name: 'Ir para a Fatia Aberta' })).toBeVisible()
})
