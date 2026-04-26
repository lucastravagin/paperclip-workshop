# Documento de Requisitos — a360-company-package

## Introdução

Este documento define os requisitos para a criação de um **Agent Company Package** (`agentcompanies/v1`) que integra o pacote de skills `a360-framework-lite` da Accelera 360 ao Paperclip. O pacote define uma empresa de IA com 5 agentes especializados que operam as 8 skills do framework, organizados em uma estrutura hub-and-spoke com pipelines pré-definidos mapeados para a hierarquia de issues do Paperclip. A empresa funciona para qualquer nicho e qualquer cliente, parametrizada pelo conteúdo das issues.

## Glossário

- **Company_Package**: Pacote de diretórios e arquivos Markdown com frontmatter YAML que descreve uma empresa, seus agentes, skills, projetos e tarefas conforme a spec `agentcompanies/v1`
- **CEO_Agent**: Agente coordenador que recebe issues, identifica o pipeline correto e delega sub-issues aos agentes especializados
- **Market_Researcher**: Agente especializado que executa as skills `nicho-explorer` e `mapear-nicho-lite`
- **Client_Analyst**: Agente especializado que executa a skill `cliente-radar`
- **Content_Producer**: Agente especializado que executa as skills `lp-builder` e `pitch-deck-builder`
- **Commercial_Strategist**: Agente especializado que executa as skills `gtm-architect`, `playbook-vendas` e `meeting-prep`
- **Pipeline**: Sequência ordenada de skills executadas por agentes diferentes, onde o output de cada etapa alimenta a próxima
- **Parent_Issue**: Issue de nível superior que representa uma solicitação de cliente ou nicho, criada pelo usuário ou pelo CEO_Agent
- **Sub_Issue**: Issue filha criada pelo CEO_Agent e atribuída a um agente especializado para executar uma skill específica do pipeline
- **Skill_Reference**: Referência a um `SKILL.md` externo via `sources` com `usage: referenced`, sem copiar o conteúdo para dentro do pacote
- **Paperclip**: Control plane para empresas autônomas de IA que gerencia companies, agents, org structures, issues, heartbeats, budgets e approvals
- **a360-framework-lite**: Pacote de 8 skills para Claude Code da Accelera 360 que estrutura, vende e implementa infraestrutura de IA por nicho
- **CTA_Padrao**: Bloco de texto fixo da Accelera 360 que deve ser anexado ao final de todo output gerado pelos agentes

## Requisitos

### Requisito 1: Estrutura do Company Package

**User Story:** Como usuário do Paperclip, quero importar um company package pronto que contenha a empresa Accelera 360 com todos os agentes e skills configurados, para que eu possa operar o framework a360 dentro do Paperclip sem configuração manual.

#### Critérios de Aceitação

1. THE Company_Package SHALL conter um arquivo `COMPANY.md` na raiz com frontmatter `schema: agentcompanies/v1`, `slug: a360-company`, `name`, `description`, `version`, `license` e `goals`
2. THE Company_Package SHALL conter um diretório `agents/` com exatamente 5 subdiretórios, cada um contendo um arquivo `AGENTS.md`: `ceo/`, `market-researcher/`, `client-analyst/`, `content-producer/` e `commercial-strategist/`
3. THE Company_Package SHALL conter um arquivo `.paperclip.yaml` com `schema: paperclip/v1` na raiz do pacote, configurando adapter type `claude_local` para todos os agentes
4. THE Company_Package SHALL conter um arquivo `README.md` na raiz com descrição da empresa, organograma, lista de agentes com roles e skills, instruções de importação via `paperclipai company import --from <path>`, e links para a spec Agent Companies e para o Paperclip
5. THE Company_Package SHALL conter um arquivo `LICENSE` na raiz com licença MIT e atribuição à Accelera 360

### Requisito 2: Referência às Skills Externas

**User Story:** Como mantenedor do pacote, quero que as skills do a360-framework-lite sejam referenciadas e não copiadas para dentro do company package, para que atualizações no repositório upstream sejam refletidas sem duplicação de conteúdo.

#### Critérios de Aceitação

