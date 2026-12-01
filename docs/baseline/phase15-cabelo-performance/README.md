# Baseline — custo do cabelo (antes/depois)

**Data:** 30/11/2026  
**Escopo:** corte de custo do cabelo sem mudar o look.  
**Método:** `bun run measure:hair` gera os dois JSONs desta pasta.

## TL;DR

- **CPU por frame:** pior caso caiu de **21,5 ms para 2,3 ms** (−89%) ao animar.
- **Sombra:** casters de cabelo caíram de **120 para 56** no conjunto medido (−53%).
- **Triângulos:** cabelo caiu **9,5%** no total (pior caso 89.382 → 79.862).
- **Nada disso muda a silhueta:** os cortes atingem camadas internas, sombra e
  normais recalculadas — não a camada externa visível.

## O que mudou

| Corte | Onde | Efeito |
| --- | --- | --- |
| Normais não são recalculadas por frame | [secondaryMotion.ts:122](../../../src/engine/secondaryMotion.ts#L122) | −89% de CPU no pior caso |
| Frames parados não reenviam o buffer | [secondaryMotion.ts:102](../../../src/engine/secondaryMotion.ts#L102) | zero upload com a pose parada |
| Sombra só nas camadas de silhueta | [hairstyles.ts:27](../../../src/engine/hair/hairstyles.ts#L53) | 8 → 2 casters por estilo |
| Camada interna mais grossa em segmentos | [scalpMass.ts:84](../../../src/engine/hair/styles/scalpMass.ts#L84), [longshell.ts:35](../../../src/engine/hair/styles/longshell.ts#L35) | −7% a −13% de triângulos |

## Antes → depois (amostra)

| Caso | Triângulos de cabelo | Casters de sombra | CPU do motion |
| --- | --- | --- | --- |
| long_straight/coily | 56.942 → 51.630 (−9,3%) | 8 → 2 | 21,52 → 2,26 ms |
| long_straight/straight | 25.294 → 22.446 (−11,3%) | 7 → 2 | 8,75 → 1,76 ms |
| bob_curly/coily | 80.366 → 71.390 (−11,2%) | 6 → 2 | 0,98 → 0,14 ms |
| curly_afro/coily | 89.382 → 79.862 (−10,7%) | 4 → 2 | 0,03 → 0,04 ms |
| ponytail/curly | 39.614 → 36.606 (−7,6%) | 4 → 3 | 0,96 → 0,15 ms |
| pixie/coily | 40.318 → 37.070 (−8,1%) | 4 → 3 | 0,04 → 0,04 ms |

Totais do conjunto (6 estilos × 4 texturas):

| Métrica | Antes | Depois | Variação |
| --- | --- | --- | --- |
| Soma de triângulos de cabelo | 1.031.256 | 932.728 | −9,5% |
| Casters de sombra de cabelo | 120 | 56 | −53% |
| Pior CPU de motion | 21,53 ms | 2,26 ms | −89% |

## O que **não** foi medido

- **Tempo de frame no GPU.** O ambiente headless não abre WebGL. Contagem de
  triângulos e de casters é proxy, não FPS. Meça no viewport com GPU real.
- **Validação visual lado a lado.** Os cortes atingem camadas internas, mas um
  close nos estilos coily ainda precisa confirmar que não há falha de cobertura.
- **Custo de geração/rebuild.** A textura é cacheada; a geometria é reconstruída
  a cada mudança de configuração e não entrou nesta medição.

## Guarda de orçamento

O teste de orçamento passou a medir **apenas malha de cabelo** (sem clones de
outline) e baixou o teto de 130.000 para **105.000 triângulos**
([textureProfile.test.ts:224](../../../src/engine/hair/textureProfile.test.ts#L224)).
O maior caso medido na varredura completa é **100.270** (curly_afro/curly com
franja), então o teto tem folga de ~5%.

## Como reproduzir

```bash
bun run measure:hair > docs/baseline/phase15-cabelo-performance/after.json
```

O script imprime progresso em `stderr` e o JSON em `stdout`. O tempo de motion é
a mediana de 60 frames em três passadas, o que reduz o ruído de GC em malhas com
poucos vértices flexíveis.

Arquivos: [`before.json`](before.json) e [`after.json`](after.json).

> Nota: a árvore de trabalho também contém trabalho em andamento de roupas HQ.
> As contagens de cabelo não dependem dele; os totais de personagem nos JSONs
> podem variar por causa disso.