// Lê o `_headers` no formato do Cloudflare Pages, para o servidor local responder como a hospedagem.

/** @typedef {{ match: RegExp, set: [string, string][] }} Rule */

/** @param {string} text @returns {Rule[]} */
export function parseHeaders(text) {
  /** @type {Rule[]} */
  const rules = []
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      const pattern = line
        .trim()
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replaceAll('*', '.*')
      rules.push({ match: new RegExp(`^${pattern}$`), set: [] })
      continue
    }
    const at = line.indexOf(':')
    rules.at(-1)?.set.push([line.slice(0, at).trim(), line.slice(at + 1).trim()])
  }
  return rules
}

/** @param {Rule[]} rules @param {string} path */
export const headersFor = (rules, path) =>
  Object.fromEntries(rules.filter((r) => r.match.test(path)).flatMap((r) => r.set))
