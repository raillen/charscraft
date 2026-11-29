# Baseline visual — Fase 10 (29/11/2026) — conform SDF de roupas

Capturas via bundle único (esbuild IIFE + `add_script_tag`), contorno do QC headless que
estourava recursos ao carregar o grafo de módulos do dev-server. Viewport 520×520,
shader `standard`, pose `apose`, fundo `#20262f`.

| Arquivo | Vista | Leitura |
| --- | --- | --- |
| `tshirt-corpo.png` | camiseta, corpo | conform SDF segue o corpo; gola = trim fino no decote; sem bordas rasgadas |
| `tshirt-gola.png` | gola, close | colarinho assenta no aro (picos mínimos na frente) |
| `tank-corpo.png` | tank, corpo | **notch resolvido**; com `shoulders:true` + SDF o ombro vira um cap-sleeve limpo (sem rasgo) |
| `tank-cava.png` | cava, close | ombro/cava contínuos, sem interseção rasgada |
| `*-musc.png` | variantes musculosas | mesmo comportamento com musculatura=1 |

## O que mudou nesta fase

- `bodyFit`: SDF suave (smooth-min) + Newton → conform contínuo (item i).
- `bodyFit`: relaxação Taubin com bordas pinçadas (item ii).
- Colarinho elíptico casado com o aro do decote, levantado para assentar no pano.
- O recorte de cava por triângulos (`openSleevelessArmholes`) foi **desativado** no builder:
  ele rasgava a alça do tank. Em vez disso, `shoulders:true` + SDF smooth-min faz o ombro do
  tank assentar sobre o deltóide como um cap-sleeve limpo, **resolvendo o notch** da alça.
  A função e o teste permanecem para um futuro loop de borda real (item iii completo).

## Pendente

- Picos mínimos do colarinho no close frontal.
- Tank true-sleeveless (ombro nu) exigiria loop de borda real; hoje é cap-sleeve limpo.

Reproduzir: `esbuild /tmp/qc-entry.ts --bundle --format=iife --outfile=/tmp/qc-bundle.js` +
`python3 /tmp/qc-bundle-run.py` (bundle injetado via `add_script_tag`, sem fetch de módulos).