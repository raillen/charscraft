# Plano — Conform de roupas (itens i, ii, iii)

Status: **implementado (i, ii, iii)** em `garments/bodyFit.ts` e `garments/fitting.ts`;
regressões em `bodyFit.test.ts` / `fitting.test.ts`. Confirmação **visual** pendente
(QC headless bloqueado por `ERR_INSUFFICIENT_RESOURCES` na máquina).
Substitui o "shrinkwrap radial por vértice" anterior por conform de malha única com bordas reais.
Referências: TailorNet (CVPR20), BCNet (ECCV20), Blender Shrinkwrap/Surface Deform/Cloth,
pipeline Marvelous Designer→game (simular/bake → retopo → skin).

Restrições do projeto: gerador **procedural, determinístico, tempo real**, muitos personagens,
sem GPU de simulação. Logo: **conformação estática no build + skinning**, não PBS em runtime.

---

## (i) Campo de distância suave (SDF) + offset — o "conform"

**Problema atual:** `bodyFit` projeta cada vértice contra uma elipse do torso + esferas/cápsulas
independentes. As primitivas não se misturam suavemente → degraus na axila/ombro e bordas serrilhadas.

**Desenho:**
1. Representar o corpo como um **SDF analítico** composto pelas mesmas primitivas que já existem
   (anéis superelípticos do torso, esferas do deltóide, cápsulas de braço/perna), unidas com
   **smooth-min polinomial (smin)** em vez de `min` duro. O smin dá um campo C1 → a superfície de
   offset é suave nas junções (axila, virilha, pescoço).
2. Para cada vértice da roupa (rest-space): avaliar `d = SDF(p)` e o gradiente `∇SDF(p)`;
   projetar para a superfície por poucos passos de Newton/gradiente (`p -= d * ∇d/|∇d|²`),
   depois deslocar ao longo do gradiente por `margin` (espessura do pano).
3. Manter tudo em **rest-space**; o skinning existente (`applyTorsoSkinning`, sleeves) não muda.
4. Custo: ~10 primitivas × poucos passos por vértice, **só no build** (não por frame). Aceitável.

**Ganho:** a roupa "veste" o corpo de forma contínua em qualquer shape, sem degraus; a axila e o
ombro deixam de serrilhar porque o campo é suave.

**Regressão:** teste "todo vértice da roupa tem SDF ≥ margin" (substitui o teste de elipse atual);
teste de suavidade (normais contínuas na junção ombro↔braço).

---

## (ii) Relaxação que preserva bordas — acabamento do conform

**Problema:** mesmo com SDF, a projeção por vértice deixa ruído/amassados; suavizar tudo (Laplaciano)
encolhe a roupa e arredonda bordas que deveriam ser crisp (gola, cava, barra).

**Desenho:**
1. Após (i), aplicar **Taubin (λ/μ)** ou Laplaciano ponderado no interior da malha da roupa.
2. **Pinçar** os loops de borda (gola, cava, barra, punho) e vértices de costura: peso 0 de relaxação.
3. Pesar a relaxação por distância-à-borda (interior relaxa mais, perto da borda menos).
4. **Re-projetar contra o SDF** após cada passada (ou clamp do deslocamento) para a suavização nunca
   empurrar o pano para dentro do corpo (mantém `SDF ≥ margin`).

**Ganho:** superfície limpa sem perder a definição das bordas; sem encolhimento (Taubin).

**Regressão:** teste "vértices de borda não se movem"; teste "SDF ≥ margin após relaxação";
teste de não-encolhimento (volume/área preservada dentro de tolerância).

---

## (iii) Loops de borda reais (cava/gola) — topologia, não interseção

**Problema:** hoje a "cava" é a *interseção* da casca com o braço e a gola é um *torus solto*;
nenhum dos dois é uma borda modelada → rasgado/flutuante.

**Desenho:**
1. Modelar a roupa como **painéis com loops de borda explícitos**: loop do decote, loops de cava,
   loop da barra, loops de punho. Gerar a casca por loft/bridge **entre** esses loops, reutilizando
   `sideOpening` / `splitRim` / `bridge` de `geometry/skinSurface.ts` (já usados no corpo).
2. **Cava sleeveless:** o loop de cava é uma elipse ao redor do deltóide posicionada sobre a casca;
   a casca é recortada/loftada até ele → buraco real com anel de borda limpo (substitui
   `openSleevelessArmholes`, que hoje filtra triângulos e deixa borda denteada).
3. **Gola:** banda loftada ao longo do loop do decote, com offset para fora → assenta flush no aro
   (substitui o torus independente). Barras/punhos = bandas nos respectivos loops.
4. Cada loop de borda pode receber um **trim/rib** separado para acabamento.

**Ganho:** bordas determinísticas e suaves; gola/cava deixam de ser artefatos de interseção;
abre caminho para trims e costuras visíveis.

**Regressão:** teste "loop de cava/decote é fechado e manifold"; teste "gola straddle o aro"
(já existe versão numérica); teste de watertight da casca com buracos (bordas contadas).

---

## Ordem de execução e validação

1. **(i) SDF+smin** — maior ganho, menor risco; substitui `radiiAt`/esferas por campo suave.
2. **(iii) loops de borda** — topologia de cava/gola; depende de (i) para posicionar os loops.
3. **(ii) relaxação** — acabamento final sobre (i)+(iii).

Cada etapa: teste numérico de regressão + baseline visual (`docs/baseline/…`) quando a RAM permitir
(o QC headless atual está bloqueado por `ERR_INSUFFICIENT_RESOURCES`).

**Não fazer:** PBS em runtime para todas as peças; modelos aprendidos (TailorNet/SMPLicit) —
exigem dataset/treino e corpo SMPL, incompatíveis com o rig procedural.