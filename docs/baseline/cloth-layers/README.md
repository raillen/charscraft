# Baseline — camadas de roupa

Gerado por `bun run measure:cloth` (headless, sem WebGL). Arquivo: `after.json`.

## Como ler

- `skinAhead`: vértices do torso da pele que estão à frente da superfície da peça de cima
  (quanto menor, melhor; 0 é o alvo).
- `waistOutside`: vértices do cós que estão à frente da peça de cima. Deve ser **0** para
  camisa por fora e **alto** para camisa por dentro (o cós deve ficar por cima).
- `coincident`: vértices do cós a menos de 1 mm da superfície da camisa (risco de z-fight).
- `minGapMm`: menor separação absoluta entre cós e camisa.
- `buildMs`: tempo de montagem completo do personagem no processo Node.

## Leitura da rodada

| Variante | skinAhead | gap cós↔camisa (banda) | minGap | Leitura |
| --- | --- | --- | --- | --- |
| default (jaqueta) | 0/1460 | +16,5 mm | 0 mm | camisa cobre o cós |
| tshirt por fora | 0/698 | +10,5 mm | 0 mm | correto |
| tshirt por dentro | 0/698 | −9,3 mm | 0 mm | cós por cima, correto |
| hoodie por fora | 0/698 | +21,4 mm | 0 mm | correto |
| tank por fora | 0/1460 | +10,4 mm | 0 mm | correto |
| pear + plus-size | 0/698 | +11,4 mm | 0 mm | correto |
| túnica + saia | 0/698 | +11,7 mm | 0 mm | cós dentro da túnica |

`bandGapMm` é a diferença entre o maior raio da camisa e o maior raio do cós na mesma faixa de
altura: positiva = camisa por fora; negativa = cós por fora (camisa por dentro). O `minGapMm`
por vértice é ruidoso por causa da interpolação angular do campo radial e serve apenas como
alarme de z-fight; a decisão usa o gap de banda e os testes de `garments/layers.test.ts`.
