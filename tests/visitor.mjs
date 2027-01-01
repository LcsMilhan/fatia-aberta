/**
 * Quem já escolheu esta impressora numa visita anterior. Sem ela, é a primeira visita.
 * @param {string} origin @param {string} [printer]
 */
export const visitor = (origin, printer) => ({
  cookies: [],
  origins: printer
    ? [{ origin, localStorage: [{ name: 'fatia-aberta.impressora', value: printer }] }]
    : [],
})
