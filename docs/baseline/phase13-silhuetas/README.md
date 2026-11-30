# Baseline visual — Fase 13 (30/11/2026) — diferenciação de silhuetas

Capturas via bundle único (esbuild IIFE + `add_script_tag`), vista **perfil (lado)**,
viewport 480×480, shader `standard`, fundo `#20262f`. Compara o contorno de cada corte.

| Arquivo | Silhueta alvo |
| --- | --- |
| `short_crop-lado` | cap justo e curto, colado ao crânio |
| `side_part-lado` | médio com risca lateral |
| `pixie-lado` | curto swept, laterais curtas |
| `quiff-lado` / `pompadour-lado` | volume frontal alto, laterais/costas curtas |
| `bob-lado` | chin-length, tuck blunt |
| `lob-lado` | collar-length, tuck mais longo |
| `long_straight-lado` | massa longa e lisa (menos cards, sem wave) |
| `shag-lado` / `wolf_cut-lado` | camadas pontiagudas |
| `mullet-lado` | topo curto + cauda na nuca |
| `undercut-lado` | laterais raspadas + topo swept |

## O que mudou

- `scalpMass.ts`: **perfis de coroa por estilo** (densidade/pad/lift) — antes a coroa
  radiada igual dominava todos os cortes. `short_crop` justo, `quiff/pompadour` com
  lift frontal, `bob/lob/long_straight` coroa rebaixada para a shell definir, `mullet`
  coroa curta.
- `longshell.ts`: comprimentos distintos (bob 0.82r, lob 1.35r, long 1.85r), `tipWidth`
  blunt para long/bob/lob (menos pontiagudo), `waveAmount` 0 para long_straight,
  densidade reduzida para long.

Testes de cabelo verdes (13). Confirmação visual: contornos agora distinguíveis.