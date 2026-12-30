// Põe o motor em engine/files, só depois de conferir o SHA-256 do pacote e de cada arquivo.
// node tools/get-engine.mjs [pacote.tgz já baixado]
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { engine, engineFolder } from './engine.mjs'

const [local] = process.argv.slice(2)
/** @param {Uint8Array} bytes */
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

async function download() {
  console.log(`Baixando ${engine.archive} (29 MB)…`)
  const response = await fetch(engine.archive)
  if (!response.ok) throw Error(`O endereço do motor respondeu ${response.status}.`)
  return new Uint8Array(await response.arrayBuffer())
}

const archive = local ? readFileSync(local) : await download()
if (sha256(archive) !== engine.sha256)
  throw Error('O pacote do motor não é o esperado: o SHA-256 não confere. Nada foi instalado.')

const folder = mkdtempSync(join(tmpdir(), 'fatia-aberta-'))
try {
  writeFileSync(join(folder, 'motor.tgz'), archive)
  execFileSync('tar', ['-xzf', 'motor.tgz'], { cwd: folder })
  const source = join(folder, `muon3d-slicer-engine-${engine.version}`)
  const manifest = JSON.parse(readFileSync(join(source, 'manifest.json'), 'utf8'))
  for (const name of engine.files) {
    if (name === 'manifest.json') continue
    if (sha256(readFileSync(join(source, name))) !== manifest.files[name]?.sha256)
      throw Error(`${name} não confere com o manifesto do motor.`)
  }
  rmSync(engineFolder, { recursive: true, force: true })
  mkdirSync(engineFolder, { recursive: true })
  for (const name of engine.files) cpSync(join(source, name), join(engineFolder, name))
} finally {
  rmSync(folder, { recursive: true, force: true })
}
console.log(`Motor ${engine.version} conferido e pronto em engine/files.`)
