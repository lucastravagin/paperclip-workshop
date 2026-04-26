# Documento de Requisitos — a360-client-portal

## Introdução

Este documento define os requisitos para o **a360-client-portal**, um portal web client-facing que expõe os entregáveis gerados pelo ecossistema Accelera 360 (a360-company + a360-deliverables) a operadores e clientes/prospects. O portal é uma aplicação React + Express separada que lê dados do Paperclip via API (issues, comentários, attachments) e do storage (PDFs, PPTX, sites gerados pelo a360-deliverables-generator), apresentando um dashboard por cliente com galeria de entregáveis, status de pipeline, chat LLM com RAG sobre os documentos, geração on-demand de novos entregáveis, e links compartilháveis para acesso de clientes sem exposição ao backend Paperclip. A interface é em Português Brasil (PT-BR).

## Glossário

- **Portal**: Aplicação web React + Express que constitui o a360-client-portal
- **Operator**: Usuário parceiro/vendedor da Accelera 360 com acesso completo ao Portal — pode visualizar todos os clientes, disparar geração de entregáveis, gerenciar links compartilháveis e usar o chat LLM
- **Client**: Usuário prospect/cliente final que acessa o Portal via link compartilhável com acesso somente-leitura aos seus próprios entregáveis e chat com seus documentos
- **Client_Record**: Registro de um cliente/prospect no Portal, derivado de issues do Paperclip, contendo nome, setor, status do pipeline e lista de entregáveis associados
- **Deliverable**: Artefato profissional gerado pelo a360-deliverables-generator (PDF, PPTX, HTML site, Markdown) associado a um Client_Record
- **Pipeline_Stage**: Etapa de um pipeline da Accelera 360 (ex: cliente-radar, mapear-nicho-lite, pitch-deck-builder) com status de conclusão rastreado pelo Portal
- **Share_Link**: URL única e segura gerada pelo Portal que permite a um Client acessar seus entregáveis sem autenticação no Paperclip
- **Chat_Session**: Sessão de conversa LLM entre um usuário (Operator ou Client) e o sistema de RAG sobre os entregáveis de um Client_Record específico
- **RAG_Index**: Índice de busca vetorial construído a partir do conteúdo textual dos entregáveis de um Client_Record, usado para contextualizar respostas do LLM
- **Paperclip_API**: API REST do Paperclip (`/api`) usada pelo Portal para buscar issues, comentários, attachments e dados de agentes da empresa a360-company
- **Anthropic_API**: API da Anthropic (Claude) usada pelo Portal para chat, sumarização e geração de conteúdo aprimorado por LLM
- **Deliverables_Generator**: O pacote a360-deliverables-generator que o Portal invoca para gerar novos entregáveis on-demand
- **Inline_Preview**: Visualização embutida de um Deliverable diretamente no Portal sem necessidade de download (PDF viewer, iframe para HTML, renderização de Markdown)
- **Brand_Config**: Configuração de branding Accelera 360 (logo, paleta, tipografia, CTA) aplicada à interface do Portal

## Requisitos

### Requisito 1: Estrutura do Projeto e Stack Técnica

**User Story:** Como desenvolvedor, quero que o portal seja uma aplicação React + Express standalone dentro do workspace, para que possa ser desenvolvida e deployada independentemente do Paperclip.

#### Critérios de Aceitação

1. THE Portal SHALL ser uma aplicação Node.js com frontend React + Vite e backend Express, localizada no diretório `a360-client-portal/` na raiz do workspace
2. THE Portal SHALL usar React com TypeScript para o frontend e Express com TypeScript para o backend, compatível com Node.js >= 20
3. THE Portal SHALL carregar a Brand_Config da Accelera 360 e aplicar a paleta de cores (primária `#0A0A12`, acento `#7C5CFC`, sucesso `#00E639`), tipografia Inter e logo em toda a interface
4. THE Portal SHALL renderizar toda a interface em Português Brasil (PT-BR), mantendo termos de mercado consagrados em inglês (CRM, GTM, ICP, pitch deck, landing page, one-pager, playbook)
5. THE Portal SHALL ler dados do Paperclip via Paperclip_API e do storage de attachments, sem modificar workflows de agentes ou criar issues no Paperclip

### Requisito 2: Autenticação e Autorização

**User Story:** Como operador da Accelera 360, quero que o portal tenha controle de acesso separado para operadores e clientes, para que cada tipo de usuário veja apenas o que lhe é permitido.

