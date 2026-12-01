# Análise — Roupas HQ (acabamento, camadas, texturas e decals)

**Data:** 30/11/2026
**Escopo:** vestuário superior e inferior (malha, fitting, camadas), pipeline de tecido,
estampas e decals personalizados.
**Estado:** implementado (camadas, fitting, tecido, padrões e decals); confirmação visual em
browser pendente nesta máquina (sem GPU/browser). Evidência numérica em
`docs/baseline/cloth-layers/after.json` e testes `garments/layers.test.ts`,
`textures/fabric.test.ts` e `core/decalSchema.test.ts`.
**Não confundir com:** cabelo (rodada anterior, `PLANO_REFINAMENTO_MAXIMO.md`).

## TL;DR

A roupa hoje é um **loft genérico do torso vestido por cima da pele**, sem pilha de camadas
e sem regra de "por cima / por baixo" entre peças. Três bugs estruturais explicam os relatos:

1. **Cós da calça corta a camisa** — o aro do cós é maior que a barra da peça de cima.
2. **Superfícies coincidentes** — top, bottom e mangas são projetados no **mesmo** offset
   (`bodyFit` margin 0.012), então z-fightam onde se sobrepõem (cintura, saia/túnica).
3. **SDF do corpo não é o corpo** — o campo usado no fitting ignora busto, barriga, costas e
   deltoide musculoso, então a pele atravessa o pano no peito/barriga.

Textura: resolução limitada a 256 (bug), uma repetição por peça, preenchimentos chapados,
sem camada de decal, sem controle de escala. Não existe upload nem modos de mesclagem.

A correção é **arquitetural e localizada**: uma pilha de camadas explícita, um SDF que espelha
os anéis reais do corpo e um pipeline de tecido com camadas (base → detalhe → decal).

---

## Evidência medida (baseline)

Sonda headless em `scripts/.tmp-layer-probe.ts` (assembly real, config default):

| Medida | Valor | Significado |
| --- | --- | --- |
| Raio máximo do cós (`Bottom_Waistband`) | **0.198** | cós projetado para fora |
| Raio máximo da camisa na mesma faixa | 0.178 | barra da camisa **dentro** do cós |
| Faixa Y do cós | `hipY+0.001 … hipY+0.071` | mesma faixa da barra da camisa |
| Margem usada em top e bottom | 0.012 | superfícies coincidentes |

Capturas de referência: `docs/baseline/phase10-conform/tshirt-corpo.png` e `tank-corpo.png`
mostram o cós escuro atravessando a camisa, a "aba" da pélvis sobre o cós e a peça com
silhueta de tubo.

### Falhas estruturais (numeradas para os briefings)

**Camadas e geometria**

- **F1 — Cós maior que a barra.** `bottom.ts` calcula o cós com `hipW + pad*0.55` e o top com
  `hipW*1.01 + silhouette`. Não há regra relativa entre peças → a de baixo vence onde é maior.
- **F2 — Offset único.** `applyBodyFit` usa `margin = 0.012` para top, bottom e mangas. Duas
  peças na mesma margem = mesma superfície → z-fighting e "pisca-pisca" na cintura.
- **F3 — SDF ≠ corpo esculpido.** `bodyFit.baseRadiiAt` é uma elipse quadril→cintura→peito.
  O corpo real tem `frontBulge` (busto/barriga), `backIndent`, `latSpread`, `shapeMul` e
  deltoide com `musculatura`. O pano é preso numa elipse **menor** que o corpo → pele vaza.
- **F4 — Margem fixa e malha grossa.** A margem de 0.012 é menor que a flecha de uma corda
  de triângulo grande (polDensity baixa, corpo largo). Entre vértices, o pano corta a pele.
- **F5 — Aba da pélvis.** O primeiro anel do bottom (`rx = hipW*0.78`, `y=-0.095`) gera uma
  saia oval sobre a virilha, visível como "fralda" por cima do cós.
- **F6 — Sem regra de tuck.** Peça de cima e de baixo coexistem sempre; não existe
  "camisa por dentro" vs "camisa por fora".
- **F7 — Gola toroidal solta.** `top.ts` cria um torus num raio estimado; não segue o aro do
  decote da casca → flutua ou afunda conforme o corpo.
- **F8 — Barra/punho com raio fixo.** Bandas e punhos usam constantes e não derivam do aro da
  peça; descolam em corpos largos.
- **F9 — Detalhes não conformados.** Bolso, alças, lapelas, emblema e cordões são caixas soltas
  que não passam pelo `bodyFit` nem acompanham a casca.
- **F10 — Abertura frontal serrilhada.** `openFrontTorso` remove triângulos por centróide; a
  borda fica em degraus.
- **F11 — Saia/túnica coincidentes.** A saia sobe até `0.24*torsoHeight` com raio quase igual
  ao da túnica → mesmo problema de F2.