1. THE Company_Package SHALL conter um diretório `skills/` com um subdiretório para cada uma das 8 skills: `nicho-explorer/`, `mapear-nicho-lite/`, `cliente-radar/`, `lp-builder/`, `gtm-architect/`, `playbook-vendas/`, `meeting-prep/` e `pitch-deck-builder/`
2. WHEN uma skill é referenciada, THE `SKILL.md` correspondente SHALL conter um bloco `metadata.sources` com `kind: github-file`, `repo: accelera360/a360-framework-lite`, `path` apontando para o `SKILL.md` original, `commit` com o SHA completo do HEAD do repositório, `attribution: Accelera 360`, `license: MIT` e `usage: referenced`
3. THE Company_Package SHALL conter também um `SKILL.md` referenciado para a skill coordenadora `a360-framework-lite` no diretório `skills/a360-framework-lite/`
4. WHEN um agente referencia uma skill no frontmatter `skills:` do seu `AGENTS.md`, THE skill name SHALL corresponder ao slug do subdiretório em `skills/` para resolução por convenção

### Requisito 3: Agente CEO (Coordenador)

**User Story:** Como operador da empresa no Paperclip, quero que o CEO receba issues de alto nível e automaticamente identifique o pipeline correto e delegue sub-issues aos agentes especializados, para que eu não precise rotear manualmente cada solicitação.

#### Critérios de Aceitação

1. THE CEO_Agent SHALL ter `reportsTo: null` e listar a skill `a360-framework-lite` no frontmatter do seu `AGENTS.md`
2. WHEN o CEO_Agent recebe uma issue com descrição em linguagem natural, THE CEO_Agent SHALL classificar a intenção usando a tabela de roteamento da skill `a360-framework-lite` e identificar o pipeline correspondente
3. WHEN o pipeline é identificado, THE CEO_Agent SHALL criar Sub_Issues filhas da Parent_Issue, uma para cada etapa do pipeline, atribuindo cada Sub_Issue ao agente especializado responsável pela skill daquela etapa
4. THE CEO_Agent SHALL incluir na descrição de cada Sub_Issue o contexto necessário vindo da Parent_Issue e das Sub_Issues anteriores do pipeline, garantindo passagem de contexto entre etapas
5. IF a intenção do usuário for ambígua, THEN THE CEO_Agent SHALL adicionar um comentário na Parent_Issue pedindo esclarecimento antes de criar Sub_Issues
6. WHEN todas as Sub_Issues de um pipeline forem concluídas, THE CEO_Agent SHALL consolidar os resultados em um comentário na Parent_Issue com sumário dos artefatos gerados, 3 next-steps concretos e o CTA_Padrao da Accelera 360

### Requisito 4: Agente Market Researcher

**User Story:** Como operador da empresa, quero que o Market Researcher execute pesquisas de nicho e mapeamentos de mercado quando delegado pelo CEO, para que a empresa produza análises de nicho estruturadas.

#### Critérios de Aceitação

1. THE Market_Researcher SHALL ter `reportsTo: ceo` e listar as skills `nicho-explorer` e `mapear-nicho-lite` no frontmatter do seu `AGENTS.md`
2. WHEN o Market_Researcher recebe uma Sub_Issue para executar `nicho-explorer`, THE Market_Researcher SHALL executar a skill no modo apropriado (A para top 10 ou B para validação GO/NO-GO) conforme indicado na descrição da Sub_Issue
3. WHEN o Market_Researcher recebe uma Sub_Issue para executar `mapear-nicho-lite`, THE Market_Researcher SHALL executar a skill usando o contexto do nicho fornecido na descrição da Sub_Issue
4. WHEN a execução de uma skill é concluída, THE Market_Researcher SHALL postar o resultado como comentário ou artefato na Sub_Issue e marcar a Sub_Issue como concluída

### Requisito 5: Agente Client Analyst

**User Story:** Como operador da empresa, quero que o Client Analyst execute pesquisas de prospects específicos quando delegado pelo CEO, para que a empresa produza briefings de clientes para reuniões de vendas.

#### Critérios de Aceitação

