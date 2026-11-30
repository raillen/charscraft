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

- `bun run test`: **130/130** (127 da rodada 1 + RC2 no-downgrade + guarda de orçamento).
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

---

## Rodada 2 — refinamento artístico + contratos (30/11/2026, continuação)

Veredito dos júris: "refine". Esta rodada ataca o acabamento (alvo: equalar o LISO,
que é a referência) e fecha os bloqueadores contratuais do Júri B.

### Intenção dos estilos protetores (contratual)
Locs, cornrows, single_braid, rope twists e braids **mantêm a estrutura da trança/loc**
(a silhueta protetora é intencional e não deve virar cabelo solto). O que faltava era
vida nas bordas: agora `addProtectiveBabyHairs` (`styles/strands.ts`) adiciona baby
hairs / flyaways nas têmporas/laterais/nuca que **respondem ao perfil** (wave/curl/frizz
de `hTex`), sem bloquear a janela dos olhos. A trança continua lisa/estruturada; as
bordas é que ganham a textura escolhida.

### Sliders mortos corrigidos (contratual)
`mohawk`, `spiky` e `buzz_cut` usavam `straight 0/0` (sliders ignorados). Agora aplicam
**textura atenuada**: `hairTexture = hTex` + `wave/curl × 0.25` + grão por perfil. A
silhueta (crista/espinho/stubble) é preservada; só o grão da fibra muda. Buzz crespo
2198→5654 tris, mohawk crespo 1990→4014 — dentro do orçamento.

### SSOT (contratual)
`TEXTURE_DEFAULTS` (hairLocks) e `TEXTURE_CARD_DEFAULTS` (hairCardGeometry) foram
**removidos**; ambos derivam de `getHairTextureBase`. `baseWave/baseCurl` agora são
**derivados do catálogo** `HAIR_TEXTURE_CONTROLS` (não duplicados). Teste pinça
`base == catálogo` para as 4 texturas.

### Refinamento artístico feito
- **Bug das linhas finas retas (item 10):** cards degenerados em `short_crop`
  crespo/cacheado. Causa: crimp com ~11 voltas em ~18 segmentos (<2 amostras/volta) e
  amplitude > comprimento de onda → a fita plana aliasava em espigões retos. Correção:
  **frequência limitada por segmentos** (≥3 amostras/volta) em `hairCardGeometry` e
  `hairLocks` + amplitude de micro-crimp reduzida. Fios soltos retos eliminados (ver closes).
- **Cacheado:** seção **tube** (octógono arredondado) em `hairLocks` → ringlets redondos
  em vez de fitas; mechas mais finas/numerosas (`lockWidthMul 0.4`, `lockCountMul 1.8`);
  mais segmentos por volta (fibras 28, cards `cardMinSegs 18`); relax de loops mais forte;
  taper de ponta do ringlet afinado.
- **Crespo:** micro-coils/crimp orgânico (crimp suavizado + relax 0.42), cards menores e
  mais numerosos, **blur da máscara de densidade escalado por frizz** + `alphaTest` por
  perfil para amaciar bordas; fosco (`roughness 0.84`, `sheen 0.12`).
- **Ondulado:** swooshes mais calmos (`waveAmount × 0.34` no longshell, espessura 0.9),
  **onda secundária no eixo cruzado (fase ×1.71)** + frizz + `tipSpread 0.18` para quebrar
  bulbos; gaps escuros do topo do afro fechados (camada interna `sqrt(lockWidthMul)` +
  under-shell clareado 0.36→0.46).
- **Material:** specular mais estreito no cabelo (toon + painterly, `glsl.ts`); roughness
  maior em ondulado/cacheado/crespo (0.6/0.68/0.84) para tirar o plástico; tudo via perfil.

### Testes novos (rodada 2)
- **RC2:** `bob_curly`/`long_straight` + crespo **não rebaixa** a ondulado/cacheado
  (contagem de vértices distinta + crimp espalha além do liso).
