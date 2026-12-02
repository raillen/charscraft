# CharsCraft — Especificação técnica de refatoração e expansão

**Versão proposta 1.0 · 02/12/2026**  
Revisão auditada: `94a819ea710fba2669d9de0c7af8b67f6c56860e`. Este pacote complementa a documentação existente. Não foi aplicado ao repositório. Todas as metas, interfaces e faixas novas são propostas a validar; as evidências históricas são atribuídas aos arquivos originais.

## Leitura obrigatória para o code agent

Começar por 00, 01 e 10. Depois carregar apenas capítulos e fichas pertinentes à fase, além dos arquivos reais do repositório. Ordem normativa: instruções vigentes do usuário e do projeto, evidências da revisão atual, contratos aprovados, roadmap. Se uma proposta conflitar com código ou documentação posterior, registrar a divergência e propor migração; não sobrepor silenciosamente. O monolítico serve para leitura integral, a versão modular para contexto econômico.

## Índice de capítulos

- [00 — Missão, auditoria e normas de implementação](#00--missão-auditoria-e-normas-de-implementação)
- [01 — Arquitetura, receitas, parâmetros e registros](#01--arquitetura-receitas-parâmetros-e-registros)
- [02 — Direção artística, gramática geométrica e topologia](#02--direção-artística-gramática-geométrica-e-topologia)
- [03 — Anatomia, superfícies de referência e composição corporal](#03--anatomia-superfícies-de-referência-e-composição-corporal)
- [04 — Rosto, topologia facial, expressões e rigging](#04--rosto-topologia-facial-expressões-e-rigging)
- [05 — Colisão integrada, fitting, ancoragem e validação temporal](#05--colisão-integrada-fitting-ancoragem-e-validação-temporal)
- [06 — Vestuário por painéis, componentes, camadas e catálogo](#06--vestuário-por-painéis-componentes-camadas-e-catálogo)
- [07 — Cabelo, guias, acessórios e ancoragem](#07--cabelo-guias-acessórios-e-ancoragem)
- [08 — Materiais, texturas, design e personalização](#08--materiais-texturas-design-e-personalização)
- [09 — Performance, pipeline incremental, exportação e CraftSuite](#09--performance-pipeline-incremental-exportação-e-craftsuite)
- [10 — Roadmap, diagnóstico, testes e critérios de aceite](#10--roadmap-diagnóstico-testes-e-critérios-de-aceite)
- [11 — Referências técnicas e visuais](#11--referências-técnicas-e-visuais)

## Catálogos e contratos específicos

- [Contratos de acessórios por região](#contratos-de-acessórios-por-região)
- [Contratos de arquétipos proporcionais e anatômicos](#contratos-de-arquétipos-proporcionais-e-anatômicos)
- [Contratos de penteados e composição capilar](#contratos-de-penteados-e-composição-capilar)
- [Contratos de identidades de design — 50 propostas](#contratos-de-identidades-de-design--50-propostas)
- [Contratos de personalização facial e outras famílias](#contratos-de-personalização-facial-e-outras-famílias)
- [Contratos de vestuário e calçados](#contratos-de-vestuário-e-calçados)

## Prompt inicial para Gemini Neon

Leia `AGENTS.md` e os documentos vigentes do CharsCraft, depois leia os capítulos 00, 01 e 10 desta especificação. Verifique a revisão real e as diferenças desde o commit auditado. Execute R0, sem iniciar expansão de catálogo ou reescrita integral. Registre testes, métricas, seeds e capturas reais. Reproduza problemas de clipping, roupa/cabelo/acessórios e limitações corporais. Em seguida, implemente fatias verticais de R1–R25, conforme dependências e gates G1–G10. Preserve receitas, undo/redo, randomização, presets e exportação. Não declare qualidade artística sem comparação clay e render final. Não considere corrigido um clipping que reaparece após exportação. Use contratos por família, parâmetros compartilhados e específicos, dados separados de comportamento, funções pequenas com nomes descritivos e TypeScript estrito. Não adicione assets externos como requisito. Atualize roadmap, changelog, documentação e decisões conforme evidências. Reporte limitações e blockers reais, não invente resultados.

## Entregas e limites

O pacote contém os contratos centrais, 27 arquétipos, 100 opções de vestuário/calçado incluindo variantes, 64 penteados incluindo careca, 98 acessórios e 50 identidades de design, além de catálogos faciais agrupados. As metas de 120/300+ roupas, 30/80+ calçados, 100/250+ acessórios e outras expansões são backlog; não se afirma que todas as opções foram individualmente enumeradas ou implementadas. Os links de capturas internas foram verificados como caminhos presentes na árvore Git; imagens externas anteriormente exibidas não foram recuperadas integralmente. Buscas temáticas são identificadas como tal. Nenhuma implementação, benchmark novo ou validação visual do aplicativo foi realizada nesta etapa.


---

# 00 — Missão, auditoria e normas de implementação

**CharsCraft (PolyForge Studio no README) · especificação proposta v1.0 · 02/12/2026**

Base de análise: [árvore Git 94a819ea710fba2669d9de0c7af8b67f6c56860e](https://github.com/raillen/charscraft/tree/94a819ea710fba2669d9de0c7af8b67f6c56860e). Esta documentação é uma proposta normativa de evolução, não uma declaração de funcionalidades concluídas. Não substitui os estudos existentes nem altera o repositório. A auditoria foi estática: execução do aplicativo, benchmark e reprodução visual novos são entregas de R0.

## Missão

Criar personagens 3D estilizados de alta qualidade exclusivamente por geração procedural local, sem exigir Blender, modelos-base importados, imagens geradas por IA ou serviços externos. A qualidade deve existir na silhueta, anatomia, topologia, distribuição de volumes, materiais e construção dos componentes antes de qualquer shader. A liberdade de personalização precisa ser acompanhada de fitting, ancoragem e deformação confiáveis. Preservar as capacidades do produto atual e migrar de modo incremental. CharsCraft não é RetroCraft: o primeiro privilegia acabamento estilizado contemporâneo; o segundo, economia e linguagem dos jogos clássicos.

## Evidências auditadas e ações

| ID | Evidência na revisão auditada | Implicação / ação | Fase |
|---|---|---|---|
| A01 | `src/engine/anatomy/bodyMetrics.ts:234`: cintura limitada a 0,625–0,94 da largura do tórax | Impede determinadas proporções; trocar dependências rígidas por campos regionais e limites de validade | R6 |
| A02 | `geometry/head.ts`: SphereGeometry deformada, mínimo 44×32 segmentos | ~2.728 triângulos só na esfera inicial; topologia não orientada a olhos e boca | R8 |
| A03 | `geometry/bodySurface.ts` conecta lofts e suaviza junções | Preservar continuidade e desenvolver patches especializados de ombro, virilha, mãos e pés | R7 |
| A04 | `builders/top.ts` (~1.352 linhas), `bottom.ts` (~594), reutilizam lofts | Extrair construção por painéis e componentes; não apenas repartir arquivos | R10–12 |
| A05 | `garments/bodyFit.ts` projeta vértices usando perfis radiais e cápsulas; passos limitados | Aproximação útil para fitting inicial; validar também triângulos, contatos e poses | R2–5 |
| A06 | `garments/clothCollision.ts:20–100` injeta correção de quatro cápsulas das pernas depois do skinning no shader | Correção visual não equivale a malha/clip exportado; migrar para solver compartilhado e bake | R5 |
| A07 | `docs/baseline/motion/README.md` explicita que movimento secundário não é gravado nos clips GLB/glTF | Garantir equivalência exportada ou declarar incapacidade e bloquear modo estrito | R5, R23 |
| A08 | `hair/clearance.ts` é chamado na construção; `secondaryMotion.ts` altera vértices depois | Risco de nova interseção após deformação; validar durante movimento | R15 |
| A09 | `secondaryMotion.ts`: fase baseada em `object.id % 7` | IDs de execução dependem da ordem de criação; usar seed + ID semântico | R5 |
| A10 | `characterBuilder.ts:syncConfig` usa chaves manuais; `hairKey` não inclui explicitamente `top.fit` nem acessório `back` usados no fitting | Testar invalidação faltante e excesso de rebuild; dependências declarativas | R22 |
| A11 | `garments/layers.ts` offsets por slots e `coverage.ts` máscaras por configuração | Preservar comportamento tuck/untuck, generalizar camadas pela superfície real | R12 |
| A12 | `geometry/skinSurface.ts` distingue triângulos visíveis dos completos | Separar corpo de referência e malha renderizada; não ocultar defeitos na validação | R2–4 |
| A13 | `src/core/catalog.ts` (~1.250 linhas), `types/character.ts` (~617), `prng.ts` centralizado | Registros declarativos de famílias, defaults e compatibilidade | R18 |
| A14 | `package.json` lista arquivos de teste explicitamente; `overhaul.test.ts` não aparece | Auditar exclusões e tornar descoberta confiável; não alegar que todos os testes executam | R0 |
| A15 | `docs/baseline/phase15-cabelo-performance/README.md`: maior caso capilar 100.270 triângulos | Otimizar representação, LOD e overdraw; medir qualidade antes/depois | R14 |
| A16 | README: estilo `highpoly` ativo, `voxel` preservado e desativado | Preservar receitas antigas; não reativar voxel sem decisão explícita | R9 |
| A17 | `src/engine/exporters.ts` converte shader em PBR e exporta clips de ossos | Validar texturas, alpha, morphs, rig e poses após reimportação | R23 |
| A18 | `builders/hair.ts` adiciona outline antes de clearance/normal transfer | Investigar se overlays acompanham as mesmas correções; teste de equivalência, não presumir bug visual | R1 |

Fontes de código: [src/engine](https://github.com/raillen/charscraft/tree/94a819ea710fba2669d9de0c7af8b67f6c56860e/src/engine), [src/core](https://github.com/raillen/charscraft/tree/94a819ea710fba2669d9de0c7af8b67f6c56860e/src/core), [package.json](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/package.json).

## Baseline histórico (não reexecutado)

- README declara 9 formatos de cabeça, 30 ossos de dedos, 23 padrões de tecido, decals personalizados e shaders distintos. Estilo HQ ativo; voxel legado.
- Relatório de 30/11/2026: maior custo CPU de movimento capilar 21,53 → 2,26 ms; soma de triângulos de 24 amostras 1.031.256 → 932.728; casters 120 → 56. Não é FPS, tempo total nem equivalência visual garantida.
- Relatório de camadas: sete casos com zero vértices da pele à frente da roupa no teste específico. Não mede todas as interseções entre triângulos nem todos os frames.
- Relatório motion registra 103 testes verdes na rodada histórica e limites explícitos. Não reutilizar esse número como contagem atual.
- `ANALISE_ROUPAS_HQ.md` marca confirmação visual em browser pendente naquela máquina; preservar esta distinção.

## Regras não negociáveis

1. Não reescrever tudo. Antes de alterar, executar baseline, identificar chamadas e dependências, registrar decisão e estabelecer regressão.
2. Código TypeScript estrito; sem `any` ou casts para burlar validação; nomes completos e descritivos, sem novas abreviações arbitrárias. Identificadores legados permanecem até migração controlada. Termos padronizados como UV, GLB, IK e SDF podem aparecer na documentação; no código preferir nomes expressivos.
3. Dados separados de comportamento; composição de funções puras e estruturas explícitas. Evitar POO quando desnecessária; preservar classes existentes que gerenciam ciclo de vida de recursos. Não criar heranças múltiplas ou camadas abstratas especulativas.
4. Uma função, uma responsabilidade; extrair por responsabilidade real, não por limite arbitrário de linhas. Comentários explicam invariantes, motivos e matemática, não repetem o código.
5. Um algoritmo canônico por semântica; especialização apenas quando a construção muda. Não duplicar cálculo de medidas anatômicas em roupa, cabelo e acessório.
6. Sem parâmetros de fachada: cada controle deve possuir consumidor, unidade, default, intervalo, dependências, teste de efeito e diagnóstico quando inaplicável.
7. Determinismo por seed, versão e IDs estáveis; sem `Math.random`, ordem de criação de Object3D ou relógio como fonte de variação autoral.
8. Geração headless possível, sem depender de React/WebGL. Three.js matemático e BufferGeometry podem permanecer durante a transição. Adaptadores são a fronteira para renderização e exportação.
9. Não mascarar clipping por shader, iluminação, câmera ou ocultação indiscriminada. Cobertura opaca legítima é permitida com prova em poses e preservação da referência anatômica.
10. Compatibilidade com receitas, presets, undo/redo, locks, decals, exportação, estilos atuais e harness. Registrar alterações visuais intencionais.
11. Não copiar assets ou código incompatível com licenças; referências externas são estudo. Registrar licença, versão e motivo de dependências.
12. Criar/atualizar `AGENTS.md`, `ROADMAP.md` e `CHANGELOG.md` conforme convenção existente; conferir se já existem na revisão atual antes de criar duplicatas. Atualizar documentação e decisão arquitetural a cada entrega relevante. Não marcar fase concluída com testes pendentes.

## Protocolo para code agents

O orquestrador define uma fase e um recorte pequeno de responsabilidade. O explorador mapeia código/testes e registra evidência. O implementador recebe apenas capítulos pertinentes, contratos e fixtures. O revisor avalia diff, integridade, regressão visual e custo. O testador executa comandos reproduzíveis e devolve resultados, incluindo falhas. Evitar branches simultâneas que alterem o mesmo contrato. Cada PR deve indicar: fase, requisitos, arquivos, migração, testes efetivamente executados, imagens próprias, métricas, limitações, rollback e próximos passos. Se a GPU estiver indisponível, status `validação visual pendente`; nunca aprovar qualidade artística por proxy numérico.

---

# 01 — Arquitetura, receitas, parâmetros e registros

## Separação de eixos

Não confundir plano corporal (humanoide inicialmente), composição regional (muito magro, corpulento, musculoso etc.), perfil geométrico (Rounded, HQ, Anime...), identidade de design (figurino), representação gráfica (PBR/Toon/Hand Painted), orçamento/LOD, rig e materiais. Presets combinam eixos; não são geradores. Chibi e heroico são primariamente proporções/gramáticas combináveis, embora a interface possa oferecer perfis compostos. Não alterar identidade anatômica ao trocar shader. Manter voxel legado compatível e inativo na UI.

## Pipeline e produtos intermediários

```mermaid
flowchart TD
 R[Recipe and migration] --> P[Resolved parameters]
 P --> A[Anatomical surfaces and landmarks]
 A --> B[Body topology and rig]
 A --> G[Garment panels and fitting]
 G --> L[Layer resolution]
 A --> H[Hair guides]
 L --> X[Attachment and fitting]
 H --> X
 B --> S[Skinning]
 X --> S
 P --> M[Material and texture graph]
 S --> V[Rest validation]
 V --> D[Pose evaluator and dynamic solver]
 D --> Q[Pose validation and bake]
 M --> E[Preview and export]
 Q --> E
```

A ordem é um grafo, não uma obrigação de reconstruir tudo. A geometria anatômica de referência nunca depende da roupa escolhida; a malha visual pode aplicar cobertura depois. Camadas de vestuário são resolvidas de dentro para fora; cabelo e chapéu dependem de envelopes mútuos e podem exigir iteração limitada. O solver produz relatório quando não converge. Renderização não é fonte de verdade para deformação.

## Contratos propostos (assinaturas ilustrativas, a adaptar)

```ts
type ComponentIdentifier = string;
type ParameterValue = number | boolean | string | readonly string[];
type VectorThree = readonly [number, number, number];
type QuaternionFour = readonly [number, number, number, number];
type BuildStage = 'anatomy' | 'topology' | 'rig' | 'fit' | 'material' | 'texture' | 'pose' | 'export';
interface NumericParameterDefinition {
  readonly identifier: string;
  readonly label: string;
  readonly unit: 'normalized' | 'meters' | 'ratio' | 'degrees' | 'count';
  readonly minimum: number;
  readonly maximum: number;
  readonly defaultValue: number;
  readonly step: number;
  readonly affectedStages: readonly BuildStage[];
}
interface ComponentRecipe {
  readonly identifier: ComponentIdentifier;
  readonly familyIdentifier: string;
  readonly familyVersion: number;
  readonly parameters: Readonly<Record<string, ParameterValue>>;
  readonly attachmentIdentifier?: string;
  readonly layerIdentifier?: string;
  readonly side?: 'left' | 'right' | 'center';
}
interface CharacterRecipe {
  readonly schemaVersion: number;
  readonly generatorVersion: string;
  readonly seed: string;
  readonly bodyPlanIdentifier: string;
  readonly modelingProfileIdentifier: string;
  readonly designStyleIdentifier: string;
  readonly renderingProfileIdentifier: string;
  readonly sharedParameters: Readonly<Record<string, ParameterValue>>;
  readonly components: readonly ComponentRecipe[];
  readonly parameterLocks: readonly string[];
}
interface Diagnostic {
  readonly identifier: string;
  readonly severity: 'warning' | 'error';
  readonly componentIdentifiers: readonly ComponentIdentifier[];
  readonly message: string;
  readonly timeSeconds?: number;
  readonly penetrationMeters?: number;
}
```

Não introduzir um segundo CharacterConfig desconectado. Criar adaptador bidirecional para funcionalidades legadas cobertas, promover por etapas e manter a fonte canônica única. Campos estruturados, assets binários e materiais exigem schemas próprios; `ParameterValue` acima é apenas o subconjunto de controles simples. Não representar tudo como `Record<string, unknown>` na execução. Definições de famílias podem usar tipos discriminados e validação explícita; os geradores consomem parâmetros resolvidos tipados.

## Herança e resolução

Ordem: default universal → perfil geométrico → família → preset/design → configuração global do personagem → configuração regional → instância. Locks não modificam essa precedência: impedem alterações por randomização e ações de edição em grupo. Trocar estilo não apaga personalização; comando de reset explícito restaura defaults. Valores não aplicáveis são preservados na receita ou migrados com diagnóstico, nunca descartados silenciosamente. Identificadores de esquerda/direita são anatômicos, não coordenadas de tela. Simetria é vínculo explícito que pode ser quebrado. Não introduzir IDs dependentes da ordem dos meshes.

Exemplo: `garment.jacket-01.sleeve.left.lengthMeters` herda comprimento comum da família, mas um override de manga esquerda prevalece. Alterar material não modifica topologia. Alterar a geometria pode exigir revalidar o tecido e recalcular a UV, sem perder decal.

## Registro por família

Cada entrada contém: ID estável, versão, categoria, schema compartilhado, parâmetros exclusivos, defaults, função de compatibilidade, dependências, gerador, slots de material, semântica de contato, regras de movimento, orçamento, migração e casos de teste. UI, randomizador, importador e exportador consultam o mesmo registro. Registro não deve importar React, viewport, nem disparar efeitos ao ser consultado.

Exemplo de dependências: `hair.fit` depende do produto `head.surface`, `hat.innerEnvelope`, `back.occupiedVolume`, `garment.outerShoulderSurface`, não de uma concatenação manual de campos. O grafo fornece a revisão de cada produto. Topologia de corpo e rig são versionadas juntas; parâmetros de superfície invalidam apenas consumidores relevantes.

## Migração e compatibilidade

- Capturar presets JSON atuais, valores default e enums reais de `src/core/catalog.ts`, `src/types/character.ts`, `src/core/schema.ts` em fixtures de revisão. Não inventar IDs para opções antigas.
- Mapear `artStyle=highpoly` ao perfil HQ legado com parâmetros equivalentes; `voxel` permanece caminho legado, mesmo quando a UI não oferece a opção.
- Mapear slots top/bottom/footwear/accessories/hair para instâncias identificadas. Converter configurações de `tucked`/fit com a semântica existente; não interpretar por nome sem verificar código.
- Validar profundamente tipos, finitude, ranges, enum, referências, unicidade de ID, ausência de ciclos e limites de tamanho antes de alocar malhas. Documentar erros e não aceitar NaN/Infinity.
- Importações futuras desconhecidas são recusadas de forma não destrutiva; salvar receita original quando possível. Migração idempotente, explícita por versão, teste de round-trip e preservação de locks/decals.
- Persistência de imagens: preservar limites existentes (4 decals/peça, 160.000 bytes por fonte, borda máxima 512 px, PNG/JPEG/WebP); validar conteúdo decodificado, limite total de pixels/memória, revogar URLs temporárias. Novas políticas só com migração. Não transferir imagens do usuário para rede.

## Interface e API para agentes

Manter o inspector em acordeões, viewport independente, seleção por ID, thumbnails produzidos pelo próprio gerador, undo/redo transacional, reset por seção, locks e controle de simetria. Controles derivados de schema mostram unidade, faixa, efeito e motivo de indisponibilidade. Debounce de geração pesada sem atrasar preview material; cancelar resultados de revisão antiga. Expor API headless tipada (proposta): `recipe.validate`, `recipe.migrate`, `catalog.describe`, `character.build`, `component.patch`, `surface.sample`, `pose.evaluate`, `collision.inspect`, `quality.report`, `export.package`. Reutilizar `window.__POLYFORGE_TEST__` como adaptador de teste, sem expor operações desnecessárias em produção.

## Aceite

Receita antiga reproduz configuração e comportamento compatível; edição de cor não reconstrói anatomia; alteração de mochila invalida fitting de cabelo; troca de shader não muda silhueta; cada controle tem teste de efetividade e randomização com locks. Dependências cíclicas ou ausentes falham antes da montagem. Ver R0, R18 e R22.

---

# 02 — Direção artística, gramática geométrica e topologia

## Objetivo visual

Formas simples e expressivas, cores vivas quando apropriadas, leitura imediata, detalhes concentrados em regiões importantes e ausência de overdesign. Não confundir aparência de brinquedo inflável com estilização. A silhueta, proporções, estrutura óssea, planos do rosto, massas capilares e a construção do figurino devem ser convincentes sem textura, outline ou iluminação teatral. Fortnite, Overwatch, The Sims 4 e Genshin Impact são referências de linguagem visual, diversidade, construção de roupas e mechas, não modelos a copiar. O RetroCraft permanece responsável pela prioridade retrô clássica; os shaders retrô atuais do CharsCraft podem permanecer como representação opcional.

## Contratos dos perfis geométricos

| ID proposto | Gramática de forma | Anatomia e rosto | Roupa e cabelo | Critério visual distintivo |
|---|---|---|---|---|
| rounded-low-poly | Massas compactas, seções econômicas, transições suaves e arestas seletivas | Olhos claros, planos amplos; mãos e pés legíveis | Costuras principais, mechas grandes, silhueta simplificada | Reconhecível em 128 px de altura, sem aparência de blocos desconexos |
| high-quality-stylized | Volumes esculpidos, patches direcionais e detalhe localizado | Anatomia plausível e expressiva, pálpebras e boca modeladas | Painéis, dobras e ferragens selecionadas, cabelo híbrido | Close de rosto e corpo inteiro convincentes em clay |
| stylized-realistic | Proporções naturais, planos ósseos e materiais mais sutis | Nariz, pálpebras, mandíbula e articulações naturais | Caimento material, cards discretos e costuras | Sem olhos/boca caricaturais obrigatórios; material e volume coerentes |
| heroic-stylized | Exagero controlado de caixa torácica, mãos, ombros ou pernas | Proporções configuráveis, planos fortes | Armadura, tecidos e acessórios de grande leitura | Exagero não reduz amplitude de movimento nem funde membros |
| cartoon | Grandes massas, ritmo de curvas, contrastes de proporção | Formas faciais amplas, expressões acentuadas | Componentes simplificados e coloridos | Olhos, boca e gesto legíveis mesmo com material neutro |
| anime-3d | Planos delicados, silhueta capilar direcional | Órbitas e contornos de pálpebra específicos, nariz e boca controlados | Mechas sólidas orientadas, dobras de destaque | Não é HQ com olhos aumentados; face em perfil continua coerente |
| chibi | Cabeça dominante, torso e membros compactos | Olhos e mandíbula adaptados ao arquétipo | Formas simplificadas e acessórios escalados | Cabeça não afunda em ombros; mãos, roupas e rig ainda funcionam |

`heroic-stylized` e `chibi` podem ser composições de perfil + preset proporcional; evitar duplicar geradores. Começar pelos quatro primeiros caminhos efetivamente necessários (rounded, HQ, cartoon/anime conforme avaliação R9); preservar os demais como metas. `highpoly` é ID legado, não evidência de malha de cinema. `voxel` é compatibilidade, não alvo de expansão.

### Parâmetros comuns e especializados

Comuns: `shapeExaggeration`, `surfaceRoundness`, `edgeSharpness`, `silhouetteDetail`, `jointDetail`, `faceDetail`, `hairDetail`, `garmentDetail`, `triangleBudget`, `textureResolution` (separado da geometria). Todos normalizados 0–1 exceto orçamento/resolução inteiros; defaults definidos por perfil e testes. Especializações: anime (proporções de órbita, abertura palpebral, plano nasal, direção das mechas); cartoon (exagero independente da cabeça e extremidades); HQ (densidade de patches, refinamento local); rounded (redução de loops em regiões planas); realista (proeminência de planos ósseos, controle de suavidade e assimetria). Não expor controles sem efeito geométrico verificável.

## Algoritmos de modelagem

| Técnica | Dados de entrada | Resultado e limites | Teste obrigatório |
|---|---|---|---|
| Loft direcional | Perfis elípticos/superelípticos com centro, raio, orientação, offset, ângulo e landmarks | Superfície contínua; inadequado sozinho para cavidades ou ramificações | Anéis ordenados, normais válidas, sem inversão |
| Sweep | Curva-guia, frame transportado, perfil variável, taper | Mechas, tubos, cintos, cordões, bordas; evitar twist abrupto | Tangente contínua, área de seção positiva, ponta sem degeneração |
| Bridge de loops | Loops orientados, correspondência semântica e contagem | União membro/torso ou painel; se contagens diferem, reamostrar/triangular deterministicamente | Não cruzar conexões, sem T-junctions não intencionais |
| Patch paramétrico | Contornos compartilhados, pontos de controle, tangentes | Rosto, axila, virilha; ajustar continuidade no encontro | Bordas coincidentes e normais dentro do limite previsto |
| Subdivisão seletiva | Cage de baixa resolução, creases e orçamento | Catmull–Clark em regiões compatíveis; não aplicar uniformemente | Preservar landmarks, UV, rig e silhueta; cada nível quadruplica faces quad |
| Morph regional | Campo de deslocamento e envelope suave | Anatomia e pose sem alterar topologia; limitar inversão | Orientação local e distância a vizinhos |
| Simplificação | Malha, pesos, UV seams, landmarks e erro alvo | LOD mantendo bordas e articulações; não colapsar olhos/dedos indiscriminadamente | Erro de silhueta, pesos normalizados, UV válida |
| CSG/SDF | Volumes fechados e política de união | Casos orgânicos ou mecânicos especializados, não default de corpo | Watertight quando prometido; custo e qualidade justificados |

Implementação de loft: amostrar longitudinalmente por curvatura e proximidade de articulação, distribuir ângulos pelos landmarks em vez de segmentos uniformes. Para sweep, construir frame por transporte paralelo; em tangente quase nula, reutilizar frame anterior ou rejeitar guia degenerada. Interpolar largura e rotação por Hermite limitado; preservar taper sem colapso de faces. Para bridging, alinhas costuras e landmarks antes de escolher diagonais; armazenar correspondência para UV/pesos. Para patches, gerar bordas uma única vez e compartilhá-las por ID; se necessário duplicar vértices de UV sem introduzir fendas geométricas.

## Topologia de autoria versus execução

Preservar a conclusão de `docs/PESQUISA_QUADS_VS_TRIANGULOS.md`: quads não melhoram FPS por si mesmos. Uma cage quad-dominante ou grade de patches ajuda a dirigir fluxo de arestas, subdivisão e expressão. A malha de runtime é triangulada. Não converter todo o projeto para quads só por estética. Subdivisão e decimação devem preservar atributos, costuras UV, pesos, morphs e bordas semânticas. Triangulação estável por regra determinística; avaliar diagonais pela qualidade e deformação. Separar contagem de triângulos reais, overlays e triângulos de colisão.

## Regras de qualidade de malha

- Finite positions/normals/UV/weights; índices em faixa, faces com área positiva relativa à escala, sem faces duplicadas não intencionais. Normal unitária dentro de tolerância numérica.
- Componentes fechados devem ser manifold após soldagem topológica tolerante; roupas abertas e cards têm bordas permitidas declaradas. Costuras UV podem duplicar vértices; não confundir com buracos.
- Normais suaves em transições orgânicas, hard edges em placas e molduras; tangentes consistentes para normal maps. Não suavizar a abertura de nariz ou cantos de armadura por acidente.
- Verificar volume, proporções e áreas que colapsam após flexão; registrar regiões autorizadas de contato e sobreposição.
- Orçamento por importância: rosto, mãos, silhueta e juntas recebem prioridade; superfícies escondidas, planas e internas recebem menos geometria. Não usar resolução alta como substituto de forma.

## Protocolo visual

Para cada perfil, gerar o mesmo conjunto de receitas de referência em material clay sem outline, depois materiais finais. Capturar frente, lado, costas, três quartos, wireframe e closes do rosto/mãos. Câmera ortográfica para avaliação de proporções, perspectiva para leitura in-game; escala e iluminação fixas entre antes/depois. Exibir a mesma pose e LOD. Julgar: forma primária, formas secundárias, acabamento, identidade do perfil, articulações e ausência de aparência tubular. Usar exemplos externos apenas para análise. Se testes passam mas roupa continua parecendo cilindro, reprovar G10.

---

# 03 — Anatomia, superfícies de referência e composição corporal

## Fonte única de verdade

Preservar `anatomy/bodyMetrics.ts`, `faceSurface.ts`, `landmarks.ts`, `skinWeights.ts` e `geometry/bodySurface.ts` como caminhos de migração. Hoje `bodyFit` usa perfil derivado de geometria e aproximações, e `skinSurface` permite triângulos completos/visíveis. Formalizar dois produtos: superfície anatômica completa para fitting/colisão/rig (imutável por receita anatômica) e malha renderizável com cobertura dependente do vestuário. A roupa não pode alterar as medidas anatômicas, e o cabelo não deve depender de geometria ocultada.

```ts
type SpatialVector = readonly [number, number, number];
interface SurfaceSample {
  readonly position: SpatialVector;
  readonly outwardNormal: SpatialVector;
  readonly tangent: SpatialVector;
  readonly bitangent: SpatialVector;
  readonly regionIdentifier: string;
  readonly surfaceIdentifier: string;
}
interface SurfaceCoordinate {
  readonly patchIdentifier: string;
  readonly coordinates: readonly [number, number];
}
interface AnatomicalSurface {
  readonly identifier: string;
  readonly topologyRevision: string;
  readonly regions: readonly string[];
  readonly positions: Float32Array;
  readonly triangles: Uint32Array;
}
interface SurfaceAnchor {
  readonly surfaceIdentifier: string;
  readonly coordinate: SurfaceCoordinate;
  readonly offsetMeters: number;
  readonly jointIdentifier?: string;
}
```

Funções propostas: `sampleAnatomicalSurface`, `projectPointOntoAnatomy`, `resolveAnatomicalLandmark`, `sampleSkinWeights`, `computeDeformedSurface`, `measureCrossSection`, `buildCollisionProxy`, `resolveSurfaceAnchor`. Não confundir amostra de superfície analítica com superfície triangulada: medir erro entre ambas e usar malha real para validação precisa. Para ancoragem em triângulo, armazenar ID semântico e coordenadas baricêntricas de topologia versionada; após mudança topológica, reprojetar a partir de coordenadas regionais. Espaço canônico: Y para cima, +Z frontal de acordo com superfície facial atual; verificar lateralidade existente e mapear anatomia esquerda/direita com teste, não inferir pelo sinal de X. Unidade: metro após normalização declarada. Todos os produtos informam espaço de coordenadas e transformação.

## Composição regional

Substituir acoplamentos como `waistW <= chestW * 0.94` por intervalos de validade locais. Não apenas remover o clamp: alterar junções, colisores, pescoço, posicionamento dos membros, rig e fitting que dependem dele. Parametrizar base estrutural + musculatura + adiposidade + perfil regional + postura. Aplicar deformações localizadas com campos suaves; controlar jacobiano/localmente orientação e volume para prevenir inversões. Não usar porcentagens artísticas como percentual de gordura clínica. `bodyFat`, `musculature`, `weight`, `build` são parâmetros legados a migrar com equivalência aproximada registrada.

| Grupo | Parâmetros propostos | Faixa inicial sugerida | Acoplamento autorizado |
|---|---|---|---|
| Esqueleto | `heightScale`, `ribcageWidthScale`, `pelvisWidthScale`, `limbLengthScale` | altura 0,5–2; largura 0,5–2; membros 0,45–1,8 | Articulações e comprimento dos ossos |
| Musculatura | `muscleVolume`, `muscleDefinition`, `regionalMuscle` | 0–1; ganho regional 0–2 | Volume de músculos, não comprimento dos ossos |
| Adiposidade | `adiposeVolume`, `regionalAdipose`, `softness` | 0–1; ganho regional 0–2 | Volume e transição de pele; não restringir cintura ao tórax |
| Abdômen | `abdomenWidthScale`, `abdomenProjectionScale`, `lowerAbdomenVolume`, `abdomenVerticalPosition` | largura 0,45–2,4; projeção 0,2–2,8; posição 0–1 | Perfil frontal e lateral do torso |
| Peito e costas | `chestDepthScale`, `pectoralVolume`, `bustVolume`, `bustPosition`, `backVolume` | escala 0,5–2,2; volumes 0–1 | Patches de tórax e costelas, não obrigar cintura |
| Quadril | `hipWidthScale`, `hipDepthScale`, `glutealVolume`, `pelvisTilt` | escala 0,5–2; volume 0–1; inclinação -15–15° | Encaixe de coxas e posição de pelve |
| Braços | `upperArmVolume`, `forearmVolume`, `wristScale`, `armLengthScale` | volume 0,35–2,2; comprimento 0,5–1,6 | Folga axilar, comprimento e rig |
| Pernas | `thighVolume`, `calfVolume`, `ankleScale`, `legLengthScale` | volume 0,35–2,4; comprimento 0,5–1,6 | Posição de quadril, joelho e contato do pé |
| Pescoço | `neckLengthScale`, `neckWidthScale`, `neckTilt` | 0,4–1,8; inclinação -20–20° | Junções cabeça e trapézio |
| Mãos e pés | `palmWidthScale`, `fingerLengthScale`, `fingerThicknessScale`, `footWidthScale`, `footLengthScale` | 0,5–1,8 | Articulação e encaixe de calçado |
| Postura | `spineCurvature`, `shoulderSlope`, `pelvisTilt`, `stanceWidthScale` | ângulos limitados por rig; escala 0,6–2 | Transformações de rest pose |
| Assimetria | overrides por região/lado | mesmos limites da região | Ligação de simetria explícita |

São hipóteses de parametrização, não faixas já suportadas. Calibrar com varreduras progressivas de extremos e ajustar apenas quando houver evidência de invalidade. Unidades reais e fatores relativos devem ser distinguidos. Quando uma combinação é geometricamente inviável, apresentar diagnóstico e correção sugerida; não sobrescrever a receita autoral silenciosamente.

## Contrato anatômico por região

| Região | Construção | Landmarks/conexões | Critérios de aceite |
|---|---|---|---|
| Crânio e pescoço | Patches de crânio, mandíbula, pescoço e trapézio | base craniana, mandíbula, nuca, clavículas | Sem degrau ou pescoço que penetra na cabeça |
| Tórax | Anéis direcionais e campos de peitoral/busto/dorsal | esterno, acromion, costelas, axila | Tórax independente da cintura; perfil natural ou estilizado conforme preset |
| Abdômen | Patches anteriores e laterais, projeção localizada | cintura, umbigo, crista ilíaca | Abdômen pode superar tórax; sem inversão ou achatamento automático |
| Pelve | Loops de quadril, glúteos e virilha | articulação femoral, sacro, cristas | Sem fralda, buraco ou junção cortada em flexão |
| Ombro | Patch axilar e deltoide contínuos | clavícula, ombro, axila | Elevação de braço 0–120° dentro do rig de teste sem colapso evidente |
| Braço | Sweep com seções bíceps/tríceps/antebraço | cotovelo e punho | Flexão e pronação sem pinçamento grave |
| Mão | Palma semântica, polegar independente, dedos com loops | juntas, unhas, tenar/hipotenar | Quiralidade, preensão e luva seguem cada dedo |
| Coxa/joelho | Seções anterior/posterior, patela e loops de flexão | quadril, joelho | Flexão sem ruptura/colapso, pernas não se cruzam no walk |
| Canela/pé | Panturrilha, tíbia, tornozelo, calcanhar, arco | tornozelo, planta, dedos | Contato de solo e calçado coerentes |

## Procedimento de implementação

1. Capturar malha completa de cada fixture antes da roupa. Separar perfil analítico, malha de colisão simplificada e malha renderizável; medir diferença máxima/amostral.
2. Formalizar unidades, referencial e ID de regiões; criar samplers com testes de normal e orientação.
3. Introduzir composição corporal regional em um caminho piloto mantendo receita antiga. Construir patches antes de recalcular ossos. Ajustar pivôs conforme landmarks, não pela largura de uma cápsula arbitrária.
4. Reutilizar `createBodySurface` e bridges existentes enquanto forem válidos; corrigir anéis e transições em partes pequenas. Para roupas, usar a superfície final em vez de recalcular a fórmula.
5. Transferir pesos por região, correspondência ou barycentric nearest point com filtro semântico (não transferir pesos da outra perna quando coxas se aproximam). Limitar 4 influências como alvo compatível; renormalizar e documentar perdas.
6. Varredura de biotipos: extremos isolados, combinações de dois parâmetros, combinação gordura+musculatura alta, assimetrias, diferentes alturas e apresentações. Visualizar corpo base vestido com traje técnico neutro, depois roupa justa e larga. Ver capítulos 05 e 10.

## Regras para morfologias futuras

O foco P0 é humanoide. Não obrigar um sistema arbitrário de criaturas agora. Registrar `BodyPlan` e capabilities para futuras cabeças bestiais, membros adicionais, caudas, asas e próteses. O plano corporal determina conexões e rig; arquétipo determina proporções; identidade cultural não determina anatomia. Compatibilidade de roupa deve declarar região e quantidade de membros. Expansão R24 somente após validar humanoides extremos, sem copiar automaticamente topologia retrô do RetroCraft.

---

# 04 — Rosto, topologia facial, expressões e rigging

## Diagnóstico e migração

`geometry/head.ts` usa esfera deformada (mínimo 44×32 segmentos, aproximadamente 2.728 triângulos), enquanto `anatomy/faceSurface.ts` oferece uma função de superfície compartilhada e anchors. Preservar a consistência dos landmarks e do cabelo. Introduzir um gerador facial piloto com patches, comparando o mesmo preset com o legado. Não migrar rosto, cabelo e acessórios simultaneamente sem fixtures de ancoragem.

## Patches e topologia facial

Definir loops fechados para órbitas e lábios, fluxos para nariz e maçãs, regiões de mandíbula e crânio. Os loops compartilham bordas com patches vizinhos. O crânio posterior pode usar tesselação mais econômica. Refinar perto de pálpebras, lábios, nariz e expressão; controlar resolução por orçamento e não pela esfera inteira. Manter IDs semânticos e correspondência topológica durante expressão. Na boca aberta, gerar cavidade, lábios internos, dentes e língua conforme nível; não apenas deslocar uma textura. Em perfil minimalista ou 2D, usar decal/atlas com ancoragem consistente e declarações claras de capacidades (não oferecer morph labial 3D inexistente).

| Região | Compartilhados | Especializados | Teste |
|---|---|---|---|
| Crânio | largura, altura, profundidade, volume facial | perfil oval/quadrado/diamante, testa e têmporas | Vistas front/lateral/três quartos, sem pinçamento |
| Órbitas | espaçamento, altura, escala, orientação | profundidade, formato, dobra palpebral | Olhos não atravessam pálpebras |
| Olhos | íris, pupila, cor, brilho | esfera, plano, estilizado, olhos heterocromáticos | Olhar e blink, sem interseção com armação |
| Sobrancelha | posição, largura, espessura, cor | arco, inclinação, densidade | Acompanha expressão sem flutuar |
| Nariz | altura, largura, projeção, base | ponte, ponta, asa, narina, perfil | Transição integrada; sem esfera isolada |
| Bochechas | volume, projeção, maçã | depressão, assimetria, linhas de idade | Silhueta clara em clay |
| Boca | largura, altura, volume labial | arco, cantos, abertura, cavidade | Fechamento, sorriso e fala sem fendas |
| Mandíbula | largura, ângulo e projeção | queixo, linha mandibular | Mandíbula se move sem descolar do pescoço |
| Orelha | escala, rotação e posição | hélice, concha, lóbulo, ponta | Brinco acompanha ponto real do lóbulo |

## Personalização independente

Cada olho, sobrancelha, orelha e marcas faciais podem ter overrides por lado. Vincular simetria por padrão, oferecer ruptura de vínculo. Preservar tamanho, posição, material e estilo quando trocar preset de expressão. Separar íris/pupila/textura do globo ocular. Pálpebra deve seguir a curvatura real do globo; ao fechar, loops superior e inferior se encontram sem atravessar íris. Cílios seguem a borda e recebem a mesma deformação. Maquiagem, sardas, cicatrizes e tatuagens são camadas localizadas em UV ou superfície; marcas profundas podem usar morph local com limites. Barba e bigode usam os mesmos princípios de cabelo curto (guides, cards, clumps), com exclusão da boca e ancoragem mandibular.

## Expressões

```ts
interface FacialMotionChannel {
  readonly identifier: string;
  readonly minimum: number;
  readonly maximum: number;
  readonly affectedRegions: readonly string[];
  readonly incompatibleChannels: readonly string[];
}
interface FacialPose {
  readonly weights: Readonly<Record<string, number>>;
}
```

Unidades de movimento: levantar/abaixar sobrancelha interna e externa; aproximar sobrancelhas; piscar e semicerrar separadamente; olhar X/Y por olho; levantar bochecha; retrair/dilatar nariz estilizado; abrir mandíbula; elevar/deprimir canto labial; comprimir, protrair e espalhar lábios. Expressões são combinações: neutra, alegria, tristeza, raiva, medo, surpresa, concentração, desprezo, cansaço, piscadela. Visemas iniciais: fechado/M-B-P, aberto/A, arredondado/O-U, espalhado/E-I, labiodental/F-V; não alegar sincronização fonética completa. Cada canal possui envelope local e limite, e combinação avalia saturação e interseção. Morph targets guardam deltas em topologia fixa; gerar quando mudar anatomia, não a cada frame. Em GLB, exportar canais compatíveis e pesos animáveis.

## Rigging e deformação corporal

Preservar o esqueleto humanoide e 30 ossos de dedos. Definir joints semânticos, bind pose, hierarquia, eixos locais, amplitude e capabilities. Sem ID baseado em índice transitório; exportador mapeia joints por nome estável. Normalizar pesos, garantir referências válidas, no máximo quatro por vértice no perfil de compatibilidade. LBS como baseline interoperável; investigar dual quaternion apenas se ganho em volume justificar e houver estratégia de conversão/bake (glTF padrão não carrega solver DQS).

Procedimento: gerar rig a partir de landmarks; distribuir pesos por região e distância geodésica/paramétrica; aplicar blending na articulação; testar cotovelo/joelho/ombro; usar correção por pose para perda de volume ou pinçamento. Pose space deformation pode interpolar deltas associados a poses de referência; não precisa de escultura manual externa, os deltas podem ser derivados de regras geométricas. Fixar orientação de deltas (pré ou pós-skinning) e testar exportação.

## Locomoção e IK

1. Gerar alvos de pés em coordenadas do personagem; definir fases apoio/balanço e root motion explícito. Para idle, reduzir movimento sem deslizamento.
2. Two-bone IK para pernas/braços: resolver comprimento, direção da dobra e limites; evitar singularidade; quando alvo inalcançável, retornar residual, não esticar silenciosamente. FABRIK em cadeias mais longas quando necessário.
3. Adaptar passada, abertura dos braços e stance à anatomia. Não impor estereótipos de movimento por tipo corporal; a adaptação é geométrica e configurável.
4. Aplicar limites articulares e resolver auto-colisões com prioridades (preservar pés plantados e alvos importantes). Conflitos não resolvidos devem ser diagnosticados.
5. Calcular deformação corporal e de roupas; executar o solver dinâmico do capítulo 05; validar toda a pose. A amostragem do exportador deve usar a mesma avaliação e cobrir tempos intermediários.

Animações candidatas: idle neutro/atento/cansado, walk, run, sprint, walk lateral, giro, agachar/levantar, sentar/levantar, salto/queda/aterrissagem, aceno, apontar, carregar, empurrar, puxar, preensão, ataques estilizados, bloquear, esquivar, receber impacto, respiração, expressões e visemas. Não implementar 100 clips antes de resolver qualidade das cinco animações existentes. Definir capacidades e fixtures por clip. Para poses customizadas, preservar rig e proteção contra clipping sem impedir edição intencional diagnosticada.

---

# 05 — Colisão integrada, fitting, ancoragem e validação temporal

## Princípio fundamental

Colisão não é um efeito gráfico: é uma restrição entre componentes com semântica, espaços de coordenadas e liberdade de deformação. A geometria validada e exportada deve representar a mesma solução que a viewport, dentro de tolerância declarada. Não prometer ausência de clipping universal com testes de vértices ou proxies. Detectar, corrigir, medir o residual e reportar conflitos impossíveis de resolver sem modificar intenção autoral.

## Subsistemas a preservar e integrar

| Origem | Papel no novo sistema |
|---|---|
| `anatomy/poseCollision.ts` | Resolução preliminar de auto-colisão e limites articulares |
| `garments/bodyFit.ts` | Fitting inicial com perfil radial e cápsulas; implementar backend de consulta compartilhado |
| `garments/clothCollision.ts` | Referência para correção pós-skinning de saias; substituir dependência exclusiva do shader |
| `garments/layers.ts` | Presets de ordem e tuck/untuck; migrar para grafo de superfícies |
| `garments/coverage.ts` | Máscara de regiões cobertas; prova de cobertura independente de fitting |
| `hair/clearance.ts` | Restrições de couro cabeludo, rosto e acessórios na pose inicial |
| `accessories/placement.ts` | Anchors anatômicos e orientação; migrar para sockets semânticos |
| `secondaryMotion.ts` | Movimento amortecido; extrair avaliação determinística de guias/ossos |

## Contratos espaciais

```ts
type ContactPolicy = 'forbidden' | 'touch' | 'embedded-anchor' | 'covered' | 'ignored';
type DeformationPolicy = 'rigid' | 'semi-rigid' | 'fitted-skin' | 'flexible' | 'surface-decal';
interface CollisionParticipant {
  readonly identifier: string;
  readonly geometryRevision: string;
  readonly layerIdentifier: string;
  readonly deformationPolicy: DeformationPolicy;
  readonly occupiedRegions: readonly string[];
  readonly contactRules: readonly ContactRule[];
  readonly minimumClearanceMeters: number;
  readonly maximumCorrectionMeters: number;
}
interface ContactRule {
  readonly otherRegionIdentifier: string;
  readonly policy: ContactPolicy;
  readonly maximumIntentionalPenetrationMeters: number;
}
interface ContactDiagnostic {
  readonly firstIdentifier: string;
  readonly secondIdentifier: string;
  readonly regionIdentifier: string;
  readonly timeSeconds: number;
  readonly penetrationEstimateMeters: number;
  readonly confidence: 'proxy' | 'surface';
  readonly resolved: boolean;
}
```

Todos os volumes e consultas declaram espaço (`rest`, `componentLocal`, `characterLocal`, `world`, `posedCharacter`). Converter ambos os participantes ao mesmo referencial antes do teste. Normal e distância são transformadas corretamente com escala não uniforme; proibir escalas degeneradas. Cache por revisão geométrica e pose. Uma árvore BVH estática não é válida para vértices deformados sem atualização. Não confundir ponto mais próximo (distância sem sinal) com interior/exterior; para malhas abertas usar semântica de lado da superfície, testes de interseção ou proxy fechado, não inventar SDF assinado.

## Matriz de contato

| Par | Política | Correção | Caso de aceite |
|---|---|---|---|
| Corpo × roupa justa | Contato autorizado, penetração indevida proibida | Fitting e skinning compartilhado | camiseta no ombro/cotovelo em flexão |
| Corpo × roupa solta | Folga positiva, fixação localizada | guias/ossos, solver de tecido | saia longa em corrida e salto |
| Roupa interna × externa | Separação conforme espessura e encaixe | ajustar camada externa ao volume interno | hoodie sob jaqueta, punhos e gola |
| Camisa × cós | tuck/untuck semântico | priorizar a peça correta na faixa de cintura | ambas as ordens sem z-fighting |
| Armadura × roupa | apoio e folga | deslocamento rígido limitado, articulações | ombreira durante aceno |
| Cabelo × couro cabeludo | raízes embutidas permitidas | preservar raiz, projetar guias externas | cortes curtos e todos formatos de cabeça |
| Cabelo × rosto | exclusão configurável | ajustar franja/guia; permitir cobertura autoral de olho | bob crespo, close em blink |
| Cabelo × chapéu | região coberta e volume interno | comprimir mechas, redistribuir ou ocultar só interior | fedora, boné, gorro e capacete |
| Cabelo × costas/ombros | folga dinâmica | guias, cápsulas e consulta de superfície | rabo de cavalo com mochila na corrida |
| Óculos × rosto | apoios no nariz/têmporas; lentes livres | ajustar ponte e hastes, não deformar lente arbitrariamente | nariz largo/estreito, olho fechado |
| Brinco × orelha | fixação localizada | anchor do lóbulo, pêndulo restrito | orelha inclinada e head turn |
| Colar × roupa | sobre camada externa | sweep seguindo superfície + folga | cachecol com gola alta |
| Cinto × cós | contato de suporte | sweep em contorno efetivo e fecho ancorado | cintura corpulenta, camisa tuck/untuck |
| Luva × mão | fitting com dedos individuais | transferência semântica de pesos | preensão completa e dedos estendidos |
| Calçado × pé | cobertura opaca, encaixe e articulação | forma do calçado derivada do pé | caminhada, pé largo/estreito |
| Capa × pernas/mochila | folga e compatibilidade | solver flexível e regras de ordenação | capa longa e corrida |
| Braço × torso | auto-colisão proibida fora de contatos naturais | ajustar pose sob limites IK | braços de corpo muito corpulento |
| Elemento rígido × outro rígido | sem interseção indevida | reposicionar/rotacionar dentro de limites; rejeitar | óculos e visor incompatíveis |

## Algoritmo estático

1. Construir superfície completa, rig em repouso, landmarks e envelopes; preservar malha de referência sem máscara. Gerar peças por ordem de dependência. Cada peça declara região, espessura, material físico, pontos fixos, distância alvo e envelope permitido.
2. Broad phase: AABBs de componentes e proxies de regiões, filtro pela matriz de contato. Para componentes orientados, OBB/SAT opcional. Evitar pares de regiões incompatíveis ou não vizinhas.
3. Narrow phase: usar cápsulas/elipsoides e perfis radiais para deslocamento inicial; nos casos candidatos, consultar malha triangulada por BVH, distância e interseção triângulo/triângulo. Verificar faces entre vértices; amostragem por centro/arestas é filtro, não prova. Testes de auto-interseção excluem faces adjacentes que compartilham bordas.
4. Calcular correção orientada pela normal da superfície e pelo lado semântico. Para peça flexível, projetar pontos fora do envelope; preservar anchors e bordas; regularizar deslocamento (relaxamento de Laplace ponderado ou restrições de comprimento), evitando encolhimento e inversão. Para rígida, minimizar penetração ajustando transformação e escala dentro de limites; nunca deformar capacete/lente por vértice sem autorização.
5. Resolver camadas de dentro para fora, usando superfície efetiva anterior, incluindo bolsos, punhos, armadura e ferragens. Revalidar restrições vizinhas após cada ajuste. Se ciclo de compatibilidade (chapéu/cabelo), resolver em conjunto, com prioridades explícitas.
6. Iterar até residual abaixo da tolerância ou máximo de iterações/tempo. Guardar melhor solução válida, detectar oscilação, não entrar em loop infinito. Retornar conflitos, profundidade estimada, componente, região e correção tentada. Em modo estrito, bloquear exportação da solução inválida; no editor, preservar último resultado válido ou mostrar conflito explicitamente.

Tolerâncias iniciais de engenharia para escala métrica adulta: erro de contato 0,5–2 mm para encaixe rígido e penetração indevida residual até 1 mm em validação de amostra (calibrar por escala e LOD); metas de folga de roupa justa 2–8 mm, sobrecamadas 5–20 mm, folgas autorais de roupa solta maiores. Não tratar números como garantia de ausência de triângulos cruzados; métricas de interseção precisam ser verificadas separadamente. Limites escalares normalizados pela altura ou tamanho local; reportar em metros e razão da altura. Iterações iniciais 4–8 estáticas, 2–4 em preview; revisar por benchmark. Se tolerância não for alcançável, não aumentar automaticamente até esconder defeito.

## Dinâmica e solver

```text
for each simulation step at fixed delta:
  evaluate requested body pose
  solve joint constraints and priority targets
  compute body and rigid attachment transforms
  update posed collision proxies and needed surfaces
  predict secondary guide / cloth positions
  solve stretch, bend, pin and contact constraints (bounded iterations)
  transfer corrected guide/panel motion to visual mesh
  update dependent surfaces and check residual conflicts
  produce diagnostics and exportable pose representation
```

Usar fixed timestep (por exemplo 1/60 s) com substeps limitados; desacoplar render FPS. Ao saltar timeline, reinicializar estado ou simular desde checkpoint determinístico. Para loop, aquecer e verificar continuidade. Colisão rápida em deslocamentos grandes pode precisar de swept capsules, substeps adaptativos ou CCD local; simples amostragem a 15 fps não comprova segurança entre frames. Atualizar bounds e shadow/depth/outline com a mesma deformação. Se solver pós-skinning calcula correções em espaço posed, converter adequadamente para representação exportável; morph deltas glTF são pré-skinning. Não aplicar deslocamento duas vezes.

### XPBD como caminho avançado

Simulação em malha proxy de painéis ou guias, não necessariamente em todos os vértices visuais. Restrições de distância, flexão, fixação, colisão e eventualmente auto-colisão. Para restrição C(x)=0, compliance alpha e passo dt, alphaTilde=alpha/dt². Atualizar multiplicador por deltaLambda=(-C-alphaTilde*lambda)/(sum_i inverseMass_i*|grad_i C|²+alphaTilde); aplicar deltaX proporcional a inverseMass*grad*deltaLambda. Implementar tratamento de denominador nulo e clamp de contato unilateral; anchors com massa inversa zero. Estado inicial, iterações e ordem determinística. Não implementar uma simulação física completa antes de obter bake por ossos/morphs e baseline de custo. Para roupa rígida, solver de transformação; para cabelo, cadeias de guias e colisores locais; para tecido, proxy com restrições e transferência por pesos/baricêntricas.

## Ancoragem e política de suporte

Socket primário contém ID de superfície, patch/landmark, posição, normal, tangente, orientação local, joint e offset; secundários definem apoios. Acessório rígido usa transformação do socket principal e minimização de erro dos apoios; peça flexível usa curva de contato e pesos. Escala e distância máximas derivam de contrato. Erro de apoio deve ser medido em toda pose. Detectar flutuação como distância entre pontos de contato previstos e superfícies reais (não só sobreposição AABB); detectar afundamento como interseção proibida ou offset inferior. Corrigir acessórios sobre roupa usando superfície externa, não pele. Preservar acessórios independentes e evitar recursão entre builders.

## Cobertura e exportação

Cobertura pode remover triângulos apenas quando região opaca está integralmente escondida em todas as poses suportadas. Bordas de decote, barras, fendas, peças transparentes e aberturas permanecem verificáveis; validar também corpo de referência sem máscara para não esconder interseções. Não usar cobertura como único solver. Exportar ossos auxiliares e curvas ou morph targets/bake suportados, e verificar reimportação conforme capítulo 09. Shader customizado pode acelerar preview, mas a solução canônica deve existir fora dele.

---

# 06 — Vestuário por painéis, componentes, camadas e catálogo

## Meta de modelagem

Uma camisa não é um torso inflado; uma jaqueta deve ter abertura, lapela, volume externo, mangas, punhos, costura, bolsos e materiais coerentes. A roupa deve manter identidade em clay e wireframe. `builders/top.ts` e `bottom.ts` são pontos de migração; preservar fixtures atuais e extrair um piloto por vez. Reutilizar lofts quando forem adequados, mas usar padrões/contornos semânticos para aberturas e painéis. A pesquisa GarmentCode (ETH Zurich, 2023) fundamenta composição hierárquica de moldes paramétricos; implementar princípios próprios em TS, sem importar uma ferramenta Python/DCC como requisito.

## Contratos de construção

```ts
interface PatternBoundary {
  readonly identifier: string;
  readonly role: 'neckline' | 'armhole' | 'hem' | 'waist' | 'closure' | 'seam' | 'cuff';
  readonly controlPoints: readonly (readonly [number, number])[];
  readonly matchingBoundaryIdentifier?: string;
}
interface GarmentPanel {
  readonly identifier: string;
  readonly boundary: readonly PatternBoundary[];
  readonly materialSlotIdentifier: string;
  readonly fitRegionIdentifier: string;
  readonly grainDirection: readonly [number, number];
}
interface GarmentConstruction {
  readonly panels: readonly GarmentPanel[];
  readonly layerIdentifier: string;
  readonly thicknessMeters: number;
  readonly fitEaseMeters: number;
  readonly deformationPolicy: 'fitted-skin' | 'semi-rigid' | 'flexible';
}
```

Modelo híbrido: moldes 2D dimensionados pelas medidas anatômicas, mapeados em patches 3D iniciais; costuras pareadas por ID e arco normalizado; triangulação do interior com bordas restritas; ajuste de caimento e bordas; transferência de pesos e fitting. Não simular costura industrial completa. Alternativamente, construir painéis diretamente em 3D usando contorno compartilhado, se mantiver semântica de costuras. Para aberturas frontais, gerar limites explícitos e não remover triângulos pelo centroide. Golas derivam do decote real; mangas derivam da cava; bolsos e emblemas projetam-se na superfície final. Pareamento permite gather/pregas (comprimentos diferentes) com distribuição declarada, sem cruzar costuras. Espessura somente quando bordas visíveis exigem; o perfil baixo pode representar costura em textura.

## Parâmetros compartilhados

| Grupo | Parâmetro e unidade | Faixa inicial de projeto |
|---|---|---|
| Dimensão | comprimento relativo, largura, fit ease, espessura | comprimento 0,2–1,8 da região; folga 0–0,25 m; espessura 0,001–0,02 m |
| Painéis | número, curvatura, deslocamento, assimetria | contagem 1–12 quando aplicável; intensidade 0–1 |
| Aberturas | tipo, extensão, profundidade, posição, estado | 0–1 normalizado; tipo por família |
| Dobras | amplitude, frequência, raio, direção | 0–1, contagem por nível de detalhe |
| Material | cor, rugosidade, trama, rigidez, desgaste | 0–1; escala do padrão 0,5–4× preservada |
| Acabamento | costura, viés, pesponto, bainha, ferragens | tipos declarativos, escala relativa 0,5–2 |
| Camada | ordem, slot de cobertura, tuck, compatibilidade | grafo por região e overrides |
| Movimento | elasticidade/compliance, massa proxy, damping, anchors | valores calibrados por tecido e passo fixo |

Faixas propostas para teste, não limites universais; peças oversize ou fantasia podem ter intervalos próprios. Não converter rigidez física em slider sem mapear unidades de simulação.

## Biblioteca de componentes

| Componente | Algoritmo | Parâmetros exclusivos | Aceite |
|---|---|---|---|
| Gola | sweep sobre neckline + perfil | altura, abertura, roll, aba | segue decote e movimento do pescoço |
| Manga | loft direcional a partir da cava, costura ombro/punho | comprimento, flare, gather, tipo raglan | sem degrau, cotovelo flexiona |
| Punho | sweep sobre loop distal | altura, fecho, elasticidade | sem hover no pulso |
| Lapela | patch dobrado da borda de abertura | largura, notch, curvatura | integrada à frente do casaco |
| Capuz | painéis curvos, borda facial | volume, profundidade, estado levantado | respeita cabeça/cabelo |
| Bolso | patch projetado sobre roupa + abertura | formato, profundidade, flap | sem caixa flutuante; deformação acompanha pano |
| Botão | revolução/perfil e ancoragem | diâmetro, espessura, espaçamento | apoia na superfície e não cruza abertura |
| Zíper | sweep de trilho + dentes instanciados ou textura | comprimento, abertura, puxador | acompanha borda sem serrilhado |
| Fivela | perfil rígido extrudado + socket | forma, largura de cinta, trava | contato com cinto, sem afundar |
| Bainha/viés | sweep do loop de borda | espessura, dobra, acabamento | mantém continuidade e não z-fighta |
| Costura | curva pareada; textura ou fita | largura, repetição, ponto | atravessa painéis de forma alinhada |
| Pregas | perfis alternados orientados pelo eixo | quantidade, amplitude, abertura | volume visível em silhueta, não autointersecta |
| Reforço | patch aderente ou placa articulada | espessura, cobertura, borda | acompanha articulação ou joint rígido |
| Alça | sweep de fita entre anchors | comprimento, largura, ajuste | não flutua; respeita ombro e camada |
| Ornamento | instância/sweep/decal semântico | espaçamento, simetria, escala | segue superfície; custo controlado |
| Placa de armadura | extrusão de contorno + bevel seletivo | espessura, overlap, articulação | preserva forma e movimento permitido |
| Sola | loft do perfil plantar | altura, tread, rocker | contato no solo e ajuste do pé |
| Cadarço | curva entre ilhós | sequência, espessura, tensão | endpoints ancorados, sem penetrar língua |

## Dobras por causa física, não ruído aleatório

- Compressão em cotovelo/joelho: ondas transversais ao eixo de flexão, amplitude dependente do ângulo, blend suave perto das articulações.
- Tensão radial: raios saindo de pontos de apoio (ombro, costura, botão), redução de amplitude com distância; evitar dobra em placa rígida.
- Gravidade: linhas verticais em saia/capa, dependência de largura e rigidez, correção em movimento.
- Pregas: perfis periódicos com cristas e vales orientados pelo molde, não seno aplicado indiscriminadamente.
- Acúmulo em barra/punho: envelope de compressão local e dobras pequenas. Detalhes menores no normal/texture; manter grandes alterações de silhueta em geometria.

## Grafo de camadas

Substituir slots fixos por instâncias com `layerIdentifier`, região, espessura, cobertura e prioridades locais. Pele é base; roupa interna → base → externa → armadura → equipamento é ordem default, não regra universal. Tuck define ordem camisa/cós na região de cintura, não sobre todo o corpo. Vestido ocupa torso e pernas; pode aceitar casaco e cinto conforme contrato. Resolver DAG por região, detectar ciclos, calcular superfície externa efetiva com detalhes. Não confundir ordem de desenho com ordem física. Verificar transparência, z-fighting e penetração durante pose. Manter máscara de cobertura separada conforme capítulo 05.

## Catálogo e migração

As 14 opções superiores, 8 inferiores e 7 de calçado (incluindo descalço) do catálogo auditado são baseline, não lista completa desejada. As fichas em `contratos/vestuario.md` detalham famílias e variantes; implementar as existentes primeiro e ampliar com componentes. A meta de ~120 famílias iniciais e 300+ expandidas é horizonte de planejamento; variantes procedurais não precisam de builders próprios. Cada entrada deve declarar base geométrica, peças, parâmetros exclusivos, material, fitting, movimento, referências e regressão. UI não deve depender de condições duplicadas em cada componente.

## Piloto de implementação

1. Camiseta atual → painel frente/costas + mangas e gola; comparar antes/depois em três biotipos e flexão de braço.
2. Jaqueta atual → camada externa com abertura e lapelas/punhos, bolso ancorado e zíper; testar sobre camiseta e hoodie.
3. Calça/jeans → painéis de perna, costura, cós e bolsos; testar tuck/untuck, corpo esguio e corpulento.
4. Saia/vestido → cintura fixa, painéis inferiores e guias auxiliares; resolver corrida, salto e exportação. Não aprovar vestido se desaparecer clipping só no shader.
5. Sobretudo e armadura → flexível longo e rígido articulado, testando interação com acessórios e botas.

Reusar `textures/fabric.ts`, `decalLayer`, `garmentTexture`, limites de uploads e padrões existentes. UV em escala física ou convenção consistente por painel; orientar trama pelas tangentes; alinhar estampas nas costuras onde faz sentido. Não usar UV 0–1 individual para cada peça se resultar em padrões gigantes/distorcidos. Ver capítulo 08.

---

# 07 — Cabelo, guias, acessórios e ancoragem

## Cabelo: preservar e especializar

O código já possui `hair/textureProfile.ts`, `scalp.ts`, `hairLocks.ts`, `hairCardGeometry.ts`, `styles/*`, `normalTransfer.ts`, `palette.ts` e `clearance.ts`. Não reiniciar o sistema. Os estudos internos `ANALISE_CABELO_HQ.md` e `PLANO_REFINAMENTO_MAXIMO.md` descrevem problemas históricos, alguns já tratados: validar na revisão atual antes de repetir implementação. A meta é separar corte, textura da fibra, representação geométrica, penteado, coloração e movimento.

| Modo de representação | Aplicação | Geometria e material | Limite |
|---|---|---|---|
| Sculpted Hair | Cartoon, rounded, mechas largas | sweep de perfil sólido, taper, direção e volumes hierárquicos | não parecer conjunto de tubos uniformes |
| Hair Cards | Cabelo fino, semi-realista | fitas curvas com alpha, densidade e fluxo de fios | controlar overdraw, ordenação e sombras |
| Hybrid Hair | HQ e game-ready | massa base + clumps externos + poucos cards de acabamento | reduzir camadas internas e preservar cobertura |
| Anime Locks | Anime 3D | mechas planas/arqueadas, pontas direcionadas, planos de luz | sem pontas aleatórias, respeitar crânio |
| Scalp Hair | Buzz, raspado, degradê | base aderente e textura/volume curto | sem flutuação, linha capilar precisa |
| Curly Clumps | Cacheado/crespo, afro | guias espirais, agregados, seções por textura | evitar cachos gigantes emaranhados e orçamento excessivo |

## Contrato de guia e distribuição

```ts
interface HairGuide {
  readonly identifier: string;
  readonly scalpAnchorIdentifier: string;
  readonly controlPoints: readonly (readonly [number, number, number])[];
  readonly widthProfile: readonly number[];
  readonly twistRadians: readonly number[];
  readonly regionIdentifier: string;
  readonly pinnedRoot: boolean;
}
```

Zonas: linha capilar, coroa/whorl, topo, laterais, nuca, franja, região traseira, amarrações, acabamento. Distribuir raízes sobre coordenadas do couro cabeludo com densidade e distância mínima, seed derivada do ID de zona. Definir campo de direção por partição, redemoinho e penteado. Mechas se agrupam em clumps primários e secundários; largura raiz/meio/ponta com Hermite limitado, taper sem colapso, frame transportado, perfil por textura. Fios soltos derivados do fluxo e não de esfera aleatória. Para tranças, três ou mais trajetórias faseadas em torno da guia, tensão e taper. Para coque, caminhos envolvendo núcleo com contato entre volumes; para afro, agregados em envelope com densidade e encolhimento próprios. Para cachos, hélice com raio e frequência variáveis, amostragem suficiente para evitar kinks, reduzir geometria por agrupamento.

| Parâmetro | Semântica | Faixa proposta |
|---|---|---|
| `lengthScale`, `volumeScale` | comprimento de fibra e volume de silhueta independentes | 0,3–2,2 e 0,4–2 |
| `hairlineOffset`, `partPosition` | deslocamento da linha e divisão lateral | -1–1 normalizado |
| `guideDensity`, `clumpDensity` | número relativo de guias/agrupamentos | 0,25–2; limitado por orçamento |
| `waveAmplitude`, `waveFrequency` | ondulação primária e secundária | 0–1 e faixa por família |
| `curlRadius`, `curlTurns`, `shrinkage` | geometria do cacho, não simples ruído | raio relativo >0, voltas 0–12, shrinkage 0–0,65 |
| `twist`, `frizz`, `tipSpread` | torção, irregularidade, abertura das pontas | 0–1 |
| `rootWidth`, `middleWidth`, `tipWidth` | perfil ao longo da guia | razões positivas; taper limitado |
| `braidCount`, `braidTension`, `bunRadius` | específicos de tranças/coques | contagem 1–12, tensão 0–1, escala 0,3–2 |
| `rootColor`, `primaryColor`, `secondaryColor`, `tertiaryColor` | coloração existente | preservar IDs e overrides por zona |
| `secondaryStiffness`, `damping`, `rootPinLength` | movimento secundário | 0–1 com mapeamento explícito a solver |

Parâmetros liso/ondulado/cacheado/crespo devem gerar diferença perceptível em silhueta e textura. Preset de corte pode sugerir textura, mas não sobrescrever escolha do usuário silenciosamente. Usar os quatro perfis reais em fixtures. Para preservar compatibilidade, oferecer caminho legado de `HairParams` e migrar sem perda de coloração por zonas, highlights, gradiente, streaks e locks.

## Fitting dinâmico

Raiz segue o couro cabeludo e joint da cabeça. Guias longas recebem controle por cadeia, amortecimento e gravidade; corrigir colisão com ombros, roupa externa, mochila, capa, chapéu e rosto. Para chapéu, separar região interna de cobertura e borda; esconder apenas mechas cobertas de forma comprovada, preservar franja/laterais. Não usar projeção global que transforme cabelo em massa achatada. Resolver por guias/clumps, depois transferir ao render. Proteger forma e comprimento. Na dinâmica, usar IDs estáveis em vez de `object.id`; solver deve ser independente da ordem de criação. Testar rebuild ao trocar `top.fit`, mochila e chapéu, inclusive em pose ativa.

## Performance capilar

O baseline histórico registra até 100.270 triângulos de cabelo. Meta inicial proposta por perfil: rounded 0,5–2 mil; game-ready 2–6 mil; HQ 4–12 mil; detail 8–20 mil, com exceções justificadas. Estes valores não são aceitos sem comparação visual de cobertura e silhueta; não reduzir indiscriminadamente cachos. LOD0 usa massa/clumps exteriores; LOD1 reduz guias internas e segmentos de baixa curvatura; LOD2 usa massa texturizada e cards de silhueta. Consolidar material por atlas/paleta sem misturar modos alpha incompatíveis; limitar casters de sombra; medir overdraw e GPU, não só CPU. Normais animadas precisam permanecer coerentes com deformação; atualizar quando erro visual justificar, não obrigar recomputação global a cada frame. Preservar depth, picking e outline em deformação.

## Acessórios: arquitetura por família e instância

Builders por região existentes são uma boa divisão. Criar registro comum que declara `anchorSet`, `occupiedVolume`, `clearanceVolume`, `materialSlots`, `rigPolicy`, compatibilidade, dimensões e modos de ajuste. Não permitir apenas um item por categoria se múltiplos anchors são válidos. Usar IDs por instância (brinco esquerdo e direito, duas pulseiras, óculos e faixa etc.). Resolver conflitos localmente antes da geração final. Parâmetros comuns: escala (0,5–2), offsets locais em metros limitados, rotação em graus, cor, material, desgaste, visibilidade e simetria; especiais por tipo nas fichas.

| Família | Apoios | Construção e movimento |
|---|---|---|
| Óculos | ponte nasal e têmporas | armação por sweep, lentes rígidas, dobradiças opcionais |
| Chapéu/capacete | crânio e faixa de apoio | casca com envelope interno, copa e aba independentes |
| Brincos | lóbulo/orelha real | stud rígido, argola, pêndulo com limite de movimento |
| Colares e cachecóis | pescoço e roupa externa | curva/sweep; correntes rígidas articuladas ou tecido flexível |
| Mochilas e bolsas | costas, ombros, quadril | corpo próprio, alças ajustadas em curvas, joint principal e apoios |
| Cintos | contorno do cós ou casaco | cinta, fecho, passantes, bolsos ancorados na cinta |
| Luvas e braceletes | palma, dedos, pulso | malha de luva com skinning, bracelete rígido ou articulado |
| Máscaras | nariz, mandíbula, orelhas | superfície de contato, tiras, espaço respiratório visual |
| Asas e caudas | sockets dorsais/pélvicos | cadeias auxiliares se animadas; não tratar asa como mochila rígida |

## Aceite

Cada família existente e nova deve ser testada em três biotipos, duas formas de cabeça quando aplicável, idle/run/pose extrema, visualização sem outline e GLB reimportado. Mostrar distância de apoio, penetração residual, correção aplicada e ID do conflito. Se ajuste máximo for insuficiente, rejeitar combinação ou permitir override explícito marcado como inválido. Referências e catálogo em `contratos/cabelo.md` e `contratos/acessorios.md`.

---

# 08 — Materiais, texturas, design e personalização

## Separação de materiais e representação

Cada componente declara slots semânticos: pele, íris, esclera, lábios, cabelo base, mecha, tecido principal, forro, costura, ferragem, vidro, metal, couro, borracha, emissivo. O material é uma receita independente; shader é uma forma de representar essa receita. Troca de shader não altera geometria, fitting, rig ou IDs. O perfil de modelagem define como os detalhes são distribuídos em malha e textura. Preserve Standard, Hand Painted, Toon, Clay, MatCap e variantes retrô existentes; o modo clay é obrigatório para diagnóstico.

```ts
interface MaterialRecipe {
  readonly identifier: string;
  readonly familyIdentifier: string;
  readonly baseColor: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly opacity: number;
  readonly textureLayers: readonly TextureLayer[];
}
interface TextureLayer {
  readonly identifier: string;
  readonly kind: 'base' | 'grain' | 'pattern' | 'semantic-detail' | 'decal' | 'wear';
  readonly blendMode: string;
  readonly opacity: number;
  readonly scale: readonly [number, number];
  readonly rotationDegrees: number;
  readonly offset: readonly [number, number];
  readonly seed: string;
}
```

Parâmetros comuns: matiz, saturação, luminosidade, contraste, cor primária/secundária, opacidade, escala, rotação, repetição, rugosidade, metalicidade, intensidade de grão, desgaste, normal/bump, emissivo. Ranges normalizados 0–1 para intensidades; metalicidade não torna tecido metálico por default. Cores em espaço declarado; mapas de cor tratados como sRGB e dados físicos como lineares. Cada mapa tem semântica de exportação. Evitar luz direcional baked obrigatória; sombras de cavidade e detalhes pintados opcionais.

## Famílias de superfícies

| Família | Técnicas e propriedades exclusivas | Aplicação |
|---|---|---|
| Pele | gradientes regionais, poros estilizados, blush, marcas, rugas suaves; normal em HQ | corpo, rosto |
| Pelagem | máscaras de cor, direção de fibras, densidade e comprimento | personagens bestiais futuros |
| Cabelo | textura de fibras, alpha de densidade, gradiente raiz/ponta, anisotropia opcional | guias, clumps, cards |
| Algodão | trama fina, pequenas fibras, rugosidade alta | camisetas e malhas |
| Linho | trama mais grossa e irregular, variação de fios | túnicas e roupas naturais |
| Denim | sarja diagonal, desbotamento por região, pesponto | jeans e jaquetas |
| Lã/tricô | padrão de pontos, relevo e densidade | suéter, gorro |
| Couro | grão irregular, desgaste em bordas, costura | botas, jaquetas, cintos |
| Veludo | resposta ao ângulo e direção da fibra, cor profunda | casacos e figurinos |
| Seda | brilho mais direcional, dobra suave e leve | vestidos e lenços |
| Tecido técnico | ripstop, painéis, trama, detalhes refletivos | uniformes e techwear |
| Metal | aço/cobre/latão, escovado, oxidado e polido | ferragens e armadura |
| Plástico | rígido, opaco, translúcido, material injetado | acessórios modernos |
| Borracha | rugosidade, sulcos e desgaste | sola, equipamento |
| Vidro | cor, transmissão quando suportada ou aproximação alpha | lentes e visores |
| Madeira/osso | veio/porosidade e desgaste | adornos fantásticos |
| Cristal/runa | facetas, cor, emissão e padrão semântico | fantasy/magipunk |

Expansão para 40 famílias iniciais e 100+ variações após os pilotos. Separar receitas materiais de modos físicos do solver: uma textura denim não determina por si só massa, rigidez ou espessura do tecido. Presets podem sugerir parâmetros de deformação coerentes.

## Pipeline de texturização

1. Alocar UV/atlas semântico por componente; manter seams e IDs. Para partes de roupa, usar escala física do padrão e orientação da trama por painel. Separar resolução de material e geometria.
2. Gerar base tonal e gradientes; depois padrões ladrilháveis, estrutura de fibra, costura e detalhes localizados, decals, desgaste. Gerar mapas color/normal/roughness/metalness/emissive quando perfil suporta; evitar calcular mapas inúteis.
3. Preservar os 23 padrões atuais e combinar com novas famílias sem gerar código duplicado: listras, xadrez, poá, denim, tricô, couro, camuflado, emblema, handpainted, espinha de peixe, pé de galinha, vichy, chevron, argyle, floral, estrelas, mármore, tie-dye, circuito, risca de giz e terrazzo. `solid` permanece base. Expandir por transformações e composição (geométrico, botânico, listrado, tartan, bordado, tribal fictício, desgaste, mosaico) sem copiar símbolos culturais/proprietários sem contexto.
4. Decals: manter modo normal/multiply/screen/overlay/soft-light/add, posição/escala/rotação, espelhamento e grade. Validar upload e cotas (cap. 01). Alterar decal invalida só textura/material e cache correspondente.
5. Atlas: reservar padding em texels em função de mipmaps, dilatar bordas, preservar UV em seams, deduplicar receitas idênticas. Para olhos, pele e tatuagens por instância, alocar regiões separadas somente quando aparência difere. Não obrigar atlas único para materiais transparentes ou shaders diferentes.
6. Exportar mapas PBR suportados; para efeitos não suportados, bake quando possível ou manifesto explícito. Alpha cutout versus blend não são equivalentes; preservar configuração e testar cabelo em fundo claro/escuro.

## Identidades de design

A identidade de figurino não restringe gênero, corpo ou cor de pele. Define composição de peças, materiais, geometria de ornamentação, ferragens, paletas opcionais e regras de compatibilidade. Pode ser híbrida mediante seleção explícita. Não reduzir a recoloração. Ver `contratos/estilos-de-design.md` para 50 fichas propostas (25 iniciais + 25 de expansão), e `contratos/vestuario.md` e `contratos/acessorios.md` para os componentes. Não duplicar geradores quando apenas acabamento muda.

---

# 09 — Performance, pipeline incremental, exportação e CraftSuite

## Metas iniciais de orçamento

Valores abaixo são alvos a validar, não capacidades observadas nem limites universais. Contar todos os triângulos visuais do personagem vestido, excluindo overlays mas reportando-os separadamente. Para cada receita registrar também vértices (duplicação de UV), meshes, draw calls, materiais, texturas, memória, shadow casters, alpha overdraw, CPU de build e animação, GPU/frame e p95 de interação.

| Perfil de orçamento | Personagem vestido | Cabelo (suborçamento) | Uso |
|---|---:|---:|---|
| Rounded | 2–8 mil tris | 0,5–2 mil | muitos personagens e câmeras distantes |
| Game-ready | 8–20 mil | 2–6 mil | gameplay estilizado |
| HQ | 20–45 mil | 4–12 mil | personagem principal e close |
| Detail | 45–80 mil | 8–20 mil | preview e close detalhado |

Orçamento dinâmico: distribuir por saliência (silhueta, rosto, mãos, articulações) e complexidade de roupa; componentes internos e ocultos economizam. Se orçamento impossível sem degradação, oferecer redução de LOD ou diagnóstico; não deformar arbitrariamente. LOD é independente do estilo. Para LOD1 alvo inicial 40–60% do LOD0; LOD2 10–25%; validar silhueta, cobertura, pesos e materiais. Não decimar cada peça sem proteger anchors/loops/seams.

## Invalidação incremental

| Entrada | Produtos afetados | Não reconstruir |
|---|---|---|
| cor de pele | material/atlas de pele | geometria e rig |
| eyeColor | material ou atlas facial | cabeça inteira |
| composição abdominal | superfície do corpo, pesos/rig se pivô mudar, roupas, colisores dependentes | texturas independentes |
| comprimento de manga | painel, skinning, cobertura e contatos locais | cabeça e cabelo não afetado |
| chapéu | envelope, fitting capilar e anchors | torso |
| mochila ou top.fit | superfície de suporte e clearance capilar | anatomia de referência |
| textura de cabelo | perfil de fibra, geometria se onda muda, textura | esqueleto corporal |
| shader/outline | adaptador e overlays | topologia autoral |
| pose | evaluator, solver, bounds animados | geração em repouso |
| estampa/decal | textura da peça | geometria e rig |

Usar produtos intermediários imutáveis ou com propriedade explícita. Chave de cache: versão do algoritmo, seed derivada, hash canônico de entradas relevantes e perfil de orçamento. Evitar stringify de configuração inteira. Grafo de dependências com revisões: mudanças cancelam produtos obsoletos, não instalam resposta antiga na viewport. Workers para geração pesada e consultas offline; transferir ArrayBuffers somente com propriedade definida (não detach de buffers usados por render). Fallback síncrono/headless. Limitar cache por bytes e LRU; dispose de material, geometria, textura e BVH com ownership/refcount. Não compartilhar material mutável sem isolamento. Teste de 100 edições alternadas, medir memória e contagem de recursos após settle; investigar vazamentos e rebuilds falsos.

## Benchmark reproduzível

R0 registra dispositivo, sistema, runtime, commit, versão do navegador, resolução, pixel ratio, GPU e flags. Executar aquecimento e no mínimo 30 amostras por cenário; mediana, p95 e máximo; distinguir tempo de montagem, fitting, render e motion. Node headless mede CPU e contagens, não FPS. Usar `bun run measure:hair`, `bun run measure:cloth`, ampliar harness de browser e capturar casos estáticos/idle/run. Metas iniciais: p95 de atualização material até 50 ms; preview de edição pesada debounced até 200 ms em hardware de referência a definir; objetivo 30 fps no dispositivo modesto escolhido, 60 fps em referência superior quando viável. São propostas para negociar após R0, não promessas. Regressão >10% em p95 ou memória exige justificativa. Medir draw calls e GPU antes de otimizar apenas triângulos.

## Exportação game-ready

Manter `src/engine/exporters.ts`, GLB/OBJ, configuração JSON, PNG e atlas facial; ampliar sem quebrar formatos existentes. OBJ é estático, não preserva rig/animação. glTF 2.0 padrão representa animação por transformação de nós e pesos de morph targets; não exporta funções GLSL personalizadas nem solver de tecido arbitrário. Corrigir durante preview e perder no export não satisfaz G8.

| Produto | Estratégia |
|---|---|
| Malha e rig | triângulos indexados, joints estáveis, inverse bind matrices, escala declarada |
| Clips corporais | amostrar evaluator canônico com restrições; root motion separado ou in-place |
| Saias/capas/cabelo | ossos auxiliares e curvas; ou morph targets pré-skinning, com erro de aproximação medido |
| Expressões | morph deltas e pesos animáveis; 2D alternativo com limitações declaradas |
| Materiais | PBR e texturas; manifesto para efeitos não transportáveis |
| Sockets/colisores | extras/metadados versionados e referenciais locais |
| LOD | arquivos separados ou convenção de extensão documentada; não presumir LOD padrão em glTF |

### Bake e round-trip

1. Congelar receita, rig, perfil, versão e solver. Preparar clone sem overlays, manter hierarquia e materiais compatíveis.
2. Avaliar clip em timestep fixo, com warm-up/estado inicial documentado. Capturar poses canônicas, guias corrigidas e deltas. Converter para joint tracks ou morph weights representáveis; se usar deltas pós-skinning, transformar para espaço pré-skinning com método validado, ou resolver diretamente via ossos. Não gravar posições de vértices arbitrárias como se glTF tivesse canal padrão para elas.
3. Ajustar densidade de keyframes conforme curvatura/erro; 15 fps do caminho legado é baseline, não suficiente por si só. Testar tempos intermediários e continuidade de loop. Compressão/decimação de tracks deve preservar erro dentro da tolerância.
4. Exportar GLB, executar validador Khronos e reimportar em ambiente isolado (Three.js e pelo menos uma engine-alvo quando disponível). Comparar posições de landmarks, ancoragens, RMS e máximo de erro de vértices comparáveis, cobertura, material/alpha e colisões nos mesmos tempos. Alvo proposto: RMS <= 1 mm e erro máximo <= 3 mm em regiões críticas em escala adulta, calibrado por perfil e transformação; se topologia muda, usar distância entre superfícies e landmarks em vez de índice.
5. Relatar recursos não representáveis, bake aplicado, versões, falhas e tamanho. Em exportação estrita, bloquear erros críticos. Exportação estática pode usar pose corrigida, mas marcar ausência de animação. Não prometer simulação dinâmica genérica em engines sem adaptador.

Pacote proposto: `character.glb`, `character-lod1.glb`, `character-lod2.glb`, `character.recipe.json`, `skeleton.json`, `sockets.json`, `colliders.json`, `materials.json`, `shader-manifest.json`, `animation-manifest.json`, `validation.json`, mapas/atlas quando solicitados. GLB pode embutir texturas e clips; evitar duplicação desnecessária. Metadados têm IDs, unidade, eixo, versão e origem. Não gerar arquivos vazios fingindo capacidades.

## Integração CraftSuite

RetroCraft e CharsCraft compartilham potencial de schemas, determinismo, superfícies, sockets, colisão, skinning, IK e exportação, mas possuem gramáticas visuais diferentes. Não criar biblioteca compartilhada antes de duas implementações comprovarem contrato comum. PropCraft é responsável por objetos independentes e equipamentos reutilizáveis; CharsCraft define pontos de preensão e encaixe. PolyCraft oferece ambientes e sockets de interação; FloraGen vegetação. Contrato de troca: unidade metro, eixo e orientação explícitos, ID/versão do asset, socket local com quaternion, bounding/occupied volume, material slots, LOD, receita e manifesto. Não importar geradores inteiros por dependência circular. Um personagem deve poder segurar objeto exportado pelo PropCraft sem recalcular geometria do objeto. Validar grip, transform e escala em fixture. Integração é R25, não requisito para corrigir bugs atuais.

---

# 10 — Roadmap, diagnóstico, testes e critérios de aceite

## Baseline R0 obrigatório

Clonar revisão atual e registrar diferença da árvore auditada. Executar `bun install --frozen-lockfile` (se compatível com lockfile), `bun run typecheck`, `bun run test`, `bun run build`, `bun run measure:cloth`, `bun run measure:hair`. Verificar testes não descobertos (incluindo `overhaul.test.ts`), distinguir exclusões intencionais e corrigir descoberta sem apagar casos. Capturar resultados reais, não repetir números históricos. Executar `bun run dev`, usar `window.__POLYFORGE_TEST__` conforme docs atuais; reproduzir clipping, roupas tubulares, acessório flutuante e extremos corporais. Guardar seed, receita, commit, perfil, clip, tempo, câmera, screenshot e diagnóstico. Registrar se indisponibilidade de WebGL impede aprovação visual. Não marcar R0 completo sem evidência ou blocker explicitamente aceito.

## Gates normativos G1–G10

| Gate | Condição de aceite | Evidência |
|---|---|---|
| G1 Anatomia | landmarks, proporções e silhueta coerentes para receita; extremos reais | vistas e medições regionais |
| G2 Topologia | sem NaN, índices inválidos, faces degeneradas não autorizadas ou fendas de junção | testes de malha e wireframe |
| G3 Encaixe | pontos de contato dentro da tolerância; apoios e pivôs corretos | relatório de distância e poses |
| G4 Colisão estática | nenhuma interseção proibida nos casos aceitos; exceções declaradas | broad+narrow phase e imagens |
| G5 Colisão dinâmica | solver residual dentro da tolerância em toda amostragem e casos rápidos | relatório de frames, interpolação, clips |
| G6 Diversidade | variações extremas e overrides independentes funcionam e não são anulados por clamps | matriz de extremos, teste de efeito |
| G7 Materiais | parâmetros, UVs, transparência e mapas corretos | render neutro/final, testes de textura |
| G8 Exportação | GLB válido e reimportação mantém poses, deformação e encaixes | validador, comparação e relatório |
| G9 Performance | orçamento e metas calibradas em R0 respeitados; sem regressão não justificada | CPU/GPU p95, triângulos e memória |
| G10 Qualidade artística | melhoria visível em material clay e final, silhuetas/roupas/cabelo de qualidade | comparativo padronizado e revisão humana/independente |

Gates aplicáveis por fase. Nenhum número isolado comprova G10. Para penetração medir profundidade estimada e número/área de contatos proibidos; testar triângulos entre vértices. Não aprovar G4/G5 usando apenas `skinAhead`. Tolerâncias propostas no cap. 05 devem ser calibradas e fixadas na fixture antes da medição final; mudanças exigem justificativa. Erro zero em um teste não demonstra zero defeitos em todas as combinações.

## Matriz de personagens-piloto

| ID | Receita / alvo | Falhas que precisa exercitar | Clips / closes |
|---|---|---|---|
| P01 | Homem casual, camiseta, jeans, tênis | anatomia, tuck, punho, pé | idle/walk/run, mãos |
| P02 | Mulher casual, cacheado, jaqueta | busto, cintura, cabelo e mangas | idle/walk/run, face/costas |
| P03 | Mecânico muito corpulento, macacão, mochila | abdômen maior que tórax, alças, coxas, braço | run/squat/grip |
| P04 | Muito magro e alto, casaco | volumes mínimos, folga, pescoço e barra | walk/run, lateral |
| P05 | Vestido longo, cabelo longo, brincos | pernas, tecido, cabelo, ancoragem | walk/run/jump, lateral/traseira |
| P06 | Cavaleiro, placas, capa, luvas | armadura rígida, ombreiras, capa e dedos | run/wave/grip |
| P07 | Anime, franja e heterocromia | topologia facial, blink, mechas e assimetria | expressões/head turn |
| P08 | Chibi com roupa larga | cabeça grande, membros curtos, fitting | walk/jump |
| P09 | Idoso, óculos, barba, casaco | postura, mandíbula, apoio de óculos | idle/walk, face |
| P10 | Musculoso e corpulento, regata | independência de músculos/gordura, axila | wave/squat/grip |
| P11 | Afro/crespo, fedora, mochila | cobertura, clipping capilar e rebuild | run/head turn |
| P12 | Corpo assimétrico, uma luva/ombreira | overrides, pesos e ancoragem independente | wave/grip |

P01–P12 são fixtures propostas a construir pelo código, não assets prontos. Fixar seed e valores após R0, exportar receitas e imagens. Para cada perfil geométrico suportado, aplicar subconjunto compatível. Capturar material clay sem outline e final com iluminação fixa, wireframe, frente/lado/costas/três quartos, zoom de face/mãos/roupa. Capturas com pose sincronizada. Não usar imagem externa como resultado do gerador.

## Testes complementares

- Unitários: schemas, migradores, IDs, funções de superfície e normal, frames, triangulação, costura, interpolação, solver analítico, transferência de pesos, invariantes de material.
- Property tests por seed: geração finita e determinística, alteração de parâmetro não afeta regiões independentes, locks, normalização de pesos, randomização válida, round-trip. Começar com 48 seeds do harness atual e ampliar 100/500 conforme custo e cobertura. Salvar todas as seeds falhas, reduzir caso mínimo.
- Pairwise/combinatorial: cabeça × cabelo × chapéu, corpo × top × bottom × footwear, camada × tuck × material, acessório × pose. Cobertura direcionada de extremos; não testar só randomização uniforme que raramente atinge limites.
- Dinâmica: amostrar clips pelo menos a 30/60 Hz conforme velocidade e substeps; incluir início/fim, extremos e pontos intermediários entre keyframes. Testar reset/scrub/rebuild em pose, FPS variável, loop e determinismo. Registrar intervalo que falha.
- Regressão: comparação numérica de landmarks, pesos, meshes e orçamento; imagens com tolerância para diferenças de GPU. Mudanças visuais intencionais exigem novo baseline e justificativa, não atualizar snapshots automaticamente.
- Exportação: GLB validado e reimportado, clips com e sem rig, OBJ estático, texturas e transparência, ausência de overlays, transformações corretas, IDs e versão.

## Diagnóstico visual e temporal

Adicionar painel selecionável por ID com overlays de superfície completa, malha renderizada, wireframe, normais, UV, skin weights, joint limits, anchors, capsules/OBB, triângulos intersectados e mapa de penetração. Overlay não modifica receita. Timeline lista contatos por tempo, tipo, região, profundidade, confiança proxy/surface, correção tentada e residual. Exportar JSON com seed, revisão, parâmetros, fase e amostra. Permitir selecionar conflito e focar câmera, comparar rest e pose. Expor relatórios via harness headless e browser. Não confundir overlays com geometria game-ready.

## Roadmap R0–R25

| Fase | Depende de | Entrega verificável | Gates |
|---|---|---|---|
| R0 P0 | — | baseline completo, reprodução, descoberta de testes, fixtures P01–P06 iniciais | G1–G10 (medir) |
| R1 P0 | R0 | diagnóstico estático/temporal, IDs de participantes, captura comparável | G2–G5 |
| R2 P0 | R1 | referência anatômica completa e samplers, adaptador de BodyMetrics/faceSurface | G1,G2,G3 |
| R3 P0 | R2 | sockets/anchors, apoios e espaços, óculos/brinco/cinto piloto | G3,G4 |
| R4 P0 | R2,R3 | matriz de contatos, broad/narrow phase e fitting estático com residual | G3,G4 |
| R5 P0 | R4 | evaluator dinâmico e correções exportáveis piloto saia/capa; retirar dependência exclusiva do shader | G5,G8,G9 |
| R6 P0 | R2,R4 | composição regional, migração e extremos (P03,P04,P10) | G1,G4,G6 |
| R7 P0 | R6 | patches torso/ombro/pelve/membros/mãos, pesos e testes de pose | G1,G2,G5,G10 |
| R8 P0 | R2,R7 | cabeça por patches, olhos/lábios/nariz, landmarks e regressão | G1,G2,G3,G10 |
| R9 P0 | R7,R8 | perfis geométricos independentes e migração highpoly/voxel | G1,G6,G9,G10 |
| R10 P0 | R4,R6,R7 | painéis piloto camiseta/calça/jaqueta/vestido | G2,G4,G5,G10 |
| R11 P0 | R10 | componentes gola/manga/punho/bolso/fecho/bainha reutilizáveis | G3,G4,G10 |
| R12 P0 | R10,R11 | camadas arbitrárias, tuck e cobertura por região | G4,G5,G8 |
| R13 P0 | R3,R12 | acessórios com envelopes, anchors e fitting em camadas | G3,G4,G5 |
| R14 P1 | R8,R9,R13 | cabelo híbrido, guias, quatro texturas e LOD | G2,G7,G9,G10 |
| R15 P1 | R5,R14 | colisão dinâmica capilar e bake | G4,G5,G8 |
| R16 P1 | R8,R9 | unidades faciais, morph targets, expressões/visemas | G2,G5,G8,G10 |
| R17 P1 | R5,R7 | IK, foot locking, limites e correções adaptativas | G1,G5,G8 |
| R18 P1 | R2,R9,R12 | registry, schemas, instâncias e locks, UI dinâmica e migração | G6,G7 |
| R19 P1 | R10,R14,R18 | materiais, UV, atlas, decals e texturas | G7,G8,G9 |
| R20 P1 | R11–R19 conforme categoria | catálogo expansivo por contratos com gates por família | G1–G10 |
| R21 P1 | R18–R20 | design cultural e figurinos, 25 estilos iniciais | G6,G7,G10 |
| R22 P1 | R0,R18 | grafo incremental, workers, cache e perf | G9 e regressão |
| R23 P1 | R5,R15–R19 | pacote game-ready, round-trip e diagnóstico exportação | G8,G9 |
| R24 P2 | R20,R23 | morfologias não humanoides selecionadas; capabilities | G1–G10 |
| R25 P2 | R23 | interoperabilidade CraftSuite por contratos testados | G3,G8 |

A sequência é uma ordem de risco, não uma obrigação de trabalhar serialmente em todas as frentes. Testar exportação e performance desde R0. Criar pequenas fatias verticais: um gerador, superfície, fitting, pose e exportação. R5 inicialmente deve entregar saia/capa piloto; novas famílias não aguardam solver físico completo, mas não podem quebrar gates. Não iniciar expansão massiva R20 enquanto o núcleo estiver instável.

## Checklist de PR para o agente

- [ ] Escopo, fase e requisitos mapeados.
- [ ] Código existente e testes consultados, sem duplicação de algoritmos.
- [ ] Contratos tipados, migração e compatibilidade documentadas.
- [ ] Testes efetivamente executados; falhas registradas.
- [ ] Comparação visual nas mesmas condições (ou blocker explícito).
- [ ] Resultados de colisão em repouso, poses e exportação aplicáveis.
- [ ] Métricas e orçamento antes/depois.
- [ ] Roadmap, changelog e documentação atualizados, decisão/rollback registrados.

---

# 11 — Referências técnicas e visuais

Este índice separa evidência do CharsCraft, fontes técnicas externas e pesquisas de inspiração. As capturas abaixo existem na árvore Git auditada; foram identificadas pelo nome e caminho, não inspecionadas visualmente nesta entrega. Links fixados ao commit evitam confundir baseline com resultados posteriores. Os links de busca visual não são imagens individuais recuperadas, podem retornar resultados diferentes e devem ser usados para estudo, não como fonte de assets. O agente deve priorizar fotografias, breakdowns técnicos, turnaround, wireframe e material clay; registrar autoria, origem e licença de qualquer imagem incorporada futuramente.

## Código e pesquisas internas

- [README.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/README.md) — estado declarado, funcionalidades e instruções.
- [package.json](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/package.json) — dependências e descoberta de testes.
- [docs/GUIA_DE_MELHORIAS.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/GUIA_DE_MELHORIAS.md) — histórico de propostas.
- [docs/BACKLOG.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/BACKLOG.md) — pendências e mudanças declaradas.
- [docs/ANALISE_CABELO_HQ.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/ANALISE_CABELO_HQ.md) — diagnósticos históricos de cabelo.
- [docs/PLANO_REFINAMENTO_MAXIMO.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/PLANO_REFINAMENTO_MAXIMO.md) — refinamento de cards, perfil e mechas.
- [docs/REFERENCIAS_CABELO.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/REFERENCIAS_CABELO.md) — fontes e técnicas capilares.
- [docs/ANALISE_ROUPAS_HQ.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/ANALISE_ROUPAS_HQ.md) — falhas históricas e plano de fitting/camadas.
- [docs/PLANO_CONFORM_ROUPAS.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/PLANO_CONFORM_ROUPAS.md) — conformação de roupas.
- [docs/PESQUISA_QUADS_VS_TRIANGULOS.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/PESQUISA_QUADS_VS_TRIANGULOS.md) — topologia e custo.
- [docs/baseline/motion/README.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/README.md) — limites do movimento exportado.
- [docs/baseline/cloth-layers/README.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/cloth-layers/README.md) — métricas históricas de camadas.
- [docs/baseline/phase15-cabelo-performance/README.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase15-cabelo-performance/README.md) — CPU e triângulos históricos, limites da medição.
- [docs/baseline/random-qc/README.md](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/random-qc/README.md) — harness e seeds de regressão.

## Capturas existentes no repositório — links diretos para páginas das imagens

| Captura | O que investigar |
|---|---|
| [verify-r1-explorador.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/verify-r1-explorador.png) | baseline do explorador, forma geral e roupa |
| [verify-r1-alquimista.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/verify-r1-alquimista.png) | baseline do alquimista, figurino |
| [verify-r1-estilista.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/verify-r1-estilista.png) | baseline do estilista, silhueta e cabelo |
| [verify-r1-guardiao.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/verify-r1-guardiao.png) | baseline do guardião e armadura |
| [verify-r1-rosto.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/verify-r1-rosto.png) | baseline de rosto |
| [docs/baseline/phase8-maos/maos-frente.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase8-maos/maos-frente.png) | mãos, simetria e dedos |
| [docs/baseline/phase8-maos/mao-dir-dorso.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase8-maos/mao-dir-dorso.png) | mão direita |
| [docs/baseline/phase8-maos/palma-esq.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase8-maos/palma-esq.png) | palma e polegar |
| [docs/baseline/phase8-maos/preensao.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase8-maos/preensao.png) | deformação em preensão |
| [docs/baseline/phase8-maos/corpo-frente.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase8-maos/corpo-frente.png) | malha-base frontal |
| [docs/baseline/phase8-maos/corpo-costas.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase8-maos/corpo-costas.png) | malha-base traseira |
| [docs/baseline/phase9-ombro-torso/ombro-frente.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase9-ombro-torso/ombro-frente.png) | ombro e transição axilar |
| [docs/baseline/phase9-ombro-torso/ombro-musc.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase9-ombro-torso/ombro-musc.png) | ombro musculoso |
| [docs/baseline/phase9-ombro-torso/peito-musc.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase9-ombro-torso/peito-musc.png) | tórax |
| [docs/baseline/phase9-ombro-torso/vestido-tres.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase9-ombro-torso/vestido-tres.png) | vestido e silhueta |
| [docs/baseline/phase10-conform/tshirt-corpo.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase10-conform/tshirt-corpo.png) | camiseta e cós |
| [docs/baseline/phase10-conform/tank-corpo-musc.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase10-conform/tank-corpo-musc.png) | regata e corpo musculoso |
| [docs/baseline/phase10-conform/tshirt-gola-musc.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase10-conform/tshirt-gola-musc.png) | gola e pescoço |
| [docs/baseline/phase10-conform/tank-cava.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase10-conform/tank-cava.png) | cava e axila |
| [docs/baseline/phase11-rosto/frente.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase11-rosto/frente.png) | frente do rosto |
| [docs/baseline/phase11-rosto/lado.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase11-rosto/lado.png) | perfil facial |
| [docs/baseline/phase11-rosto/mandibula.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase11-rosto/mandibula.png) | mandíbula |
| [docs/baseline/phase11-rosto/tres.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase11-rosto/tres.png) | rosto em três quartos |
| [docs/baseline/motion/chest-skirt-walk.jpeg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/chest-skirt-walk.jpeg) | saia e peito em caminhada |
| [docs/baseline/motion/pants-walk.jpeg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/pants-walk.jpeg) | calça durante caminhada |
| [docs/baseline/motion/cape-run-a.jpeg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/cape-run-a.jpeg) | capa em corrida A |
| [docs/baseline/motion/cape-run-b.jpeg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/cape-run-b.jpeg) | capa em corrida B |
| [docs/baseline/motion/hair-run-a.jpeg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/hair-run-a.jpeg) | cabelo em corrida A |
| [docs/baseline/motion/hair-run-b.jpeg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/hair-run-b.jpeg) | cabelo em corrida B |
| [docs/baseline/motion/skirt-standard.jpeg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/motion/skirt-standard.jpeg) | saia no Standard |
| [docs/baseline/random-qc/hair-excellence/coverage-sheet.jpg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/random-qc/hair-excellence/coverage-sheet.jpg) | cobertura capilar |
| [docs/baseline/random-qc/hair-excellence/solid-sheet.jpg](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/random-qc/hair-excellence/solid-sheet.jpg) | mechas sólidas |
| [docs/baseline/phase14-textura-cabelo/before/bob-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/before/bob-sheet.png) | bob: contato visual before, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/after/bob-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/after/bob-sheet.png) | bob: contato visual after, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/before/curly_afro-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/before/curly_afro-sheet.png) | curly_afro: contato visual before, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/after/curly_afro-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/after/curly_afro-sheet.png) | curly_afro: contato visual after, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/before/long_straight-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/before/long_straight-sheet.png) | long_straight: contato visual before, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/after/long_straight-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/after/long_straight-sheet.png) | long_straight: contato visual after, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/before/pixie-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/before/pixie-sheet.png) | pixie: contato visual before, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/after/pixie-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/after/pixie-sheet.png) | pixie: contato visual after, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/before/ponytail-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/before/ponytail-sheet.png) | ponytail: contato visual before, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/after/ponytail-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/after/ponytail-sheet.png) | ponytail: contato visual after, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/before/short_crop-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/before/short_crop-sheet.png) | short_crop: contato visual before, comparar as quatro texturas |
| [docs/baseline/phase14-textura-cabelo/after/short_crop-sheet.png](https://github.com/raillen/charscraft/blob/94a819ea710fba2669d9de0c7af8b67f6c56860e/docs/baseline/phase14-textura-cabelo/after/short_crop-sheet.png) | short_crop: contato visual after, comparar as quatro texturas |

## Fontes técnicas externas

| Fonte | Uso no CharsCraft | Limite / avaliação |
|---|---|---|
| [GarmentCode — ETH Zurich](https://www.research-collection.ethz.ch/entities/publication/088f963e-bab3-44e2-ab08-d14461959ca7) | Composição hierárquica e parametrização de moldes | Adaptar para painéis estilizados; não copiar a implementação |
| [GarmentCode — projeto](https://igl.ethz.ch/projects/garmentcode/) | Exemplos visuais de moldes e roupas | Estudo, não dependência obrigatória |
| [GarmentCode — código](https://github.com/maria-korosteleva/GarmentCode) | Estrutura de painéis e conexões | Verificar licença e linguagem |
| [Pose Space Deformation — Lewis et al.](https://doi.org/10.1145/344779.344862) | Interpolação de deformações corretivas em função da pose | Validar deltas e espaço de exportação |
| [OpenSubdiv](https://github.com/PixarAnimationStudios/OpenSubdiv) | Patches, subdivisão e creases | Inspiração; não exigir biblioteca nativa no browser |
| [Three Mesh BVH — API](https://github.com/gkjohnson/three-mesh-bvh/blob/master/API.md) | Consultas precisas e atualização de árvore | Verificar versão, custo de refit e licença |
| [SkinnedMeshBVH](https://gkjohnson.github.io/tools/docs/three-mesh-bvh/SkinnedMeshBVH/) | Consultas de geometria deformada | Benchmark antes da adoção |
| [XPBD — Macklin et al.](https://mmacklin.com/xpbd.pdf) | Restrições de tecido, guias e colisões | Implementar proxy pequeno e testar estabilidade |
| [MeshOptimizer](https://github.com/zeux/meshoptimizer) | Simplificação, otimização de índices e memória | Preservar UVs, rig e landmarks |
| [xatlas](https://github.com/jpcy/xatlas) | Empacotamento de UVs | Avaliar WASM e custo; não obrigatório |
| [Hairmesh](https://github.com/riel-gab/hairmesh) | Mechas por curvas e perfis | Verificar GPL e reimplementar princípios independentes |
| [Hair Card Generator](https://github.com/PurgatoryMP/Hair-Card-Generator) | Construção de textura de fios/cards | Verificar GPL e não copiar código incompatível |
| [Polycount Wiki](https://wiki.polycount.com/) | Topologia, baking, cabelo e modelagem de jogos | Referência comunitária, verificar exemplos |
| [glTF 2.0 — Khronos](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) | Esqueleto, transformações e pesos de morph | Não suporta solver arbitrário de tecido como canal padrão |
| [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) | Validação estrutural de exportação | Não substitui reimportação e teste visual |
| [Three.js](https://threejs.org/docs/) | Geometria, skinning, materiais, exportadores | Conferir revisão efetiva do lockfile |

## Buscas de referência visual por técnica

| Tema | Pesquisa direcionada | Observar |
|---|---|---|
| Fortnite | [Busca de imagens](https://www.google.com/search?tbm=isch&q=Fortnite+stylized+character+model+turnaround+clothing+sculpt+wireframe) | formas heroicas, detalhes em roupas |
| The Sims 4 | [Busca de imagens](https://www.google.com/search?tbm=isch&q=The+Sims+4+create+a+sim+body+diversity+face+customization) | diversidade corporal e fitting |
| Overwatch | [Busca de imagens](https://www.google.com/search?tbm=isch&q=Overwatch+stylized+character+model+turnaround+silhouette+anatomy) | linguagem de formas e identidade |
| Genshin Impact | [Busca de imagens](https://www.google.com/search?tbm=isch&q=Genshin+Impact+character+hair+clothing+3D+model+turnaround) | mechas, contornos e figurinos |
| Rounded low poly | [Busca de imagens](https://www.google.com/search?tbm=isch&q=rounded+stylized+low+poly+cozy+game+character+model+clay) | simplicidade e leitura |
| Semi-realista | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+semi+realistic+game+character+topology+clay+render) | planos de anatomia e acabamento |
| Corpo extremo | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+very+skinny+and+very+large+body+type+character+turnaround+clothed) | silhuetas extremas sem escala uniforme |
| Topologia corporal | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+character+shoulder+axilla+pelvis+topology+edge+loops+wireframe) | fluxo nas articulações |
| Topologia de rosto | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+character+facial+topology+eye+mouth+nose+loops+wireframe) | patches e loops semânticos |
| Pálpebras | [Busca de imagens](https://www.google.com/search?tbm=isch&q=3d+stylized+character+eyelid+topology+blink+deformation) | curvatura do olho e fechamento |
| Mãos | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+character+articulated+hand+topology+thumb+finger+palm) | quiralidade, preensão |
| Pés | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+game+character+foot+anatomy+topology+ankle) | planta e tornozelo |
| Patches faciais | [Busca de imagens](https://www.google.com/search?tbm=isch&q=3d+cartoon+face+nose+cheek+jaw+plane+anatomy+stylized+head+sculpt) | planos e perfis |
| Rosto anime | [Busca de imagens](https://www.google.com/search?tbm=isch&q=anime+3d+face+model+topology+side+front+view) | diferença geométrica |
| Roupas por painéis | [Busca de imagens](https://www.google.com/search?tbm=isch&q=3d+garment+sewing+pattern+panels+jacket+sleeves+collar+construction) | painéis, bordas e costuras |
| Dobras | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+3d+cloth+sculpt+compression+tension+gravity+folds+reference) | causas e direção das dobras |
| Jaqueta | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+3d+game+jacket+collar+pocket+cuffs+seams+wireframe) | estrutura |
| Calça | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+game+character+pants+folds+knees+waist+boots) | virilha, joelhos, cós |
| Saia | [Busca de imagens](https://www.google.com/search?tbm=isch&q=3d+game+skirt+cloth+rig+collision+auxiliary+bones) | dinâmica e deformação |
| Capa | [Busca de imagens](https://www.google.com/search?tbm=isch&q=3d+character+cape+rig+cloth+simulation+game+mesh) | fixação e comprimento |
| Cabelo esculpido | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+sculpted+hair+clumps+tapered+locks+3d+game+asset) | taper e silhueta |
| Cards | [Busca de imagens](https://www.google.com/search?tbm=isch&q=game+character+hair+cards+alpha+atlas+flow+reference) | alpha, cobertura, overdraw |
| Híbrido | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+hybrid+hair+sculpted+mesh+cards+wisps+game+character) | massa e detalhe |
| Cabelo crespo | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+3d+curly+coily+afro+hair+defined+clumps+sculpt) | diferença de textura, volume |
| Chapéus | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+character+hat+hair+fitting+brim+scalp+game+model) | envelope e cobertura |
| Óculos | [Busca de imagens](https://www.google.com/search?tbm=isch&q=3d+character+glasses+fitting+bridge+temples+game+model) | apoios múltiplos |
| Mochilas | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+game+character+backpack+straps+body+fitting) | alças e camadas |
| Colisores | [Busca de imagens](https://www.google.com/search?tbm=isch&q=3d+character+skeleton+capsule+collision+proxy+visualization) | colisão aproximada |
| BVH | [Busca de imagens](https://www.google.com/search?tbm=isch&q=bounding+volume+hierarchy+triangle+mesh+intersection+visualization) | narrow phase |
| SDF | [Busca de imagens](https://www.google.com/search?tbm=isch&q=signed+distance+field+mesh+surface+gradient+visualization) | distância e projeção |
| XPBD | [Busca de imagens](https://www.google.com/search?tbm=isch&q=position+based+dynamics+cloth+mesh+constraints+collision+body) | restrições de tecido |
| Face rig | [Busca de imagens](https://www.google.com/search?tbm=isch&q=facial+blendshape+rig+expressions+visemes+character+topology) | morphs e expressões |
| Rigging | [Busca de imagens](https://www.google.com/search?tbm=isch&q=character+shoulder+elbow+knee+skinning+corrective+morph+wireframe) | perda de volume |
| Materiais | [Busca de imagens](https://www.google.com/search?tbm=isch&q=stylized+game+character+hand+painted+fabric+leather+texture+atlas) | textura sem camuflar geometria |

As fichas individuais nas tabelas de `contratos/` também contêm buscas temáticas por opção. Antes de aprovar G10, escolher imagens concretas com autoria e contexto, salvar links permanentes permitidos e produzir renders próprios comparáveis. Não tratar resultados de busca como evidência de qualidade do gerador.

---

# Contratos de acessórios por região

IDs antigos entre parênteses. Cada opção herda parâmetros de escala, offset, rotação, material e lado do capítulo 07. O apoio é semântico e deve ser medido em repouso e pose. Contatos intencionais são limitados à fixação, não autorizam interseções no restante da peça. As famílias abaixo são candidatos de implementação, incluindo variantes compostas; nunca multiplicar builders quando há componentes comuns.

| Acessório | Construção | Apoio e movimento | Parâmetros exclusivos | Referência visual |
|---|---|---|---|---|
| Boné (cap) | copa e aba curva | crânio, rígido | altura, curva da aba | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bon%C3%A9+%28cap%29+modular+modeling+reference) |
| Gorro (beanie) | casca flexível e bainha | couro cabeludo | altura, dobra | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Gorro+%28beanie%29+modular+modeling+reference) |
| Fedora (fedora) | copa vincada, aba | faixa craniana | largura aba, vinco | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Fedora+%28fedora%29+modular+modeling+reference) |
| Cowboy (cowboy_hat) | copa e aba elevada | crânio | curvatura lateral | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cowboy+%28cowboy_hat%29+modular+modeling+reference) |
| Bucket (bucket_hat) | copa e aba descendente | crânio | inclinação aba | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bucket+%28bucket_hat%29+modular+modeling+reference) |
| Boina (beret) | envelope assimétrico | faixa craniana | volume, lado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Boina+%28beret%29+modular+modeling+reference) |
| Capacete (helmet) | casca e acolchoamento | crânio, rígido | envelope interno, visor | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Capacete+%28helmet%29+modular+modeling+reference) |
| Chapéu de mago (wizard_hat) | cone curvo e aba | crânio | altura, bend | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Chap%C3%A9u+de+mago+%28wizard_hat%29+modular+modeling+reference) |
| Coroa (crown) | aro e pontas | faixa craniana | pontas, gemas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Coroa+%28crown%29+modular+modeling+reference) |
| Faixa (headband) | sweep de fita | testa e laterais | largura, nó | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Faixa+%28headband%29+modular+modeling+reference) |
| Headset (headphones) | arco e conchas | orelhas e crânio | arco, conchas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Headset+%28headphones%29+modular+modeling+reference) |
| Turbante | painéis enrolados | scalp | voltas, volume | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Turbante+modular+modeling+reference) |
| Tiara | arco rígido e ornamento | têmporas | largura, adorno | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Tiara+modular+modeling+reference) |
| Capacete espacial | casca com visor | pescoço/crânio | anel e abertura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Capacete+espacial+modular+modeling+reference) |
| Capacete medieval | placas e viseira | crânio | articulação viseira | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Capacete+medieval+modular+modeling+reference) |
| Capacete industrial | casca e aba | crânio | aba e suspensão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Capacete+industrial+modular+modeling+reference) |
| Chapéu palha | copa e trama | crânio | trama, aba | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Chap%C3%A9u+palha+modular+modeling+reference) |
| Cartola | copa cilíndrica e aba | crânio | altura e faixa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cartola+modular+modeling+reference) |
| Óculos redondos (round_glasses) | aros e ponte | nariz/têmporas | raio e haste | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+%C3%93culos+redondos+%28round_glasses%29+modular+modeling+reference) |
| Óculos quadrados (square_glasses) | perfil retangular | nariz/têmporas | quinas, largura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+%C3%93culos+quadrados+%28square_glasses%29+modular+modeling+reference) |
| Óculos de sol (sunglasses) | aros e lentes | nariz/têmporas | tinta e formato | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+%C3%93culos+de+sol+%28sunglasses%29+modular+modeling+reference) |
| Aviador (aviators) | aros gota e ponte dupla | nariz/têmporas | inclinação, lente | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Aviador+%28aviators%29+modular+modeling+reference) |
| Goggles (goggles) | lentes e tira | órbitas e nuca | largura tira | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Goggles+%28goggles%29+modular+modeling+reference) |
| Visor (visor) | painel rígido curvo | têmporas/cabeça | curvatura, emissão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Visor+%28visor%29+modular+modeling+reference) |
| Monóculo (monocle) | aro e corrente | órbita, pêndulo | lado, raio | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Mon%C3%B3culo+%28monocle%29+modular+modeling+reference) |
| Tapa-olho (eyepatch) | painel e tira | órbita/nuca | lado e ajuste | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Tapa-olho+%28eyepatch%29+modular+modeling+reference) |
| Óculos esportivos | lente envolvente | nariz e têmporas | curvatura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+%C3%93culos+esportivos+modular+modeling+reference) |
| Óculos steampunk | aros, rebites, lente dupla | órbitas/nuca | espessura e ferragens | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+%C3%93culos+steampunk+modular+modeling+reference) |
| Máscara urbana (mask_surgical) | painel pregueado e elástico | nariz/orelha | pregas e tiras | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+M%C3%A1scara+urbana+%28mask_surgical%29+modular+modeling+reference) |
| Bandana facial (bandana_mask) | tecido dobrado | nariz/nuca | comprimento, nó | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bandana+facial+%28bandana_mask%29+modular+modeling+reference) |
| Máscara tech (cyber_mask) | placas rígidas e emissivo | face | painéis, respiro visual | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+M%C3%A1scara+tech+%28cyber_mask%29+modular+modeling+reference) |
| Máscara gás (gas_mask) | casca e filtros visuais | nariz/mandíbula | filtros, tubos decorativos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+M%C3%A1scara+g%C3%A1s+%28gas_mask%29+modular+modeling+reference) |
| Máscara Oni (oni_mask) | perfil esculpido | face | chifres e expressão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+M%C3%A1scara+Oni+%28oni_mask%29+modular+modeling+reference) |
| Máscara fantasia | placas ornamentais | face | recorte de olhos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+M%C3%A1scara+fantasia+modular+modeling+reference) |
| Respirador estilizado | casca e tiras | nariz/queixo | filtro, tiras | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Respirador+estilizado+modular+modeling+reference) |
| Brinco ponto (studs) | pino e gema | lóbulo rígido | lado, gema | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Brinco+ponto+%28studs%29+modular+modeling+reference) |
| Argola (hoops) | anel | lóbulo | raio, espessura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Argola+%28hoops%29+modular+modeling+reference) |
| Pendente (drops) | corrente curta e ornamento | lóbulo, pêndulo | comprimento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Pendente+%28drops%29+modular+modeling+reference) |
| Ear cuff (ear_cuff) | arco | hélice da orelha | posição, abertura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Ear+cuff+%28ear_cuff%29+modular+modeling+reference) |
| Brinco pena (feather_earrings) | fita/textura | lóbulo, flexível | comprimento, largura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Brinco+pena+%28feather_earrings%29+modular+modeling+reference) |
| Piercing facial | anel/pino | anchor facial autorizado | região, raio | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Piercing+facial+modular+modeling+reference) |
| Comunicador | concha e microfone | orelha | haste, lado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Comunicador+modular+modeling+reference) |
| Cachecol (scarf) | faixa e pontas | pescoço/casaco, flexível | voltas, comprimento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cachecol+%28scarf%29+modular+modeling+reference) |
| Colar (necklace) | sweep e pingente | pescoço/camada externa | comprimento, pingente | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Colar+%28necklace%29+modular+modeling+reference) |
| Corrente (chain_gold) | elos instanciados ou textura | pescoço | tamanho elos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Corrente+%28chain_gold%29+modular+modeling+reference) |
| Gravata (tie) | nó e faixa | gola/camisa | largura, comprimento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Gravata+%28tie%29+modular+modeling+reference) |
| Borboleta (bowtie) | laços e nó | colarinho | largura, volume | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Borboleta+%28bowtie%29+modular+modeling+reference) |
| Lenço (bandana) | painéis e nó | pescoço | forma e nó | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Len%C3%A7o+%28bandana%29+modular+modeling+reference) |
| Gargantilha (choker) | aro/fita | pescoço | largura, folga | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Gargantilha+%28choker%29+modular+modeling+reference) |
| Coleira punk (collar_spikes) | cinta e rebites | pescoço | pontas, distância | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Coleira+punk+%28collar_spikes%29+modular+modeling+reference) |
| Amuleto | pingente e cordão | pescoço | forma, gema | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Amuleto+modular+modeling+reference) |
| Mochila (backpack) | corpo, bolsos e alças | costas/ombros | volume, ajuste alça | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Mochila+%28backpack%29+modular+modeling+reference) |
| Capa (cape) | painéis dorsais e fecho | ombros, flexível | comprimento, rodagem | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Capa+%28cape%29+modular+modeling+reference) |
| Bolsa lateral (satchel) | bolsa e alça | ombro/quadril | lado, volume | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bolsa+lateral+%28satchel%29+modular+modeling+reference) |
| Aljava (quiver) | estojo e tira | costas | inclinação e comprimento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Aljava+%28quiver%29+modular+modeling+reference) |
| Espada decorativa (katana) | bainha e suporte | costas/quadril | posição, dimensão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Espada+decorativa+%28katana%29+modular+modeling+reference) |
| Jetpack (jetpack) | módulos rígidos e tiras | costas | largura, bocais decorativos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Jetpack+%28jetpack%29+modular+modeling+reference) |
| Asas pequenas (wings_mini) | penas agrupadas | socket dorsal, auxiliar | envergadura, camadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Asas+pequenas+%28wings_mini%29+modular+modeling+reference) |
| Asas membranosas (demon_wings) | membranas e nervuras | dorso, cadeia | envergadura, articulação | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Asas+membranosas+%28demon_wings%29+modular+modeling+reference) |
| Mochila escolar | casca e zíper | costas/ombro | bolsos e volume | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Mochila+escolar+modular+modeling+reference) |
| Mochila de exploração | compartimentos, cintas | costas/quadril | altura e acessórios | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Mochila+de+explora%C3%A7%C3%A3o+modular+modeling+reference) |
| Bolsa tiracolo | corpo e alça diagonal | ombro/quadril | comprimento alça | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bolsa+tiracolo+modular+modeling+reference) |
| Bolsa de mão | corpo e alças | grip de mão | dimensões e queda | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bolsa+de+m%C3%A3o+modular+modeling+reference) |
| Escudo dorsal | placa e arreio | costas | perfil e suporte | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Escudo+dorsal+modular+modeling+reference) |
| Tanque técnico | cilindro e tubos decorativos | costas | contagem e escala | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Tanque+t%C3%A9cnico+modular+modeling+reference) |
| Luvas (gloves) | palma e dedos | mãos, skinned | comprimento, espessura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Luvas+%28gloves%29+modular+modeling+reference) |
| Luvas sem dedos (fingerless) | palma e aberturas | mão | cobertura de dedos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Luvas+sem+dedos+%28fingerless%29+modular+modeling+reference) |
| Relógio (watch) | cinta e mostrador | punho rígido | diâmetro e lado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Rel%C3%B3gio+%28watch%29+modular+modeling+reference) |
| Pulseira (bracelets) | anéis ou fita | pulso | quantidade, folga | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Pulseira+%28bracelets%29+modular+modeling+reference) |
| Braçadeira (bracers) | placa e cinta | antebraço | comprimento, largura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bra%C3%A7adeira+%28bracers%29+modular+modeling+reference) |
| Anel | aro e gema | dedo, joint | dedo, diâmetro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Anel+modular+modeling+reference) |
| Manopla | placas articuladas | mão e dedos | segmentação | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Manopla+modular+modeling+reference) |
| Luvas de trabalho | palma reforçada | mãos | reforço e material | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Luvas+de+trabalho+modular+modeling+reference) |
| Bracelete tecnológico | painel rígido e faixa | antebraço | emissão, tela | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bracelete+tecnol%C3%B3gico+modular+modeling+reference) |
| Cinto clássico (classic) | cinta e fivela | cós/casaco | largura, fecho | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cinto+cl%C3%A1ssico+%28classic%29+modular+modeling+reference) |
| Cinto utilitário (utility) | cinta, bolsos e passantes | cós | bolsos, posição | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cinto+utilit%C3%A1rio+%28utility%29+modular+modeling+reference) |
| Faixa (sash) | tecido e nó | cintura | largura, pontas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Faixa+%28sash%29+modular+modeling+reference) |
| Cinto corrente (chain_belt) | elos e fecho | cintura | elo, queda | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cinto+corrente+%28chain_belt%29+modular+modeling+reference) |
| Cinto tático (holster_belt) | cinta e suporte | cintura/coxa | posição do coldre | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cinto+t%C3%A1tico+%28holster_belt%29+modular+modeling+reference) |
| Pochete | bolsa e cinta | cintura | volume, lado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Pochete+modular+modeling+reference) |
| Suspensório | duas alças e fechos | ombros/cós | largura, tensão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Suspens%C3%B3rio+modular+modeling+reference) |
| Bandoleira | alça diagonal e bolsos | ombro/torso | ângulo e quantidade | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Bandoleira+modular+modeling+reference) |
| Ombreira | placa e suportes | ombro articulado | segmentos, ângulo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Ombreira+modular+modeling+reference) |
| Broche | placa ou gema | superfície externa | posição, forma | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Broche+modular+modeling+reference) |
| Emblema | decal ou placa | roupa | escala e rotação | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Emblema+modular+modeling+reference) |
| Joelheira | placa/cinta | joelho | altura e espessura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Joelheira+modular+modeling+reference) |
| Caneleira | placas segmentadas | canela | comprimento e overlap | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Caneleira+modular+modeling+reference) |
| Tornozeleira | aro ou corrente | tornozelo | raio, lado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Tornozeleira+modular+modeling+reference) |
| Espora estilizada | peça rígida | calcanhar bota | projeção e forma | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Espora+estilizada+modular+modeling+reference) |
| Prótese de braço futura | segmentos mecânicos e joints | socket anatômico | comprimento, articulação | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Pr%C3%B3tese+de+bra%C3%A7o+futura+modular+modeling+reference) |
| Prótese de perna futura | segmentos e pé mecânico | socket anatômico | comprimento, apoio | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Pr%C3%B3tese+de+perna+futura+modular+modeling+reference) |
| Cauda decorativa | guia articulada | socket pélvico | comprimento, taper | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cauda+decorativa+modular+modeling+reference) |
| Chifres decorativos | sweep de perfil | crânio/capacete | curvatura, comprimento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Chifres+decorativos+modular+modeling+reference) |
| Antena | guia rígida/flexível | headset/capacete | comprimento e flexão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Antena+modular+modeling+reference) |
| Ornamento cristal | facetas e fixação | slot de roupa/armadura | forma, emissão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Ornamento+cristal+modular+modeling+reference) |
| Runas | decal/emissivo | superfície semântica | escala, símbolo original | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Runas+modular+modeling+reference) |
| Cabos decorativos | sweep de tubo | dois sockets | curvatura, folga | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Cabos+decorativos+modular+modeling+reference) |
| Asa mecânica futura | placas e dobradiças | dorso | segmentos e amplitude | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+accessory+Asa+mec%C3%A2nica+futura+modular+modeling+reference) |

