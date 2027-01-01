import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { control, negatives, trials } from '../cases.mjs'
import { stl } from '../mesh.mjs'

/** Tempo, peso e medidas de cada caso no Muon3D 0.6.0-m1.9, medidos fora desta página. */
export const measured = JSON.parse(
  readFileSync(new URL('../measured.json', import.meta.url), 'utf8'),
)
const all = [control, ...trials, ...negatives]
export const find = (id) => all.find((t) => t.id === id)

export function upload(id) {
  const trial = find(id)
  const bytes = trial.file ? trial.file() : stl(trial.mesh(), trial.name)
  return { name: `${id}.stl`, mimeType: 'model/stl', buffer: Buffer.from(bytes) }
}
/** Escolhe e confirma uma impressora da lista. */
export async function pick(page, id = 'bambu-a1-0.4-pla-0.20') {
  await page.getByLabel('Sua impressora').selectOption(id)
  await page.getByLabel('É a minha').check()
}
/** Escolhe o arquivo de um caso e preenche cópias e suporte. */
export async function choose(page, id) {
  const trial = find(id)
  await page.getByLabel('Escolher arquivo STL').setInputFiles(upload(id))
  await expect(page.locator('#name')).toHaveText(`${id}.stl`)
  await page.getByLabel('Cópias na mesa').fill(String(trial.at?.length ?? 1))
  await page.getByLabel('Usar suporte').setChecked(!!trial.support)
}
export const calculate = (page) => page.getByRole('button', { name: 'Calcular' }).click()

/** O texto para copiar, lido como outro programa leria. */
export async function read(page) {
  await expect(page.getByRole('heading', { name: 'Resultado da mesa' })).toBeVisible({
    timeout: 75_000,
  })
  const text = await page.getByLabel('Texto para levar a outro programa').inputValue()
  return Object.fromEntries(text.split('\n').map((line) => line.split(/: (.*)/).slice(0, 2)))
}
export const detail = (page, name) =>
  page.locator('#details div').filter({ hasText: name }).locator('dd').textContent()
