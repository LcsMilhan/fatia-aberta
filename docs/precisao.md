# Precisão

Comparação com o OrcaSlicer 2.5.5 de computador, com os mesmos arquivos de perfil. **É uma referência digital: nenhuma peça foi impressa.** Todos os perfis são de bico de 0,4 mm, PLA e camada de 0,20 mm.

## Cada impressora

A menor e a maior diferença diante do OrcaSlicer nas 13 peças de teste. A Bambu Lab A1 foi medida em 30/12/2026, e as outras, em 01/01/2027. Na A1 mini são 12 peças, porque a caixa de 200 mm de altura não cabe nela. Os valores de cada peça estão em `tests/printers.json`.

| Impressora | Filamento do perfil | Preparação no tempo | Tempo sem suporte | Tempo com suporte | Peso |
|---|---|--:|--:|--:|--:|
| Bambu Lab A1 | Bambu PLA Basic | 375 s | 0,0% a +4,4% | +13,1% a +14,4% | 0,0% a +0,6% |
| Bambu Lab A1 mini | Bambu PLA Basic | 358 s | 0,0% a +3,9% | +13,0% a +13,5% | −0,5% a +0,1% |
| Bambu Lab P1S | Bambu PLA Basic | 375 s | +0,2% a +4,5% | +15,9% a +16,6% | −0,1% a +0,3% |
| Bambu Lab X1 Carbon | Bambu PLA Basic | 436 s | +0,2% a +4,4% | +15,7% a +16,4% | −0,1% a +0,3% |
| Creality Ender-3 V2 | CR-PLA | 49 s | −0,4% a +4,3% | −0,6% a +1,0% | −0,2% a +0,1% |
| Creality Ender-3 V3 | Generic PLA | 1 s | −5,1% a −1,4% | −2,0% a −1,3% | −0,1% a +0,1% |
| Creality Ender-3 V3 KE | Generic PLA | 10 s | −5,2% a +1,6% | −2,7% a −1,5% | −0,6% a +0,1% |
| Creality Ender-3 V3 SE | Generic PLA | 13 s | −0,9% a +6,2% | 0,0% a +1,0% | 0,0% a +0,1% |
| Creality Hi | Generic PLA | 112 s | −11,7% a −1,8% | −2,0% a −1,9% | −0,1% a +0,1% |
| Creality K1 | Generic PLA HF | 120 s | −11,4% a −0,8% | −2,5% a −1,5% | −0,1% a +0,1% |
| Elegoo Centauri Carbon | Elegoo PLA | 79 s | −7,1% a −1,0% | −2,7% a −1,6% | 0,0% a 0,0% |
| Elegoo Neptune 4 | Elegoo PLA | 21 s | −8,2% a −1,7% | −2,9% a −1,7% | −0,1% a +0,1% |
| Anycubic Kobra 2 Neo | Anycubic PLA | 9 s | −2,1% a +1,8% | −0,3% a −0,1% | −0,3% a +2,0% |
| Anycubic Kobra S1 | Anycubic PLA | 1 s | −7,1% a −1,0% | −4,7% a −4,4% | −0,3% a +0,5% |

- **Nas Bambu, o tempo com suporte sai até 17% maior.** O suporte em árvore delas tem muitos arcos, e o OrcaSlicer mudou a conta do tempo dos arcos depois da versão usada pelo motor.
- **Nas impressoras com firmware Klipper, o tempo sai até 12% menor.** As diferenças maiores são no vaso ondulado. A causa não foi procurada.
- **A preparação depende do perfil.** Algumas impressoras aquecem e nivelam numa macro própria, que o fatiador não mede. Nelas, o tempo quase não conta essa parte, e a página avisa.

Uma impressora só entra na lista se o peso fica a menos de 2% do OrcaSlicer em todas as peças. A página mostra a faixa do tempo de cada uma.

## Bambu Lab A1, peça por peça

O tempo inclui os cerca de 375 segundos de preparação da impressora.

