# Baseline visual — Fase 9 (29/11/2026) — ombro, braço e peito

Capturas geradas a partir do app em `http://localhost:3000`, com:

- `GENERATOR_VERSION = 4`;
- shader `standard`, outline desligado;
- iluminação neutra de estúdio, fundo `#20262f`;
- render headless (Chromium + SwiftShader), viewport 640 × 640;
- pose `apose`; malha-base (`showBaseMesh`) nas vistas de anatomia;
- `musculature = 1 / bodyFat = 0,05` nos arquivos `*-musc`, `0,45 / 0,30` nos demais.

| Arquivo | Vista | O que valida |
| --- | --- | --- |
| `ombro-frente.png` | ombro 3/4 frente | deltóide↔trapézio sem degrau; cava sem vinco duro |
| `ombro-costas.png` | ombro 3/4 costas | continuidade escápula↔deltóide |
| `ombro-musc.png` | ombro 3/4, musculoso | deltóide volumoso sem aresta |
| `peito-musc.png` | corpo inteiro, musculoso | peitorais com sulco esternal e transição para o braço |
| `braco-musc.png` | braço/ombro lateral | contorno do deltóide e axila |
| `vestido-tres.png` | corpo vestido 3/4 | roupa acompanha o novo peito/ombro sem estourar |

## O que mudou

- A abertura ombro↔torso passou a começar uma fileira abaixo (linhas 13–19), dando mais área para a ponte da axila curvar em vez de formar uma prateleira.
- A suavização do conjunto do ombro caiu de 11 passadas/0,67 para 8/0,55: some a linha vertical dura na lateral do torso e a axila fica contínua.
- Peitorais: o anel do busto ganhou `bustSplit` proporcional à musculatura (`pecBump * 0,5`), criando dois volumes com sulco esternal em vez de um peito chapado; profundidade e bulge dianteiro ajustados junto.
- Nada mudou na topologia: a superfície continua fechada e orientada (teste `bodySurface.test.ts`).

## Como reproduzir

1. `bun run dev`
2. `python3 docs/baseline/phase9-ombro-torso/render.py`
3. Alternativa manual: painel Corpo → Musculatura no máximo, vista 3/4, e conferir ombro, axila e peito.

As capturas são evidência de revisão visual, não um gate de igualdade pixel a pixel entre GPUs.