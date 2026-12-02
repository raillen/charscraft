# Baseline Técnico e Visual — Fase R0 (CharsCraft / PolyForge Studio)

- **Data de medição**: 2026-12-02
- **Runtime**: Node `v22.23.5`, Three.js `0.187.0`, React `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`
- **Controle de versão local**: workspace sem repositório `.git` inicializado (`no-git`)

## 1. Auditoria Inicial de Testes (Antes vs Depois do Fix A14)

- **Estado pré-R0 (`package.json` explícito)**: 30 arquivos de teste executados → **162 testes passando / 0 falhas**.
- **Lacuna identificada (A14)**: 3 arquivos `*.test.ts` existiam no repositório e estavam omitidos do comando `npm run test`:
  - `src/core/shaderPresets.test.ts` (4 testes)
  - `src/engine/hair/normalTransfer.test.ts` (3 testes)
  - `src/engine/overhaul.test.ts` (5 testes)
- **Estado pós-R0 (`scripts/runTests.ts`)**: descoberta recursiva automática de todos os `src/**/*.test.ts` (34 arquivos após adição de `src/core/pilotCharacters.test.ts`) → **176 testes passando / 0 falhas**, `npm run typecheck` com 0 erros.

## 2. Bugs Estruturais Confirmados no Baseline R0

| Código | Arquivo / Local | Descrição Verificada | Fase Alvo |
| --- | --- | --- | --- |
| **A14** | `package.json` | Lista manual de testes omitia 3 suítes existentes | **R0 (Corrigido)** |
| **A18** | `src/engine/builders/hair.ts:31` | `ctx.addOutline` executava antes de `applyHairClearance` e `applyHairNormalTransfer`, gerando contorno divergente da malha corrigida | **R1** |
| **A10** | `src/engine/characterBuilder.ts:206` | `hairKey` omitia `config.top.fit` e `config.accessories.back`, deixando clearance capilar obsoleto após troca de roupa/acessório dorsal | **R1** |
| **A12** | `src/engine/geometry/skinSurface.ts:150` | `SkinSurface.finish()` descartava os triângulos ocultos por máscara de vestuário em vez de preservar uma superfície anatômica de referência completa | **R2** |
| **A09** | `src/engine/secondaryMotion.ts:105` | Fase secundária usava `(object.id % 7) * 0.9` (ordem de criação em runtime), violando determinismo por seed + ID semântico | **R5** |
| **A06 / A07** | `src/engine/garments/clothCollision.ts` + `exporters.ts` | Colisão perna-saia/capa existia apenas em shader GLSL descartado pelo `GLTFExporter`, desaparecendo no GLB exportado | **R5** |

## 3. Telemetria Medida dos 12 Personagens-Piloto (`P01`–`P12`) — Baseline R0

Medido via `npx tsx scripts/pilotBaselineReport.ts`:

| Piloto | Nome | ArtStyle | Perfil Alvo (R9) | Build (ms) | Triângulos | Vértices | Meshes | Materiais | Draw Calls |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `P01` | Base Neutro | `highpoly` | `high-quality-stylized` | 486.21 | 41,824 | 34,458 | 65 | 23 | 130 |
| `P02` | Vestido + Capa | `highpoly` | `high-quality-stylized` | 285.45 | 50,780 | 44,835 | 103 | 37 | 206 |
| `P03` | Robusto + Mochila | `highpoly` | `high-quality-stylized` | 253.32 | 59,366 | 73,185 | 121 | 36 | 121 |
| `P04` | Plus-Size | `highpoly` | `high-quality-stylized` | 227.71 | 58,804 | 61,288 | 123 | 44 | 246 |
| `P05` | Criança | `highpoly` | `rounded-low-poly` | 238.18 | 60,120 | 71,247 | 129 | 42 | 258 |
| `P06` | Idoso | `highpoly` | `high-quality-stylized` | 248.44 | 60,818 | 80,128 | 131 | 43 | 262 |
| `P07` | Anime 3D | `highpoly` | `anime-3d` | 228.34 | 64,300 | 75,029 | 130 | 41 | 260 |
| `P08` | Afro + Brincos | `highpoly` | `high-quality-stylized` | 234.44 | 52,684 | 66,509 | 119 | 41 | 238 |
| `P09` | Armadura + Katana | `highpoly` | `high-quality-stylized` | 193.69 | 55,792 | 63,985 | 136 | 40 | 136 |
| `P10` | Retro PS1 | `highpoly` | `rounded-low-poly` | 117.56 | 40,336 | 59,133 | 105 | 38 | 105 |
| `P11` | Acessórios Complexos | `highpoly` | `high-quality-stylized` | 213.79 | 63,768 | 63,847 | 188 | 48 | 376 |
| `P12` | Voxel Legado | `voxel` | `voxel-legacy` | 24.71 | 5,160 | 4,740 | 117 | 27 | 117 |

## 4. Relatórios de Camadas e Cabelo no Baseline R0

- `npm run measure:cloth`: nos casos `pear+fat` e `tunic+skirt`, `skinAhead: 0` (medição atual por vértice proxy sobre malha mascarada — limitação registrada que será substituída por narrow-phase real contra a superfície completa em R2/R4).
- `npm run measure:hair`: executa sem erros; orçamento atual varia de ~2,746 tris (`curly_afro` straight) a ~13,398 tris (`wolf_cut` coily).

## 5. Validação Visual Baseline (R0 → R5)

As capturas comparativas em **modo Clay neutro** (sem texturas e sem outlines) e **render final** serão executadas via harness do navegador ao final do ciclo R0–R5 e documentadas na seção de evidências abaixo.
