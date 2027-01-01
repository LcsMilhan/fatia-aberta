import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { serve } from '../../tools/serve.mjs'
import { loft, standing, stl } from '../mesh.mjs'
import { calculate, choose, detail, measured, pick, read, upload } from './page.mjs'

const box = (x, y, z) => {
  const at = (h) => [
    [0, 0, h],
    [x, 0, h],
    [x, y, h],
    [0, y, h],
  ]
  return Buffer.from(stl(loft([at(0), at(z)])))
}
const send = (page, buffer) =>
  page
    .getByLabel('Escolher arquivo STL')
    .setInputFiles({ name: 'peca.stl', mimeType: 'model/stl', buffer })
const cancel = (page) => page.getByRole('button', { name: 'Cancelar' })

test('mostra as medidas, os avisos e nunca fala com outro endereço', async ({ page, baseURL }) => {
  const outside = []
  page.on('request', (r) => {
    if (!r.url().startsWith(`${baseURL}/`) && !/^(blob|data):/.test(r.url())) outside.push(r.url())
    if (r.method() !== 'GET') outside.push(`${r.method()} ${r.url()}`)
  })
  const broken = []
  page.on('console', (m) => m.type() === 'error' && broken.push(m.text()))
  await page.goto('/')
  await choose(page, 'C1')
  await expect(page.locator('#size-x')).toHaveText('90 mm')
  await expect(page.locator('#size-y')).toHaveText('60 mm')
  await expect(page.locator('#size-z')).toHaveText('35 mm')
  await calculate(page)
  await read(page)
  await expect(page.locator('#time')).toHaveText('37 min 24 s')
  await expect(page.locator('#weight')).toHaveText('21,60 g')
  await expect(page.locator('#warnings')).toContainText('A mesa deste perfil é quente para PLA')
  await expect(page.getByRole('heading', { name: 'Resultado da mesa' })).toBeFocused()
  expect(outside).toEqual([])
  expect(broken).toEqual([])
})

test('o texto copiado não leva o nome do arquivo', async ({ page, context, browserName }) => {
  if (browserName === 'chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await choose(page, 'P1')
  await calculate(page)
  await read(page)
  await page.getByRole('button', { name: 'Copiar texto' }).click()
  await expect(page.locator('#copied')).toHaveText(/copi/i)
  const text = await page.getByLabel('Texto para levar a outro programa').inputValue()
  expect(text).not.toContain('P1')
  if (browserName === 'chromium')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text)
})

test('avisa que falta suporte', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'S1')
  await page.getByLabel('Usar suporte').uncheck()
  await calculate(page)
  expect((await read(page)).avisos).toContain('falta-suporte')
  await expect(page.locator('#warnings')).toContainText('Há partes da peça no ar')
})

test('a peça salva em pé já vem deitada, e a posição salva continua disponível', async ({
  page,
}) => {
  await page.goto('/')
  await send(page, Buffer.from(stl(standing())))
  const face = page.getByLabel('Lado apoiado na mesa')
  await expect(face.locator(':checked')).toContainText('Maior face plana')
  await expect(page.locator('#flat-hint')).toContainText('salva quase sem encostar na mesa')
  await expect(page.locator('#size-y')).toHaveText('60 mm')
  await expect(page.locator('#size-z')).toHaveText('3 mm')
  await expect(page.locator('#copies-hint')).toContainText('Cabem até 12')
  await calculate(page)
  const laid = await read(page)
  expect([laid.medidas, laid.posicao]).toEqual(['80.00 x 60.00 x 3.00', 'maior-face'])
  await expect(page.locator('#plate')).toContainText('na maior face plana')

  await face.selectOption('Como foi salva')
  await expect(page.locator('#result')).toBeHidden()
  await expect(page.locator('#size-z')).toHaveText('60 mm')
  await calculate(page)
  await expect(page.locator('#failed')).toContainText('Quase nada da peça encosta na mesa')
  await expect(page.locator('#failed')).not.toContainText('first layer')
  // Com suporte, a posição salva também dá para calcular, e gasta mais.
  await page.getByLabel('Usar suporte').check()
  await expect(page.locator('#failed')).toBeHidden()
  await calculate(page)
  expect(Number((await read(page)).segundos)).toBeGreaterThan(Number(laid.segundos))

  // Outra peça começa do zero, sem herdar a posição anterior.
  await choose(page, 'P1')
  await expect(face).toHaveValue('salva')
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
})

