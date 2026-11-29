# Baseline visual — Fase 7 (29/11/2026) — orelhas e brincos

Capturas geradas a partir do app em `http://localhost:3000`, com:

- `GENERATOR_VERSION = 4`;
- shader `standard`, outline desligado;
- iluminação neutra de estúdio (hemisférica + 2 direcionais), fundo `#222833`;
- render headless (Chromium + SwiftShader), viewport 640 × 640;
- cabelo `bald`, exceto onde indicado;
- malha-base com roupa visível (os acessórios não são construídos em `showBaseMesh`).

| Arquivo | Configuração | O que valida |
| --- | --- | --- |
| `hoops-detalhe.png` | `hoops`, orelha padrão | aro encostado no lóbulo, sem flutuar |
| `hoops-forward1.png` | `hoops`, `earForward = 1` | brinco acompanha a orelha para frente |
| `hoops-tilt15.png` | `hoops`, `earTilt = 15` | brinco acompanha a inclinação da orelha |
| `studs-frente.png` | `studs`, vista 3/4 frontal | ponto no lóbulo, não na lateral do crânio |
| `drops-cabelo.png` | `drops`, `long_straight` | brinco continua visível através do cabelo (hair pad) |
| `pointed-large.png` | `hoops`, `earStyle = pointed`, `earSize = 1.35`, `earForward = 0.4`, `earTilt = -8` | orelha grande/pontiaguda mantém o aro no lóbulo |
| `rosto-3-4.png` | `hoops`, `bob`, distância média | leitura do brinco em plano de jogo |

## O que mudou

- A orelha agora tem uma única fonte de posicionamento (`resolveEarPlacement`) usada pelo mesh da cabeça e por acessórios.
- O brinco é ancorado no lóbulo real (`resolveEarLobePoint`), derivado da geometria da orelha — não mais no landmark fixo do crânio.
- `earForward` e `earTilt` movem o brinco junto com a orelha; `earSize`/`earStyle` ajustam o ponto de encaixe.
- Regressão coberta por `src/engine/anatomy/earAnchor.test.ts` (4 testes).

## Verificação numérica

Distância do centro de cada peça do brinco até o vértice mais próximo do mesh da orelha (normalizada pelo raio da cabeça), para `earForward` em −1/0/+1 e `earTilt` em −15/0/15:

| Configuração | studs | hoops | drops |
| --- | --- | --- | --- |
| base | 0,020 | 0,107 | 0,020 / 0,161 |
| `earForward = ±1` | — | 0,106 / 0,108 | — |
| `earTilt = ±15°` | 0,020 / 0,020 | — | — |

O valor permanece constante dentro de ±0,002 r entre as variações, ou seja, o brinco não descola da orelha.

## Como reproduzir

1. `bun run dev`
2. `python3 docs/baseline/phase7-orelhas/render.py` (harness headless usado nesta rodada)
3. Alternativa manual: abrir o app, escolher um preset com brincos e variar **Orelhas → inclinação/avanço** no painel Cabeça.

As capturas são evidência de revisão visual, não um gate de igualdade pixel a pixel entre GPUs.