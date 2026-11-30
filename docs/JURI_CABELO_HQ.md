# Carta do júri — cabelo HQ (revisão independente)

**Baseline:** `main` @ `122eece`. **Implementação:** branch `feat/hair-texture-v2`.
**Contrato:** `docs/ANALISE_CABELO_HQ.md` (causas raiz RC1–RC10 + contrato).

Dois revisores **independentes** (contextos separados, sem acesso à revisão um do outro). Cada um emite veredito próprio; o lead agrega.

## Modelos
Pedido original: "Gemini Only" e "Deepseek v4.1 1017". Indisponíveis nesta sessão (`list_subagent_models` → apenas `qwen-gmail/qwen4-max`). Os dois jurados rodam no modelo disponível, com **lentes diferentes** para maximizar independência. Desvio registrado transparentemente.

## Júri A — Technical Artist (geometria & visual)
Lente: qualidade artística e geométrica.
- Diferenciação VISÍVEL entre liso/ondulado/cacheado/crespo nos renders antes/depois (contact-sheets em `docs/baseline/phase14-textura-cabelo/`).
- Cachos/crimp reais na geometria (não apenas textura); franjas e cards curtos enrolam.
- Silhueta por estilo preservada; resposta de encolhimento/volume do crespo.
- Refinamento de material (brilho/fosco por textura), sem aspecto plástico.
- Sem artefatos: mechas flutuantes, invasão de olhos, gaps no scalp, z-fighting.
- Pode renderizar spot-checks próprios (padrão `docs/baseline/phase7-orelhas/render.py`).

## Júri B — Engenheiro de regressão (contrato & bugs)
Lente: correção técnica e preservação de contrato.
- RC1–RC10 endereçados no diff (`git diff main..feat/hair-texture-v2`).
- Bug da porta de curl (`hairCardGeometry.ts`) corrigido; downgrades removidos.
- Determinismo por seed; `core/prng.ts` intocado.
- 120 testes atuais + novos verdes; `bun run typecheck` e `bun run build` verdes.
- Modo voxel, exportação, CharacterConfig/presets/locks preservados.
- Orçamento de polígonos sem aumento indiscriminado.
- Qualidade de código: fonte única de verdade, sem duplicação de perfis.

## Formato de veredito (cada jurado)
```
VEREDITO: approve | refine
NOTAS (0–10):
  diferenciacao_textura: N
  variedade_silhueta: N
  bugs_corrigidos: N
  refinamento: N
  regressoes_contrato: N   (10 = nenhuma regressão)
BLOQUEADORES: [lista objetiva ou "nenhum"]
EVIDENCIA: [arquivos/renders/testes citados]
ACAO_RECOMENDADA: [o que o implementador deve ajustar, se refine]
```
`approve` exige: sem bloqueadores, diferenciação ≥ 7, regressões ≥ 8. Caso contrário `refine` com ações concretas.

## Regras
- Julgar com evidência (diff, renders, testes), não por impressão.
- Não suavizar para agradar; apontar o que ainda está ruim.
- Não ver a revisão do outro jurado antes de emitir a própria.