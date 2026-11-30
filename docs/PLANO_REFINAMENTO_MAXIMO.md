# Plano — Refinamento máximo (passe único completo)

**Quando:** junto com a diferenciação de textura e correção de bugs, num **único passe de implementação**. O júri julga a implementação completa de uma vez (decisão do usuário: evitar duas etapas). Este plano é a parte de refinamento desse passe.
**Fontes:** [Hair-Card-Generator](https://github.com/PurgatoryMP/Hair-Card-Generator) (`rendering/renderer.py`, `geometry.py`, `noise.py`, `model/hair_style.py`) e [hairmesh](https://github.com/riel-gab/hairmesh) (`docs/workflow.md`, método curvas→paredes→quad mesh).
**Licença:** GPL-3.0 em ambos. **Reimplementar técnicas/matemática genérica em TypeScript, não copiar código.** Sem assets externos. Determinismo por seed. Orçamento de polígonos controlado.

## TL;DR

A FASE 1 diferencia as texturas. A FASE 2 eleva o **acabamento** ao nível das referências: cards com **camadas de fios + máscara de densidade + massa volumétrica**, mechas com **perfil de largura suave + frizz orgânico + seção por textura**, coroa com **fluxo de whorl/partição**. Tudo dirigido pelo `textureProfile.ts` da fase 1.

## A. Pintura de cards (de `renderer.py`) — alvo: `textures/hairCards.ts` + `textures/hair.ts`

A referência pinta cada card em **4 passes** sobre canvas supersample ×2 (downscale LANCZOS):

### A1 — Massa volumétrica (base suave)
- Polylines de clump de baixa frequência (`build_mass_points`), cor mid, **alpha ~22**, largura ~1% do menor lado.
- **GaussianBlur raio ≈ 2.5×ss** → volume macio por baixo dos fios.
- Reimplementar: desenhar clumps largos e borrados (canvas `filter='blur(...)'` ou box-blur manual) antes dos fios. Dá "corpo" ao card.

### A2 — Três camadas de fios (profundidade)
| Camada | opacity | width× | root dist | amp range | highlights |
| --- | --- | --- | --- | --- | --- |
| primary | 235 | 1.00 | triangular (centro denso) | 0.78–1.24 | sim |
| secondary | 115 | 0.60 | uniform | 0.72–1.30 | não |
| flyaways | 145 | 0.42 | uniform | 0.90–1.70 | não |
- Cada camada: fases/amps/roots/clumps/widths/cores/tips/lengths/noise por fio via RNG seeded.
- Reimplementar: 3 passes de fios com esses pesos. Hoje temos 1 passe uniforme → aspecto "flat".

### A3 — Máscara de densidade (alpha natural) ⭐
- Acumular cobertura dos fios num layer L separado (`density_draw.line`, alpha = strand_alpha×0.55/0.78).
- `density = min(255, density×1.12)`, **GaussianBlur ≈ 0.55×ss**.
- **`alpha_final = min(alpha_fio, density)`** → regiões densas ganham estrutura, esparsas desvanecem. Evita "todo fio opaco".
- Reimplementar: 2º canvas de densidade + blur + min no alpha. Maior ganho de realismo do card.

### A4 — Cor e largura por fio
- Ramp raiz→meio→ponta (`_color_ramp`, 2 segmentos lineares).
- `color_shift` por fio (±color_variation); highlights por **probabilidade** com envelope `smoother`.
- Largura raiz→ponta independente (`strand_start_width_px`→`strand_width_px`) × `root_profile` × `tip_profile` × variação.
- `root_profile = 1−0.18·smoother`; `tip_profile = 1−0.93·smoothstep((t−0.58)/0.42)`; `alpha_fade = 1−0.52·smoothstep((t−0.76)/0.24)`.

### A5 — Geometria do fio (de `geometry.py`)
- **Largura Hermite C1** por 3 controles (root/mid/tip), tangente média compartilhada (ver T2 em REFERENCIAS).
- **Onda primária + secundária** (fase sec = fase×1.71).
- **Frizz multi-freq** (T1): `Σ w_k·sin(τ(t·f·freq_k+off_k)+ph_k)/Σw`, freqs (1,2.17,4.43,8.61,15.7), pesos (1,.55,.28,.13,.06).
- **Clumping**: `base_x += (clump_x−base_x)·smooth·clump_strength`.
- **Tip spread/breakup**: `tip_offset·tip_spread·smoothstep((t−0.62)/0.38)`.
- **Trança**: N trajetórias de grupo faseadas `sin(τ·braid_cycles·t+group_phase)·amp·taper` (valida braids).

## B. Geometria de mecha (de hairmesh) — alvo: `hairLocks.ts` + `hairCardGeometry.ts`

### B1 — Seção transversal por textura (Profile sweep) ⭐⭐
- hairmesh: sweep de perfil (Quad/Trapezoid/Triangle/Circle/HalfCircle) com 3 controles Start/Middle/End (raio+rotação), colapso de ponta.
- Reimplementar: perfil de seção dirigido pelo `textureProfile`:
  - liso → fita flat (camber baixo);
  - ondulado → fita arqueada;
  - cacheado → tubo arredondado (seção ~circular);
  - crespo → fita crimpada achatada.
- Interpolar raio/rotação da seção ao longo de t (start/mid/end).

### B2 — Modifiers independentes: Twist + Noise + Curls
- Camadas sobre o perfil: **Twist** (rolagem axial por t), **Noise** (frizz T1), **Curls** (hélice: raio+voltas).
- Dirigidos pelo perfil: crespo = curls apertados + noise alto + twist; liso ≈ 0.
- `hairCardGeometry.twist` já existe → ativar e dirigir pelo perfil.

### B3 — Topologia limpa (curvas→parede→quad)
- Conceito: 2 curvas-guia = bordas da mecha; parede entre elas = quad mesh com **loops evenly spread** + **bulge** (camber) + **relax**.
- Reimplementar leve: relaxamento de loops para remover kinks em coils apertados; bulge por textura. Não reescrever o motor.

### B4 — Coroa com whorl + partição
- hairmesh Crown: cabelo flui de um redemoinho + linha de partição, com anéis/conectores.
- Reimplementar em `scalpMass.ts`: direção de fluxo das mechas da coroa a partir de whorl + `sidePart` (hoje radial puro). Melhora o topo.

## C. Parâmetros por textura (consolidar no `textureProfile.ts`)

Estender o perfil da fase 1 com os knobs de refinamento:
```
frizzAmp, frizzFreq, clumpCount, clumpStrength,
primaryOpacity/secondaryOpacity/flyawayOpacity,
strandStartWidth/strandTipWidth/widthVariation,
sectionProfile ('flat'|'arched'|'tube'|'crimped'),
twist, tipSpread, tipBreakup,
rootWidthPct/middleWidthPct/tipWidthPct (Hermite),
highlightProbability, colorVariation, lengthVariation
```
Valores por textura calibrados com renders (liso: frizz~0, clump fraco, seção flat; crespo: frizz alto, clump forte, seção crimped, twist).

## D. Execução (passe único completo)

1. Implementador combina, no mesmo branch: diferenciação de textura + correção de bugs (contrato em `ANALISE_CABELO_HQ.md`) **E** refinamento A+B+C deste plano.
2. Calibra com renders iterativos; completa tudo antes do júri.
3. Renders antes/depois (matriz da fase 1 + closes de card/mecha) em `docs/baseline/phase14-textura-cabelo/after/` (e closes em `phase15-refinamento/` se útil).
4. typecheck/testes/build verdes; commits lógicos; relatório ao lead com evidência.
5. **Só então** o júri independente (2 revisores) julga a implementação COMPLETA (diferenciação + bugs + refinamento + regressões).
6. Iterar até aprovar. Determinismo + voxel + export + CharacterConfig preservados.

## E. Gates de aceitação da FASE 2
- Cards com profundidade visível (camadas + densidade), sem "flat/opaco uniforme".
- Mechas com taper suave (sem pinch), frizz orgânico, seção distinta por textura.
- Coroa com fluxo natural (whorl/partição).
- 4 texturas distintas E refinadas; rosto livre; afro responde à textura.
- Sem regressão de polígonos/determinismo/voxel/export.