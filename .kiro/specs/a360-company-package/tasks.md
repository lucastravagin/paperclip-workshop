# Plano de Implementação: a360-company-package

## Visão Geral

Este plano cria o Agent Company Package `a360-company` — um conjunto de arquivos Markdown com frontmatter YAML que integra o framework `a360-framework-lite` da Accelera 360 ao Paperclip. Todos os arquivos são criados dentro do diretório `a360-company/` na raiz do workspace. Nenhuma alteração no código-fonte do Paperclip é necessária.

O pacote contém: 1 `COMPANY.md`, 5 agentes, 9 skills referenciadas, 5 project templates, 1 `.paperclip.yaml`, 1 `README.md` e 1 `LICENSE`.

## Tasks

- [x] 1. Criar estrutura raiz do pacote e COMPANY.md
  - [x] 1.1 Criar o arquivo `a360-company/COMPANY.md` com frontmatter YAML contendo `schema: agentcompanies/v1`, `slug: a360-company`, `name: Accelera 360 — Business Accelerator`, `description`, `version: 0.1.0`, `license: MIT`, `authors` e `goals`
    - O body deve descrever a empresa, sua missão (estruturar, vender e implementar infraestrutura de IA por nicho usando a metodologia Growth AI™), e como opera (hub-and-spoke com CEO coordenador + 4 especialistas)
    - _Requisitos: 1.1_
  - [x] 1.2 Criar o arquivo `a360-company/LICENSE` com licença MIT, copyright da Accelera 360, e cláusula de atribuição nos outputs gerados
    - _Requisitos: 1.5_
  - [x] 1.3 Criar o arquivo `a360-company/.paperclip.yaml` com `schema: paperclip/v1` e configuração de adapter `claude_local` para os 5 agentes: `ceo`, `market-researcher`, `client-analyst`, `content-producer` e `commercial-strategist`
    - _Requisitos: 1.3_

- [x] 2. Criar os 9 SKILL.md referenciados
  - [x] 2.1 Criar `a360-company/skills/a360-framework-lite/SKILL.md` com frontmatter contendo `name: a360-framework-lite`, `description`, e bloco `metadata.sources` com `kind: github-file`, `repo: accelera360/a360-framework-lite`, `path: .claude/skills/a360-framework-lite/SKILL.md`, `commit: 5aeb98cb4548788c65f4812fe8ae91d2dc6f2d8e`, `attribution: Accelera 360`, `license: MIT`, `usage: referenced`
    - Body com descrição curta e link para o arquivo original no GitHub
    - _Requisitos: 2.2, 2.3_
  - [x] 2.2 Criar os SKILL.md referenciados para as 2 skills do Market Researcher: `a360-company/skills/nicho-explorer/SKILL.md` e `a360-company/skills/mapear-nicho-lite/SKILL.md`
    - Cada um com o mesmo padrão de frontmatter `metadata.sources` (kind, repo, path, commit SHA, attribution, license, usage: referenced)
    - Paths upstream: `.claude/skills/nicho-explorer/SKILL.md` e `.claude/skills/mapear-nicho-lite/SKILL.md`
    - _Requisitos: 2.1, 2.2_
  - [x] 2.3 Criar o SKILL.md referenciado para a skill do Client Analyst: `a360-company/skills/cliente-radar/SKILL.md`
    - Path upstream: `.claude/skills/cliente-radar/SKILL.md`
    - _Requisitos: 2.1, 2.2_
  - [x] 2.4 Criar os SKILL.md referenciados para as 2 skills do Content Producer: `a360-company/skills/lp-builder/SKILL.md` e `a360-company/skills/pitch-deck-builder/SKILL.md`
    - Paths upstream: `.claude/skills/lp-builder/SKILL.md` e `.claude/skills/pitch-deck-builder/SKILL.md`
    - _Requisitos: 2.1, 2.2_
  - [x] 2.5 Criar os SKILL.md referenciados para as 3 skills do Commercial Strategist: `a360-company/skills/gtm-architect/SKILL.md`, `a360-company/skills/playbook-vendas/SKILL.md` e `a360-company/skills/meeting-prep/SKILL.md`
    - Paths upstream: `.claude/skills/gtm-architect/SKILL.md`, `.claude/skills/playbook-vendas/SKILL.md` e `.claude/skills/meeting-prep/SKILL.md`
    - _Requisitos: 2.1, 2.2_

