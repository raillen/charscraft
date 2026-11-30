# Análise profunda — cabelo High Quality Low Poly

**Projeto:** PolyForge Studio / charscraft
**Data:** 30/11/2026
**Baseline:** `main` @ `122eece` — typecheck limpo, 120/120 testes verdes.
**Escopo:** modo `highpoly` ("High Quality Low Poly"). Modo voxel preservado.

## TL;DR

O cabelo parece "sempre o mesmo" porque a **textura escolhida (liso/ondulado/cacheado/crespo) quase não chega à geometria**. A massa dominante (coroa) usa uma decisão binária `isCurly`; os estilos longos rebaixam cacheado→ondulado; franjas e cards curtos **nunca enrolam** por um bug de segmentos; e quase todos os estilos atenuam ou zeram os sliders de onda/curl. O resultado: as 4 texturas convergem para o mesmo cabelo liso-ondulado suave.

A correção central é um **perfil de textura único** (`textureProfile.ts`) consumido por todos os builders, mais a remoção dos downgrades e do bug da porta de curl. A silhueta continua definida pelo penteado; a textura passa a definir o comportamento da fibra (onda, cacho, crimp, encolhimento, volume, brilho).

## Ground truth visual (renders baseline `before/`)

Confirmado nos contact-sheets de `docs/baseline/phase14-textura-cabelo/before/`:

- **Liso e ondulado JÁ diferem** entre si. O problema não é "as 4 idênticas" em tudo.
- **Cacheado ≈ crespo em todos os estilos** (binário `isCurly`, RC1). Confirmado.
- **`curly_afro`: as 4 texturas são praticamente idênticas** (RC6). Confirmado — prioridade.
- **Refinamento péssimo no cacheado/crespo:** viram massas chunky de "salsichas" emaranhadas, grossas, sem cachos definidos. Causa: poucas mechas grossas (`thicknessRatio 0.62`) + coil largo. Correção: mechas mais finas e mais numerosas, taper Hermite (T2), frizz (T1), seção por textura (T8), clumping (T3).
- **Bug de clearance facial:** `bob` e `long_straight` cacheado/crespo cobrem olhos/rosto com as massas chunky.
- **`long_straight` + crespo** lê como massa redonda tipo afro, não cabelo longo crespo. O drop precisa responder à textura (shrinkage).

Alvo visual: 4 texturas distintas **e bonitas** por estilo; afro responde à textura; cachos refinados (não salsichas); rosto livre. Ver `docs/REFERENCIAS_CABELO.md` para as técnicas externas (GPL-3.0: reimplementar, não copiar).

## Como o cabelo é montado hoje

`buildModularHairGroup` (`src/engine/hair/hairstyles.ts`) monta em camadas:

1. **Scalp/root shadow** — cap conformado ao crânio (`scalp.ts:createConformingHairCapGeometry`). Massa interna escura.
2. **Coroa radiante** — `styles/scalpMass.ts:addRadiatingCrownCards`. ~60–74 mechas espessas sobre o topo. **É a massa mais visível.**
3. **Volumes do estilo** — longshell, ponytail, buns, braids, afro, etc.
4. **Acabamento** — franjas (`bangs.ts`), flyaways, mechas longas (`strands.ts`).

Materiais: vertex colors + textura de grão (`textures/hair.ts`, `textures/hairCards.ts`).

## Causas raiz (com evidência)

### RC1 — Coroa com textura binária (a causa nº 1 do "cabelo igual")
`styles/scalpMass.ts:46`
```ts
const isCurly = hs === 'short_curly' || hs === 'long_curly' || hTex === 'curly' || hTex === 'coily';
```
`styles/scalpMass.ts:145-146`
```ts
waveAmount: isCurly ? 0.28 : Math.min(0.22, config.hair.waveAmount * 0.35),
curlAmount: isCurly ? 0.38 : 0,
```
- Liso e ondulado: ambos `curl 0`, `wave ≤ 0.22` → **idênticos**.
- Cacheado e crespo: ambos `wave 0.28 / curl 0.38` fixos → **idênticos**.
- A coroa domina a silhueta do topo; logo, as 4 texturas parecem o mesmo corte.