test('com um apoio pequeno, deitar é só uma opção', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'S1')
  const face = page.getByLabel('Lado apoiado na mesa')
  await expect(face).toHaveValue('salva')
  await expect(page.locator('#flat-hint')).toContainText('sobre um lado menor')
  const saved = await page.locator('#size-z').textContent()
  await face.selectOption('0')
  await calculate(page)
  // De tampo para baixo, a mesa em T não precisa de suporte e sai mais rápido.
  expect(Number((await read(page)).segundos)).toBeLessThan(measured.S1.seconds)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator('#size-z')).toHaveText(saved)
})

test('cancela em menos de 1 s e calcula de novo', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'D2')
  await calculate(page)
  await expect(page.locator('#stage')).toHaveText('Fatiando a peça…', { timeout: 30_000 })
  // Medido dentro da página, do toque até ela mudar.
  const waited = await page.evaluate(async () => {
    const stage = document.querySelector('#stage')
    const began = performance.now()
    document.querySelector('#cancel').click()
    while (stage.textContent !== 'Cálculo cancelado.') await new Promise((r) => setTimeout(r, 5))
    return performance.now() - began
  })
  expect(waited).toBeLessThan(1000)
  await expect(page.locator('#result')).toBeHidden()
  await choose(page, 'P1')
  await calculate(page)
  expect((await read(page)).segundos).toBe(String(measured.P1.seconds))
})

test('cancela também durante o download do motor', async ({ page }) => {
  let release = () => {}
  const held = new Promise((r) => {
    release = r
  })
  const site = await serve({ before: (path) => (path.endsWith('.wasm') ? held : null) })
  try {
    await page.goto(site.url)
    await pick(page)
    await choose(page, 'P1')
    await calculate(page)
    await cancel(page).click()
    await expect(page.locator('#stage')).toHaveText('Cálculo cancelado.', { timeout: 1000 })
    release()
    await calculate(page)
    expect((await read(page)).segundos).toBe(String(measured.P1.seconds))
  } finally {
    release()
    site.close()
  }
})

test('mudar cópias ou suporte apaga o resultado antigo', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'P1')
  await calculate(page)
  await read(page)
  await page.getByLabel('Cópias na mesa').fill('2')
  await expect(page.locator('#result')).toBeHidden()
  await calculate(page)
  expect((await read(page)).copias).toBe('2')
  expect(await detail(page, 'Início do motor')).toBe('já estava aberto')
  await page.getByLabel('Usar suporte').check()
  await expect(page.locator('#result')).toBeHidden()
})

test('um cálculo idêntico não é refeito, e a mesma peça leva o mesmo código', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'P1')
  await calculate(page)
  const first = await read(page)
  expect(await detail(page, 'Cálculo')).not.toContain('nesta visita')
  await page.getByLabel('Cópias na mesa').fill('2')
  await calculate(page)
  const two = await read(page)
  expect(two.malha).toBe(first.malha)
  expect(await detail(page, 'Cálculo')).not.toContain('nesta visita')
  // O mesmo modelo, escolhido de novo com outro nome.
  await send(page, upload('P1').buffer)
  await page.getByLabel('Cópias na mesa').fill('1')
  await calculate(page)
  expect(await read(page)).toEqual(first)
  expect(await detail(page, 'Cálculo')).toContain('feito antes nesta visita')
  await choose(page, 'P2')
  await calculate(page)
  expect((await read(page)).malha).not.toBe(first.malha)
})