#### Critérios de Aceitação

1. THE Portal SHALL suportar dois tipos de acesso: Operator (autenticado com credenciais) e Client (autenticado via Share_Link com token)
2. WHEN um Operator faz login, THE Portal SHALL conceder acesso completo a todos os Client_Records, entregáveis, chat LLM, geração on-demand e gerenciamento de Share_Links
3. WHEN um Client acessa o Portal via Share_Link, THE Portal SHALL conceder acesso somente-leitura aos entregáveis do Client_Record associado àquele Share_Link e acesso ao chat LLM restrito aos documentos daquele Client_Record
4. THE Portal SHALL armazenar credenciais de Operator com hash seguro (bcrypt ou equivalente) em um banco de dados local (SQLite ou equivalente)
5. IF um Share_Link expirado ou inválido for acessado, THEN THE Portal SHALL exibir mensagem informando que o link não é válido e sugerindo contato com o operador
6. THE Portal SHALL usar tokens JWT para sessões de Operator e tokens opacos de uso único para Share_Links, com tempo de expiração configurável

### Requisito 3: Dashboard de Clientes/Prospects

**User Story:** Como operador da Accelera 360, quero ver uma lista de todos os meus clientes/prospects com status do pipeline e entregáveis gerados, para que eu tenha visão geral do meu funil de vendas.

#### Critérios de Aceitação

1. WHEN um Operator acessa o Portal, THE Portal SHALL exibir um dashboard listando todos os Client_Records com: nome do cliente, setor, pipeline ativo, número de entregáveis gerados e data da última atualização
2. THE Portal SHALL sincronizar Client_Records a partir das issues da empresa a360-company no Paperclip, extraindo nome do cliente, setor e pipeline a partir do título e descrição das Parent_Issues
3. WHEN um Operator clica em um Client_Record no dashboard, THE Portal SHALL navegar para a página de detalhes daquele cliente com galeria de entregáveis e status do pipeline
4. THE Portal SHALL permitir ao Operator filtrar Client_Records por nome, setor ou status do pipeline
5. THE Portal SHALL permitir ao Operator ordenar Client_Records por nome, data de criação ou data da última atualização
6. THE Portal SHALL exibir indicadores visuais de status para cada Client_Record: quantidade de entregáveis prontos, pipeline em andamento ou concluído

### Requisito 4: Galeria de Entregáveis

**User Story:** Como operador ou cliente, quero visualizar todos os entregáveis gerados para um cliente específico, com preview inline e opção de download, para que eu acesse os documentos sem sair do portal.

#### Critérios de Aceitação

1. WHEN um usuário (Operator ou Client) acessa a página de um Client_Record, THE Portal SHALL exibir uma galeria com todos os Deliverables associados, organizados por tipo: Briefing do Prospect (PDF), Mapeamento de Nicho (PDF), Pitch Deck (PPTX + PDF), Briefing de Reunião (PDF), Proposta Comercial (PDF), Email de Follow-up (Markdown), One-Pager (PDF), Playbook de Vendas (PDF), Landing Page (HTML site), GTM Strategy (PDF)
2. WHEN um usuário clica em um Deliverable do tipo PDF, THE Portal SHALL exibir um Inline_Preview usando um componente de visualização de PDF embutido no browser
3. WHEN um usuário clica em um Deliverable do tipo PPTX, THE Portal SHALL oferecer download direto do arquivo com nome descritivo incluindo nome do cliente e data
4. WHEN um usuário clica em um Deliverable do tipo HTML (landing page), THE Portal SHALL exibir um Inline_Preview em iframe com opção de abrir em nova aba
5. WHEN um usuário clica em um Deliverable do tipo Markdown (email de follow-up), THE Portal SHALL renderizar o Markdown como HTML formatado com Inline_Preview
6. THE Portal SHALL exibir para cada Deliverable: tipo, data de geração, tamanho do arquivo e botão de download
7. THE Portal SHALL buscar Deliverables a partir dos comentários e attachments das issues do Paperclip associadas ao Client_Record e do Output_Directory do a360-deliverables-generator

### Requisito 5: Status Visual do Pipeline

**User Story:** Como operador, quero ver o progresso visual de cada pipeline para cada cliente, para que eu saiba quais etapas foram concluídas e quais estão pendentes.

#### Critérios de Aceitação

