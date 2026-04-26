# Design — a360-company-package

## Visão Geral

Este documento descreve o design do **Agent Company Package** `a360-company` que integra o framework `a360-framework-lite` da Accelera 360 ao Paperclip. O pacote é um conjunto de arquivos Markdown com frontmatter YAML que segue a spec `agentcompanies/v1`, sem alterações no código-fonte do Paperclip.

O pacote define uma empresa de IA com 5 agentes organizados em topologia hub-and-spoke (CEO coordenador + 4 especialistas), 9 skills referenciadas do repositório upstream `accelera360/a360-framework-lite`, e 5 project templates representando os pipelines pré-definidos do framework.

### Decisões de Design

1. **Skills referenciadas, não vendored** — Cada `SKILL.md` dentro do pacote usa `usage: referenced` com commit SHA pinado, evitando duplicação de conteúdo e permitindo atualizações upstream.
2. **Hub-and-spoke com CEO orquestrador** — O CEO é o único agente com a skill `a360-framework-lite` (coordenadora). Ele classifica intenções, identifica pipelines e delega via sub-issues. Os 4 especialistas executam skills diretamente.
3. **Pipelines como projects, não como tasks** — Cada pipeline vira um `PROJECT.md` com descrição das etapas. O CEO cria issues dinamicamente ao iniciar um pipeline, em vez de ter tasks pré-criadas.
4. **Parametrização por issues** — Nenhum valor de nicho, cliente ou setor é hardcoded nos agentes. Todo contexto vem das issues recebidas, tornando o pacote reutilizável para qualquer cenário de negócio.
5. **Adapter `claude_local`** — Todas as skills do a360-framework-lite foram escritas para Claude Code, então o adapter padrão é `claude_local` para todos os agentes.

---

## Arquitetura

### Estrutura de Diretórios

```
a360-company/
├── COMPANY.md                          # Root do pacote (agentcompanies/v1)
├── README.md                           # Documentação para GitHub/importação
├── LICENSE                             # MIT com atribuição Accelera 360
├── .paperclip.yaml                     # Vendor extension (adapter config)
│
├── agents/
│   ├── ceo/AGENTS.md                   # CEO — coordenador hub-and-spoke
│   ├── market-researcher/AGENTS.md     # Pesquisa de nicho e mercado
│   ├── client-analyst/AGENTS.md        # Pesquisa de prospects
│   ├── content-producer/AGENTS.md      # LPs e pitch decks
│   └── commercial-strategist/AGENTS.md # GTM, playbook, meeting prep
│
├── skills/
│   ├── a360-framework-lite/SKILL.md    # Coordenadora (CEO only)
│   ├── nicho-explorer/SKILL.md         # Market Researcher
│   ├── mapear-nicho-lite/SKILL.md      # Market Researcher
│   ├── cliente-radar/SKILL.md          # Client Analyst
│   ├── lp-builder/SKILL.md             # Content Producer
│   ├── pitch-deck-builder/SKILL.md     # Content Producer
│   ├── gtm-architect/SKILL.md          # Commercial Strategist
│   ├── playbook-vendas/SKILL.md        # Commercial Strategist
│   └── meeting-prep/SKILL.md           # Commercial Strategist
│
└── projects/
    ├── prospect-meeting/PROJECT.md     # Pipeline 1: cliente-radar → mapear-nicho-lite → pitch-deck-builder → meeting-prep
    ├── business-foundation/PROJECT.md  # Pipeline 2: nicho-explorer → mapear-nicho-lite → gtm-architect → lp-builder
    ├── client-deliverable/PROJECT.md   # Pipeline 3: cliente-radar → mapear-nicho-lite → lp-builder → pitch-deck-builder
    ├── niche-discovery/PROJECT.md      # Pipeline 4: nicho-explorer → mapear-nicho-lite
    └── quick-pitch-deck/PROJECT.md     # Pipeline 5: mapear-nicho-lite → pitch-deck-builder
```

### Diagrama de Organização

```mermaid
graph TD
    CEO["🎯 CEO<br/>a360-framework-lite"]
    MR["🔍 Market Researcher<br/>nicho-explorer, mapear-nicho-lite"]
    CA["📋 Client Analyst<br/>cliente-radar"]
    CP["🎨 Content Producer<br/>lp-builder, pitch-deck-builder"]
    CS["💼 Commercial Strategist<br/>gtm-architect, playbook-vendas, meeting-prep"]

    CEO --> MR
    CEO --> CA
    CEO --> CP
    CEO --> CS
```

