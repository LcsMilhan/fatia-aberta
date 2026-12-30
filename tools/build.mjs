// Monta em dist/ a pasta que vai para a hospedagem: a página, as licenças, o perfil e o motor.
// node tools/build.mjs [--release]   --release exige que o commit já esteja publicado.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { engine, engineFolder, root } from './engine.mjs'

const release = process.argv.includes('--release')
/** @param {string[]} args */
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

/** Quem recebe a página tem direito à fonte exata dela: o commit só aparece quando é essa fonte. */
function commit() {
  try {
    if (git('status', '--porcelain')) return null
    const head = git('rev-parse', 'HEAD')
    return git('branch', '--remotes', '--contains', head) ? head : null
  } catch {
    return null
  }
}

if (!existsSync(join(engineFolder, 'manifest.json')))
  throw Error('Falta o motor. Rode antes: node tools/get-engine.mjs')
const source = commit()
if (release && !source)
  throw Error('Para publicar, grave as mudanças num commit e envie ao GitHub antes.')

const dist = join(root, 'dist')
rmSync(dist, { recursive: true, force: true })
cpSync(join(root, 'site'), dist, { recursive: true })
for (const name of ['LICENSE', 'NOTICE']) cpSync(join(root, name), join(dist, name))
for (const name of engine.files)
  cpSync(join(engineFolder, name), join(dist, 'motor', engine.version, name))
writeFileSync(join(dist, 'versao.json'), `${JSON.stringify({ commit: source })}\n`)
console.log(`dist/ pronta${source ? `, commit ${source.slice(0, 7)}` : ', para uso local'}.`)