1. WHEN um usuário acessa a página de um Client_Record, THE Portal SHALL exibir uma visualização de progresso do pipeline mostrando cada Pipeline_Stage como um passo sequencial com indicador visual de status (concluído, em andamento, pendente)
2. THE Portal SHALL determinar o status de cada Pipeline_Stage a partir do status das Sub_Issues correspondentes no Paperclip: issue fechada indica etapa concluída, issue aberta com agente atribuído indica em andamento, issue não criada indica pendente
3. THE Portal SHALL suportar a visualização dos 5 pipelines pré-definidos da Accelera 360: prospect-meeting (4 etapas), business-foundation (4 etapas), client-deliverable (4 etapas), niche-discovery (2 etapas) e quick-pitch-deck (2 etapas)
4. WHEN todas as Pipeline_Stages de um pipeline estão concluídas, THE Portal SHALL exibir o pipeline com indicador visual de "concluído" e a data de conclusão
5. THE Portal SHALL exibir o nome da skill e do agente responsável em cada Pipeline_Stage ao passar o cursor (tooltip)

### Requisito 6: Chat LLM com RAG sobre Entregáveis

**User Story:** Como operador ou cliente, quero conversar com um LLM que tem contexto dos entregáveis gerados para um cliente, para que eu possa fazer perguntas sobre o mapeamento de nicho, briefing, proposta e outros documentos sem precisar ler tudo manualmente.

#### Critérios de Aceitação

1. WHEN um usuário acessa a página de um Client_Record, THE Portal SHALL exibir uma interface de chat que permite enviar mensagens em linguagem natural sobre os entregáveis daquele cliente
2. WHEN o usuário envia uma mensagem no chat, THE Portal SHALL buscar trechos relevantes dos entregáveis do Client_Record usando o RAG_Index e enviar a mensagem junto com o contexto recuperado para a Anthropic_API (Claude)
3. THE Portal SHALL construir o RAG_Index extraindo texto dos Deliverables do Client_Record: conteúdo de PDFs (via texto extraído durante geração), conteúdo de Markdowns, e texto de HTMLs
4. THE Portal SHALL manter o histórico da Chat_Session durante a sessão do usuário, enviando as mensagens anteriores como contexto para a Anthropic_API
5. THE Portal SHALL exibir as respostas do LLM formatadas com Markdown renderizado, incluindo referências aos documentos fonte quando aplicável
6. IF a Anthropic_API retornar erro ou estiver indisponível, THEN THE Portal SHALL exibir mensagem informando que o chat está temporariamente indisponível e sugerindo tentar novamente
7. WHILE um Client acessa o chat via Share_Link, THE Portal SHALL restringir o contexto do RAG_Index apenas aos entregáveis do Client_Record associado àquele Share_Link

### Requisito 7: Geração On-Demand de Entregáveis

**User Story:** Como operador, quero solicitar a geração de novos entregáveis via chat ou botão dedicado, para que eu possa criar versões resumidas, emails personalizados ou novos documentos sem sair do portal.

#### Critérios de Aceitação

1. WHEN um Operator envia uma mensagem no chat solicitando geração de conteúdo (ex: "gera uma versão resumida do mapeamento pra enviar pro sócio"), THE Portal SHALL identificar a intenção de geração e invocar o Deliverables_Generator ou a Anthropic_API conforme o tipo de conteúdo solicitado
2. WHEN o Operator solicita geração de um entregável padrão (PDF, PPTX, proposta), THE Portal SHALL invocar o Deliverables_Generator via CLI com os parâmetros do Client_Record e adicionar o resultado à galeria de entregáveis
3. WHEN o Operator solicita geração de conteúdo ad-hoc (resumo, email personalizado, narrativa consolidada), THE Portal SHALL usar a Anthropic_API com contexto dos entregáveis existentes para gerar o conteúdo e exibi-lo no chat com opção de salvar como novo Deliverable
4. THE Portal SHALL exibir indicador de progresso durante a geração de entregáveis e notificar o Operator quando a geração for concluída
5. THE Portal SHALL restringir a funcionalidade de geração on-demand exclusivamente a Operators — Clients via Share_Link não podem solicitar geração
6. IF a geração de um entregável falhar, THEN THE Portal SHALL exibir mensagem de erro descritiva no chat com o motivo da falha

### Requisito 8: Entregáveis Aprimorados por LLM

**User Story:** Como operador da Accelera 360, quero que o portal use LLM para melhorar a qualidade dos entregáveis gerados, para que os documentos sejam mais profissionais e personalizados do que os gerados por regex e templates.