### Fluxo de Execução de Pipeline

```mermaid
sequenceDiagram
    participant U as Usuário
    participant CEO as CEO Agent
    participant S as Especialista(s)

    U->>CEO: Cria Parent Issue (linguagem natural)
    CEO->>CEO: Classifica intenção (tabela de roteamento)
    alt Intenção ambígua
        CEO->>U: Comentário pedindo esclarecimento
        U->>CEO: Esclarece
    end
    CEO->>CEO: Identifica pipeline correspondente
    loop Para cada etapa do pipeline
        CEO->>S: Cria Sub-Issue (com contexto)
        S->>S: Executa skill
        S->>CEO: Posta resultado na Sub-Issue, marca concluída
        CEO->>CEO: Verifica próxima etapa, passa contexto
    end
    CEO->>U: Consolida resultados na Parent Issue
```

---

## Componentes e Interfaces

### 1. COMPANY.md

Arquivo raiz do pacote. Define metadados da empresa conforme `agentcompanies/v1`.

**Frontmatter:**
```yaml
schema: agentcompanies/v1
slug: a360-company
name: Accelera 360 — Business Accelerator
description: >
  Empresa de IA que estrutura, vende e implementa infraestrutura de IA por nicho
  usando a metodologia Growth AI™ da Accelera 360.
version: 0.1.0
license: MIT
authors:
  - name: Accelera 360
goals:
  - Estruturar empresas de IA por nicho usando a metodologia Growth AI™
  - Pesquisar e validar nichos de mercado para IA aplicada
  - Preparar materiais de vendas e reuniões para prospects
  - Gerar landing pages e pitch decks parametrizados por nicho/cliente
```

**Body:** Descrição da empresa, missão, e como opera (hub-and-spoke com CEO coordenador).

### 2. Agentes (agents/*.md)

Cada `AGENTS.md` segue a mesma estrutura:

| Campo | Descrição |
|---|---|
| `name` | Nome do agente |
| `title` | Título/cargo |
| `reportsTo` | Slug do manager (`ceo` ou `null`) |
| `skills` | Lista de slugs das skills atribuídas |

**Body de cada AGENTS.md contém:**

1. **Premissa de identidade** — Identificação como agente da Accelera 360 — Business Accelerator
2. **Responsabilidades** — O que o agente faz
3. **Workflow** — De onde vem o trabalho, o que produz, para quem entrega
4. **Regras de branding** — CTA padrão, idioma PT-BR, sem dados inventados, citar fontes
5. **Contrato de execução** — Regras operacionais padronizadas

#### 2.1 CEO Agent (`agents/ceo/AGENTS.md`)

```yaml
name: CEO
title: Coordenador Geral
reportsTo: null
skills:
  - a360-framework-lite
```

**Instruções específicas do CEO:**
- Recebe issues de alto nível em linguagem natural
- Classifica intenção usando a tabela de roteamento da skill `a360-framework-lite`
- Identifica o pipeline correspondente (5 pipelines pré-definidos)
- Cria sub-issues filhas na ordem sequencial do pipeline
- Passa contexto da parent issue e de sub-issues anteriores para cada nova sub-issue
- Se intenção ambígua, comenta na parent issue pedindo esclarecimento
- Ao final do pipeline, consolida resultados com sumário + 3 next-steps + CTA padrão
- **Não executa skills diretamente** — apenas coordena
- Respeita limite de 4 skills encadeadas por pipeline

**Contrato de execução do CEO:**
- Classificar e delegar no mesmo heartbeat
- Monitorar progresso das sub-issues
- Consolidar resultados ao final do pipeline

#### 2.2 Market Researcher (`agents/market-researcher/AGENTS.md`)

```yaml
name: Market Researcher
title: Pesquisador de Mercado
reportsTo: ceo
skills:
  - nicho-explorer
  - mapear-nicho-lite
```

**Instruções específicas:**
- Executa `nicho-explorer` no modo indicado (A para top 10, B para validação GO/NO-GO)
- Executa `mapear-nicho-lite` usando contexto do nicho fornecido na sub-issue
- Posta resultado como comentário/artefato na sub-issue e marca como concluída

