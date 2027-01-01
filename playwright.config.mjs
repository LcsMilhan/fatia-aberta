import { defineConfig } from '@playwright/test'
import { visitor } from './tests/visitor.mjs'

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.e2e.mjs',
  // Cada cálculo usa todos os núcleos. Com três ao mesmo tempo, o mais pesado ainda fica longe de 60 s.
  workers: 3,
  fullyParallel: true,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:4417',
    trace: 'retain-on-failure',
    storageState: visitor('http://127.0.0.1:4417', 'bambu-a1-0.4-pla-0.20'),
  },
  webServer: {
    command: 'node tools/build.mjs && node tools/serve.mjs 4417',
    url: 'http://127.0.0.1:4417',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    // O simulador da hospedagem ocupa uma porta fixa e basta uma vez.
    { name: 'firefox', testIgnore: '**/hosting.e2e.mjs', use: { browserName: 'firefox' } },
    { name: 'webkit', testIgnore: '**/hosting.e2e.mjs', use: { browserName: 'webkit' } },
  ],
})