test('uma peça pequena demais pede confirmação do tamanho antes de calcular', async ({ page }) => {
  await page.goto('/')
  await send(page, box(8, 6, 4))
  const real = page.getByLabel('A peça tem mesmo este tamanho')
  await expect(page.locator('#real-hint')).toContainText('O maior lado tem 8 mm')
  await expect(page.locator('#stage')).toContainText('Confirme o tamanho')
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
  await real.check()
  await calculate(page)
  expect((await read(page)).medidas).toBe('8.00 x 6.00 x 4.00')
  // Desmarcar apaga o resultado, e outra peça pequena pede outra confirmação.
  await real.uncheck()
  await expect(page.locator('#result')).toBeHidden()
  await real.check()
  await send(page, box(7, 6, 4))
  await expect(page.locator('#real-hint')).toContainText('7 mm')
  await expect(real).not.toBeChecked()
  await choose(page, 'P1')
  await expect(real).toBeHidden()
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeEnabled()
  await send(page, box(2540, 500, 50))
  await expect(page.locator('#unfit')).toContainText('exportado em milímetros')
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
})

test('diz o tamanho do primeiro download antes de calcular', async ({ page }) => {
  await page.goto('/')
  const download = page.locator('#download')
  await expect(download).toHaveText('Na primeira vez, o cálculo baixa o motor: cerca de 4 MB.')
  await choose(page, 'P1')
  await expect(download).toBeVisible()
  await calculate(page)
  await read(page)
  await expect(download).toBeHidden()
})

test('explica quando o navegador não tem como calcular', async ({ page }) => {
  // Como no Modo de Bloqueio do iPhone.
  await page.addInitScript(() => Reflect.deleteProperty(globalThis, 'WebAssembly'))
  await page.goto('/')
  await expect(page.locator('#unsupported')).toContainText('Este navegador não consegue')
  await expect(page.locator('#unsupported')).toContainText('Modo de Bloqueio')
  await expect(page.locator('#download')).toBeHidden()
  await choose(page, 'P1')
  await expect(page.locator('#size-x')).toHaveText('40 mm')
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
})

test('um motor que o navegador não abre não vira falta de internet', async ({ page }) => {
  await page.route(/engine-.t\.wasm$/, (route) =>
    route.fulfill({ contentType: 'application/wasm', body: 'isto não é um motor' }),
  )
  await page.goto('/')
  await choose(page, 'P1')
  await calculate(page)
  await expect(page.locator('#failed')).toContainText('Este navegador não consegue abrir o motor', {
    timeout: 60_000,
  })
})

test('interrompe o cálculo aos 60 s', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await choose(page, 'D2')
  await calculate(page)
  await expect(page.locator('#stage')).toHaveText('Fatiando a peça…', { timeout: 30_000 })
  await page.clock.runFor(61_000)
  await expect(page.locator('#failed')).toContainText('passou de 60 segundos')
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeEnabled()
})

test('quando uma linha auxiliar não carrega, tenta de novo e usa o modo de uma linha', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'O WebKit já usa uma linha.')
  let asked = 0
  const never = new Promise(() => {})
  const site = await serve({
    // Em cada tentativa, o primeiro pedido é do motor, e o segundo, de uma linha auxiliar, que fica
    // sem resposta.
    before: (path) => {
      if (path.endsWith('/manifest.json')) asked = 0
      return path.endsWith('/engine-mt.mjs') && ++asked === 2 ? never : null
    },
    cache: 'no-store',
  })
  try {
    await page.goto(site.url)
    await pick(page)
    await choose(page, 'S1')
    await calculate(page)
    await expect(page.locator('#stage')).toContainText('Tentativa 2', { timeout: 30_000 })
    const got = await read(page)
    expect(got.segundos).toBe(String(measured.S1.seconds))
    expect(got['gramas por mesa']).toBe(measured.S1.grams.toFixed(2))
    expect(await detail(page, 'Modo')).toBe('uma linha')
    expect(await detail(page, 'Início do motor')).toContain('tentativa 3')
  } finally {
    site.close()
  }
})

