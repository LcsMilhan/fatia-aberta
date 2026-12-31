// Lê o arquivo fora da tela, que continua respondendo durante um STL grande.
import { findFlat } from './pose.js'
import { measure, Refused, readStl } from './stl.js'

addEventListener('message', async ({ data }) => {
  try {
    const model = measure(readStl(await data.arrayBuffer()))
    postMessage({ model, flat: findFlat(model) }, { transfer: [model.positions.buffer] })
  } catch (error) {
    const known = error instanceof Refused
    postMessage({
      refused: known ? error.message : 'Não foi possível ler o arquivo neste aparelho.',
    })
  }
})
