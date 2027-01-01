// Lê o arquivo fora da tela, que continua respondendo durante um STL grande.
import { findFaces } from './pose.js'
import { identify, measure, Refused, readStl } from './stl.js'

addEventListener('message', async ({ data }) => {
  try {
    const mesh = measure(readStl(await data.arrayBuffer()))
    const model = { ...mesh, code: await identify(mesh.positions) }
    postMessage({ model, faces: findFaces(model) }, { transfer: [model.positions.buffer] })
  } catch (error) {
    const known = error instanceof Refused
    postMessage({
      refused: known ? error.message : 'Não foi possível ler o arquivo neste aparelho.',
    })
  }
})
