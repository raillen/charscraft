# Pesquisa — converter triângulos em quads melhora a performance?

**Projeto:** PolyForge Studio / charscraft  
**Data:** 30/11/2026  
**Pergunta:** vale converter a modelagem de triângulos para quads, e isso ajuda a performance?  
**Escopo:** gerador procedural em Three.js + WebGL, com exportação GLB/glTF/OBJ.

**Como ler este documento:** cada afirmação é marcada como **[fato]** (especificação, código ou
documentação oficial), **[prática]** (convenção consolidada da indústria) ou **[hipótese]**
(inferência que ainda precisa de medição neste projeto).

---

## TL;DR

- **Não.** O rasterizador consome triângulos. Quad é formato de **autoria**, não de renderização.
- Converter a malha para quads **não muda** contagem de triângulos, vértices ou draw calls.
- No PolyForge, o gargalo provável é **draw calls (91–192), 28–32 materiais e overdraw do cabelo
  alpha** — não os ~30 mil triângulos.
- Quads ajudam em **deformação, UV, subdivisão e edição em DCC**. Isso é qualidade e fluxo de
  trabalho, não FPS.
- Recomendação: manter triângulos no runtime e atacar a Fase 7 (consolidação, LOD real, overdraw).

---

## 1. Três coisas diferentes chamadas "converter para quads"

A expressão cobre camadas distintas. Misturar as três é a raiz da confusão.

| Camada | O que muda | Ganho de performance no runtime |
| --- | --- | --- |
| **Autoria no DCC** | Artista modela com edge loops; exporta triangulado | Nenhum |
| **Estrutura do gerador** | Gerador guarda faces de 4 índices e triangula no fim | Nenhum |
| **Remesh offline** | Nova malha quad-dominante gerada por algoritmo | Indireto (via LOD), não direto |

**Autoria no DCC.** Blender, Maya e ZBrush mostram quads porque são mais fáceis de editar. A malha
renderizada continua sendo triangulada no export ou no import da engine.

**Estrutura do gerador.** O PolyForge já pensa em quads: os lofts são grades de anéis, e cada célula
é uma face de quatro cantos. O código só guarda a versão triangulada. Guardar a face quádrupla é uma
mudança de representação, não de custo.

**Remesh offline.** Ferramentas como QuadriFlow recebem uma malha de triângulos e devolvem uma malha
de quads com resolução escolhida. É um processo caro, offline, que perde UV, pesos e blendshapes —
e não muda o custo do que chega ao GPU.

---

## 2. Exemplo concreto: o loft do PolyForge

Cada célula do loft é um quadrilátero `(a, b, c, d)` gravado como dois triângulos:

```ts
// src/engine/geometry/loft.ts, linhas 313–314
indices.push(a, c, b);
indices.push(b, c, d);
```

Um loft de **24 anéis × 16 segmentos** renderiza assim:

| Métrica | Guardando quads | Guardando triângulos | Custo no GPU |
| --- | --- | --- | --- |
| Faces | 368 quads | 736 triângulos | Idêntico |
| Vértices | 384 | 384 | Idêntico |
| Índices | 1.472 | 2.208 | Idêntico após triangular |
| Chamadas de desenho | 1 | 1 | Idêntico |

A conta é sempre a mesma: **1 quad = 2 triângulos = 4 vértices**. A forma não muda, a silhueta não
muda, o trabalho do vertex shader não muda.

O único número que melhora é o **buffer de índices** (4 índices por quad contra 6 por par de
triângulos). Isso economiza alguns kilobytes, e só se o dado ficar em quad até o fim. Como o GPU
precisa de triângulos, essa economia desaparece no upload.

---

## 3. Por que o runtime não ganha

**[fato] glTF 2.0 não tem primitiva de quad.** O campo `mesh.primitive.mode` aceita apenas listas de
pontos, linhas, triângulos, strips e fans (valores 0–6), com `4` (TRIANGLES) como padrão. Não existe
modo "quads".

**[fato] WebGL não desenha quads.** `drawArrays` aceita `POINTS`, `LINES`, `LINE_STRIP`, `LINE_LOOP`,
`TRIANGLES`, `TRIANGLE_STRIP` e `TRIANGLE_FAN`. `GL_QUADS` ficou no OpenGL legado e nunca existiu no
WebGL.

**[fato] O OBJ do projeto já sai triangulado.** O formato OBJ aceita faces de quatro vértices, mas o
`OBJExporter` do Three.js percorre o índice de três em três e escreve `f v1 v2 v3`. É esse exportador
que o projeto usa hoje.