#### Critérios de Aceitação

1. WHEN o Operator solicita geração de um one-pager, THE Portal SHALL usar a Anthropic_API para gerar um resumo executivo coeso a partir do mapeamento de nicho, em vez de usar extração por regex
2. WHEN o Operator solicita geração de um email de follow-up, THE Portal SHALL usar a Anthropic_API para gerar um email personalizado com tom profissional usando dados do meeting-prep e briefing do prospect, em vez de usar placeholders de template
3. WHEN o Operator solicita geração de uma proposta comercial narrativa, THE Portal SHALL usar a Anthropic_API para gerar uma narrativa coesa que conecta o briefing do prospect, mapeamento de nicho e pitch deck em um texto fluido
4. THE Portal SHALL aplicar a Brand_Config da Accelera 360 (tom, terminologia, CTA_Padrao) em todo conteúdo gerado por LLM
5. THE Portal SHALL permitir ao Operator revisar e editar o conteúdo gerado por LLM antes de salvar como Deliverable final
6. THE Portal SHALL incluir o CTA_Padrao da Accelera 360 ao final de todo conteúdo gerado por LLM que será compartilhado com clientes

### Requisito 9: Links Compartilháveis para Clientes

**User Story:** Como operador da Accelera 360, quero gerar links compartilháveis para que meus clientes acessem seus entregáveis sem ver o backend do Paperclip, para que a experiência do cliente seja profissional e focada nos documentos.

#### Critérios de Aceitação

1. WHEN um Operator clica em "Compartilhar" na página de um Client_Record, THE Portal SHALL gerar um Share_Link único contendo um token criptograficamente seguro (mínimo 32 bytes, URL-safe base64)
2. THE Portal SHALL permitir ao Operator configurar o Share_Link com: data de expiração (default 30 dias), quais tipos de Deliverable são visíveis, e se o chat LLM está habilitado para o Client
3. WHEN um Client acessa um Share_Link válido, THE Portal SHALL exibir uma página branded com a galeria de entregáveis permitidos, status do pipeline e chat LLM (se habilitado), sem exibir elementos de navegação de Operator
4. THE Portal SHALL permitir ao Operator listar, revogar e recriar Share_Links para cada Client_Record
5. THE Portal SHALL registrar acessos a Share_Links com timestamp e IP para auditoria do Operator
6. WHEN um Share_Link é acessado, THE Portal SHALL exibir o nome e logo da Accelera 360 no cabeçalho e o nome do cliente no título da página

### Requisito 10: Sincronização com Paperclip

**User Story:** Como operador, quero que o portal sincronize automaticamente com o Paperclip para refletir novos clientes, entregáveis e atualizações de pipeline, para que eu não precise atualizar manualmente o portal.

#### Critérios de Aceitação

1. THE Portal SHALL sincronizar dados com o Paperclip periodicamente (intervalo configurável, default 5 minutos), buscando novas issues, comentários e attachments da empresa a360-company
2. WHEN o Operator acessa o dashboard ou a página de um Client_Record, THE Portal SHALL verificar se há atualizações disponíveis e exibir indicador visual se dados mais recentes existirem
3. THE Portal SHALL permitir ao Operator forçar uma sincronização manual via botão "Sincronizar agora" no dashboard
4. THE Portal SHALL mapear issues do Paperclip para Client_Records usando a seguinte lógica: Parent_Issues de projetos da a360-company representam Client_Records, Sub_Issues representam Pipeline_Stages, e comentários/attachments das Sub_Issues representam Deliverables
5. THE Portal SHALL armazenar dados sincronizados em cache local (SQLite ou equivalente) para servir o frontend sem depender de disponibilidade contínua do Paperclip
6. IF a Paperclip_API estiver indisponível durante sincronização, THEN THE Portal SHALL usar os dados em cache e exibir indicador informando a data da última sincronização bem-sucedida

### Requisito 11: Servir Arquivos de Entregáveis

**User Story:** Como operador ou cliente, quero que o portal sirva os arquivos de entregáveis (PDFs, PPTX, HTMLs) para preview e download, para que eu não precise acessar o storage diretamente.

#### Critérios de Aceitação

