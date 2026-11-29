# PolyForge Studio

Gerador procedural e modular de personagens 3D estilizados para jogos, prototipagem e criação de assets. O PolyForge Studio permite construir, personalizar, visualizar, animar e exportar personagens diretamente no navegador, utilizando Three.js e TypeScript.

O projeto é mantido no repositório `charscraft`. A geração geométrica atual é feita por código, sem depender de uma biblioteca externa de modelos 3D.

![Prévia do personagem Explorador](verify-r1-explorador.png)

*Captura de verificação existente no repositório. As imagens representam o estado de desenvolvimento, não uma promessa de qualidade final.*

| Alquimista | Estilista | Voxel |
| --- | --- | --- |
| ![Alquimista](verify-r1-alquimista.png) | ![Estilista](verify-r1-estilista.png) | ![Voxel](verify-r1-voxel.png) |

## Funcionalidades

- Geração determinística por seed, randomização com bloqueios de parâmetros e regras de compatibilidade.
- Personalização de proporções corporais, cabeça, olhos, expressões, cabelos, roupas, calçados e acessórios.
- Cabelo procedural low-poly por **cards com textura alpha**, camadas sobrepostas, base de raiz texturizada (sem careca em nenhum formato de cabeça), franjas e baby-hairs com pontas irregulares; ondas/espirais reais e cortes como lob, shag, wolf cut, buzz, quiff, fauxhawk, cornrows, locs, twists, mullet, bob cacheado, puffs afro, coque despojado, space buns e half updo.
- Física de cabelo com gravidade, ondulação viajante e brisa no idle, raiz fixa e pontas amortecidas.
- Bonés, chapéus, tocas e boinas escondem apenas a região superior coberta; cabelo, franjas e fios fora do chapéu continuam visíveis.
- Rosto com controles de órbitas, maçãs do rosto, filtro labial, íris, pupila, cílios, sobrancelhas, lábios, sardas, cicatrizes e maquiagem; piscar físico funciona em olhos 3D e 2D/textura.
- Estilo geométrico ativo: **High Quality Low Poly**. **Voxel / Blocky** permanece preservado no código, nos presets e na exportação, mas está temporariamente desativado na interface.
- Presets de personagens, paletas harmoniosas, presets personalizados e persistência local.
- Histórico de alterações com desfazer e refazer.
- Viewport interativo com vistas frontal, lateral, traseira, superior, três quartos e close facial.
- Materiais e texturas procedurais; shaders Standard, Hand Painted, Toon, Clay, MatCap e variantes retrô PS1/N64, entre outros.
- Esqueleto hierárquico, poses e animações, incluindo idle, caminhada, corrida, aceno e salto. Novos personagens, seeds e randomizações começam com **idle reproduzindo**.
- Exportação de modelos 3D, configurações JSON, capturas PNG e atlas facial.

> **Estado atual:** protótipo funcional em evolução. A anatomia, a continuidade das malhas, os encaixes, o sombreamento e a qualidade da exportação ainda precisam de refinamento. A hierarquia de ossos atual utiliza principalmente peças rígidas vinculadas a ossos; não deve ser confundida com skinning contínuo de produção.

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Interface | React 19, Tailwind CSS 4 |
| Linguagem | TypeScript |
| Motor 3D | Three.js (faixa declarada ^0.187.0) |
| Build e servidor de desenvolvimento | Vite |
| Gerenciamento de dependências | Bun (lockfile versionado) |
| Testes existentes | Node test runner com TypeScript via tsx |

## Executar localmente

Pré-requisitos: Git, Bun e um navegador com WebGL. Utilize uma versão atual do runtime compatível com as dependências declaradas em `package.json`. Para clonar o repositório privado, é necessário ter acesso autorizado ao GitHub.

```bash
git clone https://github.com/raillen/charscraft.git
cd charscraft
bun install
bun run dev
```