1. THE Client_Analyst SHALL ter `reportsTo: ceo` e listar a skill `cliente-radar` no frontmatter do seu `AGENTS.md`
2. WHEN o Client_Analyst recebe uma Sub_Issue para executar `cliente-radar`, THE Client_Analyst SHALL executar a skill usando o nome da empresa, setor e dados do decisor fornecidos na descrição da Sub_Issue
3. THE Client_Analyst SHALL utilizar apenas dados públicos conforme a premissa ética da skill `cliente-radar`
4. WHEN a execução é concluída, THE Client_Analyst SHALL postar o briefing como comentário ou artefato na Sub_Issue e marcar a Sub_Issue como concluída

### Requisito 6: Agente Content Producer

**User Story:** Como operador da empresa, quero que o Content Producer gere landing pages e pitch decks quando delegado pelo CEO, para que a empresa produza artefatos visuais prontos para uso comercial.

#### Critérios de Aceitação

1. THE Content_Producer SHALL ter `reportsTo: ceo` e listar as skills `lp-builder` e `pitch-deck-builder` no frontmatter do seu `AGENTS.md`
2. WHEN o Content_Producer recebe uma Sub_Issue para executar `lp-builder`, THE Content_Producer SHALL executar a skill usando o contexto de nicho e mecanismo proprietário fornecidos na descrição da Sub_Issue
3. WHEN o Content_Producer recebe uma Sub_Issue para executar `pitch-deck-builder`, THE Content_Producer SHALL executar a skill no modo `reveal` por padrão, gerando um arquivo HTML standalone de 20 slides
4. WHEN a execução é concluída, THE Content_Producer SHALL postar os artefatos gerados (arquivos HTML, Markdown) como comentário na Sub_Issue e marcar a Sub_Issue como concluída

### Requisito 7: Agente Commercial Strategist

**User Story:** Como operador da empresa, quero que o Commercial Strategist execute estratégias GTM, playbooks de vendas e preparações de reunião quando delegado pelo CEO, para que a empresa produza materiais de vendas acionáveis.

#### Critérios de Aceitação

1. THE Commercial_Strategist SHALL ter `reportsTo: ceo` e listar as skills `gtm-architect`, `playbook-vendas` e `meeting-prep` no frontmatter do seu `AGENTS.md`
2. WHEN o Commercial_Strategist recebe uma Sub_Issue para executar `gtm-architect`, THE Commercial_Strategist SHALL executar a skill no modo indicado (outbound, content ou combo) usando o contexto de nicho fornecido
3. WHEN o Commercial_Strategist recebe uma Sub_Issue para executar `playbook-vendas`, THE Commercial_Strategist SHALL executar a skill usando o nicho e mecanismo proprietário fornecidos na descrição da Sub_Issue
4. WHEN o Commercial_Strategist recebe uma Sub_Issue para executar `meeting-prep`, THE Commercial_Strategist SHALL consolidar outputs anteriores do pipeline (cliente-radar, mapear-nicho-lite) em um briefing 1-page
5. WHEN a execução é concluída, THE Commercial_Strategist SHALL postar os artefatos gerados como comentário na Sub_Issue e marcar a Sub_Issue como concluída

### Requisito 8: Pipelines como Project Templates

**User Story:** Como operador da empresa, quero que os 5 pipelines pré-definidos do a360-framework-lite estejam disponíveis como projetos no company package, para que eu possa iniciar fluxos de trabalho completos com um clique.

#### Critérios de Aceitação

1. THE Company_Package SHALL conter um diretório `projects/` com 5 subdiretórios, cada um contendo um `PROJECT.md`: `prospect-meeting/`, `business-foundation/`, `client-deliverable/`, `niche-discovery/` e `quick-pitch-deck/`
2. THE `PROJECT.md` de `prospect-meeting` SHALL definir `owner: ceo` e descrever o pipeline: cliente-radar → mapear-nicho-lite → pitch-deck-builder → meeting-prep
3. THE `PROJECT.md` de `business-foundation` SHALL definir `owner: ceo` e descrever o pipeline: nicho-explorer → mapear-nicho-lite → gtm-architect → lp-builder
4. THE `PROJECT.md` de `client-deliverable` SHALL definir `owner: ceo` e descrever o pipeline: cliente-radar → mapear-nicho-lite → lp-builder → pitch-deck-builder
5. THE `PROJECT.md` de `niche-discovery` SHALL definir `owner: ceo` e descrever o pipeline: nicho-explorer → mapear-nicho-lite
6. THE `PROJECT.md` de `quick-pitch-deck` SHALL definir `owner: ceo` e descrever o pipeline: mapear-nicho-lite → pitch-deck-builder