test('sem o motor, explica e deixa tentar de novo', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'P1')
  await page.context().setOffline(true)
  await calculate(page)
  await expect(page.locator('#failed')).toContainText('O motor não abriu', { timeout: 30_000 })
  await page.context().setOffline(false)
  await calculate(page)
  expect((await read(page)).segundos).toBe(String(measured.P1.seconds))
})

test('recusa peça maior que a mesa e cópias que não cabem', async ({ page }) => {
  await page.goto('/')
  await send(page, box(300, 20, 5))
  await expect(page.locator('#unfit')).toContainText('300 × 20 × 5 mm e não cabe na mesa')
  await expect(page.locator('#stage')).toContainText('Gire a peça ou mude o tamanho')
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
  // Na diagonal, ela cabe.
  await page.getByLabel('Girar', { exact: true }).selectOption('45')
  await page.getByRole('button', { name: 'Girar sobre a mesa' }).click()
  await expect(page.locator('#unfit')).toBeHidden()
  await expect(page.locator('#size-x')).toHaveText('226,27 mm')
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeEnabled()
  await send(page, box(100, 100, 5))
  await expect(page.locator('#copies-hint')).toContainText('Cabem até 4')
  for (const wrong of ['5', '0', '1.5', '']) {
    await page.getByLabel('Cópias na mesa').fill(wrong)
    await expect(page.locator('#copies-error')).toContainText('de 1 a 4')
    await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
  }
})

test('girar, mudar o tamanho e desfazer chegam ao cálculo e ao texto copiado', async ({ page }) => {
  await page.goto('/')
  await send(page, box(40, 30, 10))
  const undo = page.getByRole('button', { name: 'Desfazer' })
  const sizes = () => page.locator('#size-x, #size-y, #size-z').allTextContents()
  await expect(undo).toBeDisabled()
  await calculate(page)
  const saved = await read(page)
  expect([saved.posicao, saved.giro, saved.escala]).toEqual(['salva', undefined, undefined])

  await page.getByRole('button', { name: 'Girar para trás' }).click()
  await expect(page.locator('#result')).toBeHidden()
  expect(await sizes()).toEqual(['40 mm', '10 mm', '30 mm'])
  await page.getByLabel('Tamanho (%)').fill('150')
  expect(await sizes()).toEqual(['60 mm', '15 mm', '45 mm'])
  await calculate(page)
  const moved = await read(page)
  expect([moved.medidas, moved.posicao, moved.giro, moved.escala]).toEqual([
    '60.00 x 15.00 x 45.00',
    'ajustada',
    '90 x 0 x 0',
    '150',
  ])
  expect(moved.malha).toBe(saved.malha)
  expect(Number(moved['gramas por mesa'])).toBeGreaterThan(Number(saved['gramas por mesa']))
  await expect(page.locator('#plate')).toContainText('com 150% do tamanho do arquivo')

  // A câmera só muda o desenho: o resultado continua na tela.
  const before = await page.locator('#view').evaluate((c) => c.toDataURL())
  await page.getByLabel('Desenho').selectOption('De cima')
  expect(await page.locator('#view').evaluate((c) => c.toDataURL())).not.toBe(before)
  await expect(page.locator('#result')).toBeVisible()

  // A digitação do tamanho volta de uma vez, e depois o giro.
  await undo.click()
  await expect(page.locator('#result')).toBeHidden()
  await expect(page.getByLabel('Tamanho (%)')).toHaveValue('100')
  expect(await sizes()).toEqual(['40 mm', '10 mm', '30 mm'])
  await undo.click()
  expect(await sizes()).toEqual(['40 mm', '30 mm', '10 mm'])
  await expect(undo).toBeDisabled()
  await calculate(page)
  expect(await read(page)).toEqual(saved)
  expect(await detail(page, 'Cálculo')).toContain('feito antes nesta visita')
})