1. THE Portal SHALL servir arquivos de Deliverables via endpoints HTTP autenticados, verificando que o usuário tem acesso ao Client_Record correspondente antes de servir o arquivo
2. WHEN um Deliverable é solicitado para preview, THE Portal SHALL servir o arquivo com headers HTTP apropriados: `Content-Type` correto para o tipo de arquivo, `Content-Disposition: inline` para preview e `Content-Disposition: attachment` para download
3. THE Portal SHALL buscar arquivos de Deliverables do storage do Paperclip (disco local ou S3) usando os caminhos registrados nos attachments das issues
4. THE Portal SHALL buscar também arquivos do Output_Directory do a360-deliverables-generator quando disponíveis localmente
5. IF um arquivo de Deliverable não for encontrado no storage, THEN THE Portal SHALL exibir mensagem informando que o arquivo não está disponível e sugerindo regeneração

### Requisito 12: Interface de Chat

**User Story:** Como usuário do portal, quero uma interface de chat fluida e responsiva, para que a interação com o LLM seja natural e produtiva.

#### Critérios de Aceitação

1. THE Portal SHALL exibir a interface de chat como um painel lateral ou seção dedicada na página do Client_Record, acessível sem navegar para outra página
2. THE Portal SHALL renderizar mensagens do LLM com suporte a Markdown: títulos, listas, negrito, itálico, blocos de código e links
3. WHEN o LLM está processando uma resposta, THE Portal SHALL exibir indicador de digitação (typing indicator) até que a resposta completa seja recebida
4. THE Portal SHALL permitir ao usuário copiar o conteúdo de qualquer mensagem do LLM com um clique
5. THE Portal SHALL exibir sugestões de perguntas iniciais baseadas nos tipos de Deliverables disponíveis para o Client_Record (ex: "O que diz o mapeamento de nicho?", "Quais são as principais dores identificadas?", "Resuma a proposta comercial")
6. THE Portal SHALL limitar o histórico da Chat_Session a 50 mensagens por sessão para controlar custos de tokens da Anthropic_API

### Requisito 13: Tratamento de Erros e Resiliência

**User Story:** Como operador, quero que o portal funcione de forma resiliente mesmo quando serviços externos estão indisponíveis, para que eu possa acessar dados em cache e entregáveis já baixados.

#### Critérios de Aceitação

1. IF a Paperclip_API estiver indisponível, THEN THE Portal SHALL servir dados do cache local e exibir banner informando "Dados offline — última sincronização em {data}"
2. IF a Anthropic_API estiver indisponível, THEN THE Portal SHALL desabilitar o chat LLM e exibir mensagem informando que o chat está temporariamente indisponível
3. IF o Deliverables_Generator falhar durante geração on-demand, THEN THE Portal SHALL exibir mensagem de erro no chat com detalhes da falha e sugerir tentar novamente
4. THE Portal SHALL registrar erros de integração (Paperclip_API, Anthropic_API, Deliverables_Generator) em logs estruturados com timestamp, tipo de erro e contexto
5. THE Portal SHALL exibir todas as mensagens de erro em PT-BR com linguagem clara e acionável

### Requisito 14: Configuração e Variáveis de Ambiente

**User Story:** Como desenvolvedor, quero que o portal seja configurável via variáveis de ambiente, para que eu possa deployar em diferentes ambientes sem alterar código.

#### Critérios de Aceitação

1. THE Portal SHALL ler as seguintes variáveis de ambiente: `PAPERCLIP_API_URL` (URL base da Paperclip API), `ANTHROPIC_API_KEY` (chave da API Anthropic), `PORTAL_PORT` (porta do servidor, default 3200), `PORTAL_SECRET` (segredo para assinatura de JWT e tokens), `COMPANY_SLUG` (slug da empresa no Paperclip, default `a360-company`)
2. THE Portal SHALL ler opcionalmente: `STORAGE_PATH` (caminho do storage local de attachments), `SYNC_INTERVAL_MS` (intervalo de sincronização em milissegundos, default 300000), `SHARE_LINK_EXPIRY_DAYS` (dias de expiração de Share_Links, default 30), `ANTHROPIC_MODEL` (modelo Claude a usar, default `claude-sonnet-4-20250514`)
3. IF variáveis obrigatórias (`PAPERCLIP_API_URL`, `ANTHROPIC_API_KEY`, `PORTAL_SECRET`) estiverem ausentes, THEN THE Portal SHALL exibir mensagem de erro descritiva listando as variáveis faltantes e encerrar com código de saída 1
4. THE Portal SHALL suportar um arquivo `.env` na raiz do diretório `a360-client-portal/` para configuração local