**[fato] A literatura de otimização trata triângulos.** O meshoptimizer, biblioteca de referência
para malhas em tempo real, otimiza ordem de índices, overdraw, busca de vértices e quantização.
A recomendação é explícita: "na maioria do hardware, listas de triângulos indexadas são a forma mais
eficiente de alimentar o GPU".

**[fato] A Epic confirma que a topologia some no fim.** Em thread oficial de setembro/outubro de
2025, um engenheiro da Epic respondeu que as recomendações antigas de topologia para Nanite estavam
desatualizadas: "a topologia não faz diferença porque tudo são triângulos no final".

### O caminho do dado

| Etapa | Formato | Quad sobrevive? |
| --- | --- | --- |
| Modelagem (Blender) | Faces de 3 ou 4 lados | Sim |
| Export glTF/GLB | Primitivas de triângulos | Não |
| Upload para o GPU | Index buffer de triângulos | Não |
| Rasterização | Triângulos | Não |

---

## 4. Onde quads realmente ajudam (fora do FPS)

**Q1 — Deformação e edge loops.** [prática] Anéis contínuos de quads em cotovelo, joelho e ombro
dobram sem pinçar. Uma malha de triângulos pode ter o mesmo resultado se os loops forem planejados —
é o que o loft já faz por construção.

**Q2 — UV e costuras.** [prática] Costuras de UV duplicam vértices. Um layout quad-dominante tende a
precisar de menos costuras, e menos costuras significam menos vértices e menos banda de vértice.
É um ganho real, mas pequeno e indireto.

**Q3 — Subdivisão (Catmull–Clark).** [fato] A subdivisão gera apenas quadriláteros e é a base de
superfícies suaves em pipelines de personagem. Um cage de baixa resolução gera uma superfície suave
de alta qualidade. O resultado ainda é rasterizado como triângulos — e é mais caro que a malha
original. Cada nível de subdivisão multiplica os triângulos por quatro.

**Q4 — LOD e decimação.** [prática] Simplificadores preservam melhor a silhueta quando a malha tem
densidade regular. A alavanca de performance é o LOD, não o quad: o ganho vem de desenhar menos
triângulos à distância.

**Q5 — Round-trip com DCC.** [prática] Exportar OBJ com quads facilita retopo, rigging e shape keys
no Blender. Isso economiza tempo de artista, não frame.

**Q6 — Nanite e clusters.** [fato] Há relato de que malhas de quads geram clusters e LODs melhores
no Nanite. A Epic respondeu que, no fim, a topologia não altera o resultado. Além disso, Nanite não
existe em WebGL.

---

## 5. Onde quads custam

**H1 — Quad não planar tem triangulação ambígua.** [fato] A subdivisão Catmull–Clark produz quads
"em geral não planares". Um quad torto pode ser cortado em duas diagonais diferentes. Se o viewport
corta numa diagonal e o Blender corta na outra, aparecem sombras e frestas. É preciso **fixar a regra
de corte** e usá-la em todos os lugares.

**H2 — Tris→quads é heurística.** [fato] O operador do Blender funde pares de triângulos adjacentes
usando limites de ângulo, e pode deixar triângulos sobrando. Ele tem opções para não fundir faces com
UV, cor, costura, sharp ou material diferentes — justamente porque a fusão pode quebrar esses dados.

**H3 — Pipeline extra, sem ganho de armazenamento.** Se o destino final é glTF, a malha volta a ser
triangular no export. O ganho de "menos faces" fica só dentro da ferramenta.

**H4 — Remesh perde atributos.** [fato] QuadriFlow gera uma malha nova a partir de uma malha
triangular de entrada. UVs, pesos de skin e blendshapes precisam ser transferidos ou re-bakeados.
Para um gerador determinístico por seed, isso adiciona uma etapa frágil.

**H5 — Mais complexidade no código.** Estruturas de meia-aresta e validação de quads custam mais que
um index buffer. Em troca de nada no runtime.

---

## 6. Diagnóstico do PolyForge (números do próprio repositório)

Amostras registradas em `docs/baseline/motion-after.json`:

| Cena | Triângulos | Vértices | Meshes | Materiais | Draw calls |
| --- | --- | --- | --- | --- | --- |
| chestSkirtWalk | 32.450 | 36.811 | 94 | 32 | 188 |
| pantsWalk | 34.858 | 43.166 | 109 | 28 | 109 |
| capeRun | 28.211 | 35.326 | 91 | 28 | 91 |
| hairRun | 32.562 | 36.852 | 96 | 32 | 192 |

