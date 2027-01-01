import { expect, test } from '@playwright/test'
import { calculate, choose, measured, read, upload } from './page.mjs'

const overflow = (page) =>
  page.evaluate(() => ({
    page: document.documentElement.scrollWidth - innerWidth,
    out: [...document.querySelectorAll('body *')]
      .filter((e) => {
        const box = e.getBoundingClientRect()
        return box.width > 1 && (box.right > innerWidth + 0.5 || box.left < -0.5)
      })
      .map((e) => e.id || e.tagName),
  }))

for (const colorScheme of ['light', 'dark'])
  test.describe(`a 320 px, tema ${colorScheme}`, () => {
    test.use({ viewport: { width: 320, height: 640 }, colorScheme })
    test('nada passa da borda e os alvos de toque têm tamanho', async ({ page }, info) => {
      await page.goto('/')
      expect(await overflow(page)).toEqual({ page: 0, out: [] })
      const file = upload('S1')
      await page
        .getByLabel('Escolher arquivo STL')
        .setInputFiles({ ...file, name: `${'nome-muito-comprido-'.repeat(8)}.stl` })
      await page.getByLabel('Usar suporte').check()
      await calculate(page)
      await read(page)
      await page.getByText('Detalhes do cálculo').click()
      expect(await overflow(page)).toEqual({ page: 0, out: [] })
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'button, summary, .button, select, input:not([type=file]), footer a',
          ),
        ]
          .filter((e) => e.checkVisibility() && Math.min(e.offsetHeight, e.offsetWidth) < 24)
          .map((e) => e.id || e.textContent),
      )
      expect(small).toEqual([])
      await page.screenshot({ path: info.outputPath('320.png'), fullPage: true })
      await page.getByLabel('Sua impressora').selectOption('nova')
      await page.getByText('Salvar ou abrir uma cópia dos meus perfis').click()
      expect(await overflow(page)).toEqual({ page: 0, out: [] })
      await page.getByLabel('Começar de').selectOption('creality-ender-3-v3-se-0.4-pla-0.20')
      await page.getByRole('button', { name: 'Criar perfil personalizado' }).click()
      await page.locator('#own-nozzle').fill('7')
      expect(await overflow(page)).toEqual({ page: 0, out: [] })
      // Cada campo do perfil tem nome, e nenhum nome se repete.
      const names = await page
        .locator('#own')
        .locator('input[type=text], input[type=number], select')
        .evaluateAll((all) => all.map((e) => e.labels?.[0]?.textContent))
      expect(names.every(Boolean)).toBe(true)
      expect(new Set(names).size).toBe(names.length)
      await page.screenshot({ path: info.outputPath('perfil-320.png'), fullPage: true })
      await page.goto('/licencas/')
      expect(await overflow(page)).toEqual({ page: 0, out: [] })
    })
  })

test('o fluxo inteiro funciona só com o teclado', async ({ page, browserName }) => {
  // No WebKit do Mac, o Tab só passa por botões com a tecla Option.
  const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab'
  await page.goto('/')
  for (const id of ['printer', 'mine', 'file']) {
    await page.keyboard.press(tab)
    await expect(page.locator(`#${id}`)).toBeFocused()
  }
  const outlined = await page
    .locator('.drop .button')
    .evaluate((e) => getComputedStyle(e).outlineStyle)
  expect(outlined).toBe('solid')
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Space')
  await (await chooser).setFiles(upload('M2'))
  await expect(page.locator('#name')).toHaveText('M2.stl')
  // A posição inteira também: desenho, lado apoiado, giro, tamanho e desfazer.
  for (const id of ['camera', 'face', 'step']) {
    await page.keyboard.press(tab)
    await expect(page.locator(`#${id}`)).toBeFocused()
  }
  for (const axis of ['x', 'y', 'z']) {
    await page.keyboard.press(tab)
    await expect(page.locator(`[data-turn=${axis}]`)).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await expect(page.locator('#face')).toHaveValue('-1')
  await page.keyboard.press(tab)
  await expect(page.locator('#percent')).toBeFocused()
  await page.keyboard.press(tab)
  await expect(page.locator('#undo')).toBeFocused()
  await page.keyboard.press('Enter')
  // O botão desligou, e o foco volta ao começo da posição.
  await expect(page.locator('#face')).toBeFocused()
  await expect(page.locator('#face')).toHaveValue('salva')
  for (let i = 0; i < 6; i++) await page.keyboard.press(tab)
  await expect(page.locator('#copies')).toBeFocused()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('4')
  await page.keyboard.press(tab)
  await expect(page.locator('#support')).toBeFocused()
  await page.keyboard.press(tab)
  await expect(page.locator('#run')).toBeFocused()
  await page.keyboard.press('Enter')
  expect((await read(page)).segundos).toBe(String(measured.M2.seconds))
  // O foco vai ao resultado, e o próximo passo é o texto.
  await page.keyboard.press(tab)
  await expect(page.locator('#text')).toBeFocused()
  await page.keyboard.press(tab)
  await page.keyboard.press('Enter')
  await expect(page.locator('#copied')).toHaveText(/copi/i)
})

test('durante o cálculo, o foco fica no Cancelar e volta ao Calcular', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'D2')
  await calculate(page)
  await expect(page.locator('#cancel')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#run')).toBeFocused()
})