- **F12 — Mangas com costura/cap solta.** A manga é um loft próprio com blend de ombro; no
  encontro com o tronco a costura aparece e há hover em ombros musculosos.

**Textura e estampa**

- **F13 — Resolução travada em 256.** `size = min(256, resolution)` anula a opção 512.
- **F14 — Uma repetição por peça.** UV 0..1 por malha; listras/xadrez ficam gigantes no tronco e
  desalinhadas entre mangas e pernas.
- **F15 — Preenchimento chapado.** Sem grão, AO de costura, variação de tinta ou roughness map;
  o bump só aparece no shader Standard.
- **F16 — Detalhes sem mapa.** `secMat`/`accentMat` não recebem textura → acabamentos lisos.
- **F17 — Catálogo pobre.** 11 padrões, vários parecidos; camuflado são 5 manchas; poá
  desalinhado.
- **F18 — Sem decals.** Não existe upload, tiling, blend nem transformação de imagem.
- **F19 — UI sem controle de escala/estampa.** Nada de escala de padrão, intensidade de tecido
  por peça ou camadas.

**Persistência e segurança**

- **F20 — Sem sanitização de imagem.** Qualquer caminho novo de configuração precisa validar
  `data:` URL (tipo permitido + tamanho) e clampar todos os números.
- **F21 — Cota de localStorage.** Imagens em base64 podem estourar a cota; precisa limite,
  compressão e falha graciosa.
- **F22 — Randomização não conhece os novos padrões.**

---

## Plano de implementação

### Parte A — Camadas e acabamento (geometria)

1. **SSOT do corpo para fitting** (`anatomy/torsoProfile.ts`): exportar os anéis reais do
   tronco (busto, barriga, costas, latíssimo, pescoço) e a função `bodyRadiusAt(y, angle)`.
   `bodyFit` passa a usar esse campo; `createTorsoGeometry` consome a mesma fonte.
2. **Pilha de camadas explícita** (`garments/layers.ts`):
   `skin 0` → `bottom 0.010` → `top 0.018` (fora) ou `0.004` (por dentro) → `outerwear 0.026`.
   Toda peça recebe um `GarmentLayer` e o offset correspondente; nada compartilha superfície.
3. **Regra de tuck**: `top.tucked` (novo campo) decide quem fica por fora na cintura.
   Camisa por dentro → barra termina sob o cós e o cós fica externo; por fora → cós recuado
   e barra cobre o cós. Jaqueta/casaco/colete sempre externos; a camisa interna fica entre corpo
   e casaco.
4. **Margem adaptativa** (`bodyFit`): margem efetiva = `layerOffset + min(0.006, 0.35 * aresta
   média)` e reprojeção após a relaxação; garantir `d >= margin` em **todos** os vértices
   inclusive após Taubin.
5. **Cós e pélvis**: eliminar a aba frontal; cós derivado da barra da peça de cima
   (`hemRadius`), com gap mínimo de 4 mm;cós só existe quando visível.
6. **Acabamentos conformados**: gola/punho/barra loftados a partir do aro real da casca e
   passados pelo fitting; bolso/alças/lapela com offset da casca.
7. **Saia/túnica**: offset de camada na cintura; túnica externa por padrão.
8. **Abertura frontal**: relaxar o loop de borda (reaproveitar a rotina de loop de
   `openSleevelessArmholes`) e não deixar triângulo isolated.

**Aceite A (testes headless, sem WebGL):**
- `garments/layers.test.ts`: para 6 combinações corpo×top×bottom, nenhum vértice do corpo
  fica à frente do pano em região coberta (raycast do eixo para fora, tolerância 2 mm).
- Top e bottom no mesmo Y: separação radial ≥ 3 mm ou uma peça ausente; nenhum par de
  superfície com diferença < 1 mm (z-fight).
- `bodyFit` com busto/barriga/musculoso: nenhum vértice de pele fora do SDF+offset.
- `bun run typecheck` verde, testes existentes verdes (a falha de cabelo é pré-existente).

### Parte B — Tecido, estampas e decals

1. **Pipeline de textura em camadas** (`textures/garmentTexture.ts`):
   base tonal → padrão (escala configurável, ladrilhamento determinístico) → grão/AO de costura
   → decals (empilhados, na ordem da lista).
   Resolução real respeitando 64/128/256/512; `anisotropy` e mipmaps preservados.
2. **12 padrões novos**, todos procedurais e ladrilháveis: `herringbone`, `houndstooth`,
   `gingham`, `chevron`, `argyle`, `floral`, `stars`, `marble`, `tie_dye`, `circuit`,
   `pinstripe`, `terrazzo` (+ revisão dos 11 atuais).
3. **Escala do padrão** (`patternScale` 0.5–4): repete o desenho N× na textura e no bump.
4. **Decals** (`FabricDecal`): upload PNG/JPEG/WebP, lista por peça, ativar/desativar,
   modo de camada (`normal`, `multiply`, `screen`, `overlay`, `soft-light`, `add`),
   opacidade, grade `tileX`×`tileY`, offset, escala, rotação, cor de tingimento e espelhamento.
   Composição por canvas (`globalCompositeOperation`), imagem decodificada antes do build.