### RC2 — Longshell rebaixa a textura do usuário
`styles/longshell.ts:19,79`
```ts
const isWavy = hs === 'wavy_shoulder' || hs === 'bob_curly' || hTex === 'wavy' || hTex === 'curly';
hairTexture: isWavy ? 'wavy' : hTex,   // cacheado vira ondulado
```
`styles/longshell.ts:80`
```ts
waveAmount: hs === 'long_straight' ? 0 : hs === 'bob' ? 0.02 : hs === 'lob' ? 0.04 : ...
```
- Escolher **crespo** num `long_straight`/`bob`/`lob` força onda 0 → cabelo liso.
- `bob_curly` + crespo é rebaixado para ondulado.

### RC3 — BUG: cards curtos nunca enrolam
`hairCardGeometry.ts:129`
```ts
if (curlAmount > 0.01 && lengthSegs >= 8) { ...coil... }
```
- Franjas usam `lengthSegs: 6` (`bangs.ts:125`); topo curto usa 5–6 (`cropsidepartundercut.ts:87,110`).
- Com `lengthSegs < 8` o coil é **pulada inteiramente** → franja/topo sempre lisos, mesmo crespo.
- Raio de coil do card também é minúsculo: `baseWidth*(0.08+curl*0.16)` (`hairCardGeometry.ts:130`) vs mecha `(0.28+curl*0.75)` (`hairLocks.ts:156`). Mesmo quando ativa, a curva mal aparece.

### RC4 — Franja rebaixa crespo→cacheado e limita tudo
`styles/bangs.ts:118,120-121`
```ts
hairTexture: hTex === 'coily' ? 'curly' : hTex,
waveAmount: Math.min(0.22, config.hair.waveAmount * 0.4),
curlAmount: isCurly ? 0.18 : 0,
```

### RC5 — Atenuação/zeros sistemáticos por estilo
| Arquivo | Efeito |
| --- | --- |
| `ponytail.ts:67-68` | rabo: wave×0.45, curl×0.35 |
| `pompadour.ts:59-60` | wave×0.25, curl 0 |
| `buns.ts:61-62,179-180` | coque: wave 0.02–0.04, curl 0 |
| `cropsidepartundercut.ts:82-83` | wave×0.6, curl×0.35 |
| `strands.ts:287,326,360,407,448,559,597` | quiff/fauxhawk/buzz/cornrows/locs/single_braid/partline: `'straight'` 0/0 hardcoded |
| `mohawk.ts:71`, `spiky.ts:72` | `'straight'` 0/0 |

Os sliders "Ondulação"/"Encaracolamento" da UI quase não têm efeito visível.

### RC6 — Afro não responde à textura
`scalp.ts:529` — única diferença: `clusterCount = coily ? 38 : 32`.
`styles/scalpMass.ts:233-235` — crown cards do afro sempre `'coily'`, wave 0.1 / curl 0.22 fixos.
Afro cacheado e crespo ficam iguais.

### RC7 — Sem resposta de silhueta à textura
Comprimento/flare/volume não variam com a textura. Crespo real **encolhe** (~25–35%) e **abre** mais; liso é sleek e longo. Hoje `drop` só varia por estilo (`longshell.ts:9-18`); flare é binário (`strands.ts:72`).

### RC8 — Grão de textura sutil demais
`textures/hair.ts:22-27` — amplitude 0.002–0.022 do tamanho (em 256px: 0.5–5.6px).
`textures/hairCards.ts:101-115` — diferenças de freq/amplitude pequenas.
A diferença de material entre texturas é quase imperceptível à distância normal.

### RC9 — Presets de estilo sobrescrevem a textura
`components/inspector/sections/HairSection.tsx:15` — trocar penteado reaplica `HAIR_STYLE_TEXTURE_PRESETS[style]` (texture+wave+curl). O usuário perde a textura que escolheu. (Comportamento intencional de preset; tratado como melhoria opcional P2.)

### RC10 — Material sem resposta por textura
`hairstyles.ts:99-147` — roughness fixo 0.58/0.56 para tudo. Crespo deveria ser mais fosco; liso, mais brilho anisotrópico.

## Contrato de implementação

### Peça central: `src/engine/hair/textureProfile.ts` (novo)

Fonte única de verdade por textura. Exemplo de forma:

```ts
export interface HairTextureProfile {
  wave: number;          // onda base (0..1)
  curl: number;          // cacho base (0..1)
  coilTurns: number;     // voltas da hélice ao longo da mecha
  coilRadiusMul: number; // raio do coil × baseWidth
  crimp: number;         // zig-zag apertado do crespo (0 liso..1 crespo)
  lengthMul: number;     // encolhimento do comprimento (shrinkage)
  flareMul: number;      // abertura lateral
  volumeMul: number;     // volume da coroa
  liftMul: number;       // lift da coroa
  cardMinSegs: number;   // segmentos mínimos p/ curl aparecer no card
  roughness: number;     // resposta de material
  sheen: number;         // brilho anisotrópico
}
export function getHairTextureProfile(texture: HairTextureType, hair: HairParams): HairTextureProfile;
```

