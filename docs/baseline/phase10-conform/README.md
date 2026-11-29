# Baseline visual — Fase 10 (29/11/2026) — conform SDF de roupas

Capturas via bundle único (esbuild IIFE + `add_script_tag`), contorno do QC headless que
estourava recursos ao carregar o grafo de módulos do dev-server. Viewport 520×520,
shader `standard`, pose `apose`, fundo `#20262f`.

| Arquivo | Vista | Leitura |
| --- | --- | --- |
| `tshirt-corpo.png` | camiseta, corpo | conform SDF segue o corpo; gola = trim fino no decote; sem bordas rasgadas |
| `tshirt-gola.png` | gola, close | colarinho assenta no aro (picos mínimos na frente) |
| `tank-corpo.png` | tank, corpo | ombros nus limpos; **notch pré-existente** na alça esquerda (trapézio) |
| `tank-cava.png` | cava, close | borda da cava ainda irregular no close (artefato pré-existente) |
| `*-musc.png` | variantes musculosas | mesmo comportamento com musculatura=1 |

## O que mudou nesta fase

- `bodyFit`: SDF suave (smooth-min) + Newton → conform contínuo (item i).
- `bodyFit`: relaxação Taubin com bordas pinçadas (item ii).
- Colarinho elíptico casado com o aro do decote, levantado para assentar no pano.
- O recorte de cava por triângulos (`openSleevelessArmholes`) foi **desativado** no builder:
  ele rasgava a alça do tank. Ombros nus vêm de `shoulders:false` + SDF. A função e o teste
  permanecem para um futuro loop de borda real (item iii completo).

## Pendente (pré-existente, não introduzido aqui)

- Notch na alça do tank (trapézio vaza pela alça estreita).
- Picos do colarinho no close frontal.

Reproduzir: `esbuild /tmp/qc-entry.ts --bundle --format=iife --outfile=/tmp/qc-bundle.js` +
`python3 /tmp/qc-bundle-run.py` (bundle injetado via `add_script_tag`, sem fetch de módulos).