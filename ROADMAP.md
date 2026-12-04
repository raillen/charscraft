# Roadmap de Refatoração Estrutural — CharsCraft (R0–R25)

Acompanhamento vivo das fases da especificação técnica (`/docs/CharsCraft_Especificacao_Tecnica_Completa.md`) e dos critérios de aceite **G1–G10**.

## Perfis Geométricos Prioritários (Ciclo Atual)
1. `high-quality-stylized`
2. `rounded-low-poly`
3. `anime-3d`
*(Legado `voxel` preservado para compatibilidade de receitas e exportação, sem reativação automática na UI.)*

## Status das Fases — Núcleo Estrutural (Ciclo 1: R0–R5)

| Fase | Escopo | Status | Critérios / Evidências |
| --- | --- | --- | --- |
| **R0** | Baseline reproduzível, correção de descoberta de testes (A14), matriz de 12 pilotos `P01`–`P12`, governança viva | **Concluído** | `scripts/runTests.ts` (descoberta automática, 188/188 testes), `src/core/pilotCharacters.ts`, `/docs/baseline/r0-baseline/README.md` |
| **R1** | Diagnóstico visual/temporal (Clay não destrutivo, overlays 3D, drawer recolhível, timeline) + correções A10 e A18 | **Concluído** | `src/engine/diagnostics/*`, `DiagnosticDrawer.tsx`, `ViewportOverlay.tsx`, `hair.ts` (A18), `characterBuilder.ts` (A10), verificação visual em Chromium headless (0 erros console) |
| **R2** | Superfícies anatômicas de referência compartilhadas e não mascaradas (fix A12) | **Concluído** | `src/engine/anatomy/referenceSurface.ts`, `skinSurface.ts`, `bodySurface.ts`, `referenceSurface.test.ts` (P01–P11 validados) |
| **R3** | Sockets semânticos multi-ponto + acessórios piloto (óculos, brincos, cinto) | **Concluído** | `src/engine/accessories/sockets.ts`, `eyewear.ts`, `earrings.ts`, `belt.ts`, `sockets.test.ts` |
| **R4** | Matriz de política de contato + detecção broad/narrow real + fitting estático com residual em mm | **Concluído** | `src/engine/collision/contactMatrix.ts`, `staticSolver.ts`, `staticSolver.test.ts` |
| **R5** | Avaliador dinâmico determinístico (fix A09) + solver CPU fora de GLSL (fix A06/A07) + bake GLB validado em round-trip | **Concluído** | `src/engine/secondaryMotion.ts` (A09), `src/engine/collision/dynamicSolver.ts`, `clothCollision.ts`, `exporters.ts`, `exportRoundTrip.test.ts` (GLB export + `GLTFLoader` reimport <= 2.5 mm) |

## Fases Seguintes (Ordem Estrita Pós-Núcleo: R6–R25)

| Fase | Escopo | Status |
| --- | --- | --- |
| **R6** | Composição corporal regional independente e volumes extremos | Próxima fase |
| **R7** | Topologia corporal contínua, escultura de tronco, membros, mãos e pés | Pendente |
| **R8** | Topologia facial dedicada, landmarks canônicos, expressões e deformações | Pendente |
| **R9** | Separação formal: Perfil Geométrico (`high-quality-stylized`, `rounded-low-poly`, `anime-3d`) × Identidade de Design × Shader | Pendente |
| **R10** | Construção modular de vestuário superior (painéis, golas, mangas, costuras, dobras) | Pendente |
| **R11** | Construção modular de vestuário inferior e vestidos | Pendente |
| **R12** | Calçados anatômicos e contato com solo | Pendente |
| **R13** | Arquitetura capilar estilizada avançada e dinâmica integrada | Pendente |
| **R14** | Expansão completa do catálogo de acessórios sobre sockets canônicos | Pendente |
| **R15–R25** | Materiais/UVs avançados, rig expressivo completo, pipelines multi-engine, otimização de orçamento geométrico, auditoria final G1–G10 | Pendente |

## Critérios de Aceite (Gates G1–G10 — Status após Ciclo R0–R5)

- **G1 — Integridade de Build e Testes**: **Atendido** (`tsc --noEmit`, `npm run test` 188/188, `npm run build` verdes).
- **G2 — Determinismo**: **Atendido** (fase secundária por FNV-1a de `seed` + `participantId`, sem `Object3D.id`; validado em `exportRoundTrip.test.ts`).
- **G3 — Superfície Anatômica Única**: **Atendido** (`AnatomicalReferenceSurface` completa não mascarada alimentando sockets, detecção estática e overlays).
- **G4 — Ancoragem Sem Flutuação/Afundamento**: **Atendido para pilotos R3** (óculos, brincos, cinto medidos em `sockets.test.ts`; catálogo completo em R14).
- **G5 — Colisão Estática Mensurada**: **Atendido na infraestrutura R4** (detecção broad/narrow real contra superfície completa com relatório residual em mm; correção geométrica das malhas legadas de calças/mangas ocorrerá nas fases R7/R10/R11).
- **G6 — Colisão Dinâmica Exportável**: **Atendido** (solver CPU fora de GLSL + bake em morph targets glTF 2.0 verificado em round-trip real com `GLTFLoader` em `P02` vestido+capa e `skirt_long`).
- **G7 — Compatibilidade Legada**: **Atendido** (receitas, presets, undo/redo, locks, decals, randomização e `P12` Voxel legado preservados).
- **G8 — Diagnóstico Não Destrutivo**: **Atendido** (Clay e overlays 3D isolados da receita, da contagem de materiais e da exportação 3D).
- **G9 — Arquitetura Limpa**: **Atendido** (TypeScript estrito sem `any`, dados separados de comportamento, controles com efeito real).
- **G10 — Qualidade Visual Demonstrada**: **Atendido para R0–R5** (capturas reais em Chromium headless de `P01`, `P02` em corrida e `P08` em render final, Clay neutro e overlays de sockets/colliders; auditoria artística das malhas de corpo/rosto/roupas segue em R6–R14).
