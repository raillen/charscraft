# Baseline visual — Fase 11 (29/11/2026) — acabamento do rosto

Capturas via bundle único (esbuild IIFE + `add_script_tag`), viewport 520×520,
shader `standard`, pose `apose`, fundo `#20262f`, cabelo `bald` (exceto `tres-short_crop`).

| Arquivo | Vista |
| --- | --- |
| `frente.png` | rosto frontal |
| `tres.png` | 3/4 |
| `lado.png` | perfil |
| `mandibula.png` | transição mandíbula↔pescoço |
| `tres-short_crop.png` | 3/4 com cabelo |

## O que mudou (textura, baixo risco)

- **Nariz:** o borrão único sob a ponta foi substituído por sombra sob-a-ponta mais
  justa + **narinas** + shading lateral (alas) + highlight sutil da ponte → o nariz
  lê como forma, não decalque esfumaçado.
- **Boca neutra:** linha dura virou um seam de lábios com sombra do lábio superior
  (alpha 0.16) + traço principal mais suave (alpha 0.82) + highlight de volume do
  lábio inferior → menos "adesivo".

## Pendente (geométrico, não textura)

- O volume do nariz vem do sculpt em `faceSurface.ts`; o shading ainda lê suave sob
  luz de estúdio. Fortalecer a forma 3D do nariz é trabalho de geometria.
- Vinco mandíbula↔pescoço: reduzido com um flare do topo do pescoço para dentro da
  mandíbula (`torso.ts`); ainda marca levemente sob alguns ângulos.

Reproduzir: `esbuild /tmp/face-entry.ts --bundle --format=iife --outfile=/tmp/face-bundle.js`
+ `python3 /tmp/face-run.py`.