test('um tamanho que não serve impede o cálculo', async ({ page }) => {
  await page.goto('/')
  await send(page, box(40, 30, 10))
  const size = page.getByLabel('Tamanho (%)')
  for (const wrong of ['', '0', '-5']) {
    await size.fill(wrong)
    await expect(page.locator('#percent-error')).toContainText('maior que zero')
    await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
  }
  await size.fill('1000')
  await expect(page.locator('#unfit')).toContainText('não cabe na mesa')
  await size.fill('100')
  await expect(page.locator('#unfit')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeEnabled()
  // Um modelo em polegadas é corrigido aqui mesmo.
  await send(page, box(2, 1, 0.5))
  await expect(page.locator('#real-hint')).toContainText('2540%')
  await size.fill('2540')
  await expect(page.locator('#size-x')).toHaveText('50,8 mm')
  await expect(page.getByLabel('A peça tem mesmo este tamanho')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeEnabled()
})

test('o desenho mostra a mesa e cada cópia, com texto para o leitor de tela', async ({ page }) => {
  await page.goto('/')
  await send(page, box(40, 30, 10))
  const view = page.locator('#view')
  await expect(view).toHaveAttribute(
    'aria-label',
    /Uma peça de 40 × 30 × 10 mm na mesa de 256 × 256/,
  )
  /** Pontos com a cor cheia da peça. O contorno da mesa é translúcido. */
  const inked = () =>
    view.evaluate((/** @type {HTMLCanvasElement} */ c) => {
      const { data } = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).getImageData(
        0,
        0,
        c.width,
        c.height,
      )
      let n = 0
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 3] === 255 && data[i] - data[i + 2] > 120) n++
      return n
    })
  await page.getByLabel('Desenho').selectOption('De cima')
  const one = await inked()
  expect(one).toBeGreaterThan(200)
  await page.getByLabel('Cópias na mesa').fill('4')
  await expect(view).toHaveAttribute('aria-label', /^4 peças/)
  expect((await inked()) / one).toBeCloseTo(4, 0)
})

test('com a página aberta durante uma troca de versão, pede para recarregar', async ({ page }) => {
  // O leitor do arquivo só é baixado ao escolher o STL, e pode vir de outra versão. Sem o código da
  // peça, a segunda receberia o resultado da primeira. Aconteceu no ensaio de 01/01/2027.
  const source = readFileSync(new URL('../../site/stl-worker.js', import.meta.url), 'utf8')
  const former = source.replace('{ ...mesh, code: await identify(mesh.positions) }', 'mesh')
  expect(former).not.toBe(source)
  await page.goto('/')
  await page.route('**/stl-worker.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: former }),
  )
  await send(page, box(20, 20, 20))
  await expect(page.locator('#refused')).toContainText('Recarregue')
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeDisabled()
  await page.unroute('**/stl-worker.js')
  await page.reload()
  await send(page, box(20, 20, 20))
  await expect(page.getByRole('button', { name: 'Calcular' })).toBeEnabled()
})

test('o arquivo também pode ser arrastado', async ({ page }) => {
  await page.goto('/')
  const { buffer } = upload('P1')
  const data = await page.evaluateHandle(
    (bytes) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], 'arrastado.stl'))
      return transfer
    },
    [...buffer],
  )
  await page.dispatchEvent('main', 'drop', { dataTransfer: data })
  await expect(page.locator('#name')).toHaveText('arrastado.stl')
})

test('na segunda visita, o motor vem do cache do navegador', async ({
  browserName,
  playwright,
}, info) => {
  test.skip(
    browserName === 'webkit',
    'O WebKit não guarda um arquivo de 11 MB. Veja docs/precisao.md.',
  )
  const asked = []
  const site = await serve({ before: (path) => asked.push(path) })
  // Um perfil em disco, como no uso normal: a janela anônima do Chromium não guarda o motor.
  const context = await playwright[browserName].launchPersistentContext(info.outputPath('perfil'))
  try {
    for (const visit of [1, 2]) {
      asked.length = 0
      const page = await context.newPage()
      await page.goto(site.url)
      await pick(page)
      await choose(page, 'P1')
      await calculate(page)
      await read(page)
      await page.close()
      expect(asked.filter((path) => path.endsWith('.wasm'))).toHaveLength(visit === 1 ? 1 : 0)
    }
  } finally {
    await context.close()
    site.close()
  }
})
