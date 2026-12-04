# Changelog — CharsCraft

Todas as mudanças estruturais, geométricas, de colisão e diagnóstico registradas durante a refatoração R0–R25.

## [Unreleased — Ciclo 1: Núcleo R0–R5]

### R0 — Baseline Reproduzível, Descoberta de Testes e Pilotos P01–P12
- Corrigida lacuna de descoberta de testes (**A14**): `npm run test` agora descobre e executa automaticamente todos os arquivos `src/**/*.test.ts` via `scripts/runTests.ts`, incluindo os 3 arquivos anteriormente omitidos (`src/core/shaderPresets.test.ts`, `src/engine/hair/normalTransfer.test.ts`, `src/engine/overhaul.test.ts`).
- Criada matriz canônica de 12 personagens-piloto determinísticos (`P01`–`P12`) em `src/core/pilotCharacters.ts` com validação automatizada em `src/core/pilotCharacters.test.ts`.
- Adicionado script `scripts/pilotBaselineReport.ts` para medição objetiva de build time, triângulos, vértices e draw calls dos 12 pilotos.
- Criada documentação viva de governança: `AGENTS.md`, `ROADMAP.md`, `CHANGELOG.md` e `/docs/baseline/r0-baseline/README.md`.

### R1 — Diagnóstico Visual/Temporal, Modo Clay Não Destrutivo e Correções A10/A18
- **Fix A18** (`src/engine/builders/hair.ts`): movido `ctx.addOutline(hairGroup, config, 0.78)` para após `applyHairClearance` e `applyHairNormalTransfer`, garantindo contorno fiel à malha capilar já afastada de ombros/capas.
- **Fix A10** (`src/engine/characterBuilder.ts`): incluídos `config.top.fit` e `config.accessories.back` em `hairKey`, além de carimbo determinístico de `userData.moduleSlot` e `userData.participantId`.
- Implementado motor de diagnóstico em `src/engine/diagnostics/` (`types.ts`, `overlays.ts`, `inspector.ts`):
  - **Modo Clay neutro** não destrutivo (`#ADA599`, roughness `0.78`, sem texturas e sem outlines) via `WeakMap` de materiais, preservando receita, contagem real de materiais (`sceneStats.ts`) e exportação 3D (`exporters.ts`).
  - Overlays 3D isolados (`userData.isDiagnosticOverlay = true`): superfície anatômica completa, wireframe topológico, sockets e normais, cápsulas de colisão ativas e pontos de contato.
  - Varredura estática + temporal (`idle`, `walk`, `run`, `wave`, `jump`) sem mutar a pose corrente.
- Adicionados botão rápido **Clay** e painel recolhível **Diagnóstico** (`DiagnosticDrawer.tsx`, `ViewportOverlay.tsx`, `App.tsx`, `studioTestHarness.ts`) com carregador rápido `P01`–`P12`, foco de câmera em pontos 3D e exportação de relatório JSON.

### R2 — Superfícies Anatômicas de Referência Compartilhadas (Fix A12)
- `SkinSurface.finishWithFullReference()` (`src/engine/geometry/skinSurface.ts`) e `createBodySurfaceWithReference()` (`src/engine/geometry/bodySurface.ts`) preservam a malha anatômica completa não mascarada em paralelo à malha visual otimizada.
- Criado `src/engine/anatomy/referenceSurface.ts` com grade espacial de triângulos, `projectPointOntoAnatomy` (distância assinada real), `sampleAnatomicalSurface`, `resolveAnatomicalLandmark`, `measureCrossSection`, `buildCollisionProxy` e `verifySurfaceConsistency` (validado em `P01`–`P11` em `referenceSurface.test.ts`).

### R3 — Sockets Semânticos Multi-Ponto e Acessórios Piloto
- Criado `src/engine/accessories/sockets.ts` (`resolveAccessorySockets`, `resolveSocketWorldPosition`, `measureSocketSupportError` em mm com classificação `seated` | `floating` | `sinking`).
- Migrados `eyewear.ts`, `earrings.ts` e `belt.ts` para consumir sockets semânticos apoiados na superfície anatômica completa; cobertos por `src/engine/accessories/sockets.test.ts`.

### R4 — Matriz de Política de Contato e Detecção Broad/Narrow Real
- Criada matriz de políticas (`forbidden`, `touch`, `embedded-anchor`, `covered`, `ignored`) em `src/engine/collision/contactMatrix.ts`.
- Criados `detectStaticCollisions` (alinhado ao referencial de pose de repouso contra `AnatomicalReferenceSurface`) e `resolveStaticMeshPenetration` (projeção iterativa limitada + regularização Laplaciana) em `src/engine/collision/staticSolver.ts` + `staticSolver.test.ts`.

### R5 — Solver Dinâmico Determinístico (Fix A09) e Bake GLB Validado em Round-Trip (Fixes A06/A07)
- **Fix A09** (`src/engine/secondaryMotion.ts`): substituída fase baseada em `object.id % 7` por hash determinístico FNV-1a de `config.seed + participantId`.
- **Fixes A06/A07** (`src/engine/collision/dynamicSolver.ts`, `src/engine/garments/clothCollision.ts`, `src/engine/exporters.ts`):
  - Removida dependência de colisão apenas em shader GLSL descartado na exportação.
  - Implementado solver canônico em CPU com projeção ortogonal ao eixo da cápsula para pernas/tronco (evitando deslizamento axial durante chute horizontal em corrida) e mapeamento inverso `M_skin^-1` para espaço de repouso.
  - Implementado `bakeDynamicClothIntoExportClips` gravando alvos de morph relativos glTF 2.0 + tracks `morphTargetInfluences` sincronizados em `Idle`, `Walk`, `Run` e `Grip`.
  - Adicionado `src/engine/exportRoundTrip.test.ts` comprovando exportação GLB real + reimportação via `GLTFLoader` com penetração dinâmica `<= 2.5 mm` em `P02` (vestido longo + capa) e `skirt_long`.