---

# Contratos de arquétipos proporcionais e anatômicos

Presets propostos, editáveis e combináveis; não representam categorias biológicas rígidas. As faixas de composição são artísticas. Todos herdam a superfície e os parâmetros do capítulo 03; nenhuma forma pode ser obtida apenas por escala uniforme. Usar proporções relativas, não medidas clínicas. Cada linha define o alvo de silhueta e a principal regressão de fitting/rig. Implementar os 16 primeiros como prioridade inicial; novas combinações a partir dos mesmos campos.

| Arquétipo | Composição e construção | Parâmetros distintivos | Regressão crítica | Referência visual |
|---|---|---|---|---|
| Natural | caixa torácica e pelve proporcionais, transições suaves | altura, proporções regionais neutras | camiseta e calça sem clipping | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Natural+body+proportions+silhouette+modeling+clothed+reference) |
| Muito magro | reduzir adiposidade, volumes de membros e abdômen sem reduzir comprimento | espessura de braço/coxa, proeminência óssea | roupa ajustada não flutua | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Muito+magro+body+proportions+silhouette+modeling+clothed+reference) |
| Magro | silhueta esguia e cintura reduzida | volume regional e profundidade de tórax | gola e cintura seguem corpo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Magro+body+proportions+silhouette+modeling+clothed+reference) |
| Mediano | volumes distribuídos, postura editável | estrutura, adiposidade e músculos independentes | presets legados compatíveis | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Mediano+body+proportions+silhouette+modeling+clothed+reference) |
| Corpulento | abdômen e quadril mais largos, transições suaves | abdomenWidthScale, projeção, coxas | cós e mangas não penetram | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Corpulento+body+proportions+silhouette+modeling+clothed+reference) |
| Muito corpulento | abdômen anterior e lateral dominante, ajuste de apoio e pivôs | projeção abdominal, volume inferior, stance | cintura pode superar tórax; corrida | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Muito+corpulento+body+proportions+silhouette+modeling+clothed+reference) |
| Atlético | volume muscular moderado, proporção natural | definição, panturrilha, ombro | flexão de joelho e manga | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Atl%C3%A9tico+body+proportions+silhouette+modeling+clothed+reference) |
| Musculoso | deltoides, dorsais, peitorais e coxas amplos | volume muscular regional | axila e ombro sem pinçamento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Musculoso+body+proportions+silhouette+modeling+clothed+reference) |
| Musculoso corpulento | músculos grandes e gordura distribuída | músculo alto + adiposidade alta | não anular uma dimensão pela outra | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Musculoso+corpulento+body+proportions+silhouette+modeling+clothed+reference) |
| Heroico | contraste de tórax largo e cintura, membros expressivos | ombros, mãos, comprimento de perna | armadura e aceno | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Heroico+body+proportions+silhouette+modeling+clothed+reference) |
| Atarracado | torso largo, membros curtos | comprimento relativo, pelve e mãos | passada e cobertura de roupa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Atarracado+body+proportions+silhouette+modeling+clothed+reference) |
| Alongado | membros e pescoço longos, torso estreito | comprimento, proporção cabeça/corpo | casaco longo e alcance IK | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Alongado+body+proportions+silhouette+modeling+clothed+reference) |
| Chibi | cabeça grande, membros curtos e massas compactas | headRatio, extremidades e torso | pescoço, cabelo, mochila | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Chibi+body+proportions+silhouette+modeling+clothed+reference) |
| Bighead | cabeça grande com membros mais naturais | escala craniana e pescoço | equilíbrio e acessórios de cabeça | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Bighead+body+proportions+silhouette+modeling+clothed+reference) |
| Idoso estilizado | postura e detalhes de idade configuráveis | curvatura, volume facial, textura | óculos, mandíbula e casaco | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Idoso+estilizado+body+proportions+silhouette+modeling+clothed+reference) |
| Caricatural | exagero seletivo de volumes e proporções | overrides locais e assimetria | não colapsar regiões vizinhas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Caricatural+body+proportions+silhouette+modeling+clothed+reference) |
| Gigante | escala elevada e estrutura robusta | altura, espessura óssea, alcance | escala de rig e folgas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Gigante+body+proportions+silhouette+modeling+clothed+reference) |
| Compacto | altura menor, anatomia não necessariamente larga | altura e proporção torso/perna | contato do pé e comprimento de roupa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Compacto+body+proportions+silhouette+modeling+clothed+reference) |
| Pera | quadril e coxas dominantes | largura/projeção de pelve e coxa | calça e saia | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Pera+body+proportions+silhouette+modeling+clothed+reference) |
| Triângulo invertido | ombros e tórax dominantes | largura de caixa torácica, ombro | mangas e axila | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Tri%C3%A2ngulo+invertido+body+proportions+silhouette+modeling+clothed+reference) |
| Coluna | larguras aproximadas sem cintura marcada | tórax, cintura e pelve independentes | tuck e folga da camisa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Coluna+body+proportions+silhouette+modeling+clothed+reference) |
| Abdominal | volume frontal e inferior dominante | projeção, altura e largura abdominal | perfil lateral e cinto | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Abdominal+body+proportions+silhouette+modeling+clothed+reference) |
| Robusto ósseo | estrutura ampla sem obrigar gordura | ribcageWidthScale e pelvisWidthScale | pivôs e fitting | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Robusto+%C3%B3sseo+body+proportions+silhouette+modeling+clothed+reference) |
| Delicado | estrutura estreita, volumes moderados | larguras e extremidades | anchors precisos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Delicado+body+proportions+silhouette+modeling+clothed+reference) |
| Assimétrico | diferenças controladas entre lados | overrides regionais e simetria desligada | skin weights e roupa bilateral | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Assim%C3%A9trico+body+proportions+silhouette+modeling+clothed+reference) |
| Mecânico futuro | segmentos rígidos articulados | painéis, joints, conectores | capabilities e contatos mecânicos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Mec%C3%A2nico+futuro+body+proportions+silhouette+modeling+clothed+reference) |
| Bestial futuro | postura e volumes de espécie sem perder rig | cabeça, extremidades, cauda | compatibilidade de vestuário | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+Bestial+futuro+body+proportions+silhouette+modeling+clothed+reference) |

