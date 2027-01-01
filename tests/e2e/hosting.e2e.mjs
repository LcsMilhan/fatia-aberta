// O site montado, servido por HTTPS pelo simulador do Cloudflare Pages.
import { spawn } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { calculate, choose, detail, measured, pick, read } from './page.mjs'

const url = 'https://127.0.0.1:4455'
test.use({ ignoreHTTPSErrors: true })

let folder
let server
test.beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'fatia-aberta-pages-'))
  // Uma cópia: o simulador grava arquivos dele ao lado da pasta servida.
  cpSync('dist', join(folder, 'site'), { recursive: true })
  const address = ['--ip', '127.0.0.1', '--port', '4455', '--inspector-port', '0']
  server = spawn(
    resolve('node_modules/.bin/wrangler'),
    ['pages', 'dev', 'site', ...address, '--local-protocol', 'https'],
    {
      cwd: folder,
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: './logs' },
    },
  )
})
test.afterAll(async () => {
  const closed = new Promise((done) => server.once('exit', done))
  process.kill(-server.pid)
  await closed
  rmSync(folder, { recursive: true, force: true })
})

test('na hospedagem, usa várias linhas e manda guardar o motor', async ({ page, request }) => {
  await expect
    .poll(
      () =>
        request.get(url).then(
          (r) => r.status(),
          () => 0,
        ),
      { timeout: 30_000 },
    )
    .toBe(200)
  const headers = async (path) => {
    const response = await request.get(`${url}${path}`)
    return { status: response.status(), ...response.headers() }
  }
  const home = await headers('/')
  expect(home['cross-origin-opener-policy']).toBe('same-origin')
  expect(home['cross-origin-embedder-policy']).toBe('require-corp')
  expect(home['cache-control']).toBe('public, max-age=0, must-revalidate')
  const folderOfEngine = '/motor/0.6.0-m1.9'
  const engine = await headers(`${folderOfEngine}/engine-mt.wasm`)
  expect(engine['content-type']).toBe('application/wasm')
  expect(engine['cache-control']).toBe('public, max-age=31536000, immutable')
  expect((await headers(`${folderOfEngine}/SOURCE.md`))['content-type']).toContain('text/plain')
  const missing = await headers('/motor/9.9.9/engine-mt.wasm')
  expect([missing.status, missing['cache-control']]).toEqual([404, 'no-store'])

  await page.goto(url)
  await pick(page)
  expect(await page.evaluate(() => crossOriginIsolated && isSecureContext)).toBe(true)
  await choose(page, 'P1')
  await calculate(page)
  expect((await read(page)).segundos).toBe(String(measured.P1.seconds))
  expect(await detail(page, 'Modo')).toBe('várias linhas')
})
