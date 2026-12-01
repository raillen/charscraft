# Backlog de melhorias

Lista viva de pendências. Itens marcados como **PENDENTE** não são o foco atual; o foco atual está em "Em andamento".

## Em andamento — Corpo (rosto, pescoço, braços, mãos, tronco/torso)

Analisar, corrigir e implementar melhorias de qualidade/anatomia/acabamento em:

- [x] **Rosto — formatos e parâmetros** — nove silhouetas (`oval`, `redonda`, `quadrada`, `diamante`, `coração`, `cúbica`, `alongada`, `retangular`, `triangular`) com perfil próprio de testa/maçã/mandíbula/queixo/crânio; superfície facial contínua com ponte nasal e maçãs esculpidas; novos controles `faceHeight`, `foreheadWidth`, `jawAngle`, `chinWidth`, `chinProjection`, `noseBridge`, `noseWidth`, `noseProjection`; cabelo acompanha a altura da cabeça.
- [x] **Orelhas e brincos** — orelha reesculpida (hélice, concha, lóbulo) e ancoragem dos brincos na transformação real da orelha (`resolveEarPlacement` / `resolveEarLobePoint`); `earForward`, `earTilt`, `earSize` e `earStyle` movem o brinco junto. Baseline em `docs/baseline/phase7-orelhas/` e teste `anatomy/earAnchor.test.ts`.
- [x] Pescoço — blend raiz→tronco e topo→mandíbula sem degrau (parcial; colarinho ainda marca). Novos `neckLength`, `neckWidth`, `neckDefinition`.
- [x] **Mãos** — palma+4 dedos+polegar esculpidos, nós e pontas arredondadas, unhas que acompanham os dedos, 30 ossos de dedo, preensão (`gripLeft`/`gripRight`) e clipe `Grip` na exportação. Controles `palmWidth`, `fingerLength`, `fingerThickness`.
- [x] **Quiralidade das mãos** — polegar no lado lateral nas duas mãos (antes ambas liam como a mão oposta); layout espelhado, thenar/hipotenar e abertura do polegar alinhados. Baseline em `docs/baseline/phase8-maos/` e teste em `anatomy/bodySurface.test.ts`.
- [x] **Malha-base contínua** — `geometry/bodySurface.ts` unifica tronco, clavículas, trapézio, quadris, braços, pernas e mãos; `showBaseMesh` isola o corpo sem roupa.
- [x] **Evitar interseção de membros** — `anatomy/poseCollision.ts` ajusta braços/pernas em poses e animações por volumes aproximados (tronco, cabeça, membros, bolsa lateral).
- [x] Mãos — dedos/polegar sem outline por segmento (mão lendo como peça única).
- [x] **Braços** — ombro↔cotovelo↔punho contínuos (elbow flex sem colapso), deltóide sem vinco; a ponte da axila foi ampliada (abertura nas linhas 13–19) e a suavização do ombro reduzida para não marcar a lateral do torso. Baseline em `docs/baseline/phase9-ombro-torso/`.
- [x] **Tronco/torso** — peitorais com dois volumes e sulco esternal (proporcional à musculatura); cintura/quadril e pescoço já vinham dos morphs de `bodyFat`/`musculature`.
- [x] Continuidade ombro↔torso: deltóide↔trapézio resolvido; **colarinho/decote** agora assenta no aro da gola (torus elíptico com raio/altura casados com o anel do decote da roupa), verificado numericamente.
- [x] **Pele vazando pela roupa** — `garments/bodyFit.ts` (shrinkwrap+offset em rest-space) projeta todo vértice de roupa/acessório para fora dos colisores do corpo (torso, deltóide, quadril, pernas), adaptando a QUALQUER tipo de corpo. Aplicado a tops e bottoms; validado em balanced/broad/pear. O perfil acima do peito agora segue os anéis reais do ombro/trapézio (`torsoRadiusProfile`), sem afundar a alça do sleeveless.
- [x] **Novo parâmetro `bodyFat` (0–1)** + slider "Gordura corporal"; métricas aumentam cintura/quadril/profundidade e espessura de braços/pernas.
- [x] **Morphs de torso**: barriga volumosa (plus-size) projetada para frente, parede abdominal e latíssimos (musculoso), cintura em V quando seco+musculoso.
- [x] **Presets `preset_muscular` e `preset_plus`** + randomizador gera builds claramente gordos/musculosos.
- [x] Morphs de braços/pernas — deltóide/bíceps/tríceps e quadríceps/panturrilha crescem com musculatura; gordura amacia o taper (sem tubo). `bodyFat`/`musculature` ligados a braços, pernas e mangas/calças.
- [x] **Bordas de roupa serrilhadas (camiseta)** — conform SDF suave (smooth-min) + relaxação Taubin que pinça bordas; gola assenta no aro. Camiseta lê limpa (baseline `phase10-conform`).
- [x] **Cava/Alça do tank** — notch resolvido: `shoulders:true` + SDF smooth-min assenta o ombro sobre o deltóide como cap-sleeve limpo (sem rasgo). O recorte por triângulos foi desativado (rasgava a alça); função+teste guardados para um futuro loop de borda real (tank true-sleeveless).
- [x] **Acabamento do rosto** — nariz lê como forma (narinas/alas/ponte) em vez de borrão; boca neutra com volume de lábios; flare do pescoço reduz o vinco mandíbula↔pescoço. Baseline `phase11-rosto`. Forma 3D do nariz sob luz forte ainda pode melhorar.

## Pendente — Cabelo