---

# Contratos de penteados e composição capilar

Todos herdam comprimento, volume, cor, textura liso/ondulado/cacheado/crespo, densidade, linha capilar e movimento. IDs em parênteses correspondem ao catálogo auditado. A coluna de construção define guias e componentes, não um builder obrigatório por penteado. Testar quatro texturas, cabeça extrema, chapéu compatível e close sem outline. O corte não deve apagar textura escolhida. Quando incompatível, declarar motivo e não forçar liso.

| Penteado | Construção | Parâmetros especiais | Risco de fitting | Referência visual |
|---|---|---|---|---|
| Curto moderno (short_crop) | coroa curta, laterais e franja | altura topo, fade | linha capilar | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Curto+moderno+%28short_crop%29+hair+sculpt+hair+cards+reference) |
| Divisão lateral (side_part) | campo de fluxo dividido | posição partição, altura | coroa sem buraco | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Divis%C3%A3o+lateral+%28side_part%29+hair+sculpt+hair+cards+reference) |
| Espetado (spiky) | clumps cônicos direcionais | altura, inclinação, pontas | silhueta sem cruzar crânio | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Espetado+%28spiky%29+hair+sculpt+hair+cards+reference) |
| Chanel (bob) | massa lateral e nuca, franja opcional | linha barra, curvatura | bochechas e ombros | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Chanel+%28bob%29+hair+sculpt+hair+cards+reference) |
| Longo (long_straight) | guias descendentes e camada externa | comprimento, queda, shrinkage | costas e mochila | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Longo+%28long_straight%29+hair+sculpt+hair+cards+reference) |
| Longo cacheado (long_curly) | clumps espirais ao longo de guias | raio cacho, densidade | rosto livre | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Longo+cacheado+%28long_curly%29+hair+sculpt+hair+cards+reference) |
| Lob (lob) | bob até ombro | comprimento e flare | ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Lob+%28lob%29+hair+sculpt+hair+cards+reference) |
| Shag (shag) | camadas escalonadas | níveis, irregularidade | silhueta e franja | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Shag+%28shag%29+hair+sculpt+hair+cards+reference) |
| Wolf cut (wolf_cut) | coroa alta e nuca alongada | volume topo, camada traseira | ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Wolf+cut+%28wolf_cut%29+hair+sculpt+hair+cards+reference) |
| Buzz (buzz_cut) | scalp aderente e fibra curta | altura, linha capilar | sem careca involuntária | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Buzz+%28buzz_cut%29+hair+sculpt+hair+cards+reference) |
| Quiff (quiff) | mechas elevadas da frente | lift, direção | chapéu | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Quiff+%28quiff%29+hair+sculpt+hair+cards+reference) |
| Fauxhawk (fauxhawk) | crista central suave | largura e altura | lateral curta | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Fauxhawk+%28fauxhawk%29+hair+sculpt+hair+cards+reference) |
| Cornrows (cornrows) | guias trançadas aderentes | quantidade e partição | contato scalp | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Cornrows+%28cornrows%29+hair+sculpt+hair+cards+reference) |
| Locs (locs) | guias cilíndricas afuniladas | diâmetro, densidade | interseções entre mechas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Locs+%28locs%29+hair+sculpt+hair+cards+reference) |
| Space buns (space_buns) | dois núcleos com guias enroladas | posição e volume | raiz e chapéu | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Space+buns+%28space_buns%29+hair+sculpt+hair+cards+reference) |
| Half updo (half_updo) | topo amarrado, nuca solta | fração presa, altura | duas camadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Half+updo+%28half_updo%29+hair+sculpt+hair+cards+reference) |
| Curto cacheado (short_curly) | clumps curtos espirais | raio e densidade | silhueta distinta | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Curto+cacheado+%28short_curly%29+hair+sculpt+hair+cards+reference) |
| Trança única (single_braid) | trajetória trançada central | tensão, diâmetro, comprimento | costas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Tran%C3%A7a+%C3%BAnica+%28single_braid%29+hair+sculpt+hair+cards+reference) |
| Pixie (pixie) | coroa curta assimétrica | direção e franja | orelhas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Pixie+%28pixie%29+hair+sculpt+hair+cards+reference) |
| Ondulado médio (wavy_shoulder) | guias de ombro com onda | onda e comprimento | ombros | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Ondulado+m%C3%A9dio+%28wavy_shoulder%29+hair+sculpt+hair+cards+reference) |
| Afro (curly_afro) | envelope radial de clumps | forma, densidade, shrinkage | orçamento e cobertura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Afro+%28curly_afro%29+hair+sculpt+hair+cards+reference) |
| Rabo (ponytail) | raízes convergentes e guia longa | altura tie, volume | dinâmica mochila | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Rabo+%28ponytail%29+hair+sculpt+hair+cards+reference) |
| Coque alto (high_bun) | guias convergentes e núcleo | raio, posição | fixação | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Coque+alto+%28high_bun%29+hair+sculpt+hair+cards+reference) |
| Coques duplos (twin_buns) | dois núcleos laterais | assimetria, separação | orelhas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Coques+duplos+%28twin_buns%29+hair+sculpt+hair+cards+reference) |
| Tranças duplas (braids) | dois feixes trançados | comprimento bilateral, tensão | ombro e peito | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Tran%C3%A7as+duplas+%28braids%29+hair+sculpt+hair+cards+reference) |
| Topete (pompadour) | guias curvadas para trás | altura, roll | teste de perfil | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Topete+%28pompadour%29+hair+sculpt+hair+cards+reference) |
| Moicano (mohawk) | crista longitudinal | largura, altura | linha lateral | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Moicano+%28mohawk%29+hair+sculpt+hair+cards+reference) |
| Undercut (undercut) | laterais raspadas, topo solto | fade, comprimento topo | transição de densidade | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Undercut+%28undercut%29+hair+sculpt+hair+cards+reference) |
| Mullet (mullet) | topo curto, nuca longa | contraste comprimento | pescoço | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Mullet+%28mullet%29+hair+sculpt+hair+cards+reference) |
| Puffs afro (afro_puffs) | agregados presos | quantidade, raio | ancoragem | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Puffs+afro+%28afro_puffs%29+hair+sculpt+hair+cards+reference) |
| Coque despojado (messy_bun) | núcleo enrolado e fios soltos | flyaways, irregularidade | cabelo x rosto | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Coque+despojado+%28messy_bun%29+hair+sculpt+hair+cards+reference) |
| Twists (twists) | pares de curvas torcidas | voltas, diâmetro | cachos não se fundem | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Twists+%28twists%29+hair+sculpt+hair+cards+reference) |
| Bob cacheado (bob_curly) | guias curtas espiraladas | raio e encolhimento | olhos e maxilar | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Bob+cacheado+%28bob_curly%29+hair+sculpt+hair+cards+reference) |
| Careca (bald) | nenhuma malha capilar | brilho scalp | sem geração fantasma | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Careca+%28bald%29+hair+sculpt+hair+cards+reference) |
| Fade baixo | scalp com gradiente lateral | altura fade | linha de transição | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Fade+baixo+hair+sculpt+hair+cards+reference) |
| Fade alto | laterais quase raspadas | altura e contraste | coroa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Fade+alto+hair+sculpt+hair+cards+reference) |
| Crew cut | topo curto em perfil plano | altura e inclinação | coroa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Crew+cut+hair+sculpt+hair+cards+reference) |
| Flat top | envelope superior plano | largura e quinas | clumps externos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Flat+top+hair+sculpt+hair+cards+reference) |
| Caesar | franja curta frontal | largura e comprimento | sobrancelha | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Caesar+hair+sculpt+hair+cards+reference) |
| French crop | franja texturizada e fade | densidade e laterais | olhos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+French+crop+hair+sculpt+hair+cards+reference) |
| Slick back | guias orientadas para nuca | altura, aderência | cobertura da coroa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Slick+back+hair+sculpt+hair+cards+reference) |
| Curtains | partição central e franjas laterais | abertura e curva | rosto | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Curtains+hair+sculpt+hair+cards+reference) |
| Franja reta | zona frontal com borda regular | comprimento e densidade | pálpebras | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Franja+reta+hair+sculpt+hair+cards+reference) |
| Franja lateral | guias diagonais | ângulo e assimetria | rosto | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Franja+lateral+hair+sculpt+hair+cards+reference) |
| Franja cortina | partição e duas mechas laterais | separação, comprimento | óculos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Franja+cortina+hair+sculpt+hair+cards+reference) |
| Franja repicada | clumps de comprimento variado | variação e ponta | cobertura controlada | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Franja+repicada+hair+sculpt+hair+cards+reference) |
| Rabo baixo | guias para nuca | posição e comprimento | pescoço | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Rabo+baixo+hair+sculpt+hair+cards+reference) |
| Rabo lateral | convergência lateral | lado e altura | ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Rabo+lateral+hair+sculpt+hair+cards+reference) |
| Maria-chiquinha | dois feixes livres | separação e tie | ombros | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Maria-chiquinha+hair+sculpt+hair+cards+reference) |
| Coque baixo | núcleo na nuca | volume e altura | colarinho | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Coque+baixo+hair+sculpt+hair+cards+reference) |
| Coque trançado | trança enrolada em núcleo | voltas e tensão | continuidade | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Coque+tran%C3%A7ado+hair+sculpt+hair+cards+reference) |
| Trança lateral | guia sobre ombro | lado, comprimento | peito e roupa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Tran%C3%A7a+lateral+hair+sculpt+hair+cards+reference) |
| Trança francesa | trança aderente com adição de fios | largura e caminho | scalp | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Tran%C3%A7a+francesa+hair+sculpt+hair+cards+reference) |
| Trança espinha | feixes cruzados em padrão fino | densidade e tensão | taper | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Tran%C3%A7a+espinha+hair+sculpt+hair+cards+reference) |
| Box braids | grade de raízes e tranças independentes | contagem, espessura | orçamento e colisão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Box+braids+hair+sculpt+hair+cards+reference) |
| Locs presas | guias locs convergentes | altura tie, diâmetro | chapéu e nuca | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Locs+presas+hair+sculpt+hair+cards+reference) |
| Afro assimétrico | envelope regional independente | volume por lado | silhueta | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Afro+assim%C3%A9trico+hair+sculpt+hair+cards+reference) |
| Crespo curto natural | clumps pequenos e densos | encolhimento, raio | cobertura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Crespo+curto+natural+hair+sculpt+hair+cards+reference) |
| Cachos em anel | clumps helicoidais definidos | voltas e diâmetro | evitar salsichas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Cachos+em+anel+hair+sculpt+hair+cards+reference) |
| Anime longo | mechas sólidas direcionais e franja | perfil, pontas, divisão | costas e olhos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Anime+longo+hair+sculpt+hair+cards+reference) |
| Anime espetado | clumps angulares em camadas | direção e quantidade | silhueta | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Anime+espetado+hair+sculpt+hair+cards+reference) |
| Anime twin tails | duas guias volumosas | altura e largura | colisão bilateral | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Anime+twin+tails+hair+sculpt+hair+cards+reference) |
| Raspado lateral assimétrico | um lado scalp, outro mechas | lado e contraste | continuidade | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Raspado+lateral+assim%C3%A9trico+hair+sculpt+hair+cards+reference) |
| Top knot | núcleo pequeno e laterais curtas | raio e posição | ancoragem | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+hairstyle+Top+knot+hair+sculpt+hair+cards+reference) |