- **Guarda de orçamento:** todo estilo × textura ≤ **130k** tris de cabelo (33 estilos × 4).

### Limitações honestas (rodada 2)
- O crespo ainda lê como **massa chunky angular** em close extremo, não uma massa coily
  densa e macia de salão. O relax + blur suavizaram, mas o low-poly painterly permanece.
- O cacheado melhorou (ringlets mais finos/redondos) mas ainda não é ringlet de salão
  fotorrealista; em alguns ângulos as fitas da coroa ainda aparecem largas.
- Ondulado curto ainda tem swooshes pronunciados (mais calmos que antes, não sutis).
- A guarda de 130k é um teto de regressão, não um alvo de otimização; os estilos longos
  cacheados (~100–115k) são os mais pesados.
- Renders da matriz usam vistas frente/3-4 frontal; a resposta de textura de caudas
  (ponytail/braids) está no código e nos tris, não necessariamente nessas vistas.

## Polimento final — 5 ajustes dos júris (30/11/2026, rodada 3)

**TL;DR:** 5 melhorias pequenas e opcionais recomendadas pelos 2 júris, cada uma em
commit próprio. **131/131 testes**, typecheck/build verdes; teto de 130k tris por
estilo × textura preservado. `prng.ts` intocado; voxel/export preservados.

### O que mudou
1. **Coroa do crespo em micro-tube** (`hairLocks.ts` + `scalpMass.ts`): a coroa do
   crespo (radiante + afro) passa à seção octogonal arredondada (`tube`) com
   **0.5× da largura** e espessura quase redonda, via knob `sectionOverride`.
   Mata a leitura de "lasca de madeira" em close; crimp/frizz da centerline
   permanecem. Budget neutro (mesma contagem de vértices).
2. **Fade edge-on nos cards** (`shaders/glsl.ts`): no shader custom, cards de cabelo
   com `alphaTest` recebem `alpha *= smoothstep(0, 0.25, |dot(Nworld, Vworld)|)`,
   aplicado ao teste de discard e ao alpha final. Só age near-edge-on
   (|dot| < 0.25); o corpo do card mantém alpha cheio — sem buracos no corpo.
3. **Ondulado curto ×0.6** (`context.ts` + `scalpMass`/`cropsidepartundercut`/
   `pompadour`): helper único `shortCutWaveMul` escala a onda primária dos cortes
   curtos (short_crop, short_curly, pixie, quiff, pompadour, side_part, undercut,
   spiky, fauxhawk); estilos longos preservados.
4. **Coroa cacheada ×0.85** (`scalpMass.ts`): locks da coroa curly 15% mais finos
   nos dois builders — some a leitura de fita larga em ângulos rasantes.
5. **Teste RC4 ponytail** (`textureProfile.test.ts`): cauda coily ≠ curly em
   contagem de vértices (1305 vs 1080) e span lateral (+2.5%), além do shrinkage
   distinto. Passou na geometria atual — nenhum builder alterado.

### Commits (rodada 3)
- `c3f10ee` feat(hair): coily crown micro-tube — round octagon section at half width
- `7de728c` feat(hair): edge-on fade for alpha-tested hair cards
- `03a6c6b` feat(hair): calm primary wave x0.6 on short cuts
- `6d8f94e` feat(hair): thin curly crown locks x0.85
- `e72a956` test(hair): RC4 ponytail coily tail must differ from curly

### Limitações honestas (rodada 3)
- O fade edge-on é **exclusivo do shader custom no viewer**: a matriz baseline usa
  shader `standard` e o export GLB converte shader → standard, então o fade não
  aparece nesses renders nem no GLB exportado.
- O micro-tube melhora a leitura de fibra da coroa crespa, mas o low-poly painterly
  permanece em close extremo.
- A distinção ponytail coily/curly é garantida por teste (vértices/span/shrinkage);
  de frente as silhuetas seguem próximas por design (mesma cauda, fibras diferentes).