#### 2.3 Client Analyst (`agents/client-analyst/AGENTS.md`)

```yaml
name: Client Analyst
title: Analista de Clientes
reportsTo: ceo
skills:
  - cliente-radar
```

**Instruções específicas:**
- Executa `cliente-radar` usando nome da empresa, setor e dados do decisor da sub-issue
- Utiliza apenas dados públicos (premissa ética da skill)
- Posta briefing como comentário/artefato na sub-issue e marca como concluída

#### 2.4 Content Producer (`agents/content-producer/AGENTS.md`)

```yaml
name: Content Producer
title: Produtor de Conteúdo
reportsTo: ceo
skills:
  - lp-builder
  - pitch-deck-builder
```

**Instruções específicas:**
- Executa `lp-builder` usando contexto de nicho e mecanismo proprietário da sub-issue
- Executa `pitch-deck-builder` no modo `reveal` por padrão (HTML standalone 20 slides)
- Posta artefatos gerados (HTML, Markdown) como comentário na sub-issue e marca como concluída

#### 2.5 Commercial Strategist (`agents/commercial-strategist/AGENTS.md`)

```yaml
name: Commercial Strategist
title: Estrategista Comercial
reportsTo: ceo
skills:
  - gtm-architect
  - playbook-vendas
  - meeting-prep
```

**Instruções específicas:**
- Executa `gtm-architect` no modo indicado (outbound, content ou combo)
- Executa `playbook-vendas` usando nicho e mecanismo proprietário da sub-issue
- Executa `meeting-prep` consolidando outputs anteriores do pipeline
- Posta artefatos gerados como comentário na sub-issue e marca como concluída

### 3. Skills Referenciadas (skills/*.md)

Cada `SKILL.md` no pacote é um stub de referência que aponta para o arquivo original no repositório upstream. Não contém o conteúdo da skill — apenas metadados de proveniência.

**Formato padrão de cada SKILL.md referenciado:**

```yaml
---
name: <skill-slug>
description: <descrição curta da skill>
metadata:
  sources:
    - kind: github-file
      repo: accelera360/a360-framework-lite
      path: .claude/skills/<skill-slug>/SKILL.md
      commit: 5aeb98cb4548788c65f4812fe8ae91d2dc6f2d8e
      attribution: Accelera 360
      license: MIT
      usage: referenced
---
```

**Body:** Uma linha descritiva + link para o arquivo original no GitHub.

**Mapeamento completo de skills (9 total):**

| Skill Slug | Path no upstream | Agente responsável |
|---|---|---|
| `a360-framework-lite` | `.claude/skills/a360-framework-lite/SKILL.md` | CEO |
| `nicho-explorer` | `.claude/skills/nicho-explorer/SKILL.md` | Market Researcher |
| `mapear-nicho-lite` | `.claude/skills/mapear-nicho-lite/SKILL.md` | Market Researcher |
| `cliente-radar` | `.claude/skills/cliente-radar/SKILL.md` | Client Analyst |
| `lp-builder` | `.claude/skills/lp-builder/SKILL.md` | Content Producer |
| `pitch-deck-builder` | `.claude/skills/pitch-deck-builder/SKILL.md` | Content Producer |
| `gtm-architect` | `.claude/skills/gtm-architect/SKILL.md` | Commercial Strategist |
| `playbook-vendas` | `.claude/skills/playbook-vendas/SKILL.md` | Commercial Strategist |
| `meeting-prep` | `.claude/skills/meeting-prep/SKILL.md` | Commercial Strategist |

### 4. Projects (projects/*.md)

Cada `PROJECT.md` representa um pipeline pré-definido do a360-framework-lite. O CEO usa esses projetos como templates ao iniciar um pipeline.

**Formato padrão de cada PROJECT.md:**

```yaml
---
name: <Nome do Pipeline>
description: <Descrição do pipeline e quando usar>
slug: <pipeline-slug>
owner: ceo
---
```

**Body:** Descrição do pipeline com etapas numeradas, agente responsável por cada etapa, inputs/outputs esperados, e tempo estimado.

**Mapeamento dos 5 pipelines:**