---

# Contratos de identidades de design — 50 propostas

Os primeiros 25 são a primeira onda de planejamento, os demais expansão. Estilo define gramática de figurino e acessórios, não corpo ou shader. Compartilha ajuste, dimensões, camadas, slots de materiais e parâmetros de ornamento. Cada identidade declara elementos característicos, linguagem formal e parâmetros exclusivos; nenhum item é obrigatório em todos os personagens. A referência é inspiração, não licença para reproduzir assets. Validar a identidade em clay, sem depender exclusivamente da cor.

| Estilo | Gramática e peças | Materiais/paleta sugeridos | Especializações e restrições | Referência visual |
|---|---|---|---|---|
| Casual urbano | camiseta, jeans, tênis, bolsa, jaqueta | algodão, denim, borracha | fit e corte; não impor gênero | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Casual+urbano+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Streetwear | oversize, hoodie, cargo, boné | moletom, nylon, denim | drop shoulder, bolsos, camadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Streetwear+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Executivo | blazer, social, calça, gravata | alfaiataria, couro | lapela, colarinho e vinco | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Executivo+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Esportivo | painéis, jersey, shorts, tênis | malha técnica, borracha | faixas, recortes, decals | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Esportivo+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Medieval | túnicas, gibões, capas, cintos, botas | linho, lã, couro, ferro | amarração, fivelas, costura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Medieval+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| High Fantasy | túnicas, armadura, mantos, cristais | metal, seda, couro, gema | ornamentos e painéis hierárquicos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=High+Fantasy+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Dark Fantasy | armaduras angulares, mantos, tecido gasto | ferro escuro, couro, lã | danos e motivos originais | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Dark+Fantasy+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Élfico | linhas curvas, folhagens, mantos fluidos | madeira, seda, prata | curvas afuniladas e entalhes | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=%C3%89lfico+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Dwarven | placas robustas, geometria angular, cintos | ferro, bronze, couro | espessura e rebites | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Dwarven+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Fairy Fantasy | pétalas, asas, tecidos leves | fibras, seda, brilho | painéis orgânicos e transparência | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Fairy+Fantasy+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Magipunk | equipamento arcano, runas, gemas, placas | latão, cristal, couro | emissão e conectores fictícios | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Magipunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Steampunk | coletes, goggles, casacos, mecanismos | latão, cobre, couro | rebites, tubos e engrenagens decorativas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Steampunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Cyberpunk | techwear, visores, próteses, jaquetas | nylon, polímero, metal | painéis, emissivos seletivos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Cyberpunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Solarpunk | camadas leves, bolsas, acessórios botânicos | linho, madeira, fibras | motivos naturais e tecnologia integrada | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Solarpunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Atompunk | trajes arredondados, visores, uniformes retro | cromo, creme, laranja | arcos, anéis, painéis suaves | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Atompunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Dieselpunk | uniformes industriais, casacos pesados | aço, couro, sarja | ferragens, costuras grossas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Dieselpunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Cassette Futurism | uniformes e dispositivos analógicos | plástico, metal, tecido | botões, ranhuras e telas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Cassette+Futurism+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Clean Futurism | painéis limpos, cortes contínuos | polímero, metal claro | juntas discretas e volumes suaves | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Clean+Futurism+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Industrial Sci-Fi | macacões, placas e equipamento utilitário | metal gasto, tecido técnico | modularidade e conectores | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Industrial+Sci-Fi+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Scrap Punk | peças remendadas e armadura improvisada | sucata, couro, tecido gasto | assimetria e reparos sem destruir fitting | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Scrap+Punk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Biopunk | casca, membranas, enxertos fictícios | orgânico, polímero, quitina | superfícies e placas orgânicas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Biopunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Gótico | silhuetas esguias, rendas, golas e ornamentos | veludo, couro, prata | pontas, motivos e camadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=G%C3%B3tico+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Punk | jaquetas, rebites, correntes, cortes assimétricos | couro, denim, metal | rasgos e ferragens ancoradas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Punk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Explorador | cintos, mochila, botas e bolsos | lona, couro, sarja | compartimentos e alças | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Explorador+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Espacial | trajes integrais, capacetes e juntas | tecido técnico, metal, vidro | anéis e folgas articuladas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Espacial+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Clockpunk | mecanismos ornamentais, coletes, relógios | latão, madeira, couro | engrenagens decorativas, curvas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Clockpunk+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Y2K | volumes plásticos, visores, recortes | plástico, prata, tecido | translucidez e formas arredondadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Y2K+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Art Déco | linhas radiais, geometria escalonada, joias | metal polido, seda | simetria e leques | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Art+D%C3%A9co+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Art Nouveau | ornamentos botânicos, curvas sinuosas | cobre, seda, madeira | sweeps e motivos florais | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Art+Nouveau+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Barroco | mangas e golas volumosas, bordados | veludo, dourado, seda | pregas e ornamentação seletiva | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Barroco+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Rococó | curvas leves, laços e tecidos finos | seda, tons pastéis | laços, rendas e painéis | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Rococ%C3%B3+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Antiguidade clássica | túnicas drapeadas, sandálias, broches | linho, bronze | drapeado e fixação | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Antiguidade+cl%C3%A1ssica+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Egípcio antigo inspirado | colares largos, painéis e faixas | linho, ouro, cerâmica | ornamento geométrico; pesquisa histórica | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Eg%C3%ADpcio+antigo+inspirado+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Nórdico histórico inspirado | mantos, túnicas e cintos | lã, couro, ferro | tramas e fivelas; distinguir fantasia | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=N%C3%B3rdico+hist%C3%B3rico+inspirado+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Japão feudal inspirado | painéis, faixas, armadura lamelar | seda, tecido, metal | obi, manga, placas; pesquisa histórica | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Jap%C3%A3o+feudal+inspirado+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Pirata | casacos, botas, cintos, chapéus | couro, tecido, metal | lapelas, fivelas e camadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Pirata+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Circense | figurinos expressivos, golas e padrões | veludo, algodão, metal | contrastes e formas de leitura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Circense+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Aquático/Atlante | membranas, escamas, joias marinhas | coral fictício, metal, tecido | curvas e transparência | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Aqu%C3%A1tico%2FAtlante+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Desértico | tecido leve, capas, faixas, bolsas | linho, couro | drapeado e ventilação visual | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Des%C3%A9rtico+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Polar | casacos acolchoados, gorros e botas | lã, nylon, pelagem | volume e camadas térmicas estilizadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Polar+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Vitoriano | coletes, colarinhos e saias/casacos | lã, seda, couro | botões, golas e pregas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Vitoriano+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Western | botas, chapéu e colete | couro, denim, tecido | aba, franja e fivela | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Western+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Militar fictício | uniformes, bolsos e proteções | sarja, nylon, metal | painéis e insígnias originais | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Militar+fict%C3%ADcio+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Industrial contemporâneo | macacão, luvas, capacete | lona, borracha, metal | reforços e fechos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Industrial+contempor%C3%A2neo+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Acadêmico | cardigã, camisa, saia/calça, bolsa | lã, algodão, couro | gola e camadas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Acad%C3%AAmico+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Boho | camadas soltas, franjas e padrões | linho, algodão, madeira | drapeado e ornamento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Boho+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Minimalista | cortes limpos e poucos elementos | algodão, couro, metal | proporção e acabamento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Minimalista+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Rústico | tecidos grossos, botas e bolsas | lã, linho, couro | textura e costura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=R%C3%BAstico+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Horror estilizado | roupas deterioradas e volumes assimétricos | tecido gasto, metal | danos e silhueta sem gore obrigatório | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Horror+estilizado+stylized+game+character+costume+design+3d+concept+outfit+reference) |
| Mecânico modular | placas, juntas e painéis articulados | metal, polímero | envelopes rígidos e capabilities | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=Mec%C3%A2nico+modular+stylized+game+character+costume+design+3d+concept+outfit+reference) |