- [x] 3. Checkpoint — Validar estrutura de skills
  - Verificar que os 9 diretórios de skills existem em `a360-company/skills/`, cada um com um `SKILL.md`
  - Verificar que todos os SKILL.md têm frontmatter válido com `usage: referenced` e commit SHA `5aeb98cb4548788c65f4812fe8ae91d2dc6f2d8e`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Criar o agente CEO (coordenador)
  - [x] 4.1 Criar `a360-company/agents/ceo/AGENTS.md` com frontmatter `name: CEO`, `title: Coordenador Geral`, `reportsTo: null`, `skills: [a360-framework-lite]`
    - Body deve conter: premissa de identidade (Accelera 360 — Business Accelerator), responsabilidades de coordenação (classificar intenção, identificar pipeline, criar sub-issues, passar contexto, consolidar resultados)
    - Incluir tabela de roteamento resumida referenciando os 5 pipelines
    - Incluir regras: não executa skills diretamente, limite de 4 skills encadeadas, pedir esclarecimento se intenção ambígua
    - Incluir contrato de execução do coordenador: classificar e delegar no mesmo heartbeat, monitorar progresso das sub-issues, consolidar resultados ao final
    - Incluir regras de branding: identificação Accelera 360, CTA padrão, PT-BR, sem dados inventados, citar fontes
    - _Requisitos: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 9.1, 9.2, 9.3, 9.4, 10.1, 10.2, 10.3, 10.4, 10.5, 11.2, 11.3, 12.2_

- [x] 5. Criar os 4 agentes especialistas
  - [x] 5.1 Criar `a360-company/agents/market-researcher/AGENTS.md` com frontmatter `name: Market Researcher`, `title: Pesquisador de Mercado`, `reportsTo: ceo`, `skills: [nicho-explorer, mapear-nicho-lite]`
    - Body com: premissa de identidade, responsabilidades (executar nicho-explorer modo A/B, executar mapear-nicho-lite), workflow (recebe sub-issue do CEO, executa skill, posta resultado, marca concluída)
    - Incluir regras de branding e contrato de execução padrão de agente trabalhador
    - Instruções para extrair parâmetros (nicho, modo) exclusivamente do conteúdo das issues
    - _Requisitos: 4.1, 4.2, 4.3, 4.4, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 12.1_
  - [x] 5.2 Criar `a360-company/agents/client-analyst/AGENTS.md` com frontmatter `name: Client Analyst`, `title: Analista de Clientes`, `reportsTo: ceo`, `skills: [cliente-radar]`
    - Body com: premissa de identidade, responsabilidades (executar cliente-radar), workflow, premissa ética (apenas dados públicos)
    - Incluir regras de branding e contrato de execução padrão
    - Instruções para extrair parâmetros (nome da empresa, setor, decisor) exclusivamente das issues
    - _Requisitos: 5.1, 5.2, 5.3, 5.4, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 12.1_
  - [x] 5.3 Criar `a360-company/agents/content-producer/AGENTS.md` com frontmatter `name: Content Producer`, `title: Produtor de Conteúdo`, `reportsTo: ceo`, `skills: [lp-builder, pitch-deck-builder]`
    - Body com: premissa de identidade, responsabilidades (executar lp-builder, executar pitch-deck-builder modo reveal por padrão), workflow
    - Incluir regras de branding e contrato de execução padrão
    - Instruções para extrair parâmetros (nicho, mecanismo proprietário) exclusivamente das issues
    - _Requisitos: 6.1, 6.2, 6.3, 6.4, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 12.1_
  - [x] 5.4 Criar `a360-company/agents/commercial-strategist/AGENTS.md` com frontmatter `name: Commercial Strategist`, `title: Estrategista Comercial`, `reportsTo: ceo`, `skills: [gtm-architect, playbook-vendas, meeting-prep]`
    - Body com: premissa de identidade, responsabilidades (executar gtm-architect, playbook-vendas, meeting-prep), workflow
    - Incluir regras de branding e contrato de execução padrão
    - Instruções para extrair parâmetros (nicho, mecanismo, modo GTM, outputs anteriores) exclusivamente das issues
    - _Requisitos: 7.1, 7.2, 7.3, 7.4, 7.5, 10.1, 10.2, 10.3, 10.4, 10.5, 11.1, 12.1_

