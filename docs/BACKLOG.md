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

## Concluído (referência)

- Cabelo por clumps sólidos esculpidos com degradê (match das referências), sem careca.
- Clearance de chapéu/boné (cabelo dentro do acessório) e de mochila/capa.
- Parâmetros: volume, densidade, cores, degradê raiz→ponta, cor/quantidade de reflexo (mechas).
- Física secundária (gravidade, brisa, ondulação) com raiz fixa.