Valores de partida (implementador pode calibrar com renders):

| Textura | wave | curl | coilTurns | coilRadiusMul | crimp | lengthMul | flareMul | volumeMul | roughness |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| straight | 0.02 | 0 | 0 | 0 | 0 | 1.00 | 1.00 | 1.00 | 0.50 |
| wavy | 0.62 | 0.04 | 1.4 | 0.30 | 0 | 0.96 | 1.06 | 1.04 | 0.55 |
| curly | 0.18 | 0.76 | 4.5 | 0.52 | 0.1 | 0.86 | 1.18 | 1.12 | 0.62 |
| coily | 0.04 | 1.00 | 7.0 | 0.30 | 0.8 | 0.72 | 1.30 | 1.22 | 0.78 |

`waveAmount`/`curlAmount` do config (já derivados da textura pelo `schema.ts`) continuam como override do usuário sobre a onda/cacho base. O perfil fornece o resto (coil, crimp, silhueta, material).

### Mudanças obrigatórias

1. **`hairCardGeometry.ts`** — remover a porta `lengthSegs >= 8`; quando `curl > 0.15`, elevar `lengthSegs` ao mínimo do perfil (10–14). Raio de coil dirigido pelo perfil. Aplicar crimp do crespo. Manter contrato UV/normais.
2. **`hairLocks.ts`** — diferenciar crespo (crimp apertado, raio menor, mais voltas) de cacheado (hélice mais larga). Manter os testes atuais: `wavy > straight×1.25`, `curly > straight×1.35`, `coily.segmentos > curly`.
3. **`scalpMass.ts` (coroa radiante)** — trocar `isCurly` binário por wave/curl do perfil em força total (sem cap 0.22). Lift/volume por textura. Manter `crownProfile` por estilo.
4. **`longshell.ts`** — honrar `hTex` (sem downgrade); wave/curl do config em força total; `drop × lengthMul`, `flare × flareMul`, `tipWidth` por textura.
5. **`bangs.ts`** — honrar `hTex` (sem coily→curly); curl do perfil; `lengthSegs` automático; franja cacheada/crespa mais curta e enrolada.
6. **`cropsidepartundercut.ts`** — wave/curl do config (reduzir/remover atenuação ×0.6/×0.35); `lengthSegs` automático.
7. **`strands.ts`** — `addLongStrands`: `drop × lengthMul`, `flare × flareMul`; ringlets para cacheado E crespo (não só `long_curly`). Remover `'straight'` hardcoded onde a textura deve aplicar (quiff/fauxhawk podem manter estrutura, mas com grão/textura). Locs/cornrows/braids são estilos protetores (estrutura fixa) — manter, mas bordas soltas respondem à textura.
8. **`buns.ts` / `ponytail.ts` / `pompadour.ts`** — partes soltas respondem ao perfil; scalp puxado sleek pode continuar sleek (intenção do estilo).
9. **`scalp.ts` (afro)** — `clusterCount`/`sharp`/`amp` por textura (cacheado: lobos maiores e menores; crespo: muitos e apertados); crown cards do afro por textura.
10. **`textures/hair.ts` + `hairCards.ts`** — grão visivelmente diferente por textura (crespo zig-zag denso, cacheado espiral, ondulado S, liso paralelo), mantendo o look painterly HQ.
11. **`hairstyles.ts`** — roughness/sheen do material por perfil; passar perfil via `HairStyleContext`.

### Opcional (P2, só se não arriscar o contrato)
- `HairSection.tsx`: ao trocar penteado, só aplicar preset de textura se o usuário não customizou a textura atual.

### Restrições inegociáveis
- Preservar `CharacterConfig`, presets, locks, histórico, persistência, modo voxel, animações, exportação.
- Determinismo por seed (sub-seeds estáveis). Não alterar `core/prng.ts` (mantém `GENERATOR_VERSION`).
- Não aumentar polígonos indiscriminadamente. Crespo: mais segmentos por mecha, porém mechas mais curtas/menos numerosas — orçamento de triângulos equivalente.
- **120 testes atuais verdes** + novos testes de diferenciação.
- `bun run typecheck` e `bun run build` verdes.

