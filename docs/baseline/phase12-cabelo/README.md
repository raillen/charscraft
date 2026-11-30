# Baseline visual — Fase 12 (29/11/2026) — avaliação de cabelo

Capturas via bundle único (esbuild IIFE + `add_script_tag`), viewport 520×520,
shader `standard`, pose `apose`, fundo `#20262f`. **Apenas avaliação** — nenhuma
alteração de geometria de cabelo nesta fase.

| Arquivo | Estilo / vista | Leitura |
| --- | --- | --- |
| `space_buns-frente/tres` | coque duplo | **rebuild**: dois coques assentados sobre scalp puxado p/ trás |
| `space_buns-tras/topo` | coque duplo | costas sleek; topo com dois coques distintos + sweep central |
| `twin_buns-tres` | twin buns | mesmo tratamento do space_buns |
| `curly_afro-frente/tres` | afro | franja cobria olhos; **hairline frontal elevado** (frontNy 0.42→0.52) para assentar acima da sobrancelha |
| `short_crop-tres` | curto | ok |
| `long_straight-tres` | longo | ok |

## Próximos alvos (backlog cabelo)

1. **Franja do afro** — resolvido: o corte frontal dos crown-cards do afro
   (`scalpMass.ts`, `out.z>0.62 && out.y<0.45`) + hairline frontal elevado
   (`scalp.ts` frontNy 0.52) levantam a franja acima da sobrancelha; olhos livres
   (confirmado visualmente). Um clamp global de clearance foi tentado e revertido
   (colapsava o volume).
2. **Coque duplo (space_buns/twin_buns)** — feito: scalp sleek + sweep p/ os coques,
   coques maiores no topo (`buns.ts`, `scalpMass.ts`). Artefato menor: hairline
   frontal levemente serrilhado.
3. Diferenciação de silhuetas entre cortes.

Reproduzir: `esbuild /tmp/hair-entry.ts --bundle --format=iife --outfile=/tmp/hair-bundle.js`
+ `python3 /tmp/hair-run.py`.