---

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

---

# Contratos de vestuário e calçados

Cada linha é uma família ou variante construtiva proposta; IDs legados são preservados pelo adaptador. Herda dimensões, material, folga, camada, deformação e regras do capítulo 06. A diferença deve existir na silhueta e nos componentes, não apenas em cores. As linhas representam catálogo de implementação, não contagem de geradores. Peças inferiores e integrais devem passar pelo solver dinâmico; detalhes aderentes são ancorados na superfície final. A coluna teste define o risco específico; aplicar também G2–G5/G8/G10. Materiais são defaults editáveis.

| Família/variante | Peças e construção | Parâmetros exclusivos | Materiais sugeridos | Teste específico | Referência visual |
|---|---|---|---|---|---|
| Camiseta básica (tshirt) | frente/costas, gola circular, mangas | decote, comprimento, abertura da manga | algodão | ombro e tuck | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camiseta+b%C3%A1sica+%28tshirt%29+garment+model+seams+pattern+reference) |
| Camiseta justa | painéis contornados, manga justa | elasticidade, folga regional | malha stretch | cotovelo e busto | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camiseta+justa+garment+model+seams+pattern+reference) |
| Camiseta oversized | ombro caído, mangas largas | drop do ombro, largura, comprimento | algodão grosso | silhueta não tubular | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camiseta+oversized+garment+model+seams+pattern+reference) |
| Camiseta gola V | decote em V e viés | profundidade V, ângulo | algodão | borda do decote | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camiseta+gola+V+garment+model+seams+pattern+reference) |
| Regata (tank) | cavas abertas, alças | largura de alça, profundidade de cava | malha | axila e busto | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Regata+%28tank%29+garment+model+seams+pattern+reference) |
| Cropped | barra acima da cintura | altura da barra, ajuste | algodão | pele visível não ocultada | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cropped+garment+model+seams+pattern+reference) |
| Polo | gola, vista e botões | altura gola, vista, abertura | piquê | gola segue decote | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Polo+garment+model+seams+pattern+reference) |
| Camisa social (shirt) | frentes abertas, gola, punhos, pala | comprimento da vista, colarinho, punhos | popeline | abertura sem serrilhado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camisa+social+%28shirt%29+garment+model+seams+pattern+reference) |
| Camisa flanela | painéis, bolsos e punhos | xadrez, bolso, ajuste | flanela | alinhamento do padrão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camisa+flanela+garment+model+seams+pattern+reference) |
| Camisa havaiana | gola aberta, manga curta | largura de gola, estampa | viscose | continuidade de UV | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camisa+havaiana+garment+model+seams+pattern+reference) |
| Camisa militar | bolsos com flap, ombreiras | quantidade de bolsos, abas | sarja | bolsos acompanham torso | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camisa+militar+garment+model+seams+pattern+reference) |
| Camisa esportiva (sport_jersey) | painéis contrastantes, gola, decal | número, faixas e gola | tecido técnico | decal e flexão | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Camisa+esportiva+%28sport_jersey%29+garment+model+seams+pattern+reference) |
| Suéter (sweater) | malha, gola e punhos | trama, espessura da barra | lã | punho não flutua | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Su%C3%A9ter+%28sweater%29+garment+model+seams+pattern+reference) |
| Cardigã | frentes abertas com botões | comprimento, vista | tricô | abertura e camada interna | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cardig%C3%A3+garment+model+seams+pattern+reference) |
| Moletom (hoodie) | capuz, bolso canguru, punhos | volume capuz, cordão | moletom | capuz x cabelo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Moletom+%28hoodie%29+garment+model+seams+pattern+reference) |
| Moletom com zíper | capuz, frente aberta, zíper | estado do fecho | moletom | camada interna visível | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Moletom+com+z%C3%ADper+garment+model+seams+pattern+reference) |
| Gola alta | colarinho alongado | altura e dobra | malha | pescoço e cabeça | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Gola+alta+garment+model+seams+pattern+reference) |
| Colete social (vest) | painéis ajustados, botões | decote, ajuste, número botões | tecido alfaiataria | camisa inferior | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Colete+social+%28vest%29+garment+model+seams+pattern+reference) |
| Colete utilitário | painéis, bolsos, alças | distribuição bolsos, fivelas | nylon | camada e bolso | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Colete+utilit%C3%A1rio+garment+model+seams+pattern+reference) |
| Colete acolchoado | canais de enchimento, gola | número de canais, puff | nylon | volume sem invadir braço | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Colete+acolchoado+garment+model+seams+pattern+reference) |
| Colete de couro | frentes, bordas e ferragens | abertura, rebites | couro | encaixe com camiseta | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Colete+de+couro+garment+model+seams+pattern+reference) |
| Jaqueta jeans | pala, bolsos, costuras, punho | desbotamento, botões | denim | axila e costura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jaqueta+jeans+garment+model+seams+pattern+reference) |
| Jaqueta bomber | manga volumosa, punho e cós elástico | volume manga, comprimento | nylon | ombro e dobra | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jaqueta+bomber+garment+model+seams+pattern+reference) |
| Jaqueta biker | lapela assimétrica, zíper diagonal | ângulo do fecho, lapela | couro | camadas e abertura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jaqueta+biker+garment+model+seams+pattern+reference) |
| Jaqueta militar | gola, bolsos cargo, ombreira | bolsos, patches | sarja | aceno com bolso | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jaqueta+militar+garment+model+seams+pattern+reference) |
| Jaqueta varsity | mangas contrastantes, punhos | listras, botões | lã/couro | junção manga | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jaqueta+varsity+garment+model+seams+pattern+reference) |
| Corta-vento | painéis leves, capuz | capuz, ajuste de barra | nylon | colisão do capuz | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Corta-vento+garment+model+seams+pattern+reference) |
| Blazer | lapelas, ombros, bolsos | notch, fechamento, comprimento | alfaiataria | gola e ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Blazer+garment+model+seams+pattern+reference) |
| Sobretudo (coat) | painéis longos, abertura e lapelas | comprimento, fenda, cinto | lã | pernas na corrida | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Sobretudo+%28coat%29+garment+model+seams+pattern+reference) |
| Trench coat | lapelas, abas, cinto, dupla vista | fenda, fivelas, extensão | gabardine | cinto e barra dinâmica | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Trench+coat+garment+model+seams+pattern+reference) |
| Parka | capuz, forro, bolsos | volume, comprimento, pelúcia | nylon | capuz e mochila | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Parka+garment+model+seams+pattern+reference) |
| Casaco acolchoado | painéis e canais | puff e segmentação | nylon | ombro e camada | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Casaco+acolchoado+garment+model+seams+pattern+reference) |
| Casaco de pele estilizada | volume de gola e borda | densidade, comprimento fibra | pelagem/couro | gola x cabelo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Casaco+de+pele+estilizada+garment+model+seams+pattern+reference) |
| Calça clássica (pants) | painéis de perna, cós, fecho | corte, comprimento, barra | algodão | virilha e joelho | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cal%C3%A7a+cl%C3%A1ssica+%28pants%29+garment+model+seams+pattern+reference) |
| Jeans (jeans) | pala traseira, bolsos, costura | lavagem, corte, cós | denim | tuck e padrões | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jeans+%28jeans%29+garment+model+seams+pattern+reference) |
| Skinny | perna justa e elasticidade | folga de joelho e tornozelo | stretch | flexão sem colapso | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Skinny+garment+model+seams+pattern+reference) |
| Baggy | perna larga e pregas | largura, acúmulo barra | denim | pernas não cruzam | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Baggy+garment+model+seams+pattern+reference) |
| Flare | alargamento inferior | início do flare, largura | denim | sapato e barra | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Flare+garment+model+seams+pattern+reference) |
| Calça cargo (cargo_pants) | bolsos laterais, reforços | posição, flap, volume | sarja | bolso segue coxa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cal%C3%A7a+cargo+%28cargo_pants%29+garment+model+seams+pattern+reference) |
| Jogger (joggers) | cós elástico, punho | elasticidade, afunilamento | malha | tornozelo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jogger+%28joggers%29+garment+model+seams+pattern+reference) |
| Calça social | pregas, vinco e bolsos | número pregas, cintura | alfaiataria | sentar e cós | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cal%C3%A7a+social+garment+model+seams+pattern+reference) |
| Calça militar | painéis, reforços e passantes | joelheira, bolso | ripstop | joelho e armadura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cal%C3%A7a+militar+garment+model+seams+pattern+reference) |
| Legging | malha justa contínua | compressão, cintura | stretch | skin weights precisos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Legging+garment+model+seams+pattern+reference) |
| Calça rasgada | aberturas de contorno explícito | posição e tamanho rasgos | denim | pele visível correta | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cal%C3%A7a+rasgada+garment+model+seams+pattern+reference) |
| Shorts (shorts) | painéis curtos e bainha | comprimento, abertura | algodão | coxas e barra | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Shorts+%28shorts%29+garment+model+seams+pattern+reference) |
| Bermuda | perna até joelho | comprimento e bolsos | sarja | joelho | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Bermuda+garment+model+seams+pattern+reference) |
| Short jeans | bolsos e barra dobrada | dobras, lavagem | denim | coxa e cintura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Short+jeans+garment+model+seams+pattern+reference) |
| Short esportivo | painel leve e recorte lateral | fenda, elástico | tecido técnico | corrida | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Short+esportivo+garment+model+seams+pattern+reference) |
| Saia curta (skirt_short) | painéis da cintura até barra | rodagem, comprimento | algodão | corrida e cobertura | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Saia+curta+%28skirt_short%29+garment+model+seams+pattern+reference) |
| Saia longa (skirt_long) | painéis longos e guias | fenda, rodagem | linho/seda | pernas durante run | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Saia+longa+%28skirt_long%29+garment+model+seams+pattern+reference) |
| Saia lápis | painéis estreitos com fenda | ajuste, altura da fenda | alfaiataria | amplitude da passada | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Saia+l%C3%A1pis+garment+model+seams+pattern+reference) |
| Saia plissada | pregas orientadas por molde | quantidade, profundidade | tecido firme | pregas sem cruzar | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Saia+plissada+garment+model+seams+pattern+reference) |
| Saia rodada | painéis radiais | amplitude, número painéis | algodão | gravidade e giro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Saia+rodada+garment+model+seams+pattern+reference) |
| Kilt | painéis sobrepostos e fivela | pregas, tartan | lã | tuck e fivela | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Kilt+garment+model+seams+pattern+reference) |
| Saia assimétrica | barra variável por ângulo | offset de comprimento | tecido leve | lado independente | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Saia+assim%C3%A9trica+garment+model+seams+pattern+reference) |
| Vestido casual (dress) | corpete, cintura e saia | decote, manga, rodagem | algodão | transição torso-saia | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Vestido+casual+%28dress%29+garment+model+seams+pattern+reference) |
| Vestido longo (dress_long) | painéis inferiores longos e guias | fenda, caimento | seda | bake dinâmico | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Vestido+longo+%28dress_long%29+garment+model+seams+pattern+reference) |
| Vestido justo | painéis contornados | elasticidade, abertura | stretch | quadril e corrida | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Vestido+justo+garment+model+seams+pattern+reference) |
| Vestido rodado | corpete e saia radial | volume e pregas | algodão | giro e sombra | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Vestido+rodado+garment+model+seams+pattern+reference) |
| Vestido social | painéis, lapela/decote e fenda | comprimento, fenda | seda/veludo | pontos de contato | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Vestido+social+garment+model+seams+pattern+reference) |
| Vestido medieval | corpete, saia, mangas amplas | cinto, manga sino | linho | mangas e capa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Vestido+medieval+garment+model+seams+pattern+reference) |
| Macacão (overall_top/overalls) | peitoral, alças, calça, bolso | altura peitoral, alças | denim | abdômen extremo e alças | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Macac%C3%A3o+%28overall_top%2Foveralls%29+garment+model+seams+pattern+reference) |
| Macacão técnico | peça integral, fecho, painéis | reforços e zíper | tecido técnico | flexão de corpo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Macac%C3%A3o+t%C3%A9cnico+garment+model+seams+pattern+reference) |
| Jardineira curta | peitoral e short | altura alça, comprimento | denim | apoio no ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Jardineira+curta+garment+model+seams+pattern+reference) |
| Traje espacial | peça pressurizada, juntas e anéis | volume, conectores | tecido técnico | capacete e luvas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Traje+espacial+garment+model+seams+pattern+reference) |
| Uniforme de trabalho | peças integrais ou separadas | bolsos, logotipo | sarja | carregar e agachar | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Uniforme+de+trabalho+garment+model+seams+pattern+reference) |
| Túnica (tunic) | painéis longos, decote | fendas laterais, cinto | linho | saia e pernas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+T%C3%BAnica+%28tunic%29+garment+model+seams+pattern+reference) |
| Tabardo | painéis frontal/traseiro, abertura lateral | comprimento, emblema | tecido firme | cinto e capa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Tabardo+garment+model+seams+pattern+reference) |
| Gibão | corpete ajustado, fechamento | manga e amarração | couro/tecido | ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Gib%C3%A3o+garment+model+seams+pattern+reference) |
| Robe | painéis cruzados, cinto | sobreposição, manga | tecido leve | fechamento e movimento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Robe+garment+model+seams+pattern+reference) |
| Quimono estilizado | painéis retangulares, manga ampla, obi | largura manga, faixa | seda/algodão | braço e faixa | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Quimono+estilizado+garment+model+seams+pattern+reference) |
| Toga estilizada | drapeado e ancoragens | comprimento, pregas | linho | fixação e dinâmica | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Toga+estilizada+garment+model+seams+pattern+reference) |
| Peitoral (armor_chest) | placas curvas e tiras | espessura, bevel, segmentação | metal | torso e ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Peitoral+%28armor_chest%29+garment+model+seams+pattern+reference) |
| Cota de malha | casca flexível e padrão de elos | escala elo, cobertura | metal/tecido | não gerar cada elo no LOD baixo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Cota+de+malha+garment+model+seams+pattern+reference) |
| Armadura de couro | painéis rígidos leves, costura | placas e fivelas | couro | flexão e ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Armadura+de+couro+garment+model+seams+pattern+reference) |
| Armadura lamelar | placas sobrepostas | quantidade, overlap | metal/couro | mobilidade e contato autorizado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Armadura+lamelar+garment+model+seams+pattern+reference) |
| Ombreira integrada | placa com articulação | posição, ângulo, segmentos | metal | elevação braço | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Ombreira+integrada+garment+model+seams+pattern+reference) |
| Grevas integradas | placas tibiais e tiras | altura e overlap | metal | joelho e bota | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Grevas+integradas+garment+model+seams+pattern+reference) |
| Capa curta | painel dorsal e fecho | largura, comprimento | lã | ombro | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Capa+curta+garment+model+seams+pattern+reference) |
| Capa longa | painéis dorsais com guias | fenda, amplitude | tecido | pernas e bake | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Capa+longa+garment+model+seams+pattern+reference) |
| Manto com capuz | capa e capuz separado | capuz, fecho | tecido | cabelo e mochila | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Manto+com+capuz+garment+model+seams+pattern+reference) |
| Capa rasgada | contorno irregular, fendas | amplitude de dano | tecido | sem faces degeneradas | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Capa+rasgada+garment+model+seams+pattern+reference) |
| Agasalho | jaqueta e calça combinadas | painéis contrastantes | tecido técnico | movimento coordenado | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Agasalho+garment+model+seams+pattern+reference) |
| Uniforme escolar | camisa, gravata, saia/calça | gola, emblema | tecido | tuck e acessórios | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Uniforme+escolar+garment+model+seams+pattern+reference) |
| Roupa de treino | regata, short/legging | elasticidade, painéis | stretch | agachamento | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Roupa+de+treino+garment+model+seams+pattern+reference) |
| Traje de corrida | painéis ajustados | recortes, zíper | tecido técnico | corrida | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Traje+de+corrida+garment+model+seams+pattern+reference) |
| Tênis (sneakers) | sola, cabedal, língua, ilhós | altura sola, cadarço | borracha/tecido | contato solo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+T%C3%AAnis+%28sneakers%29+garment+model+seams+pattern+reference) |
| Botas (boots) | cano, sola e fecho | altura, largura cano | couro | tornozelo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Botas+%28boots%29+garment+model+seams+pattern+reference) |
| Tênis cano alto (high_tops) | cabedal alto, cadarço | altura cano | tecido | flexão tornozelo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+T%C3%AAnis+cano+alto+%28high_tops%29+garment+model+seams+pattern+reference) |
| Coturno (combat_boots) | sola robusta, língua, ilhós | tread, reforço | couro/borracha | bainha calça | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Coturno+%28combat_boots%29+garment+model+seams+pattern+reference) |
| Mocassim (loafers) | cabedal baixo, costura | abertura, pala | couro | pé e peito do pé | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Mocassim+%28loafers%29+garment+model+seams+pattern+reference) |
| Sandália (sandals) | sola e tiras | posição tiras, fivela | couro/borracha | dedos visíveis | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Sand%C3%A1lia+%28sandals%29+garment+model+seams+pattern+reference) |
| Sapato social | biqueira e sola fina | perfil bico, cadarço | couro | passada | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Sapato+social+garment+model+seams+pattern+reference) |
| Bota de cano longo | cano até joelho, fecho | altura, diâmetro | couro | joelho e saia | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Bota+de+cano+longo+garment+model+seams+pattern+reference) |
| Bota de plataforma | sola alta | altura, inclinação | borracha | ajuste de solo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Bota+de+plataforma+garment+model+seams+pattern+reference) |
| Sapato de salto | sola, salto e cabedal | altura/posição salto | couro | rig e contato plantar | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Sapato+de+salto+garment+model+seams+pattern+reference) |
| Chinelo | sola e tira | largura tira | borracha | apoio e dedos | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Chinelo+garment+model+seams+pattern+reference) |
| Sapatilha | cabedal baixo e sola | abertura, laço | tecido | pé estreito/largo | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Sapatilha+garment+model+seams+pattern+reference) |
| Greva/calçado de armadura | placas, sola, juntas | segmentos e overlap | metal | movimento do pé | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Greva%2Fcal%C3%A7ado+de+armadura+garment+model+seams+pattern+reference) |
| Descalço (barefoot) | malha anatômica contínua | dedos, arco, largura | pele | sem peça fantasma | [Pesquisa visual](https://www.google.com/search?tbm=isch&q=stylized+3d+game+character+clothing+Descal%C3%A7o+%28barefoot%29+garment+model+seams+pattern+reference) |
