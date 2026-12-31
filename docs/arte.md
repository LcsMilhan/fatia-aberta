# Arte

Os dois originais ficam em `arte/` e não vão para a hospedagem. Os pedidos usados para gerar cada um estão na [issue 1](https://github.com/LcsMilhan/fatia-aberta/issues/1).

| Original | O que sai dele, em `site/arte/` |
|---|---|
| `simbolo.png`, 1024 × 1024, fundo transparente | `icone-32.png` (aba), `icone-192.png` (topo da página e Android) e `icone-180.png` (iPhone, com fundo claro) |
| `compartilhar.png`, 1536 × 1024, sem texto | `compartilhar.png`, 1200 × 630, com o nome e a frase escritos por cima |

Para refazer os tamanhos depois de trocar um original ou a frase, rode `node tools/art.mjs`. O corte do símbolo está em `box`, no mesmo arquivo. A letra é a do sistema: refaça num Mac para sair igual.

Cores: laranja queimado `#B23C0A`, laranja claro `#FF9A5C`, quase preto `#17150F` e quase branco `#FBFAF8`.