O que esses números dizem:

- **~30 mil triângulos é pouco.** Um personagem AAA moderno fica na casa de 50–100 mil. O GPU
  moderno desenha milhões por frame. Triângulo não é o gargalo.
- **A ordem de grandeza confirma.** Em 60 fps, 30 mil triângulos dão 1,8 milhão por segundo. Um GPU
  atual processa centenas de milhões — sobra de duas a três ordens de grandeza.
- **188 draw calls para 32 mil triângulos é muito.** Dá cerca de **1 chamada a cada 173 triângulos**.
  Cada chamada tem custo de CPU, validação de estado e, no WebGL, overhead de JavaScript.
- **O outline dobra a contagem.** `computeMeshStats` soma `meshes + meshes` quando o outline está
  ligado. As 188 chamadas incluem esse passe.
- **Sombras adicionam outro passe.** O viewport usa `PCFShadowMap`; cada objeto que projeta sombra
  é desenhado de novo no mapa de sombra.
- **O cabelo é o maior orçamento isolado.** O teto registrado é de 130 mil triângulos de cabelo em
  `docs/ANALISE_CABELO_HQ.md`, com cards alpha — que custam preenchimento, não geometria.
- **A meta da Fase 7 já aponta para o lugar certo.** O plano em `docs/GUIA_DE_MELHORIAS.md` quer
  15–30 meshes e 10–25 draw calls. Nenhuma dessas metas depende de quads.

---

## 7. O que realmente move o ponteiro

Ordenado por impacto esperado. Todas as estimativas são **[hipótese]** até medição.

| # | Alavanca | Efeito esperado | Esforço | Como medir |
| --- | --- | --- | --- | --- |
| 1 | Consolidar meshes e materiais | Draw calls 188 → 10–25 | Médio | `renderer.info.render.calls` |
| 2 | Reduzir overdraw do cabelo | Ganho em GPU integrada | Médio | Frame time com cabelo ligado/desligado |
| 3 | LOD real (simplificador) | Menos triângulos à distância | Médio | Contagem por nível + frame time |
| 4 | Quantizar vértices e atributos | Menos banda de memória | Baixo | Tamanho do GLB + frame time |
| 5 | Filtrar sombras e outline | Menos um passe inteiro | Baixo | Frame time com sombra ligada/desligada |

Duas observações importantes:

- A opção de "LOD" atual usa `mergeVertices` com tolerância. Isso é **soldagem**, não simplificação.
  Ela reduz vértices duplicados, não a complexidade da silhueta.
- O cabelo usa cards com alpha test. O GPU sombreia o pixel do card e depois descarta pelo alpha.
  Isso é overdraw clássico de folhagem — e cresce com a área de tela, não com o número de polígonos.

---

## 8. Se você quiser quads de verdade (por qualidade, não por FPS)

Plano mínimo, sem tocar no runtime:

1. **Guardar a face quádrupla no loft.** Em vez de `a,c,b` / `b,c,d`, guardar `(a,b,c,d)` numa tabela
   de faces.
2. **Triangular com diagonal fixa.** Uma função `triangulateQuads(faces)` que sempre corta a mesma
   diagonal. O viewport continua recebendo `BufferGeometry` de triângulos.
3. **Teste de equivalência.** Para cada loft: `triângulos == quads × 2` e `vértices` iguais aos de
   antes. O desenho tem que ficar idêntico.
4. **Novo exportador OBJ com faces de 4.** O `OBJExporter` do Three.js não serve; escrever um writer
   curto que emite `f a b c d`. GLB e glTF continuam triangulados (exigência do formato).
5. **Validar no Blender.** Abrir o OBJ, conferir silhueta, UV e normais. Só então avaliar subdivisão
   Catmull–Clark como opção de export "HQ".

Resultado esperado: **zero mudança de FPS**, ganho em edição, retopo e subdivisão. O custo é manter
duas representações e garantir que a triangulação seja determinística.

---

## 9. Plano de medição (antes de qualquer decisão)

1. Abrir o viewport e capturar `renderer.info.render.calls` e `renderer.info.render.triangles`.
2. Medir frame time p50 e p95 por 10 segundos, com câmera parada e com idle tocando.
3. Repetir com cabelo desligado, sombra desligada e outline desligado, uma variável por vez.
4. Repetir em GPU real; manter o software WebGL separado, como o baseline já faz.
5. Registrar tudo em `docs/baseline/` com a mesma estrutura dos arquivos atuais.