| Caso | Peça | OrcaSlicer | Fatia Aberta | Diferença no tempo | Diferença no peso |
|---|---|--:|--:|--:|--:|
| C0 | Cubo de controle | 1.179 s e 3,70 g | 1.189 s e 3,70 g | +0,8% | 0,0% |
| P1 | Chaveiro | 644 s e 2,05 g | 646 s e 2,05 g | +0,3% | 0,0% |
| P2 | Medalha | 643 s e 2,05 g | 647 s e 2,05 g | +0,6% | −0,1% |
| C1 | Caixa fina | 2.234 s e 21,60 g | 2.244 s e 21,60 g | +0,5% | 0,0% |
| C2 | Caixa alta | 8.290 s e 56,41 g | 8.366 s e 56,41 g | +0,9% | 0,0% |
| F1 | Placa furada | 1.868 s e 12,58 g | 1.891 s e 12,58 g | +1,2% | 0,0% |
| F2 | Engrenagem | 1.145 s e 4,82 g | 1.167 s e 4,82 g | +1,9% | −0,1% |
| D1 | Vaso ondulado | 9.340 s e 33,25 g | 9.489 s e 33,25 g | +1,6% | 0,0% |
| D2 | Relevo | 3.305 s e 18,81 g | 3.451 s e 18,93 g | +4,4% | +0,6% |
| S1 | Mesa em T, com suporte | 4.332 s e 20,78 g | 4.900 s e 20,82 g | +13,1% | +0,2% |
| S2 | Cogumelo, com suporte | 5.664 s e 29,30 g | 6.482 s e 29,37 g | +14,4% | +0,2% |
| M1 | Seis chaveiros | 1.669 s e 11,97 g | 1.678 s e 11,97 g | +0,5% | 0,0% |
| M2 | Quatro caixinhas | 2.186 s e 17,14 g | 2.185 s e 17,14 g | 0,0% | 0,0% |

Os 12 casos e o cubo de controle são peças fictícias geradas por `tests/cases.mjs`. Os testes exigem estes mesmos valores nos três navegadores. Nas outras impressoras, eles exigem os do cubo, da engrenagem e da mesa em T com suporte.

## Onde foi testada

| Aparelho | Resultado |
|---|---|
| Computador, no Chromium, no Firefox e no WebKit do Playwright | Os 12 casos, o cubo de controle e as recusas, a cada mudança |
| Galaxy S23, com Chrome | Os mesmos tempos e pesos, em 30/12/2026, com o motor numa página de teste. A página publicada funcionou num teste à mão, sem tempos anotados |
| iPhone, Android intermediário e Safari instalado | **Ainda não testados** |

## Limites conhecidos

- **Só estes perfis foram conferidos.** Outro bico, material ou altura de camada exige medir tudo de novo.
- **Apoio fino não imprime.** O motor deixa a primeira camada vazia e recusa a peça quando o apoio dela tem 0,5 mm de largura ou menos. Com 0,6 mm, aceita. Medido em 31/12/2026 com lâminas de 60 mm de comprimento. Por isso, a página considera sem apoio a peça que se apoia em menos de 0,55 mm de largura média e começa com ela deitada na maior face plana, quando há uma. A posição muda bastante o tempo e o peso: confira se é a mesma em que você vai imprimir.
- **O suporte não sai da mesa, mas pode encostar na cópia vizinha.** Perto da borda, o motor corta o suporte no limite da mesa. Entre duas cópias, o motor recusou 5 de 10 peças a 5 mm, 2 a 10 mm, 1 a 12 mm e nenhuma a 15 mm ou mais, medidas em 01/01/2027. As recusadas a 10 mm eram baixas, com o suporte a 10 e a 12 mm de altura. Por isso, com suporte, a página separa as cópias por 20 mm enquanto elas cabem. Com a mesa mais cheia, ela usa 10 e depois 5 mm, e o motor pode recusar: tente com menos cópias.
- **Peça pesada demora.** Num computador de seis núcleos, com várias linhas, o vaso levou 4 s e o relevo, 8 s. Sem elas, 17 s e 25 s.
- **Safari e iPhone usam uma linha só.** Em 30/12/2026, no WebKit 27.2 do Playwright, 8 de 13 cálculos com várias linhas derrubaram a página. O relatório do macOS aponta o compilador de WebAssembly do próprio WebKit (`JSC::Wasm::CalleeGroup::tryReserveCalleeForInstall`), e a página não tem como se recuperar. Não foi testado no Safari instalado nem num iPhone. Todo navegador de iPhone usa o WebKit, e por isso a regra vale para todos eles.
- **O Safari baixa o motor a cada visita.** O WebKit não guarda em cache um arquivo de 11 MB, mesmo com o cabeçalho certo. São cerca de 4 MB por visita, já compactados. Chromium e Firefox baixam uma vez só.
- **Memória.** O modo de várias linhas chegou a 918 MiB num celular. Quando falta memória, a página tenta o modo de uma linha, que usou 307 MiB.