| Pipeline | Slug | Etapas | Quando usar |
|---|---|---|---|
| Prospect Meeting | `prospect-meeting` | cliente-radar → mapear-nicho-lite → pitch-deck-builder → meeting-prep | "Vou apresentar pra cliente X" |
| Business Foundation | `business-foundation` | nicho-explorer → mapear-nicho-lite → gtm-architect → lp-builder | "Quero estruturar minha empresa pra [nicho]" |
| Client Deliverable | `client-deliverable` | cliente-radar → mapear-nicho-lite → lp-builder → pitch-deck-builder | "Quero entregar pacote completo pro cliente" |
| Niche Discovery | `niche-discovery` | nicho-explorer → mapear-nicho-lite | "Não sei que nicho escolher" |
| Quick Pitch Deck | `quick-pitch-deck` | mapear-nicho-lite → pitch-deck-builder | "Só preciso do deck pra amanhã" |

### 5. .paperclip.yaml

Vendor extension do Paperclip. Configura adapter `claude_local` para todos os agentes.

```yaml
schema: paperclip/v1
agents:
  ceo:
    adapter:
      type: claude_local
  market-researcher:
    adapter:
      type: claude_local
  client-analyst:
    adapter:
      type: claude_local
  content-producer:
    adapter:
      type: claude_local
  commercial-strategist:
    adapter:
      type: claude_local
```

**Decisão:** Nenhum env input é necessário. As skills do a360-framework-lite usam `WebSearch`/`WebFetch` (built-in do Claude Code) e não requerem API keys externas no modo padrão. O `pitch-deck-builder` no modo `gemini` requer `GEMINI_API_KEY`, mas o modo padrão é `reveal` (zero custo), então não declaramos essa variável.

### 6. README.md

Documentação do pacote para GitHub e para quem importa. Contém:

1. Nome e descrição da empresa
2. Organograma (tabela Markdown com agentes, títulos, reporting, skills)
3. Lista dos 5 pipelines com etapas
4. Instruções de importação: `paperclipai company import --from <path>`
5. Links para a spec Agent Companies e para o Paperclip
6. Atribuição à Accelera 360

### 7. LICENSE

Licença MIT com copyright da Accelera 360. Inclui cláusula de atribuição nos outputs gerados.

---

## Modelos de Dados

Este pacote não define modelos de dados no sentido tradicional (não há código, banco de dados ou APIs). Os "modelos" são as estruturas de frontmatter YAML dos arquivos Markdown, que são mapeados pelo Paperclip para suas tabelas internas durante a importação.

### Mapeamento Package → Paperclip Runtime

| Arquivo do Pacote | Tabela Paperclip | Campos mapeados |
|---|---|---|
| `COMPANY.md` | `companies` | name, description, slug, version, license, goals |
| `agents/*/AGENTS.md` | `agents` | name, title, reportsTo, capabilities (body), skills |
| `skills/*/SKILL.md` | `company_skills` | name, slug, description, sourceType, sourceLocator, sourceRef, metadata |
| `projects/*/PROJECT.md` | `projects` | name, description, slug, owner |
| `.paperclip.yaml` | `agents` (adapter config) | adapterType, adapterConfig |

### Estrutura de Frontmatter por Tipo

**COMPANY.md frontmatter:**
```yaml
schema: agentcompanies/v1    # Obrigatório — identifica o pacote
slug: string                  # URL-safe, lowercase, hyphenated
name: string                  # Nome legível
description: string           # Descrição curta
version: string               # Semver
license: string               # Tipo de licença
authors: [{name: string}]     # Autores
goals: [string]               # Objetivos da empresa
```

**AGENTS.md frontmatter:**
```yaml
name: string                  # Nome do agente
title: string                 # Título/cargo
reportsTo: string | null      # Slug do manager
skills: [string]              # Lista de slugs de skills
```

**SKILL.md frontmatter (referenciado):**
```yaml
name: string                  # Slug da skill
description: string           # Descrição curta
metadata:
  sources:
    - kind: github-file
      repo: string            # owner/repo
      path: string            # Caminho no repo
      commit: string          # SHA completo
      attribution: string     # Nome do autor
      license: string         # Tipo de licença
      usage: referenced       # Sempre "referenced"
```

**PROJECT.md frontmatter:**
```yaml
name: string                  # Nome do projeto/pipeline
description: string           # Descrição
slug: string                  # URL-safe slug
owner: string                 # Slug do agente owner (sempre "ceo")
```

---

## Error Handling

Como este é um pacote de arquivos estáticos (não código), o error handling se aplica ao processo de importação e à execução dos agentes em runtime.

