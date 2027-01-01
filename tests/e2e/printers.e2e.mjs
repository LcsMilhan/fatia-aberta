import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { visitor } from '../visitor.mjs'
import { calculate, choose, detail, read, upload } from './page.mjs'

const origin = 'http://127.0.0.1:4417'
const list = (page) => page.getByLabel('Sua impressora')
const mine = (page) => page.getByLabel('É a minha')
const ready = (page) => page.getByRole('button', { name: 'Calcular' })

test.describe('na primeira visita', () => {
  test.use({ storageState: visitor(origin) })

  test('nenhuma impressora vem escolhida, e sem confirmar não há cálculo', async ({ page }) => {
    await page.goto('/')
    await expect(list(page)).toHaveValue('')
    await expect(page.locator('#stage')).toHaveText('Escolha a impressora para começar.')
    await choose(page, 'C0')
    await expect(page.locator('#no-bed')).toBeVisible()
    await expect(ready(page)).toBeDisabled()

    await list(page).selectOption({ label: 'Creality Ender-3 V3 SE, bico de 0,4 mm' })
    await expect(page.locator('#profile-facts')).toContainText('Creality Ender-3 V3 SE')
    await expect(page.locator('#profile-facts')).toContainText('220 × 220 × 250 mm')
    await expect(page.locator('#profile-hint')).toContainText(
      'não serve para: Ender-3 V2, Ender-3 V3, Ender-3 V3 KE',
    )
    await expect(page.locator('#stage')).toHaveText('Confirme a impressora para calcular.')
    await expect(ready(page)).toBeDisabled()
    await mine(page).check()
    await expect(ready(page)).toBeEnabled()

    // A próxima visita começa com a mesma impressora. Trocar pede confirmação de novo.
    await page.reload()
    await expect(list(page)).toHaveValue('creality-ender-3-v3-se-0.4-pla-0.20')
    await expect(mine(page)).toBeChecked()
    await list(page).selectOption({ label: 'Creality Ender-3 V3 KE, bico de 0,4 mm' })
    await expect(mine(page)).not.toBeChecked()
  })

  test('cada modelo parecido aparece com o nome completo', async ({ page }) => {
    await page.goto('/')
    const names = await list(page).locator('option').allTextContents()
    expect(new Set(names).size).toBe(names.length)
    for (const model of ['Ender-3 V3', 'Ender-3 V3 SE', 'Ender-3 V3 KE'])
      expect(names).toContain(`Creality ${model}, bico de 0,4 mm`)
  })
})

test.describe('com uma impressora que saiu da lista', () => {
  test.use({ storageState: visitor(origin, 'creality-ender-3') })
  test('pede para escolher de novo, sem usar outra', async ({ page }) => {
    await page.goto('/')
    await expect(list(page)).toHaveValue('')
    await expect(page.locator('#stage')).toHaveText('Escolha a impressora para começar.')
  })
})

test('trocar a impressora apaga o resultado da outra', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'C0')
  await calculate(page)
  expect((await read(page)).perfil).toBe('bambu-a1-0.4-pla-0.20 r1')
  await list(page).selectOption('creality-k1-0.4-pla-0.20')
  await expect(page.locator('#result')).toBeHidden()
  await mine(page).check()
  await calculate(page)
  expect((await read(page)).perfil).toBe('creality-k1-0.4-pla-0.20 r1')
  await expect(await detail(page, 'Perfil')).toBe(
    'Creality K1, bico de 0,4 mm, PLA, camada de 0,20 mm',
  )
})

test('a peça que não cabe numa impressora pode caber em outra', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Escolher arquivo STL').setInputFiles(upload('C2'))
  await expect(page.locator('#unfit')).toBeHidden()
  await list(page).selectOption('bambu-lab-a1-mini-0.4-pla-0.20')
  await mine(page).check()
  await expect(page.locator('#unfit')).toHaveText(/não cabe na mesa de 180 × 180 × 180 mm/)
  await expect(ready(page)).toBeDisabled()
  await page.getByRole('button', { name: 'Girar para trás, em X' }).click()
  await expect(page.locator('#unfit')).toBeVisible()
  await list(page).selectOption('bambu-lab-p1s-0.4-pla-0.20')
  await expect(page.locator('#unfit')).toBeHidden()
  await expect(page.locator('#view')).toHaveAttribute('aria-label', /área marcada/)
})

/** Tempo e peso de cada impressora nas peças de teste, medidos no motor e no OrcaSlicer de computador. */
const printers = JSON.parse(readFileSync(new URL('../printers.json', import.meta.url), 'utf8'))
// Todos os casos foram medidos. Aqui entram uma peça maciça, uma com furos e uma com suporte.
for (const [id, { cases }] of Object.entries(printers))
  test.describe(id, () => {
    test.use({ storageState: visitor(origin, id) })
    test(`dá o tempo e o peso medidos em ${id}`, async ({ page }) => {
      await page.goto('/')
      await expect(list(page)).toHaveValue(id)
      for (const name of ['C0', 'F2', 'S1']) {
        await choose(page, name)
        await calculate(page)
        const estimate = await read(page)
        expect(estimate.segundos, name).toBe(String(cases[name][0]))
        expect(estimate['gramas por mesa'], name).toBe(cases[name][1].toFixed(2))
        expect(estimate.perfil, name).toBe(`${id} r1${name === 'S1' ? ' + suporte' : ''}`)
      }
    })
  })