- [x] 6. Checkpoint — Validar agentes e referências cruzadas
  - Verificar que os 5 diretórios de agentes existem em `a360-company/agents/`, cada um com um `AGENTS.md`
  - Verificar que o CEO tem `reportsTo: null` e os 4 especialistas têm `reportsTo: ceo`
  - Verificar que cada skill listada nos frontmatters dos agentes tem um SKILL.md correspondente em `a360-company/skills/`
  - Verificar que cada AGENTS.md contém as regras de branding (identificação Accelera 360, CTA padrão, PT-BR, sem dados inventados, citar fontes)
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Criar os 5 project templates (pipelines)
  - [x] 7.1 Criar `a360-company/projects/prospect-meeting/PROJECT.md` com frontmatter `name: Prospect Meeting`, `slug: prospect-meeting`, `owner: ceo`, `description`
    - Body com etapas numeradas: 1. cliente-radar (Client Analyst) → 2. mapear-nicho-lite (Market Researcher) → 3. pitch-deck-builder (Content Producer) → 4. meeting-prep (Commercial Strategist)
    - Incluir inputs/outputs esperados de cada etapa e tempo estimado (15-25 min)
    - Trigger: "Vou apresentar pra cliente X"
    - _Requisitos: 8.1, 8.2_
  - [x] 7.2 Criar `a360-company/projects/business-foundation/PROJECT.md` com frontmatter `name: Business Foundation`, `slug: business-foundation`, `owner: ceo`, `description`
    - Body com etapas: 1. nicho-explorer modo B (Market Researcher) → 2. mapear-nicho-lite (Market Researcher) → 3. gtm-architect modo combo (Commercial Strategist) → 4. lp-builder (Content Producer)
    - Tempo estimado: 20-30 min. Trigger: "Quero estruturar minha empresa pra vender IA pra [nicho]"
    - _Requisitos: 8.1, 8.3_
  - [x] 7.3 Criar `a360-company/projects/client-deliverable/PROJECT.md` com frontmatter `name: Client Deliverable`, `slug: client-deliverable`, `owner: ceo`, `description`
    - Body com etapas: 1. cliente-radar (Client Analyst) → 2. mapear-nicho-lite (Market Researcher) → 3. lp-builder (Content Producer) → 4. pitch-deck-builder (Content Producer)
    - Tempo estimado: 15-25 min. Trigger: "Quero entregar pacote completo pro meu cliente"
    - _Requisitos: 8.1, 8.4_
  - [x] 7.4 Criar `a360-company/projects/niche-discovery/PROJECT.md` com frontmatter `name: Niche Discovery`, `slug: niche-discovery`, `owner: ceo`, `description`
    - Body com etapas: 1. nicho-explorer modo A (Market Researcher) → 2. mapear-nicho-lite (Market Researcher, após escolha do usuário)
    - Tempo estimado: 10-15 min. Trigger: "Não sei que nicho escolher"
    - _Requisitos: 8.1, 8.5_
  - [x] 7.5 Criar `a360-company/projects/quick-pitch-deck/PROJECT.md` com frontmatter `name: Quick Pitch Deck`, `slug: quick-pitch-deck`, `owner: ceo`, `description`
    - Body com etapas: 1. mapear-nicho-lite modo rápido (Market Researcher) → 2. pitch-deck-builder (Content Producer)
    - Tempo estimado: 10-15 min. Trigger: "Só preciso do deck pra amanhã"
    - _Requisitos: 8.1, 8.6_

- [x] 8. Criar o README.md do pacote
  - [x] 8.1 Criar `a360-company/README.md` com as seguintes seções:
    - Nome e descrição da empresa (Accelera 360 — Business Accelerator)
    - Organograma em tabela Markdown (5 agentes com nome, título, reportsTo, skills)
    - Lista dos 5 pipelines com etapas e triggers
    - Instruções de importação: `paperclipai company import --from a360-company/`
    - Links para a spec Agent Companies (`docs/companies/companies-spec.md`) e para o Paperclip
    - Atribuição à Accelera 360 com links (accelera360.com.br, yayforms.link/4bRG5aE)
    - _Requisitos: 1.4_

- [x] 9. Checkpoint final — Validar pacote completo
  - Verificar estrutura completa: `COMPANY.md`, `LICENSE`, `.paperclip.yaml`, `README.md` na raiz de `a360-company/`
  - Verificar 5 agentes em `agents/`, 9 skills em `skills/`, 5 projetos em `projects/`
  - Verificar integridade referencial: skills nos agentes → diretórios em skills/, reportsTo → agentes existentes, owner nos projects → agente existente
  - Verificar que o commit SHA `5aeb98cb4548788c65f4812fe8ae91d2dc6f2d8e` está consistente em todos os SKILL.md
  - Ensure all tests pass, ask the user if questions arise.

## Notas

- Este pacote é 100% Markdown/YAML — não há código executável, apenas arquivos de configuração para importação no Paperclip
- Skills são referenciadas (não vendored) do repositório upstream `accelera360/a360-framework-lite`
- Todos os agentes usam adapter `claude_local` configurado no `.paperclip.yaml`
- Os checkpoints validam integridade estrutural e referencial entre os arquivos do pacote
- Cada task referencia os requisitos específicos do documento de requisitos para rastreabilidade
