# Referências externas — técnicas para o motor de cabelo

**Data:** 30/11/2026
**Fontes:**
- [PurgatoryMP/Hair-Card-Generator](https://github.com/PurgatoryMP/Hair-Card-Generator) — ferramenta standalone de geração de hair cards (Python/PySide6).
- [riel-gab/hairmesh](https://github.com/riel-gab/hairmesh) — port para Blender do *Stylized HairMesh Creator* de catarackta.

## Aviso de licença (importante)

Ambos são **GPL-3.0**. **Não copiar código** para o charscraft (evita contagiar a licença e viola a estratégia 100% procedural sem assets externos). Extrair **técnicas e matemática genérica** e reimplementar de forma limpa em TypeScript. Interpolação Hermite, ruído multi-octavo senoidal e clumping são técnicas genéricas, não expressão copiada.

## TL;DR

As referências atacam exatamente nossos pontos fracos: **refinamento** (perfis de largura suaves, frizz orgânico, clumping) e **diferenciação de textura** (seção transversal por textura, twist/noise/curls independentes, quebra de pontas). A técnica de maior impacto é o **ruído multi-frequência determinístico** (frizz) e o **perfil de largura Hermite raiz/meio/ponta**. Ambas são baratas e encaixam no `textureProfile.ts` já planejado.

## Hair-Card-Generator — técnicas aplicáveis

### T1 — Ruído multi-frequência determinístico (frizz) ⭐ alto impacto
`rendering/noise.py` + `geometry.py:_noise_batch`.
- 5 frequências `(1.0, 2.17, 4.43, 8.61, 15.7)`, pesos `(1.0, 0.55, 0.28, 0.13, 0.06)`, normalizado pela soma dos pesos.
- Fases/offsets por mecha derivados de seed → determinístico.
- `noise(t) = Σ peso_k · sin(τ·(t·freq·freq_k + offset_k) + phase_k) / Σpesos`.
- **Onde aplicar:** micro-irregularidade da centerline em `hairLocks.ts` e `hairCardGeometry.ts`; grão em `textures/hair.ts`; flyaways. Substitui o seno único por orgânico. **Crespo = frizz alto; liso = frizz ~0.** Isso diferencia texturas até em mechas curtas.

### T2 — Perfil de largura Hermite C1 (raiz/meio/ponta) ⭐ refinamento
`geometry.py:build_profile`.
- Em vez de dois smoothsteps que "pincham" no meio, usa Hermite cúbico C1 com tangente média compartilhada entre 3 controles de largura (root/middle/tip).
- **Onde aplicar:** taper de `hairLocks.ts` (hoje `lerp(base,tip,pow(t,1.25))` + midSwell) e `hairCardGeometry.ts`. Largura raiz/meio/ponta por textura → silhueta de mecha mais rica, sem achatamento no meio.

### T3 — Clumping (agrupamento de mechas) ⭐ diferenciação
`geometry.py:build_strand_batch` + `hair_style.py:clump_count/clump_strength`.
- Mechas puxadas para centros de clump: `base_x += (clump_x - base_x)·smooth·clump_strength`.
- **Onde aplicar:** grão dos cards (`textures/hairCards.ts`) e agrupamento de mechas na coroa. Cacheado/crespo clump forte; liso fraco. Cabelo deixa de parecer "fios uniformes paralelos".

### T4 — Onda primária + secundária
`hair_style.py:wave_cycles + secondary_wave_cycles`, fase secundária = `phase·1.71`.
- Duas camadas de seno → movimento mais rico que seno único.
- **Onde aplicar:** centerline ondulado/cacheado em `hairLocks.ts`.

### T5 — Quebra e abertura de pontas (tip spread/breakup)
`geometry.py:tip_break_profile` (smoothstep a partir de t=0.62) + `tip_spread`.
- Pontas abrem em leque e quebram em 2–3 pontas.
- **Onde aplicar:** geometria de ponta de `hairLocks.ts` (hoje ápice único) para cacheado/crespo; máscara de ponta dos cards já tem prongs, reforçar.

### T6 — Variação por mecha + highlights probabilísticos
`hair_style.py:length_variation_pct, strand_width_variation, color_variation, highlight_probability`.
- **Onde aplicar:** jitter de comprimento/largura/cor por mecha (já parcial via rng); highlights por probabilidade em vez de faixa fixa.

### T7 — Estrutura de trança procedural
`hair_style.py:braid_cycles/tightness/taper` — movimento lateral de grupos em torno de centerline compartilhada. Valida nossa abordagem de braids/cornrows/twists.

## hairmesh — técnicas aplicáveis

### T8 — Seção transversal por textura (Profile sweep Start/Middle/End) ⭐⭐ maior diferenciação
`docs/workflow.md` → Modifiers → Profile.
- Sweep de perfil (Quad/Trapezoid/Triangle/Circle/Half Circle) ao longo da curva, com 3 perfis de controle (start/mid/end), raio + rotação, colapso de ponta.
- **Onde aplicar:** hoje `hairLocks.ts` tem perfil fixo de 8 pontos. Tornar a seção **dirigida pela textura**: liso = fita flat; ondulado = fita levemente arqueada; cacheado = tubo arredondado; crespo = fita crimpada achatada. Diferenciação forte mesmo sem mudar a centerline.

### T9 — Modifiers independentes: Twist + Noise + Curls
`docs/workflow.md` → Extra (Mask/Thickness/Twist/Noise/Curls).
- Twist (rolagem axial), Noise (frizz), Curls (hélice) como camadas independentes sobre o perfil.
- **Onde aplicar:** `hairCardGeometry.ts` já tem `twist` pouco usado; adicionar twist/noise/curls dirigidos pelo `textureProfile`. Crespo: curls apertados + noise alto + twist; liso: todos ~0.

### T10 — Curvas-guia → parede → quad mesh com loops evenly spread
`docs/workflow.md` → The idea / Conversion (Loop Step, Deviation, Fix Sharp Angles, Relax, Bulge, Second Surface).
- Paradigma: 2+ curvas-guia definem bordas da mecha; parede entre elas vira quad mesh limpo com loops uniformes + bulge (camber).
- **Onde aplicar:** conceito para melhorar topologia dos cards/locks (nosso camber já é um "bulge"). Adotar **relaxamento de loops** e **bulge por textura** para refinamento. Não reescrever o motor; aplicar relaxamento leve onde há kinks.

### T11 — Coroa com whorl + linha de partição
`docs/workflow.md` → Crowns (whorl, parting line, connectors, rings).
- Cabelo flui de um redemoinho e da partição, não radial puro.
- **Onde aplicar:** `scalpMass.ts:addRadiatingCrownCards` — adicionar direção de fluxo a partir de whorl + `sidePart` (hoje radial). Melhora realismo do topo.

### T12 — Volume Lock (fechado) + Cap/Fill/Density
- Lock fechado = tubo com volume; Cap fecha pontas; Fill tapa gaps; Density localizada.
- **Onde aplicar:** cacheado/crespo podem usar locks fechados (tubo) para volume; nosso afro coeso já cobre gaps. Conceito valida a cobertura de scalp.

## Prioridade de integração (não quebrar o contrato central)

| Prioridade | Técnica | Arquivo alvo | Ganho |
| --- | --- | --- | --- |
| P0 | T1 ruído multi-freq (frizz) | hairLocks, hairCardGeometry, textures/hair | orgânico + diferencia crespo |
| P0 | T8 seção por textura | hairLocks (profile) | diferenciação forte |
| P1 | T2 Hermite raiz/meio/ponta | hairLocks, hairCardGeometry | refinamento |
| P1 | T3 clumping | textures/hairCards, scalpMass | diferenciação |
| P1 | T9 twist/noise/curls | hairCardGeometry, textureProfile | diferenciação |
| P2 | T5 tip breakup | hairLocks | refinamento cacheado/crespo |
| P2 | T4 onda secundária | hairLocks | refinamento ondulado |
| P2 | T11 whorl/parting flow | scalpMass | realismo topo |
| P3 | T6 variação/highlights | palette, strands | refinamento |
| P3 | T10 relax de loops | hairCardGeometry | topologia |

Tudo entra via `textureProfile.ts` (fonte única). Determinismo por seed preservado. Sem aumento indiscriminado de polígonos.