// Faz de arte/ as imagens que o site usa, em site/arte/. Rode só quando a arte mudar.
// node tools/art.mjs   Precisa do Chromium do Playwright.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { root } from './engine.mjs'

/** @param {string} name */
const original = (name) =>
  `data:image/png;base64,${readFileSync(join(root, 'arte', name)).toString('base64')}`
const symbol = original('simbolo.png')

// O desenho ocupa esta parte do original de 1024 px. O corte o deixa no centro.
const box = { x: 205, y: 134, width: 703, height: 746 }

/** @param {number} size @param {number} margin parte da altura livre em cada lado @param {string} ground */
function icon(size, margin, ground) {
  const scale = (size * (1 - 2 * margin)) / box.height
  const left = (size - box.width * scale) / 2 - box.x * scale
  const top = size * margin - box.y * scale
  return `<body style="margin:0;background:${ground};overflow:hidden"><img src="${symbol}"
    style="position:absolute;left:${left}px;top:${top}px;width:${1024 * scale}px">`
}

const share = `<body style="margin:0;overflow:hidden;color:#f3efe6;font-family:system-ui,sans-serif">
  <img src="${original('compartilhar.png')}" style="position:absolute;left:0;top:-85px;width:1200px">
  <div style="position:absolute;left:80px;top:0;width:620px;height:630px;display:flex;flex-direction:column;justify-content:center">
    <div style="font-size:92px;font-weight:700;letter-spacing:-2px;line-height:1.05;white-space:nowrap">Fatia Aberta</div>
    <div style="font-size:38px;line-height:1.35;margin-top:26px;color:#ff9a5c">Tempo e filamento do seu STL,<br>direto no navegador</div>
    <div style="font-size:28px;margin-top:26px;color:#b9b1a1">Gratuita, sem conta e de código aberto</div>
  </div>`

const browser = await chromium.launch()
/** @param {string} name @param {number} width @param {number} height @param {string} html */
async function draw(name, width, height, html) {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(html)
  await page.locator('img').evaluate((img) => /** @type {HTMLImageElement} */ (img).decode())
  await page.screenshot({ path: join(root, 'site/arte', name), omitBackground: true })
  await page.close()
}
await draw('icone-32.png', 32, 32, icon(32, 0.03, 'transparent'))
await draw('icone-192.png', 192, 192, icon(192, 0.06, 'transparent'))
// O iPhone pinta de preto o que for transparente.
await draw('icone-180.png', 180, 180, icon(180, 0.17, '#fbfaf8'))
await draw('compartilhar.png', 1200, 630, share)
await browser.close()