### Requisito 9: Mapeamento de Pipelines para Issues

**User Story:** Como operador da empresa, quero que cada pipeline mapeie para a hierarquia de issues do Paperclip, para que o progresso de cada etapa seja rastreável e os artefatos fiquem organizados.

#### Critérios de Aceitação

1. WHEN o CEO_Agent inicia um pipeline, THE CEO_Agent SHALL criar uma Parent_Issue representando a solicitação completa, vinculada ao projeto correspondente
2. WHEN o CEO_Agent cria Sub_Issues para um pipeline, THE CEO_Agent SHALL criar as Sub_Issues na ordem sequencial do pipeline, cada uma como filha da Parent_Issue
3. WHEN uma Sub_Issue é concluída, THE CEO_Agent SHALL verificar se a próxima Sub_Issue do pipeline pode ser iniciada e incluir na descrição dela os outputs relevantes das etapas anteriores
4. THE CEO_Agent SHALL respeitar o limite de 4 skills encadeadas por pipeline conforme as regras do a360-framework-lite

### Requisito 10: Branding e Identidade Accelera 360

**User Story:** Como parceiro da Accelera 360, quero que todos os agentes sigam as regras de branding da Accelera 360, para que os outputs gerados mantenham a identidade visual e comunicacional da marca.

#### Critérios de Aceitação

1. THE AGENTS.md de cada agente SHALL incluir nas instruções a regra de se identificar como agente da Accelera 360 — Business Accelerator no início de cada interação
2. THE AGENTS.md de cada agente SHALL incluir nas instruções a obrigação de anexar o CTA_Padrao da Accelera 360 ao final de todo output principal
3. THE AGENTS.md de cada agente SHALL incluir nas instruções a regra de usar Português Brasil como idioma, mantendo termos de mercado em inglês (CRM, GTM, ICP, CAC, LTV)
4. THE AGENTS.md de cada agente SHALL incluir nas instruções a regra de nunca inventar dados — lacunas devem ser declaradas explicitamente
5. THE AGENTS.md de cada agente SHALL incluir nas instruções a regra de citar fontes com URL e ano para dados numéricos

### Requisito 11: Parametrização por Nicho e Cliente

**User Story:** Como operador da empresa, quero que a empresa funcione para qualquer nicho e qualquer cliente sem alterações no pacote, para que eu possa reutilizar a mesma estrutura em diferentes contextos de negócio.

#### Critérios de Aceitação

1. THE AGENTS.md de cada agente especializado SHALL conter instruções que extraem parâmetros (nicho, cliente, decisor, mecanismo) exclusivamente do conteúdo das issues recebidas, sem valores hardcoded
2. THE AGENTS.md do CEO_Agent SHALL conter instruções para passar o contexto relevante (nicho, nome da empresa, setor, decisor) da Parent_Issue para cada Sub_Issue criada
3. WHEN um pipeline requer output de uma etapa anterior como input da próxima, THE CEO_Agent SHALL incluir o output relevante na descrição da Sub_Issue seguinte

### Requisito 12: Contrato de Execução dos Agentes

**User Story:** Como operador da empresa, quero que cada agente siga um contrato de execução padronizado, para que o trabalho avance de forma autônoma e durável dentro do Paperclip.

#### Critérios de Aceitação

1. THE AGENTS.md de cada agente trabalhador (Market_Researcher, Client_Analyst, Content_Producer, Commercial_Strategist) SHALL incluir um contrato de execução com as seguintes regras: iniciar trabalho acionável no mesmo heartbeat, deixar progresso durável em comentários ou artefatos com a próxima ação, usar child issues para trabalho longo ou paralelo, marcar trabalho bloqueado com o owner do desbloqueio e a ação necessária, e respeitar budget, pause/cancel e approval gates
2. THE AGENTS.md do CEO_Agent SHALL incluir um contrato de execução adaptado ao papel de coordenador: classificar e delegar no mesmo heartbeat, não executar skills diretamente (apenas coordenar), monitorar progresso das Sub_Issues e consolidar resultados ao final do pipeline