- [x] **Coque duplo (twin_buns / space_buns)** — reconstruído: scalp sleek puxado para
  trás (sweep de mechas convergindo para os coques) no lugar da coroa radiada espigada;
  coques maiores e mais no topo (`buns.ts`). Lê como dois coques limpos e assentados
  (baseline `phase12-cabelo`). Artefato menor: hairline frontal levemente serrilhado.
- [x] **Diferenciação de cortes** — perfis de coroa por estilo (`scalpMass.ts`) + comprimentos/tipWidth/wave distintos na shell (`longshell.ts`): curto justo, quiff frontal, bob/lob/long com comprimentos e pontas distintas, mullet com cauda, undercut raspado. Baseline `phase13-silhuetas`.
- [x] **Franja do afro** — hairline frontal do afro elevado (`evaluateHairlineNy` frontNy 0.42→0.52) para assentar acima da sobrancelha; testes de cabelo verdes. Confirmação visual pendente (RAM).
- [ ] Acabamento fino dos clumps (densidade na franja, menos "leque" nas pontas).

## Pendente — Cabelo (desempenho)

Rodada atual concluída; baseline em `docs/baseline/phase15-cabelo-performance/`.

- [x] **Custo por frame** — normais não recalculadas no motion, pose parada sem reupload, sombra só nas camadas de silhueta e camadas internas com menos segmentos. Pior caso: 21,5 → 2,3 ms de CPU por frame; casters de sombra 8 → 2 por estilo; cabelo −9,5% de triângulos.
- [ ] **LOD de cabelo** — 3 níveis por distância: perto = atual; médio = metade dos segmentos e sem detalhe fino; longe = shell ou atlas de cards. Critérios: silhueta, sombra e transição sem popping. Só entra com medição no viewport.
- [ ] **Mechas externas mais baratas** — coroa e curtain externos são os maiores meshes (32–38k tris no bob/afro coily). Testar seção de 8 → 6 lados e/ou `polyDensity` 5–10% menor só na camada externa, com close antes/depois.
- [ ] **Motion no vertex shader** — levar onda e gravidade para o material e parar de reenviar posições por frame. Hoje o CPU já caiu 89%; só retomar se voltar a pesar.
- [ ] **Sombra de contato** — se o LOD remover casters, adicionar sombra fake/AO para o cabelo não perder aderência ao corpo.

## Futuro — Carregamento em lote ("tudo junto")

Cenário-alvo: todos os estilos × texturas (e, quando entrarem, os presets de roupa) carregados na mesma sessão/cena.

- [ ] **Orçamento de texturas** — medir o cache atual (72 ativas + 48 aposentadas, cards até 256²) e trocar o limite por bytes, não por contagem.
- [ ] **Atlas de cards** — avaliar atlas único de cabelo para reduzir binds e memória; validar mipmap, alphaTest e costura de UV.
- [ ] **Tempo de build por estilo** — medir geometria + textura por estilo; pré-carregar em idle ou cachear por seed.
- [ ] **Draw calls com N personagens** — medir com 4, 8 e 16 personagens; decidir merge por material e instancing de acessórios.
- [ ] **Meta da cena cheia** — fixar teto de memória e de frame time antes de otimizar.

## Concluído — Roupas (30/11/2026)

- [x] **Sobreposição cós × camisa** — pilha de camadas em `garments/layers.ts` (fundo 10 mm, top por dentro 4 mm, top por fora 20 mm, saia 12 mm, casaco 26 mm) e regra de tuck (`top.tucked`). Relatório: cós 10–21 mm dentro da camisa por fora; 9 mm por fora da camisa por dentro.
- [x] **Pele atravessando a roupa** — o SDF do fitting deixou de ser uma elipse e passou a amostrar os anéis reais do tronco (busto, barriga, costas, latíssimo) em `createTorsoRadialProfile`; margem cresce com a aresta do triângulo. `skinAhead = 0` em 7 combinações.
- [x] **Pélvis com “aba”** — anel de assento mais estreito e recuado; cós não corta mais a virilha.
- [x] **Textura chapada / resolução 512 ignorada** — `createFabricTexture` respeita 64–512, grão de fibra, mottle tonal, costura de barra e bump ladrilhado.
- [x] **Escala de estampa** — `patternScale` 0,5–4 em top e bottom.
- [x] **12 padrões novos** — espinha de peixe, pé de galinha, vichy, zigue-zague, argyle, floral, estrelas, mármore, tie-dye, circuito, risca de giz e terrazzo (23 no total), com miniatura e cobertura de teste.
- [x] **Decals** — upload PNG/JPEG/WebP por peça (até 4), grade 1–8 × 1–8, modos normal/multiplicar/tela/sobrepor/luz suave/adicionar, opacidade, posição, tamanho, rotação, tingimento e espelho; imagem reduzida/recomprimida e sanitizada no schema.
- [ ] **Gola loftada** — o torus atual segue o aro do decote, mas ainda não é uma banda com espessura variável.
- [ ] **Confirmação visual em WebGL** — bump, legibilidade das estampas e decal em mangas/pernas.
- [ ] **Custo de GPU** — medir mapas de 512 px + decals em cena cheia.

## Concluído (referência)

- Cabelo por clumps sólidos esculpidos com degradê (match das referências), sem careca.
- Clearance de chapéu/boné (cabelo dentro do acessório) e de mochila/capa.
- Parâmetros: volume, densidade, cores, degradê raiz→ponta, cor/quantidade de reflexo (mechas).
- Física secundária (gravidade, brisa, ondulação) com raiz fixa.
