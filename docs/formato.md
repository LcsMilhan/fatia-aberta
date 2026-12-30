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

Cada linha tem o nome, dois-pontos, um espaço e o valor. Uma versão seguinte pode acrescentar linhas sem mudar o número: ignore as que não conhecer.

O texto não leva nome de arquivo, modelo nem G-code. Quem o recebe deve tratá-lo como dado digitado por alguém: ele não tem assinatura, e qualquer pessoa pode alterá-lo.

## Avisos

| Código | Sentido |
|---|---|
| `mesa-quente` | A mesa a 65 °C é quente para PLA numa impressora fechada. Aparece sempre neste perfil |
| `falta-suporte` | Há partes sem apoio, e o cálculo foi feito sem suporte |
| `camadas-vazias` | Partes soltas ou finas demais para o bico |
| `caminhos-cruzados` | Os caminhos de duas peças se cruzam |
| outro | Nome que o motor dá ao aviso, em inglês, com letras minúsculas e hífens |