Sem esses cinco números, qualquer discussão sobre quads é opinião.

---

## 10. Mitos comuns

**"Quads têm menos polígonos."** A contagem de *faces* cai pela metade (368 contra 736). A contagem
de *triângulos* não muda. O GPU conta triângulos.

**"Quad overdraw é sobre geometria quad."** Não. O termo se refere a blocos de 2×2 pixels que o GPU
sombreia juntos. Triângulos pequenos e finos desperdiçam parte do bloco — o problema é tamanho de
triângulo na tela, não o formato da face.

**"O hardware entende quads, então é mais rápido."** O hardware entende triângulos. Quads viram dois
triângulos no driver, no export ou no import.

**"Nanite prova que quad é melhor."** A Epic respondeu que a topologia não faz diferença no resultado
final. E Nanite não roda em WebGL.

---

## 11. Veredito

| Objetivo | Quad ajuda? | Por quê |
| --- | --- | --- |
| FPS no runtime | **Não** | O rasterizador consome triângulos |
| Menos draw calls | **Não** | Topologia não funde materiais nem meshes |
| Deformação e edge loops | **Sim, indireto** | Loops contínuos dobram melhor |
| UV e costuras | **Sim, indireto** | Menos costuras, menos vértices |
| Subdivisão e export HQ | **Sim** | Cage de baixa resolução gera superfície suave |
| Round-trip com Blender | **Sim** | OBJ com quads é mais editável |

**Recomendação:** não converter por performance. Se o objetivo for qualidade de autoria e
subdivisão, implementar o cage de quads como recurso de exportação, com triangulação determinística
e teste de equivalência.

---

## Fontes

1. Khronos — glTF 2.0, schema de `mesh.primitive` (modos 0–6, padrão TRIANGLES):
   <https://raw.githubusercontent.com/KhronosGroup/glTF/main/specification/2.0/schema/mesh.primitive.schema.json>
2. Khronos — glTF 2.0 Specification:
   <https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html>
3. MDN — `WebGLRenderingContext.drawArrays` (primitivas disponíveis, sem QUADS):
   <https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/drawArrays>
4. Three.js — `OBJExporter` (faces escritas em triângulos):
   <https://github.com/mrdoob/three.js/blob/dev/examples/jsm/exporters/OBJExporter.js>
5. meshoptimizer — pipeline de otimização de malha e recomendação de listas de triângulos indexadas:
   <https://github.com/zeux/meshoptimizer>
6. Epic Developer Community — "Quads vs. Triangles in the Asset Pipeline: Performance
   Considerations" (resposta da Epic em out/2025):
   <https://forums.unrealengine.com/t/quads-vs-triangles-in-the-asset-pipeline-performance-considerations/2673150>
7. Blender Manual — "Triangles to Quads" (fusão heurística de pares de triângulos):
   <https://docs.blender.org/manual/en/latest/modeling/meshes/editing/face/triangles_quads.html>
8. QuadriFlow — quadrangulação com resolução controlada:
   <https://github.com/hjwdzh/QuadriFlow>
9. OpenSubdiv — avaliação de subdivisão em CPU e GPU:
   <https://github.com/PixarAnimationStudios/OpenSubdiv>
10. Wikipedia — Catmull–Clark subdivision surface (quads não planares, continuidade):
    <https://en.wikipedia.org/wiki/Catmull%E2%80%93Clark_subdivision_surface>
11. Unigine — "Analyzing Quad Overdraw" (quads de 2×2 pixels, overdraw de alpha test):
    <https://developer.unigine.com/en/docs/latest/content/optimization/geometry/quad_overdraw/>

### Evidências internas

- `src/engine/geometry/loft.ts` (linhas 313–314): cada célula vira dois triângulos.
- `src/engine/sceneStats.ts`: draw calls = meshes + outline.
- `src/engine/exporters.ts` (linha 122): "LOD" atual é `mergeVertices` com tolerância.
- `docs/baseline/motion-after.json`: contagens de triângulos, meshes, materiais e draw calls.
- `docs/GUIA_DE_MELHORIAS.md` (seção 11): metas da Fase 7 (15–30 meshes, 10–25 draw calls).
- `docs/ANALISE_CABELO_HQ.md` (linha 208): teto de 130 mil triângulos de cabelo.
