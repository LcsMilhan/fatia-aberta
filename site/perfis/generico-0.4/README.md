# Perfil generico-0.4, revisão 1

Impressora genérica, com os valores de fábrica do OrcaSlicer. Gerado por `tools/profiles.mjs`.

| Arquivo | Perfil do OrcaSlicer |
|---|---|
| `machine.json` | MyMarlin 0.4 nozzle |
| `process.json` | 0.20mm Standard @MyMarlin |
| `(material).json` | Generic (material) @System |

**Origem:** `resources/profiles/Custom` do OrcaSlicer 2.5.0-dev, commit `2d1163eb6f5228de605150e3b4800081947070eb`, pelo [pacote de perfis do Muon3D 0.6.0-m1.9](https://github.com/Muon-3D/muon3d-slicer-engine/releases/tag/v0.6.0-m1.9). Os direitos são dos autores do OrcaSlicer, do Bambu Studio e dos projetos de que eles derivam.

**Licença:** AGPL-3.0, como o OrcaSlicer os distribui.

**Mudança feita na Fatia Aberta:** a herança foi resolvida num arquivo só por perfil. A soma de cada um é a publicada no pacote.

Ao calcular, a página liga `enable_support` quando o suporte é pedido. Um perfil feito do zero parte destes arquivos e troca os valores que a página pergunta. Nenhum caso de teste mede este perfil sozinho.
