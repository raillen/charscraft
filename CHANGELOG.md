# Changelog — CharsCraft

Todas as mudanças estruturais, geométricas, de colisão e diagnóstico registradas durante a refatoração R0–R25.

## [Unreleased — Ciclo 1: Núcleo R0–R5]

### R0 — Baseline Reproduzível, Descoberta de Testes e Pilotos P01–P12
- Corrigida lacuna de descoberta de testes (**A14**): `npm run test` agora descobre e executa automaticamente todos os arquivos `src/**/*.test.ts` via `scripts/runTests.ts`, incluindo os 3 arquivos anteriormente omitidos (`src/core/shaderPresets.test.ts`, `src/engine/hair/normalTransfer.test.ts`, `src/engine/overhaul.test.ts`).
- Criada matriz canônica de 12 personagens-piloto determinísticos (`P01`–`P12`) em `src/core/pilotCharacters.ts` com validação automatizada em `src/core/pilotCharacters.test.ts`.
- Adicionado script `scripts/pilotBaselineReport.ts` para medição objetiva de build time, triângulos, vértices e draw calls dos 12 pilotos.
- Criada documentação viva de governança: `AGENTS.md`, `ROADMAP.md`, `CHANGELOG.md` e `/docs/baseline/r0-baseline/README.md`.