5. **UI**: seção de tecido dentro de "Roupas superiores" e "Roupas inferiores" com seletor de
   padrão, escala, e editor de decals (upload, cartões, controles, remover). Estados de erro
   legíveis (arquivo grande, formato inválido, cota cheia).
6. **Sanitização e persistência**: `schema.ts` valida data URL (`data:image/(png|jpeg|webp)`),
   limite de bytes, no máximo 4 decals por peça e clamps em todos os campos; imagens
   normalizadas para ≤ 512 px e ≤ 160 KB; falha de cota não derruba o app.
7. **Catálogo/UI/randomização**: rótulos, ícones de miniatura para os novos padrões e pools
   de randomização coerentes; locks continuam funcionando.

**Aceite B:**
- Testes de sanitização: payload hostil (URL `javascript:`, SVG, imagem gigante, campo extra)
  → descartado ou clampado, sem exceção.
- Testes de matemática dos decals: tiling/offset/rotação determinísticos e limitados ao canvas.
- Registro de padrões fechado: todo `FabricPatternId` desenha e tem miniatura.
- `bun run typecheck` verde e `bun run test` sem novas falhas.

### Integração (lead)

- Builders passam `garment` completo para `createGarmentTexture` (A).
- `App.tsx` pré-carrega decals persistidos e força rebuild quando as imagens ficam prontas.
- Revisão final: diff completo, typecheck, testes, build, relatório com evidência.

---

## Fora de escopo

- Refazer o cabelo (falhas de teste pré-existentes em `hair.test.ts` são registradas, não corrigidas).
- Simulação de tecido em runtime (PBD/Marvelous) e modelos aprendidos.
- Fotos reais como textura de base: tudo continua procedural; decals são a única imagem externa.

## Riscos

- **Custo de build**: fitting com SDF+relaxação roda por vértice; margem adaptativa não pode
  multiplicar passadas. Manter 4 iterações e medir tempo de assembly.
- **Exportação**: decals assados no canvas map entram no GLB; validar tamanho do arquivo.
- **Regressões visuais**: qualquer mudança de offset muda a silhueta; registrar baseline antes/depois.

---

## Resultado da implementação (30/11/2026)

### Camadas e fitting

| Correção | Evidência |
| --- | --- |
| Pilha de camadas (`garments/layers.ts`): fundo 10 mm, top por dentro 4 mm, top por fora 20 mm, saia 12 mm, casaco 26 mm | `layers.test.ts` (ordem estrita dos offsets) |
| Cós nunca atravessa camisa por fora | relatório: gap de banda +10 a +21 mm em tshirt, hoodie, tank, pear+fat |
| Camisa por dentro fica sob o cós | relatório: gap −9,3 mm (cós por fora) e 120/122 amostras |
| Cós dentro de túnica/saia | limite por altura (hip→waist→chest) em `resolveWaistbandLimit` |
| SDF do torso usa o busto/barriga reais | `createTorsoRadialProfile` + teste “radial torso profile follows the sculpted bust” |
| Margem adaptativa pela aresta do triângulo | `applyBodyFit`: `offset + min(6 mm, 0,3 × aresta)` |
| Pélvis sem “aba” frontal | anel de assento mais estreito e recuado |
| Decote não alarga no fitting | margem recua para 6 mm junto ao pescoço; teste do colar |
| Pele à frente do pano | `skinAhead = 0` em todas as 7 combinações do relatório |

### Textura, padrões e decals

- `createFabricTexture` agora respeita 64/128/256/512, ladrilha o padrão por `patternScale`
  (0,5–4), aplica grão de fibra, costura e as camadas de decal.
- 12 padrões novos somam 23 no catálogo; todos com miniatura e cobertura de teste.
- `decalAssets.ts` valida (`data:image/(png|jpeg|webp)`), reduz para ≤ 512 px, recomprime para
  ≤ 160 KB e registra a imagem antes do build.
- `decalLayer.ts` compõe grade, offset, escala, rotação, espelho, tingimento e seis modos de
  camada; a assinatura de cache usa hash FNV-1a, não a data URL.
- `schema.ts` descarta payloads hostis, clampa todos os números e limita 4 decals por peça.
- UI em **Roupas superiores/inferiores**: escala da estampa, “Por dentro da calça” e editor de
  decals com cartões, ativar/remover e controles completos.

### O que ainda não tem evidência

- Aparência final em WebGL (brilho do bump, legibilidade das estampas, decal em mangas).
- Gola continua sendo um torus derivado do aro do decote; não foi substituída por banda loftada.
- Custo de GPU com mapas de 512 px e decals não foi medido.
- Falhas pré-existentes de cabelo (`hair.test.ts`) continuam fora desta rodada.
