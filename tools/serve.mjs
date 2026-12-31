// Serve dist/ neste computador, com os cabeçalhos de site/_headers: node tools/serve.mjs [porta]
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { pathToFileURL } from 'node:url'
import { root } from './engine.mjs'
import { headersFor, parseHeaders } from './headers.mjs'

/** @type {Record<string, string>} */
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
}

/**
 * `before` roda antes de cada resposta: os testes atrasam um arquivo por ele. `cache` troca o
 * `Cache-Control` de tudo.
 * @param {{ port?: number, folder?: string, before?: (path: string) => unknown, cache?: string }} [options]
 */
export async function serve({ port = 0, folder = join(root, 'dist'), before, cache } = {}) {
  const rules = parseHeaders(readFileSync(join(folder, '_headers'), 'utf8'))
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname)
    await before?.(path)
    let file = join(folder, normalize(path))
    if (path.endsWith('/')) file = join(file, 'index.html')
    const found = path !== '/_headers' && existsSync(file) && statSync(file).isFile()
    const body = readFileSync(found ? file : join(folder, '404.html'))
    const tag = `"${createHash('sha256').update(body).digest('hex').slice(0, 16)}"`
    const headers = {
      'Content-Type': types[found ? extname(file) : '.html'] ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      ETag: tag,
      ...headersFor(rules, path),
      ...(cache && { 'Cache-Control': cache }),
      // Como no Pages: um arquivo que falta hoje pode existir na próxima publicação.
      ...(!found && { 'Cache-Control': 'no-store' }),
    }
    if (found && request.headers['if-none-match'] === tag) response.writeHead(304, headers).end()
    else response.writeHead(found ? 200 : 404, headers).end(body)
  })
  // Só este computador alcança o servidor.
  await new Promise((ready) => server.listen(port, '127.0.0.1', () => ready(null)))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('O servidor não abriu.')
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await serve({ port: Number(process.argv[2] ?? 4321) })
  console.log(`Fatia Aberta em ${url}  (Ctrl+C encerra)`)
}