Abra [http://localhost:3000](http://localhost:3000). O script de desenvolvimento usa a porta 3000 e escuta em todas as interfaces de rede; não exponha o servidor a redes não confiáveis.

O arquivo [`.env.example`](.env.example) documenta que a geração é totalmente local e não requer chaves de API. Não coloque credenciais em arquivos versionados nem em código entregue ao navegador.

### Comandos

| Comando | Finalidade |
| --- | --- |
| `bun run dev` | Servidor de desenvolvimento |
| `bun run lint` | Verificação de tipos com TypeScript (`strict`) |
| `bun run typecheck` | Alias explícito para `tsc --noEmit` |
| `bun run test` | Testes unitários com o runner Node + tsx |
| `bun run build` | Build de produção em dist/ |
| `bun run preview` | Visualizar o build localmente |
| `bun run clean` | Limpar artefatos de build (`dist/`) |

Os testes cobrem determinismo do PRNG, locks, histórico, validação de schema, regras de configuração, geometria, skinning, shaders e cabelo:

```bash
bun run test
```

## Como utilizar

1. Escolha o estilo geométrico no painel de propriedades.
2. Aplique um preset, informe uma seed ou utilize Randomizar.
3. Ajuste corpo, rosto, cabelo, vestuário e acessórios.
4. Bloqueie os parâmetros que deseja preservar em novas randomizações.
5. Inspecione o resultado em diferentes ângulos, materiais, iluminações e poses.
6. Salve um preset ou exporte o personagem pelo menu Exportar.

A seed reproduz a randomização sob a mesma versão do gerador, configuração de entrada e bloqueios. A versão atual do gerador é **3**: cada módulo (corpo, cabeça, rosto, olhos, cabelo, roupa, calçado e acessórios) consome um stream de PRNG próprio derivado da seed, e o corpo/figurino são orientados por arquétipos de silhueta e temas de cor. Isso impede que mudar o cabelo altere as roupas, por exemplo. Para reprodução completa, conserve também o JSON do personagem (que registra `generatorVersion`) e a revisão do código.

## Exportação

| Formato | Uso |
| --- | --- |
| GLB | Arquivo binário glTF para engines e ferramentas 3D |
| glTF | Representação glTF em JSON |
| OBJ | Geometria estática |
| JSON | Configuração do personagem e seed |
| PNG | Captura do viewport |
| Atlas facial PNG | Textura facial de referência gerada proceduralmente |

O exportador oferece opções de escala, materiais, otimização de geometria e inclusão de animações conforme o formato. Shaders GLSL personalizados são convertidos para materiais PBR compatíveis durante a exportação; portanto, a aparência em outra ferramenta pode diferir do viewport. Valide a geometria, materiais e animações no software de destino antes de uso em produção.

## Arquitetura

```text
src/
├── App.tsx                      # Composição da interface e integração dos hooks
├── components/
│   ├── inspector/               # Shell do inspetor + uma seção por accordion
│   ├── controls/                # Primitivas de formulário (slider, cor, select...)
│   ├── InspectorPanel.tsx       # Barrel de compatibilidade
│   ├── InspectorControls.tsx    # Barrel de compatibilidade
│   ├── TopToolbar.tsx
│   ├── ViewportOverlay.tsx
│   ├── ExportModal.tsx
│   ├── ShortcutsModal.tsx
│   └── ThumbnailIcon.tsx
├── hooks/                       # useNotice, useInspectorResize, atalhos, persistência
├── dev/
│   └── studioTestHarness.ts     # Harness determinístico para regressão visual
├── core/
│   ├── catalog.ts               # Catálogos, presets e valores padrão
│   ├── prng.ts                  # Seeds, streams por módulo e compatibilidade
│   ├── archetypes.ts            # Arquétipos de silhueta e temas de figurino
│   ├── schema.ts                # Validação de JSON/presets/estado persistido
│   ├── configUpdate.ts          # Patches imutáveis, paletas e regras de shader
│   ├── faceExpression.ts        # Expressão → boca/sobrancelha
│   ├── exportDefaults.ts        # Opções padrão de exportação
│   ├── history.ts               # Undo/redo
│   ├── math.ts                  # clamp/arredondamento compartilhados
│   └── storage.ts               # Persistência local
├── engine/
│   ├── builders/                # Montagem por slot (corpo, cabeça, roupas, acessórios)
│   ├── garments/                # Cobertura corporal e fitting de vestuário
│   ├── geometry/                # Lofts, torso, membros, cabeça, olhos, mãos, sapatos
│   ├── hair/                    # Casca craniana, mechas e estilos isolados
│   ├── shaders/                 # GLSL, materiais, uniformes e contorno
│   ├── textures/                # Face, tecido, bump e texturas de estúdio
│   ├── anatomy/                 # Métricas, landmarks, superfície e skinning
│   ├── characterBuilder.ts      # Orquestrador da montagem modular
│   ├── geometryHelpers.ts       # Barrel de compatibilidade
│   ├── rigSystem.ts             # Hierarquia de ossos, poses e animações
│   ├── shaderSystem.ts          # Barrel de compatibilidade
│   ├── textureGenerator.ts      # Barrel de compatibilidade
│   ├── viewportEngine.ts        # Câmeras, iluminação e renderização
│   ├── dispose.ts               # Liberação de geometrias/materiais
│   ├── sceneStats.ts            # Contagem de malhas e materiais
│   └── exporters.ts             # Exportação de assets
└── types/
    └── character.ts             # CharacterConfig e demais contratos
```

Convenções principais:

- `types/` é o contrato compartilhado; `core/` contém regras puras e serialização; `engine/` não importa componentes React.
- Entradas externas (JSON importado, presets e `localStorage`) passam por `core/schema.ts` antes de chegar ao estado.
- Barrels preservam caminhos históricos (`geometryHelpers`, `shaderSystem`, `textureGenerator`, `InspectorPanel`, `InspectorControls`), então módulos novos devem importar diretamente do arquivo específico.

Fluxo de geração:

```mermaid
flowchart TD
    A["Interface / presets / seed"] --> B["CharacterConfig + PRNG"]
    B --> C["Métricas corporais e rig"]
    C --> D["Geometrias e montagem modular"]
    B --> E["Texturas e materiais"]
    E --> D
    D --> F["Viewport Three.js"]
    D --> G["Exportadores"]
```

## Desenvolvimento e qualidade

A próxima etapa é elevar a qualidade dos personagens sem perder a modularidade, o determinismo e a independência de assets externos. Prioridades:

- Eliminar artefatos de sombreamento e textura.
- Refinar lofts, normais e articulações.
- Criar landmarks faciais derivados da superfície.
- Integrar massas capilares e mechas.
- Desenvolver roupas específicas com cobertura e folga.
- Validar animações, desempenho e exportação por regressão visual.

O diagnóstico técnico, as propostas de implementação, os trechos de código e os critérios de aceitação estão no **[Guia de melhorias e roadmap técnico](docs/GUIA_DE_MELHORIAS.md)**.

Para contribuir, prefira alterações pequenas e verificáveis, preservando a compatibilidade com os estilos, presets, seeds e formatos existentes. Inclua capturas antes/depois e resultados dos testes relevantes nas pull requests.

### Padrões de código

- TypeScript em modo `strict`, com `noUnusedLocals` e `noUnusedParameters`; não use `any`.
- Um componente ou módulo por arquivo, com nomes que descrevem a responsabilidade.
- Funções puras para regras de domínio (`core/`) e efeitos isolados em hooks.
- Toda entrada externa é validada em `core/schema.ts`; nunca presuma que o JSON do usuário tem todas as seções.
- Recursos Three.js devem ser liberados (`geometry.dispose()`, `material.dispose()`) e texturas compartilhadas passam pelo cache central.
- Preserve o determinismo: qualquer aleatoriedade usa `SeededRandom`, nunca `Math.random` no gerador.
- `bun run lint`, `bun run test` e `bun run build` devem passar antes de abrir um PR.

## Licença

Não foi identificado um arquivo de licença na revisão consultada. Nenhuma licença de código aberto é presumida; consulte o responsável pelo repositório sobre direitos de uso e distribuição.
