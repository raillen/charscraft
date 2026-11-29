# Baseline visual — Fase 12 (29/11/2026) — avaliação de cabelo

Capturas via bundle único (esbuild IIFE + `add_script_tag`), viewport 520×520,
shader `standard`, pose `apose`, fundo `#20262f`. **Apenas avaliação** — nenhuma
alteração de geometria de cabelo nesta fase.

| Arquivo | Estilo / vista | Leitura |
| --- | --- | --- |
| `space_buns-frente/tres` | coque duplo | ainda lê como cap espigado; coques pouco distintos |
| `curly_afro-frente/tres` | afro | franja cobria olhos; **hairline frontal elevado** (frontNy 0.42→0.52) para assentar acima da sobrancelha |
| `short_crop-tres` | curto | ok |
| `long_straight-tres` | longo | ok |

## Próximos alvos (backlog cabelo)

1. **Franja do afro** sobre a sobrancelha/olhos — defeito confirmado. Um clamp de
   clearance mais largo colapsou o volume do afro (revertido); o fix precisa ser
   cirúrgico no builder do afro (elevar só as raízes frontais da franja), não no
   clamp global.
2. **Coque duplo (space_buns)** — reconstruir como dois coques limpos e assentados.
3. Diferenciação de silhuetas entre cortes.

Reproduzir: `esbuild /tmp/hair-entry.ts --bundle --format=iife --outfile=/tmp/hair-bundle.js`
+ `python3 /tmp/hair-run.py`.