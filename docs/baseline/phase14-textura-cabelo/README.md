# Fase 14+15 — Textura de cabelo: diferenciação + refinamento (30/11/2026)

**Branch:** `feat/hair-texture-v2` (a partir de `main` @ `122eece`).
**Escopo:** modo `highpoly`. Modo voxel, `CharacterConfig`, presets, locks, histórico,
persistência, animações e exportação preservados. Determinismo por seed mantido
(`core/prng.ts` intocado).

## TL;DR

As 4 texturas (liso/ondulado/cacheado/crespo) agora são **claramente distintas em todos
os penteados**, o **afro responde à textura**, os cachos deixaram de ser "salsichas"
(mechas mais finas/numerosas, coil/crimp definidos), o **rosto fica livre**, e
`long_straight + crespo` encolhe (shrinkage) em vez de virar bola tipo afro.
Tudo dirigido por um único `src/engine/hair/textureProfile.ts`.

## Condições de captura (idênticas ANTES / DEPOIS)

- Motor: Playwright Python + Chromium headless + SwiftShader (`--use-angle=swiftshader`),
  vite dev server na porta 3000, módulos importados do dev server.
- Seed fixa `PF-PHASE14-TEX`; `artStyle=highpoly`; shader `standard`; outline off.
- Luzes: hemi(`#fff6eb`,`#66758d`,1.9) + dir(`#fff3e0`,2.4,[1.6,2.4,2.2]) +
  dir(`#a9c6ff`,2.0,[-2.2,1.6,-2.4]); fundo `#222833`.
- Renderer 560×560 (matriz) / 480×480 (closes), antialias, `preserveDrawingBuffer`, SRGB, fov 30.
- Câmera fixa por estilo (tabela `CAM` em `render.py`), vistas **frente** e **3/4** (az 35°).
- Franja `straight`; sem headwear/eyewear/neckwear/back/earrings; apose estático.
- `waveAmount/curlAmount = HAIR_TEXTURE_CONTROLS[texture]` (como a UI aplica ao trocar textura).
- Matriz: 4 texturas × 6 estilos (`long_straight, bob, short_crop, curly_afro, ponytail, pixie`) × 2 vistas = 48 PNGs por pasta.

Scripts: `render.py before|after`, `make_sheet.py`, `closeup.py`, `probe.py`.

## O que mudou (resumo por causa raiz)

- **RC1 coroa binária** → `scalpMass.ts` usa wave/curl do perfil (não `isCurly`), lift/volume
  por textura, mechas mais finas/numerosas (`lockWidthMul/lockCountMul`), fluxo whorl+partição (B4).
- **RC2/RC4 downgrades** → `longshell.ts`/`bangs.ts` honram `hTex` (sem cacheado→ondulado,
  sem crespo→cacheado); wave/curl do perfil; `drop × lengthMul`, `flare × flareMul`.
- **RC3 curl gate** → `hairCardGeometry.ts` remove `lengthSegs >= 8`; card curto com curl
  ganha `cardMinSegs` (12–14) e enrola; raio de coil do perfil; crimp + frizz.
- **RC5 atenuações** → crop/strands/buns/ponytail/pompadour respondem ao perfil (partes
  soltas), scalp puxado sleek continua sleek.
- **RC6 afro** → `scalp.ts` clusterCount/sharp/amp/micro/bump por textura; crown cards do
  afro por textura (`scalpMass.ts`).
- **RC7 silhueta** → shrinkage (`lengthMul`), flare e volume por textura em todos os builders.
- **RC8/RC10 material/grão** → `textures/hair.ts` grão distinto (paralelo/S/espiral/crimp)
  + frizz + clumping; `hairstyles.ts` roughness por perfil.
- **Refinamento (A/B/C)** → `textures/hairCards.ts` pintura em camadas (massa volumétrica
  borrada + 3 camadas de fios + máscara de densidade no alpha + cor/width por fio +
  Hermite + onda primária/secundária + frizz + clumping + tip spread); `hairLocks.ts`/
  `hairCardGeometry.ts` seção por textura, twist independente, relaxamento de loops,
  taper Hermite C1.

## Orçamento de triângulos (cabelo, frente) — antes → depois

| Estilo | liso | ondulado | cacheado | crespo |
| --- | --- | --- | --- | --- |
| long_straight | 19150→19246 | 19534→25774 | 35182→43066 | 37774→38294 |
| bob | 24862→24958 | 25054→33886 | 45918→47218 | 49374→41798 |
| short_crop | 13710→13918 | 13710→18574 | 24014→25874 | 25934→23606 |
| curly_afro | 68902→35302 | 68902→47302 | 68902→66762 | 68902→57070 |
| ponytail | 21134→21230 | 21214→28510 | 37710→40386 | 40750→35502 |
| pixie | 16990→17198 | 17150→23070 | 30238→31490 | 32510→28214 |

Ondulado/cacheado sobem moderadamente porque antes eram **zerados/rebaixados** (agora
geometria real); crespo e afro caem (mechas mais curtas/finas). Sem aumento indiscriminado.

## Testes / gates

- `bun run test`: **127/127** (120 existentes + 7 novos em `textureProfile.test.ts`).
- `bun run typecheck`: limpo. `bun run build`: verde.
- Novos testes: coroa não-binária, coil em card curto, shrinkage, franja sem downgrade,
  determinismo, perfil único, Hermite C1 / frizz determinístico.

## Limitações honestas (o que ainda não está perfeito)

- Em close extremo, a coroa cacheada ainda lê como fitas enroladas largas (não ringlets
  finos de salão); o crespo como "flakes" crimpados. Diferenciação e refinamento melhoraram
  muito, mas não é fotorrealista.
- Ondulado em estilos curtos gera swooshes grandes (onda forte); pode ser suavizado num passe futuro.
- A máscara de densidade dos cards cria bordas alpha duras em alguns ângulos (look low-poly
  painterly, aceitável, mas não perfeitamente macio).
- Vistas da matriz (frente/3-4 frontal) não mostram a cauda do ponytail; a resposta de
  textura da cauda está no código (`tLen` + perfil) e nos triângulos, não nessas vistas.

## Evidência

- `before/contact-sheet-frente.png`, `before/contact-sheet-tres.png`
- `after/contact-sheet-frente.png`, `after/contact-sheet-tres.png`, `after/close-sheet.png`
- `compare-<style>.png` (antes | depois por estilo)
- `before/manifest.json`, `after/manifest.json` (tris por célula)
