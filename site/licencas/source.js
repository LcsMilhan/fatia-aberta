// Aponta para a fonte exata da página no ar. Uma cópia local não tem commit publicado.
const response = await fetch('/versao.json')
const { commit } = response.ok ? await response.json() : { commit: null }
const source = document.querySelector('#source')
const note = document.querySelector('#commit')
if (commit && source instanceof HTMLAnchorElement) {
  source.href = `${source.href}/tree/${commit}`
  if (note) note.textContent = `desta versão, commit ${commit.slice(0, 10)}`
} else if (note) note.textContent = '(cópia local, com mudanças que podem não estar publicadas)'
