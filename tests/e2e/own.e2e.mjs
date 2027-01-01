import { expect, test } from '@playwright/test'
import { visitor } from '../visitor.mjs'
import { calculate, choose, detail, measured, read } from './page.mjs'

test.use({ storageState: visitor('http://127.0.0.1:4417') })

const values = {
  ...{ maker: 'Oficina', model: 'Caseira 1', firmware: 'klipper', x: '235', y: '230', z: '240' },
  ...{ nozzle: '0.6', material: 'PETG', density: '1.27', nozzleTemp: '245', bedTemp: '75' },
  ...{ flow: '0.95', maxFlow: '15', layer: '0.3', firstLayer: '0.3', width: '0.65' },
  ...{ walls: '3', top: '4', bottom: '4', infill: '20', support: 'normal(auto)' },
  ...{ outerSpeed: '80', innerSpeed: '120', infillSpeed: '150', topSpeed: '70' },
  ...{ firstSpeed: '40', travelSpeed: '250', acceleration: '3000', outerAcceleration: '1500' },
  ...{ maxSpeed: '300', maxAccelerationX: '5000', maxAccelerationY: '4000' },
}
const list = (page) => page.getByLabel('Sua impressora', { exact: true })
const run = (page) => page.getByRole('button', { name: 'Calcular' })
const probe = (page) => page.getByRole('button', { name: 'Testar no motor' })
const status = (page) => page.locator('#own-status')

async function create(page, base = '') {
  await page.goto('/')
  await list(page).selectOption({ label: 'Minha impressora não aparece' })
  await page.getByLabel('Começar de').selectOption(base)
  await page.getByRole('button', { name: 'Criar perfil personalizado' }).click()
  await expect(page.locator('#own-title')).toBeFocused()
}
async function type(page, entries) {
  for (const [id, value] of Object.entries(entries)) {
    const field = page.locator(`#own-${id}`)
    if (await field.evaluate((e) => e.tagName === 'SELECT')) await field.selectOption(value)
    else await field.fill(value)
  }
}
async function review(page) {
  for (const box of await page.getByLabel('Conferi os valores deste passo').all()) await box.check()
}
const accepted = (page) =>
  expect(status(page)).toHaveText(/^O motor aceitou este perfil/, { timeout: 60_000 })

test('do zero: incompleto não calcula, aceito calcula com aviso, e o texto espera a conferência', async ({
  page,
}) => {
  await create(page)
  await choose(page, 'C0')
  await expect(status(page)).toHaveText(
    'Falta preencher: Fabricante, Modelo, Firmware, Largura da mesa (X), Profundidade da mesa (Y), Altura máxima (Z) e mais 26.',
  )
  await expect(run(page)).toBeDisabled()
  await expect(probe(page)).toBeDisabled()
  await expect(page.locator('#stage')).toHaveText(
    'Termine o perfil da sua impressora para calcular.',
  )

  // O rascunho pela metade continua aqui depois de recarregar.
  await type(page, { maker: values.maker, model: values.model, nozzle: '9' })
  await expect(page.locator('#own-nozzle-error')).toHaveText('Use de 0,1 a 2 mm.')
  await page.reload()
  await expect(list(page).locator('option:checked')).toHaveText('Oficina Caseira 1, rascunho')
  await expect(page.locator('#unproven')).toHaveText(
    'Perfil personalizado · não validado em oficina',
  )
  await page.getByRole('button', { name: 'Ver ou mudar o perfil' }).click()
  await expect(page.locator('#own-nozzle')).toHaveValue('9')

  await type(page, values)
  await expect(status(page)).toHaveText('Falta conferir os passos 1, 2 e 3.')
  await review(page)
  await expect(status(page)).toHaveText('Tudo preenchido e conferido. Falta o teste no motor.')
  await expect(run(page)).toBeDisabled()
  await probe(page).click()
  await accepted(page)

  await choose(page, 'C0')
  await expect(page.locator('#profile-facts')).toContainText('235 × 230 × 240 mm')
  await calculate(page)
  await expect(page.getByRole('heading', { name: 'Resultado da mesa' })).toBeVisible()
  await expect(page.locator('#verify-unproven')).toBeVisible()
  await expect(page.getByLabel('Texto para levar a outro programa')).toBeHidden()
  await expect(page.locator('#verified-hint')).toContainText(
    'Oficina Caseira 1, bico de 0,6 mm, PETG, peça de 20 × 20 × 20 mm',
  )
  await page.getByLabel('Conferi este resultado').check()
  const text = await read(page)
  expect(text.perfil).toMatch(/^proprio-[0-9a-f]{8} r1$/)
  expect(text).toMatchObject({
    ...{ impressora: 'Oficina Caseira 1', bico: '0.6', material: 'PETG', camada: '0.3' },
    ...{ validacao: 'nao-validado', base: 'nenhuma' },
  })
  expect(await detail(page, 'Perfil')).toContain('não validado em oficina')

  // Outra quantidade é outro cenário: a conferência não vale mais.
  await page.getByLabel('Cópias na mesa').fill('2')
  await calculate(page)
  await expect(page.getByLabel('Conferi este resultado')).not.toBeChecked()
  await expect(page.getByLabel('Texto para levar a outro programa')).toBeHidden()

  // Mudar o perfil cria a versão 2, que passa por revisão e teste de novo.
  await type(page, { walls: '2' })
  await expect(page.locator('#result')).toBeHidden()
  await expect(run(page)).toBeDisabled()
  await expect(status(page)).toHaveText('Falta conferir o passo 3.')
  await review(page)
  await probe(page).click()
  await accepted(page)
  await calculate(page)
  await page.getByLabel('Conferi este resultado').check()
  expect((await read(page)).perfil).toMatch(/ r2$/)
})