### Novos testes mínimos
- Coroa: wave/curl efetivos diferem entre as 4 texturas (não binário).
- Card curto com `curl > 0.15` gera coil (bounding box lateral > card liso).
- `long_straight` + crespo: drop menor que `long_straight` + liso (shrinkage).
- Franja crespa ≠ franja lisa (sem downgrade).
- Determinismo: mesma config+seed → mesma geometria.

### Verificação visual (obrigatória como evidência)
Usar o padrão de `docs/baseline/phase7-orelhas/render.py` (Playwright Python + SwiftShader + vite dev server) para capturar **antes/depois**:
- Matriz: 4 texturas × estilos representativos (`long_straight`, `bob`, `short_crop`, `curly_afro`, `ponytail`, `pixie`), vistas frente + 3/4.
- Salvar em `docs/baseline/phase14-textura-cabelo/` com contact-sheet e README.
- Sem render real, não declarar melhoria visual comprovada.

## Plano de júri

Dois agents **independentes** (contextos separados, sem conversa compartilhada) revisam: diff contra `122eece`, renders antes/depois, testes, e o contrato acima. Cada um emite veredito por eixo (diferenciação de textura, variedade, bugs, refinamento, regressões) + ação (`approve` / `refine`).

**Nota de disponibilidade de modelos:** o usuário pediu júri com "Gemini Only" e "Deepseek v4.1 1017". Nesta sessão, `list_subagent_models` autoriza apenas `qwen-gmail/qwen4-max`. Os dois jurados rodam nesse modelo disponível, em contextos independentes. A diversidade de modelos não está disponível neste ambiente; registrar transparentemente. Se o usuário autorizar outros providers, o júri pode ser re-executado neles.

---

## Status da rodada 2 (30/11/2026) — veredito "refine" endereçado

Os dois júris deram "refine" (refinamento artístico ~4/10, alvo ≥7). Esta rodada fecha
os bloqueadores contratuais do Júri B e avança o acabamento do Júri A.

### Contratuais fechados
1. **Protetores com bordas vivas:** locs/cornrows/single_braid/twists/braids mantêm a
   estrutura da trança e ganham baby hairs dirigidos pelo perfil (`addProtectiveBabyHairs`).
2. **Sliders mortos:** mohawk/spiky/buzz agora aplicam textura atenuada (`hTex`, wave/curl
   ×0.25, grão por perfil) em vez de `straight 0/0`.
3. **SSOT:** `TEXTURE_DEFAULTS`/`TEXTURE_CARD_DEFAULTS` removidos; `baseWave/baseCurl`
   derivados do catálogo `HAIR_TEXTURE_CONTROLS`; `getHairTextureBase` usado (não morto).
4. **RC2 regressão:** `bob_curly`/`long_straight` + crespo não rebaixa (teste dedicado).
5. **Orçamento:** guarda por estilo×textura (teto 130k tris de cabelo).

### Refinamento artístico (Júri A)
- **Bug item 10 resolvido:** linhas finas retas soltas no `short_crop` crespo/cacheado
  eram cards degenerados (crimp aliasado: ~11 voltas em ~18 segmentos, amplitude >
  comprimento de onda). Correção: frequência de coil/crimp limitada a ≥3 amostras/volta
  + micro-crimp de menor amplitude. Confirmado nos closes (sem espigões retos).
- **Cacheado:** seção tube arredondada, mechas mais finas/numerosas, mais segmentos,
  relax mais forte, taper de ponta. **Crespo:** micro-coils orgânicos, cards menores,
  blur de alpha por frizz, fosco. **Ondulado:** swooshes mais calmos + onda secundária
  (fase ×1.71) + tip spread; gaps do topo do afro fechados. **Material:** specular
  estreito + roughness maior (ondulado/cacheado/crespo), tudo via perfil.

### Gates
`bun run typecheck` limpo; `bun run test` **130/130**; `bun run build` verde.

### Limitações honestas
O crespo ainda lê como massa chunky angular em close extremo (não massa coily macia de
salão); o cacheado ainda não é ringlet fotorrealista; ondulado curto ainda tem swooshes
pronunciados. O acabamento melhorou mas o look low-poly painterly permanece — não é
fotorrealista. A igualdade com o LISO (referência) é parcial: a diferenciação e a
ausência de bugs estão sólidas; a suavidade orgânica do crespo/cacheado ainda tem espaço.
