# Fatia Aberta

Estima o tempo de impressão e o peso de filamento de um STL, direto no navegador. Gratuita, sem conta e de código aberto.

**Primeira versão.** Atende a 14 impressoras da Bambu Lab, Creality, Elegoo e Anycubic, com bico de 0,4 mm, PLA e camada de 0,20 mm, e a qualquer outra impressora FDM por um perfil que você preenche. Em teste em <https://fatia-aberta.pages.dev>. Também roda no seu computador, como explicado abaixo.

## O que ela faz

1. Abre um STL, recusa arquivo com defeito e mostra as medidas. Uma peça com menos de 10 mm pede confirmação, porque o STL não diz a unidade.
2. Reconhece a peça salva sem apoio na mesa e a deita na maior face plana. Você pode voltar à posição salva, escolher outro lado, girar em passos, mudar o tamanho e desfazer.
3. Distribui as cópias no centro da mesa, com ou sem suporte, e desenha a mesa. A câmera só muda o desenho.
4. Calcula no próprio aparelho, com progresso, botão de cancelar e limite de 60 segundos. O modelo não é enviado a nenhum servidor.
5. Mostra tempo, peso e avisos, com um [texto curto](docs/formato.md) para copiar, que identifica a peça calculada. Um cálculo idêntico não é refeito na mesma visita.

## Impressora fora da lista

Escolha **Minha impressora não aparece** e crie um perfil, do zero ou copiando uma impressora parecida. São três passos: máquina e volume, bico e filamento, e processo. Cada campo diz a unidade e onde achar o valor no OrcaSlicer ou no Bambu Studio.

- O perfil pela metade fica guardado, mas só calcula depois de completo, conferido e aceito pelo motor num cubo de 20 mm.
- Aceito não quer dizer certo: ele aparece como **não validado em oficina** na lista e no resultado, e o texto só sai depois de você conferir o resultado.
- Cada mudança cria outra versão, que passa pela conferência e pelo teste de novo.
- Os perfis ficam só no navegador. **Salvar cópia** e **Abrir cópia** os levam a outro aparelho.
- A página não aceita nem executa G-code seu. A rotina de início de um perfil do zero é só o retorno ao ponto zero, e o tempo não inclui o aquecimento.

## O que ela não faz

- Não envia nada para a impressora, não controla a máquina e não entrega G-code.
- Não conserta nem corta o modelo.
- Não substitui a conferência no fatiador que você usa para imprimir. O resultado é uma estimativa ([o quanto ela se aproxima](docs/precisao.md)).

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 22.18 ou mais novo. A página não tem outras dependências.

```sh
git clone https://github.com/LcsMilhan/fatia-aberta.git
cd fatia-aberta
npm run motor
npm start
```

O `npm run motor` baixa o motor (29 MB) da página de versões do projeto dele e só o instala se o SHA-256 conferir. Se você já tem o pacote, use `node tools/get-engine.mjs caminho/do/pacote.tgz`. Depois do `npm start`, abra <http://127.0.0.1:4321>.

## Testar

Os testes usam o [pnpm](https://pnpm.io) e peças fictícias geradas por código.

```sh
pnpm install
pnpm exec playwright install chromium firefox webkit
pnpm check
```

O `pnpm check` confere o estilo, os tipos e as regras, monta o site e roda os 12 casos de referência, as entradas com defeito e o uso pela tela em Chromium, Firefox e WebKit.

## Onde fica cada coisa

| Caminho | Papel |
|---|---|
| `site/` | A página, em HTML, CSS e JavaScript servidos como estão aqui, sem empacotador |
| `site/stl.js`, `plate.js` | Leitura e conferência do STL, e lugar das cópias na mesa |
| `site/pose.js`, `view.js` | Lados em que a peça para, giro e tamanho, e o desenho da mesa |
| `site/engine.js`, `estimate.js` | Conversa com o motor, início com nova tentativa, limite de tempo e cancelamento |
| `site/report.js` | Avisos, mensagens de falha e o texto para copiar |
| `site/perfis/` | Perfil de impressão, com a origem de cada arquivo |
| `site/_headers` | Cabeçalhos da hospedagem |
| `arte/` | Originais do símbolo e da imagem de compartilhar. As versões do site saem de `tools/art.mjs` |
| `site/profile.js`, `perfis/` | Lista de impressoras e o perfil de cada uma. `tools/profiles.mjs` gera a pasta a partir do pacote de perfis do motor |
| `site/custom.js`, `own.js` | Regras e tela do perfil que o usuário monta |
| `engine/engine.json` | Versão do motor, endereço e SHA-256 |
| `tools/` | Baixa o motor, monta `dist/` e serve no computador |
| `docs/` | [Formato do texto](docs/formato.md), [precisão](docs/precisao.md), [hospedagem](docs/hospedagem.md) e [arte](docs/arte.md) |

## Motor

O cálculo usa o [Muon3D Slicer Engine](https://github.com/Muon-3D/muon3d-slicer-engine) 0.6.0-m1.9, uma versão do OrcaSlicer que roda no navegador. A página distribui os arquivos publicados por eles, sem mudança, junto com a licença, os créditos e o endereço do código-fonte exato. A Fatia Aberta é um projeto independente. Os autores do Muon3D, do OrcaSlicer e dos projetos de que ele deriva não fizeram, revisaram nem endossaram esta ferramenta.

## Licença

[AGPL-3.0](LICENSE), somente a versão 3. As origens e os créditos estão em [NOTICE](NOTICE).

Bambu Lab, OrcaSlicer, Muon3D e os demais nomes pertencem aos seus donos e aparecem só para indicar compatibilidade e origem.
