# Baseline visual — Fase 8 (29/11/2026) — quiralidade das mãos

Capturas geradas a partir do app em `http://localhost:3000`, com:

- `GENERATOR_VERSION = 4`;
- shader `standard`, outline desligado;
- iluminação neutra de estúdio, fundo `#20262f`;
- render headless (Chromium + SwiftShader), viewport 660 × 660;
- malha-base (`showBaseMesh`), sem cabelo, roupa ou acessórios;
- pose `apose`, preensão `gripLeft/gripRight = 0,86` na imagem `preensao`.

| Arquivo | Vista | O que valida |
| --- | --- | --- |
| `corpo-frente.png` | corpo inteiro, frente | polegares apontam para fora nas duas mãos |
| `corpo-costas.png` | corpo inteiro, costas | mesma leitura por trás |
| `maos-frente.png` | as duas mãos, frente | simetria especular entre esquerda e direita |
| `mao-esq-dorso.png` | mão esquerda, dorso | polegar no lado lateral (afastado do corpo) |
| `mao-dir-dorso.png` | mão direita, dorso | polegar no lado lateral |
| `palma-esq.png` | palma esquerda | polegar no lado correto da palma; thenar acompanha |
| `preensao.png` | punho fechado (grip 0,86) | dedos e polegar fecham na direção da palma, sem inverter |

## O que mudou

- `anatomy/fingers.ts`: layout dos dedos espelhado (polegar em `+x` local, spreads com sinal invertido) e eixo de flexão do polegar corrigido (`-side`).
- `geometry/articulatedHand.ts`: thenar/hipotenar trocados de lado, abertura do polegar e ordem dos dedos nos sockets invertidas, arco palmar espelhado.
- O mapeamento de índices do anel da palma foi preservado, então a costura do punho com o braço continua alinhada.
- Regressão coberta por `anatomy/bodySurface.test.ts` ("each hand keeps its thumb on the lateral side").

## Como reproduzir

1. `bun run dev`
2. `python3 docs/baseline/phase8-maos/render.py`
3. Alternativa manual: abrir o app em A-pose e conferir os polegares nas vistas frontal e traseira.

As capturas são evidência de revisão visual, não um gate de igualdade pixel a pixel entre GPUs.