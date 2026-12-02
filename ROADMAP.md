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
| **R0** | Baseline reproduzível, correção de descoberta de testes (A14), matriz de 12 pilotos `P01`–`P12`, governança viva | **Em andamento** | `scripts/runTests.ts`, `src/core/pilotCharacters.ts`, `/docs/baseline/r0-baseline/README.md` |
| **R1** | Diagnóstico visual/temporal (Clay não destrutivo, overlays 3D, drawer recolhível, timeline) + correções A10 e A18 | **Planejado** | `src/engine/diagnostics/*`, `DiagnosticDrawer.tsx`, `hair.ts`, `characterBuilder.ts` |
| **R2** | Superfícies anatômicas de referência compartilhadas e não mascaradas | **Planejado** | `src/engine/anatomy/referenceSurface.ts`, `skinSurface.ts` |
| **R3** | Sockets semânticos multi-ponto + acessórios piloto (óculos, brincos, cinto) | **Planejado** | `src/engine/accessories/sockets.ts`, `eyewear.ts`, `earrings.ts`, `belt.ts` |
| **R4** | Matriz de política de contato + detecção broad/narrow real + fitting estático com residual em mm | **Planejado** | `src/engine/collision/contactMatrix.ts`, `staticSolver.ts` |
| **R5** | Avaliador dinâmico determinístico (fix A09) + solver CPU fora de GLSL (fix A06/A07) + bake GLB validado em round-trip | **Planejado** | `src/engine/collision/dynamicSolver.ts`, `exporters.ts`, `exportRoundTrip.test.ts` |

## Fases Seguintes (Ordem Estrita Pós-Núcleo: R6–R25)

| Fase | Escopo | Status |
| --- | --- | --- |
| **R6** | Composição corporal regional independente e volumes extremos | Pendente |
| **R7** | Topologia corporal contínua, escultura de tronco, membros, mãos e pés | Pendente |
| **R8** | Topologia facial dedicada, landmarks canônicos, expressões e deformações | Pendente |
| **R9** | Separação formal: Perfil Geométrico (`high-quality-stylized`, `rounded-low-poly`, `anime-3d`) × Identidade de Design × Shader | Pendente |
| **R10** | Construção modular de vestuário superior (painéis, golas, mangas, costuras, dobras) | Pendente |
| **R11** | Construção modular de vestuário inferior e vestidos | Pendente |
| **R12** | Calçados anatômicos e contato com solo | Pendente |
| **R13** | Arquitetura capilar estilizada avançada e dinâmica integrada | Pendente |
| **R14** | Expansão completa do catálogo de acessórios sobre sockets canônicos | Pendente |
| **R15–R25** | Materiais/UVs avançados, rig expressivo completo, pipelines multi-engine, otimização de orçamento geométrico, auditoria final G1–G10 | Pendente |

## Critérios de Aceite (Gates G1–G10)

- **G1 — Integridade de Build e Testes**: descoberta automática de todos os testes, `typecheck`, `test` e `build` verdes.
- **G2 — Determinismo**: seed + IDs semânticos reproduzem geometria e movimento idênticos.
- **G3 — Superfície Anatômica Única**: uma única superfície completa não mascarada alimenta fitting, sockets e colisões.
- **G4 — Ancoragem Sem Flutuação/Afundamento**: erro de suporte de sockets medido e dentro da tolerância.
- **G5 — Colisão Estática Mensurada**: detecção narrow-phase real contra superfície completa com relatório residual em mm.
- **G6 — Colisão Dinâmica Exportável**: saias, vestidos e capas resolvidos fora de shader-only e preservados após exportação/reimportação GLB.
- **G7 — Compatibilidade Legada**: receitas antigas, presets, locks, decals e `voxel` legado intactos.
- **G8 — Diagnóstico Não Destrutivo**: modo Clay e overlays 3D nunca contaminam a receita nem a exportação.
- **G9 — Arquitetura Limpa**: TypeScript estrito sem `any`, separação dados/comportamento, sem parâmetros inertes.
- **G10 — Qualidade Visual Demonstrada**: evidências antes/depois sob mesma câmera/luz em modo Clay neutro e render final.
