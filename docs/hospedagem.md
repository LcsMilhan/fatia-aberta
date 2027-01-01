# Hospedagem

**Em teste desde 30/12/2026** em <https://fatia-aberta.pages.dev>, no Cloudflare Pages, primeiro com o commit `f4287ef`. O commit no ar está em <https://fatia-aberta.pages.dev/versao.json>.

Conferido no endereço real com esse commit, em computador: arquivos iguais aos da `dist/`, cabeçalhos, 404, os 12 casos e os negativos no Chromium, no Firefox e no WebKit, e 20 inícios seguidos com várias linhas no Chromium, todos na tentativa 1. No Galaxy S23 com Chrome, o roteiro de **Depois de publicar** (itens 2 e 3) foi feito à mão em 30/12/2026, sem problema relatado e sem tempos anotados. Faltam um Android intermediário e um iPhone real.

A Cloudflare acrescenta por conta própria o cabeçalho `NEL`: se o acesso à página falhar, o navegador pode avisar a Cloudflare da falha de rede. O aviso não leva o modelo nem o resultado.

O site é uma pasta de arquivos, `dist/`, sem servidor próprio. Serve qualquer hospedagem de arquivos com HTTPS que permita definir cabeçalhos. O `_headers` da pasta funciona no Cloudflare Pages. O GitHub Pages não serve, porque não aceita cabeçalhos próprios.

## O que a hospedagem precisa entregar

| Exigência | Por quê |
|---|---|
| HTTPS com certificado válido | O navegador só libera as várias linhas numa página segura. Com certificado inválido, o Chrome também não guarda o motor em cache |
| `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp` | Liberam as várias linhas do motor. Sem eles a página funciona, só que três a quatro vezes mais devagar nas peças pesadas |
| `Content-Security-Policy` do `_headers` | Impede a página de falar com outro endereço |
| Cache de um ano em `/motor/<versão>/` | O motor é baixado uma vez, exceto no Safari ([limite](precisao.md)). A pasta leva a versão no nome, e por isso os arquivos nunca mudam |
| Revalidação no resto | Uma versão nova da página aparece na visita seguinte |
| Resposta 404 de verdade | O `404.html` evita que a hospedagem entregue uma página no lugar de um arquivo do motor |
| Arquivos de até 12 MB, `application/wasm` compactado | O maior arquivo do motor tem 11,7 MB, dentro do limite de 25 MB do Pages. Compactado, o download cai para cerca de 4 MB |

O teste `tests/e2e/hosting.e2e.mjs` serve o `dist/` por HTTPS no simulador e confere os cabeçalhos, o 404 e um cálculo com várias linhas.

## Antes de publicar

1. Envie o commit ao GitHub e rode `node tools/build.mjs --release`. O comando recusa uma versão com mudança não gravada ou não enviada, porque a página precisa apontar para a fonte exata dela. Rode `git fetch` antes, se o envio foi feito em outro computador.
2. Confira se os três arquivos de código-fonte da página **Licenças e código-fonte** ainda abrem. Quem distribui o motor responde por manter a fonte disponível enquanto o oferecer. Uma [cópia deles](https://github.com/LcsMilhan/fatia-aberta/releases/tag/fonte-motor-0.6.0-m1.9) (320 MB) está anexada a este repositório: mantenha-a enquanto a página distribuir esta versão do motor. Ao trocar de motor, publique antes a cópia da versão nova, em `fonte-motor-<versão>`.
3. Confira o nome no INPI. Na busca de 30/12/2026, com a base de 29/12, não havia marca Fatia Aberta, nem exata nem por radical. A busca não garante o registro, e pedidos novos entram toda semana.
4. Crie o projeto na hospedagem e envie a pasta `dist/`. No Cloudflare Pages: **Workers & Pages → Create application → Continue to Pages → Drag and drop your files**. A primeira tela oferece um Worker, que publica em `workers.dev`, com o nome da conta no endereço. Senha, token e cartão são digitados só por quem é dono da conta.

## Depois de publicar

1. Rode `curl -sI` na página e em `/motor/0.6.0-m1.9/engine-mt.wasm` e compare com a tabela.
2. Num Android com Chrome, calcule a peça, abra **Detalhes do cálculo** e confira se o modo é **várias linhas**, na tentativa 1. Recarregue e repita dez vezes. Num iPhone, o modo é **uma linha**.
3. Calcule uma peça pesada, cancele no meio e calcule outra.
4. Troque de aplicativo e bloqueie a tela durante um cálculo.

## Voltar à versão anterior

No painel, **Workers & Pages → fatia-aberta → Deployments**, recarregue a lista, abra o menu **···** da publicação anterior e use **Rollback to this deployment**. Não escolha **Delete deployment**. Para retornar à versão nova, repita na publicação dela. Confira o commit em `/versao.json`.

Ensaiado em 01/01/2027, de `7b0000e` para `7c14e35` e de volta:

- A troca apareceu em segundos nos dois sentidos, com os arquivos iguais aos de cada pacote.
- No retorno, por menos de meio minuto, o endereço serviu arquivos das duas versões misturados, e uma aba aberta nesse instante não calculou. Recarregar depois resolve. Espere um minuto antes de conferir.
- Uma aba que já estava aberta na versão nova usou o leitor de STL da anterior e repetiu, para a segunda peça, o resultado da primeira. Corrigido: a página agora percebe a mistura e pede para recarregar. A correção não alcança quem está com a `7b0000e` aberta.
