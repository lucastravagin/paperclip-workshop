# Implementation Plan: a360-client-portal

## Overview

Implementação incremental do portal web a360-client-portal — uma aplicação React + Vite (frontend) com Express + SQLite (backend) que expõe entregáveis do ecossistema Accelera 360 a operadores e clientes. Cada task constrói sobre as anteriores, começando pela infraestrutura do projeto, passando pelos serviços backend, e finalizando com o frontend React e integração completa.

## Tasks

- [x] 1. Scaffold do projeto e configuração base
  - [x] 1.1 Criar estrutura de diretórios e package.json
    - Criar `a360-client-portal/` com `package.json` (dependências: react, react-dom, react-router-dom, vite, express, better-sqlite3, drizzle-orm, drizzle-kit, bcrypt, jsonwebtoken, @anthropic-ai/sdk, uuid, dotenv, cheerio, pdf-parse, marked, tailwindcss, fast-check, vitest, supertest, @types/*)
    - Criar `tsconfig.json` (frontend), `tsconfig.server.json` (backend), `vite.config.ts`, `drizzle.config.ts`
    - Criar `.env.example` com todas as variáveis documentadas
    - Criar estrutura de diretórios: `shared/`, `server/`, `src/`, `public/`, `tests/`
    - _Requirements: 1.1, 1.2, 14.4_

  - [x] 1.2 Implementar shared types e constants
    - Criar `shared/types.ts` com todas as interfaces DTO (ClientRecordDTO, DeliverableDTO, PipelineStageDTO, ShareLinkDTO, ChatMessageDTO, SyncStatusDTO, ErrorResponse)
    - Criar `shared/constants.ts` com DELIVERABLE_LABELS, PIPELINES (5 pipelines pré-definidos com stages), e mapeamento de Content-Type
    - _Requirements: 1.4, 4.1, 5.3_

  - [x] 1.3 Implementar config loader e validação de env vars
    - Criar `server/config.ts` com interface `PortalConfig` e função `loadConfig()`
    - Validar variáveis obrigatórias (PAPERCLIP_API_URL, ANTHROPIC_API_KEY, PORTAL_SECRET) — throw com mensagem PT-BR listando faltantes
    - Aplicar defaults para opcionais (PORTAL_PORT=3200, COMPANY_SLUG=a360-company, SYNC_INTERVAL_MS=300000, SHARE_LINK_EXPIRY_DAYS=30, ANTHROPIC_MODEL=claude-sonnet-4-20250514)
    - _Requirements: 14.1, 14.2, 14.3_

  - [ ]* 1.4 Write property test for config validation
    - **Property 17: Configuration Validation**
    - Test com fast-check: gerar combinações aleatórias de env vars presentes/ausentes; verificar que required ausentes → erro listando exatamente as faltantes; todos required presentes → config com defaults corretos
    - **Validates: Requirements 14.1, 14.2, 14.3**

  - [x] 1.5 Implementar SQLite schema com Drizzle ORM
    - Criar `server/db/schema.ts` com todas as tabelas: operators, clientRecords, pipelineStages, deliverables, shareLinks, shareLinkAccesses, chatSessions, chatMessages, ragChunks, syncMetadata
    - Criar `server/db/client.ts` com conexão better-sqlite3 e inicialização do Drizzle
    - Gerar migration inicial com drizzle-kit
    - _Requirements: 2.4, 10.5_

  - [x] 1.6 Implementar logger estruturado e error handler
    - Criar `server/lib/logger.ts` com formato LogEntry (timestamp ISO 8601, level, errorType, context com service/clientRecordId/operatorId/shareLinkId/requestId, message, stack)
    - Criar `server/middleware/error-handler.ts` com middleware Express global que retorna ErrorResponse em PT-BR e loga com logger estruturado
    - _Requirements: 13.4, 13.5_

  - [ ]* 1.7 Write property test for error messages PT-BR
    - **Property 18: Error Messages in PT-BR with Structured Logging**
    - Test com fast-check: gerar tipos de erro aleatórios do catálogo; verificar que mensagem user-facing é PT-BR e log estruturado contém timestamp, errorType, context
    - **Validates: Requirements 13.4, 13.5**

- [x] 2. Checkpoint — Verificar scaffold
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Autenticação e autorização
  - [x] 3.1 Implementar auth service
    - Criar `server/services/auth-service.ts` com: createOperator (bcrypt 12 rounds), login (valida credenciais, retorna JWT 24h), createShareLink (token 32 bytes base64url, expiração configurável, tipos permitidos, chat enabled), validateShareToken (verifica expiração e revogação), revokeShareLink, listShareLinks
    - _Requirements: 2.1, 2.4, 2.5, 2.6, 9.1, 9.2, 9.4_

  - [ ]* 3.2 Write property test for password hash round-trip
    - **Property 2: Password Hash Round-Trip**
    - Test com fast-check: gerar strings não-vazias aleatórias; verificar hash ≠ plaintext, bcrypt.compare(password, hash) = true, bcrypt.compare(otherPassword, hash) = false
    - **Validates: Requirements 2.4**

  - [ ]* 3.3 Write property test for share token cryptographic security
    - **Property 3: Share Token Cryptographic Security**
    - Test com fast-check: gerar params de share link; verificar token decodifica para ≥32 bytes, matches [A-Za-z0-9_-]+, tokens únicos em batch
    - **Validates: Requirements 2.6, 9.1**

  - [ ]* 3.4 Write property test for share token expiration enforcement
    - **Property 4: Share Token Expiration Enforcement**
    - Test com fast-check: gerar share links com datas passadas e futuras; verificar expirado → null, válido + não revogado → share link com permissões corretas
    - **Validates: Requirements 2.5**

  - [ ]* 3.5 Write property test for share link configuration round-trip
    - **Property 12: Share Link Configuration Round-Trip**
    - Test com fast-check: gerar configs aleatórias (expiry 1-365 dias, subset de tipos, chat enabled/disabled); criar e ler de volta; verificar preservação exata dos valores
    - **Validates: Requirements 9.2**

  - [x] 3.6 Implementar auth middleware
    - Criar `server/middleware/auth.ts` com: authMiddleware (extrai JWT do header Authorization ou share token da query/path), requireOperator (requer type === 'operator')
    - Resolver AuthContext com permissions corretas: operator → full access; client → canViewAllClients=false, canGenerateDeliverables=false, canManageShareLinks=false, chatClientScope=clientRecordId
    - Retornar 401 com mensagem PT-BR se nenhum token válido
    - _Requirements: 2.1, 2.2, 2.3_

  - [ ]* 3.7 Write property test for auth context resolution
    - **Property 1: Auth Context Resolution**
    - Test com fast-check: gerar operadores e share links aleatórios; verificar JWT → operator context com todas permissions true; share token → client context com permissions restritas e chatClientScope correto
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x] 3.8 Implementar auth routes
    - Criar `server/routes/auth.ts` com: POST /api/auth/login (retorna JWT), POST /api/auth/operators (cria operador, requer operator auth)
    - _Requirements: 2.1, 2.2_

- [x] 4. Checkpoint — Verificar autenticação
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Paperclip sync e data layer
  - [x] 5.1 Implementar Paperclip client
    - Criar `server/lib/paperclip-client.ts` com: getCompanyIssues, getSubIssues, getComments, getIssue, ping
    - Usar fetch nativo (Node.js 20+), timeout 30s, retry com backoff para 5xx (max 3 tentativas)
    - _Requirements: 1.5, 10.1_

  - [x] 5.2 Implementar sync service
    - Criar `server/services/sync-service.ts` com: syncAll (sincronização completa), startPolling (intervalo configurável), stopPolling, getStatus
    - Lógica de mapeamento: Parent Issues → client_records (nome do título, setor da descrição), Sub Issues → pipeline_stages (closed=completed, open+assigned=in_progress, missing=pending), Comments com attachments → deliverables (tipo por extensão: .pdf, .pptx, .html, .md)
    - Upsert usando paperclip_issue_id como chave natural
    - Fallback para cache quando Paperclip indisponível
    - _Requirements: 3.2, 10.1, 10.2, 10.4, 10.5, 10.6, 13.1_

  - [ ]* 5.3 Write property test for sync mapping
    - **Property 5: Sync Mapping — Issues to Client Records and Pipeline Stages**
    - Test com fast-check: gerar hierarquias de issues Paperclip aleatórias (parent issues com títulos/descrições, sub-issues com statuses, comments com attachments); verificar mapeamento correto de client_records, pipeline_stages (status derivation), deliverables (type inference por extensão)
    - **Validates: Requirements 3.2, 4.7, 5.2, 5.4, 10.4**

  - [x] 5.4 Implementar sync routes
    - Criar `server/routes/sync.ts` com: POST /api/sync/trigger (forçar sincronização, requer operator), GET /api/sync/status (status da última sincronização)
    - _Requirements: 10.3_

  - [x] 5.5 Implementar client routes
    - Criar `server/routes/clients.ts` com: GET /api/clients (listar com filtros por nome, setor, pipeline status e ordenação por nome, createdAt, updatedAt), GET /api/clients/:id (detalhes com pipeline e contagem de entregáveis), GET /api/clients/:id/pipeline (stages do pipeline), GET /api/clients/:id/deliverables (lista de entregáveis)
    - Aplicar scoping: operator vê todos, client vê apenas seu clientRecordId
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6, 4.7, 5.1, 5.2, 5.3_

  - [ ]* 5.6 Write property test for client record filtering
    - **Property 6: Client Record Filtering**
    - Test com fast-check: gerar listas de client records (1-50) com nomes, setores, statuses aleatórios e critérios de filtro; verificar que resultado contém exatamente os records que match todos os critérios
    - **Validates: Requirements 3.4**

  - [ ]* 5.7 Write property test for client record sorting
    - **Property 7: Client Record Sorting**
    - Test com fast-check: gerar listas de client records (1-50) com datas e nomes aleatórios, campo de sort + direção; verificar ordem correta e mesmos elementos
    - **Validates: Requirements 3.5**

- [x] 6. Checkpoint — Verificar sync e data layer
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. File serving e deliverables
  - [x] 7.1 Implementar file service
    - Criar `server/services/file-service.ts` com: resolvePath (busca storage_path no SQLite, tenta Paperclip storage, tenta output directory, retorna null se não encontrado), serveFile (retorna stream com Content-Type e Content-Disposition corretos)
    - Mapeamento: .pdf → application/pdf + inline, .pptx → application/vnd.openxmlformats... + attachment, .html → text/html + inline, .md → text/markdown renderizado como HTML
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [ ]* 7.2 Write property test for file serving correct headers
    - **Property 15: File Serving Correct Headers**
    - Test com fast-check: gerar nomes de arquivo com extensões suportadas (.pdf, .pptx, .html, .md); verificar Content-Type e Content-Disposition corretos para cada extensão
    - **Validates: Requirements 11.2**

  - [ ]* 7.3 Write property test for file serving access control
    - **Property 14: File Serving Access Control**
    - Test com fast-check: gerar deliverables atribuídos a client records aleatórios e auth contexts com escopos variados; verificar 403 quando auth context não inclui acesso ao client record do deliverable
    - **Validates: Requirements 11.1**

  - [x] 7.4 Implementar deliverable routes
    - Criar `server/routes/deliverables.ts` com: GET /api/deliverables/:id/file (download), GET /api/deliverables/:id/preview (preview inline)
    - Verificar acesso: operator acessa qualquer deliverable, client acessa apenas deliverables do seu clientRecordId e tipos permitidos pelo share link
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 11.1, 11.2_

  - [ ]* 7.5 Write property test for share link deliverable type filtering
    - **Property 13: Share Link Deliverable Type Filtering**
    - Test com fast-check: gerar sets de tipos permitidos e listas de deliverables com tipos variados; verificar que apenas deliverables com tipos permitidos são retornados e todos os de tipos permitidos estão incluídos
    - **Validates: Requirements 9.3**

  - [ ]* 7.6 Write property test for deliverable grouping by type
    - **Property 8: Deliverable Grouping by Type**
    - Test com fast-check: gerar listas de deliverables (1-30) com tipos aleatórios; verificar cada deliverable em exatamente um grupo, todos no grupo com mesmo tipo, contagem total preservada
    - **Validates: Requirements 4.1**

- [x] 8. Checkpoint — Verificar file serving
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. RAG e chat service
  - [x] 9.1 Implementar RAG service
    - Criar `server/services/rag-service.ts` com: indexDeliverable (extrai texto de PDF via pdf-parse, Markdown via leitura direta, HTML via cheerio strip tags; divide em chunks de ~500 tokens com overlap de 50 tokens; armazena em rag_chunks), search (tokeniza query, calcula TF-IDF score por chunk, retorna top-K ordenados por score), reindexClient
    - _Requirements: 6.2, 6.3_

  - [ ]* 9.2 Write property test for RAG text chunking
    - **Property 9: RAG Text Chunking**
    - Test com fast-check: gerar textos aleatórios (100-10000 chars); verificar chunks ~500 tokens (±10% para non-final), overlap ~50 tokens, reconstrução preserva texto original, nenhum chunk vazio
    - **Validates: Requirements 6.3**

  - [ ]* 9.3 Write property test for RAG search relevance
    - **Property 10: RAG Search Relevance**
    - Test com fast-check: gerar conteúdo textual, indexar, gerar queries com palavras do conteúdo; verificar pelo menos um resultado com score positivo, resultados ordenados por score descendente
    - **Validates: Requirements 6.2**

  - [ ]* 9.4 Write property test for RAG scope restriction
    - **Property 11: RAG Scope Restriction for Share Links**
    - Test com fast-check: gerar dois client records com conteúdo indexado distinto e share link scoped a um; verificar que busca no contexto do share link retorna apenas chunks do client scoped
    - **Validates: Requirements 6.7**

  - [x] 9.5 Implementar Anthropic client
    - Criar `server/lib/anthropic-client.ts` com: chat (envia system + messages, maxTokens default 4096, modelo configurável), ping (health check)
    - Usar SDK oficial @anthropic-ai/sdk
    - _Requirements: 6.2, 6.6_

  - [x] 9.6 Implementar chat service
    - Criar `server/services/chat-service.ts` com: sendMessage (busca RAG context, monta system prompt PT-BR com nome do cliente, envia histórico + contexto + query para Anthropic, retorna resposta com sources), getHistory (retorna mensagens da sessão), detectGenerationIntent (identifica pedidos de geração: standard para entregáveis padrão, adhoc para resumos/emails/narrativas)
    - Limitar histórico enviado ao Anthropic a 50 mensagens mais recentes
    - _Requirements: 6.1, 6.2, 6.4, 6.5, 6.6, 7.1, 12.6_

  - [ ]* 9.7 Write property test for chat history limit
    - **Property 16: Chat History Limit**
    - Test com fast-check: gerar sessões com 1-200 mensagens; verificar que mensagens enviadas à API são no máximo 50 e são as 50 mais recentes
    - **Validates: Requirements 12.6**

  - [x] 9.8 Implementar chat routes
    - Criar `server/routes/chat.ts` com: POST /api/chat/:clientId/message (enviar mensagem), GET /api/chat/:clientId/history (histórico), GET /api/chat/:clientId/suggestions (sugestões baseadas nos tipos de deliverables disponíveis)
    - Aplicar scoping: client via share link só acessa chat do seu clientRecordId e se chatEnabled
    - _Requirements: 6.1, 6.7, 12.1, 12.5_

- [x] 10. Checkpoint — Verificar RAG e chat
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Geração on-demand de entregáveis
  - [x] 11.1 Implementar generation service
    - Criar `server/services/generation-service.ts` com: generateStandard (spawn a360-deliver CLI com --client, --from-issue, --types, --output-dir; rastreia job status), generateAdhoc (usa Anthropic API com contexto RAG, aplica Brand_Config e CTA_Padrão, retorna Markdown com opção de salvar), getStatus (retorna estado do job: pending/running/completed/failed)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 8.4, 8.6_

  - [x] 11.2 Implementar generation routes
    - Criar `server/routes/generate.ts` com: POST /api/generate/:clientId (iniciar geração, requer operator), GET /api/generate/:jobId/status (status do job)
    - Restringir a operators — clients via share link recebem 403
    - _Requirements: 7.5, 7.6_

  - [x] 11.3 Implementar share link routes
    - Criar `server/routes/share.ts` com: POST /api/share (criar share link, requer operator), GET /api/share/:token (acessar share link — resolve token, registra acesso com timestamp e IP, retorna dados do client), GET /api/share/links/:clientId (listar share links de um client, requer operator), DELETE /api/share/:id (revogar share link, requer operator)
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 12. Implementar Express server entry point
  - Criar `server/index.ts` que: carrega config (exit code 1 se variáveis faltantes), inicializa DB + migrations, registra middleware (CORS, JSON parser, auth, error handler), monta todas as routes sob /api, inicia sync polling, serve frontend estático em produção, escuta na porta configurada
  - _Requirements: 1.1, 14.1, 14.3_

- [x] 13. Checkpoint — Verificar backend completo
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Frontend — Setup e componentes base
  - [x] 14.1 Configurar React app e roteamento
    - Criar `src/main.tsx` (entry point React), `src/App.tsx` (React Router com rotas: /login, /dashboard, /clients/:id, /share/:token)
    - Configurar Tailwind CSS com brand tokens (primária #0A0A12, acento #7C5CFC, sucesso #00E639, tipografia Inter)
    - Criar `src/styles/globals.css` com Tailwind directives e custom properties
    - Copiar `public/logo-a360.png` dos assets
    - _Requirements: 1.1, 1.3, 1.4_

  - [x] 14.2 Implementar API client frontend
    - Criar `src/api/client.ts` com: get, post, delete, getBlob — injeta Authorization Bearer JWT do localStorage ou token de share link da URL automaticamente
    - Tratamento de erros: 401 → redirect para login, outros → exibe mensagem PT-BR do ErrorResponse
    - _Requirements: 2.1, 13.5_

  - [x] 14.3 Implementar hooks de estado
    - Criar `src/hooks/useAuth.ts` (login/logout, armazena JWT no localStorage, estado de autenticação)
    - Criar `src/hooks/useChat.ts` (estado do chat, sendMessage, histórico, loading indicator)
    - Criar `src/hooks/useSync.ts` (polling do status de sincronização, indicador visual)
    - _Requirements: 2.1, 6.1, 10.2_

  - [x] 14.4 Implementar componentes de layout e branding
    - Criar `src/components/Layout.tsx` (app shell com sidebar, header com logo Accelera 360, navegação)
    - Criar `src/components/BrandHeader.tsx` (header com logo e nome do cliente para share views)
    - Criar `src/components/SyncIndicator.tsx` (badge com status da última sincronização, botão "Sincronizar agora")
    - Toda UI em PT-BR, termos técnicos em inglês conforme requisito
    - _Requirements: 1.3, 1.4, 9.6, 10.2_

- [x] 15. Frontend — Páginas e componentes de negócio
  - [x] 15.1 Implementar LoginPage
    - Criar `src/pages/LoginPage.tsx` com form de username + password, branding Accelera 360, redirect para /dashboard após login
    - _Requirements: 2.1, 2.2_

  - [x] 15.2 Implementar DashboardPage
    - Criar `src/pages/DashboardPage.tsx` com grid de ClientCards (nome, setor, pipeline, contagem de entregáveis, última atualização)
    - Criar `src/components/ClientCard.tsx` com indicadores visuais de status
    - Implementar barra de filtros (busca por nome, filtro por setor, filtro por status do pipeline) e ordenação (nome, data de criação, última atualização)
    - Click em card → navega para /clients/:id
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6_

  - [x] 15.3 Implementar ClientDetailPage
    - Criar `src/pages/ClientDetailPage.tsx` com header (nome do cliente, setor), PipelineProgress, DeliverableGallery, ChatPanel, ShareLinkManager, botão "Gerar Entregável"
    - _Requirements: 3.3, 4.1, 5.1, 6.1, 9.1_

  - [x] 15.4 Implementar PipelineProgress
    - Criar `src/components/PipelineProgress.tsx` com visualização de etapas sequenciais: indicador visual de status (concluído ✓, em andamento ●, pendente ○), tooltip com nome da skill e agente responsável, indicador de "concluído" com data quando todas etapas completas
    - Suportar os 5 pipelines pré-definidos
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [x] 15.5 Implementar DeliverableGallery e InlinePreview
    - Criar `src/components/DeliverableGallery.tsx` com grid de DeliverableCards organizados por tipo
    - Criar `src/components/DeliverableCard.tsx` com tipo, data de geração, tamanho, botão de download
    - Criar `src/components/InlinePreview.tsx` com: PDF viewer embutido (embed/object), iframe para HTML, Markdown renderizado como HTML (usando marked), download direto para PPTX
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [x] 15.6 Implementar ChatPanel e ChatMessage
    - Criar `src/components/ChatPanel.tsx` como painel lateral/seção dedicada com input de mensagem, lista de mensagens, typing indicator, sugestões de perguntas iniciais baseadas nos tipos de deliverables
    - Criar `src/components/ChatMessage.tsx` com renderização Markdown (títulos, listas, negrito, itálico, blocos de código, links), botão de copiar conteúdo, referências a documentos fonte
    - Integrar com useChat hook
    - _Requirements: 6.1, 6.5, 12.1, 12.2, 12.3, 12.4, 12.5_

  - [x] 15.7 Implementar ShareLinkManager
    - Criar `src/components/ShareLinkManager.tsx` com: botão "Compartilhar", form de configuração (data de expiração, tipos de deliverable visíveis, chat habilitado), lista de share links existentes com opção de revogar/recriar, cópia de URL com um clique
    - _Requirements: 9.1, 9.2, 9.4_

  - [x] 15.8 Implementar ShareViewPage
    - Criar `src/pages/ShareViewPage.tsx` acessível via /share/:token com: BrandHeader (logo Accelera 360 + nome do cliente), DeliverableGallery filtrada pelos tipos permitidos, PipelineProgress (somente leitura), ChatPanel (se habilitado), sem navegação de operator, sem botões de geração/compartilhamento
    - Exibir página de erro branded se token expirado/inválido com mensagem PT-BR
    - _Requirements: 2.3, 2.5, 9.3, 9.6_

  - [x] 15.9 Implementar feedback de geração on-demand no frontend
    - Integrar detecção de intenção de geração no ChatPanel: quando operator solicita geração, exibir indicador de progresso, notificar quando concluída, exibir erro descritivo se falhar
    - Adicionar botão "Gerar Entregável" no ClientDetailPage com seleção de tipo
    - Permitir revisão e edição de conteúdo gerado por LLM antes de salvar
    - _Requirements: 7.1, 7.4, 7.5, 7.6, 8.5_

- [x] 16. Checkpoint — Verificar frontend completo
  - Ensure all tests pass, ask the user if questions arise.

- [x] 17. Integração e wiring final
  - [x] 17.1 Conectar frontend ao backend em dev mode
    - Configurar Vite proxy para /api → Express backend em vite.config.ts
    - Verificar fluxo completo: login → dashboard → client detail → galeria → preview → chat → geração → share link
    - _Requirements: 1.1_

  - [x] 17.2 Implementar resiliência e fallbacks
    - Verificar banner "Dados offline — última sincronização em {data}" quando Paperclip indisponível
    - Verificar desabilitação do chat quando Anthropic indisponível
    - Verificar mensagens de erro PT-BR em todos os cenários de falha
    - _Requirements: 13.1, 13.2, 13.3, 13.5_

  - [ ]* 17.3 Write integration tests for API routes
    - Testar fluxo completo com supertest: auth (login, create operator), clients (list, filter, sort, detail), deliverables (list, file serve), chat (send message, history), share links (create, access, revoke), sync (trigger, status), generate (trigger, status)
    - Usar SQLite in-memory e mocks para Paperclip API e Anthropic API
    - _Requirements: 2.1, 3.1, 4.7, 6.1, 9.1, 10.3, 11.1_

- [x] 18. Final checkpoint — Verificar integração completa
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document (18 properties total)
- Unit tests validate specific examples and edge cases
- The project uses TypeScript throughout (frontend React + Vite, backend Express + better-sqlite3 + Drizzle)
- All UI text is in PT-BR, technical terms kept in English per requirements
- fast-check is used for property-based testing, consistent with a360-deliverables
