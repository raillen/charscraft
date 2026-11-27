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
- Dois estilos geométricos: **High Quality Low Poly** e **Voxel / Blocky**.
- Presets de personagens, paletas harmoniosas, presets personalizados e persistência local.
- Histórico de alterações com desfazer e refazer.
- Viewport interativo com vistas frontal, lateral, traseira, superior, três quartos e close facial.
- Materiais e texturas procedurais; shaders Standard, Hand Painted, Toon, Clay, MatCap e variantes retrô PS1/N64, entre outros.
- Esqueleto hierárquico, poses e animações, incluindo idle, caminhada, corrida, aceno e salto.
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

O arquivo [`.env.example`](.env.example) documenta as variáveis `GEMINI_API_KEY` e `APP_URL` para os ambientes que necessitam delas. A geração geométrica analisada é local; não há indicação de que seja necessário chamar o Gemini a cada geração de personagem. Não coloque credenciais em arquivos versionados nem em código entregue ao navegador.

### Comandos

| Comando | Finalidade |
| --- | --- |
| `bun run dev` | Servidor de desenvolvimento |
| `bun run lint` | Verificação de tipos com TypeScript |
| `bun run build` | Build de produção em dist/ |
| `bun run preview` | Visualizar o build localmente |
| `bun run clean` | Limpar artefatos de build (shell compatível com rm) |

Os testes existentes podem ser executados com o runner Node e o tsx instalado nas dependências:

```bash
bunx tsx --test src/core/prng.test.ts src/core/history.test.ts
```

O package.json ainda não declara um script `test`. Os comandos acima descrevem o fluxo previsto; não foram executados durante a elaboração desta documentação.

## Como utilizar

1. Escolha o estilo geométrico no painel de propriedades.
2. Aplique um preset, informe uma seed ou utilize Randomizar.
3. Ajuste corpo, rosto, cabelo, vestuário e acessórios.
4. Bloqueie os parâmetros que deseja preservar em novas randomizações.
5. Inspecione o resultado em diferentes ângulos, materiais, iluminações e poses.
6. Salve um preset ou exporte o personagem pelo menu Exportar.

A seed reproduz a randomização sob a mesma versão do gerador, configuração de entrada e bloqueios. Para reprodução completa, conserve também o JSON do personagem e a revisão do código.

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
├── App.tsx                  # Estado, histórico e integração da interface
├── components/              # Inspector, toolbar, viewport e exportação
├── core/
│   ├── catalog.ts           # Catálogos, presets e valores padrão
│   ├── prng.ts              # Seeds, randomização e compatibilidade
│   ├── history.ts           # Undo/redo
│   └── storage.ts           # Persistência local
├── engine/
│   ├── characterBuilder.ts  # Montagem modular e métricas corporais
│   ├── geometryHelpers.ts    # Lofts e geometrias personalizadas
│   ├── rigSystem.ts          # Hierarquia de ossos, poses e animações
│   ├── shaderSystem.ts       # Materiais e shaders
│   ├── textureGenerator.ts   # Texturas faciais e de tecido
│   ├── viewportEngine.ts     # Câmeras, iluminação e renderização
│   └── exporters.ts          # Exportação de assets
└── types/
    └── character.ts         # CharacterConfig e demais contratos
```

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

## Licença

Não foi identificado um arquivo de licença na revisão consultada. Nenhuma licença de código aberto é presumida; consulte o responsável pelo repositório sobre direitos de uso e distribuição.