test('a cópia da A1 mostra o que falta conferir e, sem mudanças, calcula como ela', async ({
  page,
}) => {
  await create(page, 'bambu-a1-0.4-pla-0.20')
  await expect(page.locator('#own-nozzle')).toHaveValue('0.4')
  await expect(page.locator('#own-nozzle-from')).toHaveText('Valor da Bambu Lab A1, por conferir.')
  await expect(page.locator('#own')).toContainText('Cópia da Bambu Lab A1, revisão 1.')
  await type(page, { maker: 'Minha', model: 'A1 da bancada' })
  await review(page)
  await expect(page.locator('#own-nozzle-from')).toBeHidden()
  await probe(page).click()
  await accepted(page)
  await choose(page, 'C0')
  await calculate(page)
  await page.getByLabel('Conferi este resultado').check()
  const text = await read(page)
  expect(text.segundos).toBe(String(measured.C0.seconds))
  expect(text['gramas por mesa']).toBe(measured.C0.grams.toFixed(2))
  expect(text).toMatchObject({ validacao: 'nao-validado', base: 'bambu-a1-0.4-pla-0.20 r1' })
})

test('o perfil que o motor recusa diz o campo e não calcula', async ({ page }) => {
  await create(page)
  await type(page, { ...values, layer: '0.45', width: '0.45' })
  await review(page)
  await probe(page).click()
  await expect(status(page)).toHaveText(
    /^O motor recusou este perfil\. Confira o campo Largura da linha\..*Line width too small.*fatiador do computador\.$/,
    { timeout: 60_000 },
  )
  await choose(page, 'C0')
  await expect(run(page)).toBeDisabled()
  await type(page, { width: '0.65' })
  await review(page)
  await probe(page).click()
  await accepted(page)
  await expect(run(page)).toBeEnabled()
})

test('a cópia leva os perfis a outro aparelho, e apagar pede dois toques', async ({
  page,
  browser,
}) => {
  await create(page, 'creality-k1-0.4-pla-0.20')
  await type(page, { maker: 'Minha', model: 'K1 mexida', x: '' })
  await page.getByText('Salvar ou abrir uma cópia dos meus perfis').click()
  const saved = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Salvar cópia' }).click()
  const file = await (await saved).path()

  const other = await browser.newPage({ storageState: { cookies: [], origins: [] } })
  await other.goto('/')
  // Quem usa uma impressora da lista não vê a parte dos perfis.
  await expect(other.locator('#own-copy')).toBeHidden()
  await list(other).selectOption({ label: 'Minha impressora não aparece' })
  await other.getByText('Salvar ou abrir uma cópia dos meus perfis').click()
  await other.getByLabel('Abrir cópia').setInputFiles({
    ...{ name: 'outro.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') },
  })
  await expect(other.locator('#own-copied')).toHaveText(/não é uma cópia de perfis/)
  await other.getByLabel('Abrir cópia').setInputFiles(file)
  await expect(other.locator('#own-copied')).toHaveText('Um perfil entrou em Meus perfis.')
  await other.getByLabel('Abrir cópia').setInputFiles(file)
  await expect(other.locator('#own-copied')).toHaveText('Os perfis deste arquivo já estão aqui.')
  await list(other).selectOption({ label: 'Minha K1 mexida, rascunho' })
  await expect(other.locator('#profile-hint')).toHaveText('Falta preencher: Largura da mesa (X).')

  await other.getByRole('button', { name: 'Apagar perfil' }).click()
  await other.getByRole('button', { name: /^Apagar mesmo/ }).click()
  await expect(list(other)).toHaveValue('')
  await expect(list(other)).not.toContainText('K1 mexida')
  await other.reload()
  await expect(list(other)).not.toContainText('K1 mexida')
  await other.close()
})
