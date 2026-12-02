# Contratos de personalização facial e outras famílias

Os catálogos são propostas, não promessas de implementação. Usar os mecanismos dos capítulos 03, 04, 07 e 08. Cada variante deve ter construção ou comportamento distinto, parâmetros independentes e teste de efeito. Não contar uma mudança de cor como família geométrica. As variantes podem ser representadas por presets de patches, sem duplicação de gerador.

| Família | Variantes iniciais candidatas | Parâmetros distintivos | Regressão |
|---|---|---|---|
| Crânio | oval, redondo, quadrado, diamante, coração, cúbico, alongado, retangular, triangular (legados), pera, hexagonal estilizado, angular, largo, estreito, assimétrico | largura/altura/profundidade, perfil da testa, mandíbula, queixo | scalp, pescoço e acessórios |
| Olhos | expressivo, cartoon grande, anime, minimalista, pixel, semicerrado, determinado, botão (legados), amendoado, redondo, estreito, alongado, caído, elevado, encapuzado, profundo, monólido, pálpebra dupla, distante, próximo, assimétrico, robótico, felino, brilhante, pupila sem íris | abertura, tilt, profundidade, pálpebra, esclera, íris | blink e olhar |
| Íris/pupila | circular, oval, fenda vertical, fenda horizontal, estrela estilizada, losango, anel, gradiente radial, raiado, manchado, espiral, emissivo, mecânico, heterocromia, bicolor, multianel, preto total, claro, sem pupila, textura própria | forma, escala, cor, brilho, contraste | UV e material independente |
| Nariz | curto, longo, fino, largo, reto, arrebitado, aquilino, bulboso, achatado, triangular, arredondado, angular, ponte alta, ponte baixa, narina larga, narina estreita, assimétrico, minimalista, anime, bestial futuro | ponte, projeção, base, ponta, asas | perfil e apoio de óculos |
| Boca | neutra, sorriso, sorriso aberto, smirk, triste, raiva, surpresa, cômica (preservar IDs legados), lábios finos, cheios, arco cupido, reta, arredondada, larga, estreita, assimétrica, cantos baixos, cantos altos, visemas abertos/fechados | largura, espessura, cantos, abertura | morphs, cavidade e mandíbula |
| Orelha | humana, pequena, grande, redonda, alongada, proeminente, aderente, lóbulo livre, lóbulo aderente, élfica curta, élfica longa, pontuda, assimétrica, mecânica futura, animal futura | hélice, concha, lóbulo, tilt, posição | brinco e cabelo |
| Sobrancelha | natural, arqueada, espessa, fina, intensa, suave, pixel (legados), reta, angular, alta, baixa, curta, longa, arredondada, irregular, dupla marca, raspada parcial, assimétrica, curta densa, sem sobrancelha | arco, espessura, posição e cor | expressão e movimento |
| Barba/bigode | stubble, barba curta, barba cheia, cavanhaque, Van Dyke, bigode fino, grosso, handlebar, chevron, costeletas, barba longa, trançada, pontuda, circular, soul patch, barba âncora, barba quadrada, sombreada, barba por zonas, assimétrica, sem barba | comprimento, densidade, linha, clumps e cor | mandíbula, boca e cachecol |
| Maquiagem | delineado, sombra, blush, batom, pintura geométrica, glitter estilizado, maquiagem suave, dramática, máscara pintada, contorno, sardas artificiais, pintura fantasia | lado, opacidade, escala, blend e cor | aderência à UV e expressão |
| Marcas | sardas, pintas, cicatriz reta, curva, pequena, larga, múltipla, marca de nascença, manchas, rugas estilizadas, pintura corporal | anchor, região, escala, relevo opcional | sem deslizar com pose |
| Tatuagem | linhas, geométrico, botânico, abstrato, símbolos originais, bandas, animais estilizados, runas inventadas, decal autoral | camada, escala, posição, rotação, cor, repetição | costuras UV e deformação |
| Unhas | curtas, longas, quadradas, arredondadas, pontudas, pintadas | comprimento, perfil, material | preensão e luvas |
| Franjas | reta, lateral, cortina, curta, longa, repicada, assimétrica, cacheada, crespa, dupla, sem franja | comprimento, sweep, densidade | olho, sobrancelha e óculos |

## Metas de expansão da auditoria

| Categoria | Meta inicial | Horizonte expandido |
|---|---:|---:|
| Arquétipos | 16 | 35+ |
| Perfis geométricos | 4 | 7 |
| Cabeças | 15 | 30+ |
| Olhos | 25 | 60+ |
| Pupilas/íris | 20 | 50+ |
| Narizes | 20 | 50+ |
| Bocas | 20 | 50+ |
| Orelhas | 15 | 30+ |
| Sobrancelhas | 20 | 50+ |
| Penteados | 60 | 150+ |
| Franjas | 25 | 60+ |
| Barbas/bigodes | 35 | 80+ |
| Maquiagem | 30 | 80+ |
| Marcas | 30 | 100+ |
| Tatuagens | 40 | 150+ |
| Roupas | 120 | 300+ |
| Calçados | 30 | 80+ |
| Acessórios | 100 | 250+ |
| Materiais | 40 | 100+ |
| Padrões | 50 | 150+ |
| Design | 25 | 50+ |
| Animações | 30 | 100+ |

Os contratos do pacote cobrem um catálogo-semente expressivo; as metas expandidas são backlog, não fichas já enumeradas ou implementadas. Cada novo item deve ser aprovado individualmente pelos mesmos gates.
