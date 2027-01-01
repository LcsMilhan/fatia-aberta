# Texto para copiar, formato 1

O botão **Copiar texto** entrega a estimativa num texto que uma pessoa lê e outro programa consegue interpretar:

```text
fatia-aberta: 1
segundos: 4900
gramas por mesa: 20.82
copias: 1
perfil: bambu-a1-0.4-pla-0.20 r1 + suporte
motor: Muon3D 0.6.0-m1.9
avisos: mesa-quente
medidas: 80.00 x 30.00 x 36.00
triangulos: 28
posicao: salva
malha: 3f9a1c22b07d
```

| Linha | Conteúdo |
|---|---|
| `fatia-aberta` | Versão do formato. Muda quando uma linha muda de nome, unidade ou sentido |
| `segundos` | Duração da mesa inteira, em segundos inteiros, com a preparação da impressora |
| `gramas por mesa` | Filamento da mesa inteira, com o suporte. Ponto decimal e duas casas |
| `copias` | Peças na mesa |
| `perfil` | Identificação e revisão do perfil. Termina em `+ suporte` quando ele foi usado |
| `motor` | Nome e versão do motor |
| `avisos` | Códigos separados por vírgula, ou `nenhum` |
| `medidas` | Largura, profundidade e altura de uma peça, em milímetros, na posição calculada. Ponto decimal e duas casas |
| `triangulos` | Triângulos de uma peça |
| `posicao` | `salva`, como está no arquivo; `maior-face`, deitada na maior face plana; ou `ajustada`, girada ou apoiada em outro lado |
| `giro` | Só com `ajustada`: graus em X, depois em Y e depois em Z, em torno dos eixos da mesa, que levam do arquivo à posição. Uma casa decimal |
| `escala` | Só quando a peça mudou de tamanho: porcentagem do tamanho do arquivo, com ponto decimal. `medidas` já traz o tamanho calculado |
| `malha` | Código da peça: os 12 primeiros dígitos do SHA-256 das coordenadas dela, na ordem do arquivo, em ponto flutuante de 32 bits *little-endian* |

Cada linha tem o nome, dois-pontos, um espaço e o valor. Uma versão seguinte pode acrescentar linhas sem mudar o número: ignore as que não conhecer. As linhas a partir de `medidas` entraram em 01/01/2027 e faltam nos textos copiados antes.

Essas linhas, com `copias`, `perfil` e `motor`, dizem de qual cálculo é o texto. Dois textos iguais nelas vieram da mesma peça, na mesma posição e com a mesma configuração. O código da malha é o do arquivo: girar ou mudar o tamanho não o altera. O mesmo modelo exportado de novo pode mudar de código, porque a ordem dos triângulos muda.

O texto não leva nome de arquivo, modelo nem G-code. O código da malha não permite refazer a peça, mas quem já tem o mesmo arquivo consegue reconhecê-la. Quem o recebe deve tratá-lo como dado digitado por alguém: ele não tem assinatura, e qualquer pessoa pode alterá-lo.

## Avisos

| Código | Sentido |
|---|---|
| `mesa-quente` | A mesa do perfil é quente para PLA numa impressora fechada. Aparece sempre nas impressoras da Bambu Lab |
| `ajuste-do-perfil` | O motor limitou ou ignorou um valor do perfil de fábrica que a impressora não usa |
| `falta-suporte` | Há partes sem apoio, e o cálculo foi feito sem suporte |
| `camadas-vazias` | Partes soltas ou finas demais para o bico |
| `caminhos-cruzados` | Os caminhos de duas peças se cruzam |
| outro | Nome que o motor dá ao aviso, em inglês, com letras minúsculas e hífens |
