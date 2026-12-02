# AGENTS.md — Regras de Engenharia e Governança do CharsCraft

Este documento define as diretrizes operacionais obrigatórias para qualquer alteração no CharsCraft (`PolyForge Studio`), alinhadas à especificação técnica em `/docs/CharsCraft_Especificacao_Tecnica_Completa.md` e aos contratos em `/docs/contratos/`.

## Princípios Não Negociáveis

1. **Sem reescrita do zero**: evoluir incrementalmente respeitando receitas, presets, histórico undo/redo, locks, decals, randomização, exportação e modo `voxel` legado (compatível em receitas/exportação, inativo na UI principal).
2. **Geometria real acima de ilusão visual**: nunca usar shaders, outlines, iluminação ou enquadramento de câmera para mascarar clipping ou defeitos anatômicos. Toda melhoria de forma deve resistir à inspeção em **modo Clay neutro** (sem texturas e sem outlines).
3. **Sem ocultar anatomia indiscriminadamente**: máscaras de cobertura de roupa são otimização de renderização; fitting, sockets e detecção de colisão devem sempre operar sobre a **Superfície Anatômica de Referência completa (não mascarada)**.
4. **Correções dinâmicas devem sobreviver à exportação GLB**: nunca resolver colisões de saia, vestido ou capa exclusivamente em shader GLSL descartado pelo `GLTFExporter`. Toda correção dinâmica precisa ser validada em round-trip de exportação e reimportação GLB.
5. **Determinismo absoluto**: toda variação procedural e fase de movimento secundário deriva de `config.seed` e identificadores semânticos estáveis — nunca de `Math.random()` ou `Object3D.id`.
6. **TypeScript estrito e separação de responsabilidades**: evitar `any`, separar dados de comportamento, evitar duplicação de cálculos anatômicos e usar identificadores descritivos.
7. **Honestidade técnica**: nunca inventar métricas, resultados de testes ou validações visuais; documentar limitações de ambiente explicitamente.

## Fluxo de Verificação Obrigatório

- `npm run typecheck` — validação TypeScript estrita (`tsc --noEmit`).
- `npm run test` — descoberta automática e execução de todos os `src/**/*.test.ts`.
- `npm run build` — build de produção Vite.
- `npm run measure:cloth` / `npm run measure:hair` / `tsx scripts/pilotBaselineReport.ts` — telemetria geométrica e de camadas.
- Inspeção visual dos personagens-piloto (`P01`–`P12`) em **modo Clay neutro** e **render final**.

## Documentação Viva

Atualizar continuamente a cada fase concluída:
- `/ROADMAP.md` (status R0–R25 e gates G1–G10)
- `/CHANGELOG.md` (mudanças técnicas, bugs corrigidos e evidências reais)
- `/docs/baseline/r0-baseline/README.md` (métricas medidas e comparações antes/depois)