### Erros de Importação

| Cenário | Comportamento esperado |
|---|---|
| SKILL.md referenciado com commit SHA inválido | Paperclip deve alertar que o conteúdo upstream não pode ser verificado |
| Skill slug no AGENTS.md não encontrado em `skills/` | Paperclip deve reportar skill não resolvida durante importação |
| Campo `reportsTo` aponta para agente inexistente | Paperclip deve reportar referência quebrada no org chart |
| Frontmatter YAML malformado | Paperclip deve rejeitar o arquivo com mensagem de erro clara |
| `.paperclip.yaml` com adapter type inválido | Paperclip deve rejeitar com lista de adapters válidos |

### Erros de Runtime (Agentes)

| Cenário | Comportamento esperado |
|---|---|
| CEO recebe issue com intenção fora do escopo | CEO comenta na issue que está fora do escopo do framework e sugere Accelera 360 |
| CEO recebe issue com intenção ambígua | CEO comenta pedindo esclarecimento antes de criar sub-issues |
| Skill falha durante execução (ex: WebSearch sem resultado) | Agente continua com lacuna declarada, não aborta o pipeline |
| Pipeline requer >4 skills encadeadas | CEO executa as primeiras 4 e sugere Accelera 360 para o restante |
| Sub-issue anterior não tem output esperado | CEO inclui nota na próxima sub-issue sobre dados faltantes |

---

## Estratégia de Testes

### Por que Property-Based Testing NÃO se aplica

Este pacote é composto exclusivamente de arquivos Markdown com frontmatter YAML — não há funções, lógica de negócio, parsers, serializers ou transformações de dados para testar com PBT. Os arquivos são conteúdo estático que será importado pelo Paperclip. A validação correta é feita por:

1. **Testes de validação estrutural** — Verificar que a estrutura de diretórios e arquivos está correta
2. **Testes de schema** — Verificar que o frontmatter YAML de cada arquivo contém os campos obrigatórios
3. **Testes de integridade referencial** — Verificar que referências entre arquivos (skills, reportsTo, owner) são consistentes

### Abordagem de Testes

#### 1. Validação Estrutural (example-based)

- Verificar que todos os diretórios obrigatórios existem (`agents/`, `skills/`, `projects/`)
- Verificar que cada subdiretório de agente contém um `AGENTS.md`
- Verificar que cada subdiretório de skill contém um `SKILL.md`
- Verificar que cada subdiretório de project contém um `PROJECT.md`
- Verificar que `COMPANY.md`, `README.md`, `LICENSE`, `.paperclip.yaml` existem na raiz

#### 2. Validação de Schema (example-based)

- Verificar que `COMPANY.md` tem `schema: agentcompanies/v1` no frontmatter
- Verificar que cada `AGENTS.md` tem campos `name`, `title`, `reportsTo`, `skills`
- Verificar que cada `SKILL.md` referenciado tem `metadata.sources` com `usage: referenced`
- Verificar que cada `PROJECT.md` tem campos `name`, `slug`, `owner`
- Verificar que `.paperclip.yaml` tem `schema: paperclip/v1`

#### 3. Validação de Integridade Referencial (example-based)

- Verificar que cada skill listada em `AGENTS.md` tem um `SKILL.md` correspondente em `skills/`
- Verificar que cada `reportsTo` aponta para um agente existente em `agents/`
- Verificar que cada `owner` em `PROJECT.md` aponta para um agente existente
- Verificar que o commit SHA nas referências de skills é válido (40 caracteres hex)

#### 4. Validação de Conteúdo (example-based)

- Verificar que cada `AGENTS.md` body contém as regras de branding (identificação Accelera 360, CTA padrão, idioma PT-BR, sem dados inventados, citar fontes)
- Verificar que o CEO tem `reportsTo: null` e os 4 especialistas têm `reportsTo: ceo`
- Verificar que cada agente tem contrato de execução no body
- Verificar que os 5 pipelines nos projects correspondem aos pipelines documentados no a360-framework-lite

#### 5. Teste de Importação (integration)

- Importar o pacote em uma instância local do Paperclip via `paperclipai company import --from <path>`
- Verificar que a empresa é criada com 5 agentes
- Verificar que as 9 skills são registradas
- Verificar que os 5 projetos são criados
- Verificar que o org chart está correto (CEO → 4 especialistas)
