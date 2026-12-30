# Perfil bambu-a1-0.4-pla-0.20, revisão 1

Bambu Lab A1, bico de 0,4 mm, Bambu PLA Basic e camada de 0,20 mm.

| Arquivo | Perfil do OrcaSlicer |
|---|---|
| `machine.json` | Bambu Lab A1 0.4 nozzle |
| `process.json` | 0.20mm Standard @BBL A1 |
| `filament.json` | Bambu PLA Basic @BBL A1 |

**Origem:** `resources/profiles/BBL` (02.08.00.17) do [OrcaSlicer 2.5.5](https://github.com/OrcaSlicer/OrcaSlicer/tree/3c88cf761ea11187b6b7fb48b2e0dd85ddf8a49a/resources/profiles/BBL), commit `3c88cf761ea11187b6b7fb48b2e0dd85ddf8a49a`. Os direitos são dos autores do OrcaSlicer, do Bambu Studio e dos projetos de que eles derivam.

**Licença:** AGPL-3.0, como o OrcaSlicer os distribui.

**Mudanças feitas na Fatia Aberta, em 30/12/2026:**

- A herança e as inclusões foram resolvidas num arquivo só por perfil.
- `tree_support_wall_count` passou de `-1` para `0`. O motor recusa `-1`, e o OrcaSlicer 2.5.5 grava 0 no lugar dele.

Ao calcular, a página usa a placa texturizada (`curr_bed_type`) e liga `enable_support` quando o suporte é pedido. Mudar qualquer valor daqui exige subir a revisão e medir os casos de novo.
