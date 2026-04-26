# Design — a360-client-portal

## Overview

O **a360-client-portal** é uma aplicação web standalone (React + Vite frontend, Express backend) que expõe os entregáveis gerados pelo ecossistema Accelera 360 a operadores e clientes/prospects. O portal vive em `a360-client-portal/` na raiz do workspace, com seu próprio `package.json`, independente do monorepo Paperclip.

### Fluxo Principal

```
Paperclip API (issues, comentários, attachments)
  → Sync Service (polling periódico)
    → SQLite Cache (client_records, deliverables, pipeline_stages)
      → Express API (REST endpoints autenticados)
        → React Frontend (dashboard, galeria, chat, share links)

Anthropic API (Claude)
  → Chat Service (RAG + conversação)
    → React Chat UI

a360-deliverables-generator (CLI)
  → Generation Service (invocação on-demand)
    → Novos entregáveis na galeria
```

### Decisões de Design

1. **SQLite via better-sqlite3** — Banco local síncrono, zero-config, ideal para cache de dados do Paperclip e armazenamento de sessões/tokens. Drizzle ORM para type-safety e migrations. Escolhido sobre PostgreSQL por ser standalone e não requerer infraestrutura adicional.

2. **RAG com keyword matching + TF-IDF** — Em vez de embeddings vetoriais (que requerem modelo de embedding adicional), usamos extração de texto dos entregáveis + busca por relevância com TF-IDF simples. O contexto recuperado é enviado ao Claude junto com a pergunta. Isso mantém a stack simples e evita dependência de modelo de embedding.

3. **JWT para operadores, tokens opacos para share links** — Operadores autenticam com credenciais (bcrypt hash) e recebem JWT. Share links usam tokens criptograficamente seguros (32 bytes, base64url) armazenados no SQLite com expiração configurável. Dois fluxos de auth distintos, middleware unificado.

4. **Sync service com polling** — O portal faz polling periódico da Paperclip API (default 5min) e armazena tudo em SQLite. O frontend nunca acessa o Paperclip diretamente. Isso garante funcionamento offline e desacopla o portal da disponibilidade do Paperclip.

5. **Geração on-demand via child process** — O portal invoca o `a360-deliver generate` CLI como child process com `--from-issue` ou `--input-dir`. Isso reutiliza toda a lógica do generator sem duplicação, e isola falhas do generator do processo principal do portal.

6. **Monorepo interno com shared types** — Frontend e backend compartilham tipos TypeScript via diretório `shared/`. Build separado com Vite (frontend) e tsc (backend). Não é um workspace npm — apenas convenção de diretórios.

7. **Interface 100% PT-BR** — Toda a UI, mensagens de erro, labels e placeholders em Português Brasil. Termos técnicos consagrados (CRM, GTM, ICP, pitch deck, landing page, one-pager, playbook) mantidos em inglês conforme requisito.

---

## Architecture

### Diagrama de Componentes

```mermaid
graph TD
    subgraph Frontend["Frontend (React + Vite)"]
        Pages["Pages<br/>(Dashboard, ClientDetail, ShareView, Login)"]
        Components["Components<br/>(DeliverableGallery, PipelineProgress, ChatPanel)"]
        Hooks["Hooks<br/>(useAuth, useChat, useSync)"]
        APIClient["API Client<br/>(fetch wrapper)"]
    end

    subgraph Backend["Backend (Express)"]
        AuthMW["Auth Middleware<br/>(JWT + ShareToken)"]
        Routes["Routes<br/>(/api/auth, /api/clients, /api/deliverables, /api/chat, /api/share, /api/sync, /api/generate)"]
        Services["Services"]
        SyncSvc["Sync Service<br/>(Paperclip polling)"]
        ChatSvc["Chat Service<br/>(Anthropic + RAG)"]
        GenSvc["Generation Service<br/>(CLI invocation)"]
        FileSvc["File Service<br/>(serve deliverables)"]
        RAGSvc["RAG Service<br/>(text extraction + search)"]
    end

    subgraph Storage["Storage"]
        SQLite["SQLite<br/>(better-sqlite3 + Drizzle)"]
        PaperclipStorage["Paperclip Storage<br/>(disco local / S3)"]
        OutputDir["Output Directory<br/>(entregáveis gerados)"]
    end

    subgraph External["External Services"]
        PaperclipAPI["Paperclip API<br/>(/api)"]
        AnthropicAPI["Anthropic API<br/>(Claude)"]
        DeliverablesCLI["a360-deliver CLI"]
    end

    Pages --> APIClient
    APIClient --> AuthMW
    AuthMW --> Routes
    Routes --> Services
    Services --> SyncSvc
    Services --> ChatSvc
    Services --> GenSvc
    Services --> FileSvc
    Services --> RAGSvc

    SyncSvc --> PaperclipAPI
    SyncSvc --> SQLite
    ChatSvc --> AnthropicAPI
    ChatSvc --> RAGSvc
    GenSvc --> DeliverablesCLI
    FileSvc --> PaperclipStorage
    FileSvc --> OutputDir
    RAGSvc --> SQLite
    Routes --> SQLite
```

### Diagrama de Fluxo — Sync

```mermaid
sequenceDiagram
    participant Timer as Sync Timer
    participant Sync as Sync Service
    participant API as Paperclip API
    participant DB as SQLite

    Timer->>Sync: tick (every 5min)
    Sync->>API: GET /api/companies/{slug}/issues
    API-->>Sync: Parent Issues (Client_Records)
    loop Para cada Parent Issue
        Sync->>API: GET /api/issues/{id}/sub-issues
        API-->>Sync: Sub Issues (Pipeline Stages)
        Sync->>API: GET /api/issues/{id}/comments
        API-->>Sync: Comments + Attachments (Deliverables)
    end
    Sync->>DB: Upsert client_records, pipeline_stages, deliverables
    Sync->>DB: Update last_sync_at
```

### Diagrama de Fluxo — Chat com RAG

```mermaid
sequenceDiagram
    participant User as Usuário
    participant FE as Frontend
    participant BE as Chat Route
    participant RAG as RAG Service
    participant DB as SQLite
    participant Claude as Anthropic API

    User->>FE: Envia mensagem
    FE->>BE: POST /api/chat/{clientId}/message
    BE->>RAG: search(clientId, query)
    RAG->>DB: Busca texto dos entregáveis
    RAG-->>BE: Top-K trechos relevantes
    BE->>Claude: messages API (system + context + history + query)
    Claude-->>BE: Resposta
    BE-->>FE: { role: "assistant", content: "..." }
    FE-->>User: Renderiza Markdown
```

### Estrutura do Projeto

```
a360-client-portal/
├── package.json
├── tsconfig.json
├── tsconfig.server.json
├── vite.config.ts
├── .env.example
├── drizzle.config.ts
├── shared/
│   ├── types.ts                    # Tipos compartilhados frontend/backend
│   └── constants.ts                # Constantes (pipeline stages, deliverable types)
├── server/
│   ├── index.ts                    # Entry point Express
│   ├── config.ts                   # Env vars + validation
│   ├── db/
│   │   ├── schema.ts              # Drizzle schema (SQLite)
│   │   ├── client.ts              # DB connection
│   │   └── migrations/            # Drizzle migrations
│   ├── middleware/
│   │   ├── auth.ts                # JWT + ShareToken middleware
│   │   └── error-handler.ts       # Global error handler
│   ├── routes/
│   │   ├── auth.ts                # POST /login, POST /logout
│   │   ├── clients.ts             # GET /clients, GET /clients/:id
│   │   ├── deliverables.ts        # GET /deliverables/:id/file, GET /deliverables/:id/preview
│   │   ├── chat.ts                # POST /chat/:clientId/message, GET /chat/:clientId/history
│   │   ├── share.ts               # POST /share, GET /share/:token, DELETE /share/:id
│   │   ├── sync.ts                # POST /sync/trigger, GET /sync/status
│   │   └── generate.ts            # POST /generate/:clientId
│   ├── services/
│   │   ├── sync-service.ts        # Paperclip sync logic
│   │   ├── chat-service.ts        # Anthropic API + RAG orchestration
│   │   ├── rag-service.ts         # Text extraction + keyword search
│   │   ├── generation-service.ts  # a360-deliver CLI invocation
│   │   ├── file-service.ts        # File resolution + serving
│   │   └── auth-service.ts        # Login, token generation, share link management
│   └── lib/
│       ├── paperclip-client.ts    # Paperclip API HTTP client
│       ├── anthropic-client.ts    # Anthropic API wrapper
│       └── logger.ts              # Structured logging
├── src/
│   ├── main.tsx                   # React entry point
│   ├── App.tsx                    # Router + layout
│   ├── api/
│   │   └── client.ts             # Fetch wrapper with auth
│   ├── hooks/
│   │   ├── useAuth.ts            # Auth state + login/logout
│   │   ├── useChat.ts            # Chat state + send message
│   │   └── useSync.ts            # Sync status polling
│   ├── pages/
│   │   ├── LoginPage.tsx          # Operator login
│   │   ├── DashboardPage.tsx      # Client list + filters
│   │   ├── ClientDetailPage.tsx   # Galeria + pipeline + chat
│   │   └── ShareViewPage.tsx      # Client-facing share link view
│   ├── components/
│   │   ├── Layout.tsx             # App shell (sidebar, header, branding)
│   │   ├── ClientCard.tsx         # Card no dashboard
│   │   ├── DeliverableGallery.tsx # Grid de entregáveis
│   │   ├── DeliverableCard.tsx    # Card individual de entregável
│   │   ├── InlinePreview.tsx      # PDF viewer, iframe, Markdown renderer
│   │   ├── PipelineProgress.tsx   # Visualização de pipeline steps
│   │   ├── ChatPanel.tsx          # Interface de chat
│   │   ├── ChatMessage.tsx        # Mensagem individual (Markdown rendered)
│   │   ├── ShareLinkManager.tsx   # CRUD de share links
│   │   ├── SyncIndicator.tsx      # Status de sincronização
│   │   └── BrandHeader.tsx        # Header com logo Accelera 360
│   └── styles/
│       └── globals.css            # Tailwind + brand tokens
├── public/
│   └── logo-a360.png             # Logo para o frontend
└── tests/
    ├── server/
    │   ├── auth-service.test.ts
    │   ├── sync-service.test.ts
    │   ├── rag-service.test.ts
    │   ├── chat-service.test.ts
    │   ├── generation-service.test.ts
    │   └── file-service.test.ts
    └── shared/
        └── types.test.ts
```

---


## Components and Interfaces

### 1. Config (`server/config.ts`)

Carrega e valida variáveis de ambiente.

```typescript
interface PortalConfig {
  // Obrigatórias
  paperclipApiUrl: string;       // PAPERCLIP_API_URL
  anthropicApiKey: string;       // ANTHROPIC_API_KEY
  portalSecret: string;          // PORTAL_SECRET (JWT signing + token generation)

  // Opcionais com defaults
  portalPort: number;            // PORTAL_PORT (default: 3200)
  companySlug: string;           // COMPANY_SLUG (default: "a360-company")
  storagePath: string;           // STORAGE_PATH (default: "./storage")
  syncIntervalMs: number;        // SYNC_INTERVAL_MS (default: 300000)
  shareLinkExpiryDays: number;   // SHARE_LINK_EXPIRY_DAYS (default: 30)
  anthropicModel: string;        // ANTHROPIC_MODEL (default: "claude-sonnet-4-20250514")
}

function loadConfig(): PortalConfig;
// Throws com mensagem PT-BR listando variáveis faltantes se obrigatórias ausentes
```

### 2. Auth Middleware (`server/middleware/auth.ts`)

Middleware Express que resolve o ator (Operator ou Client) a partir do request.

```typescript
interface AuthContext {
  type: 'operator' | 'client';
  operatorId?: string;           // Set quando type === 'operator'
  shareToken?: string;           // Set quando type === 'client'
  clientRecordId?: string;       // Set quando type === 'client' (escopo do share link)
  permissions: {
    canViewAllClients: boolean;
    canGenerateDeliverables: boolean;
    canManageShareLinks: boolean;
    canChat: boolean;
    chatClientScope?: string;    // clientRecordId se client, undefined se operator
  };
}

// Middleware: extrai JWT do header Authorization ou share token da query/path
function authMiddleware(req: Request, res: Response, next: NextFunction): void;

// Helper: requer tipo específico de ator
function requireOperator(req: Request, res: Response, next: NextFunction): void;
```

**Lógica:**
- Header `Authorization: Bearer <jwt>` → valida JWT, resolve operator
- Query `?token=<share_token>` ou path `/share/:token` → busca share link no SQLite, verifica expiração, resolve client
- Nenhum dos dois → 401 com mensagem PT-BR

### 3. Auth Service (`server/services/auth-service.ts`)

Gerencia credenciais de operadores e tokens.

```typescript
interface AuthService {
  /** Cria operador com senha hasheada (bcrypt, 12 rounds) */
  createOperator(username: string, password: string): Promise<Operator>;

  /** Valida credenciais e retorna JWT (expiração: 24h) */
  login(username: string, password: string): Promise<{ token: string; operator: Operator }>;

  /** Gera share link com token criptograficamente seguro */
  createShareLink(params: {
    clientRecordId: string;
    expiresInDays?: number;       // default: config.shareLinkExpiryDays
    allowedDeliverableTypes?: string[];  // null = todos
    chatEnabled?: boolean;        // default: true
    createdBy: string;            // operatorId
  }): Promise<ShareLink>;

  /** Valida share token e retorna share link com permissões */
  validateShareToken(token: string): Promise<ShareLink | null>;

  /** Revoga share link */
  revokeShareLink(id: string): Promise<void>;

  /** Lista share links de um client record */
  listShareLinks(clientRecordId: string): Promise<ShareLink[]>;
}
```

### 4. Sync Service (`server/services/sync-service.ts`)

Sincroniza dados do Paperclip para o cache SQLite.

```typescript
interface SyncService {
  /** Executa sincronização completa */
  syncAll(): Promise<SyncResult>;

  /** Inicia polling periódico */
  startPolling(intervalMs: number): void;

  /** Para polling */
  stopPolling(): void;

  /** Retorna status da última sincronização */
  getStatus(): SyncStatus;
}

interface SyncResult {
  success: boolean;
  clientsUpserted: number;
  deliverablesFound: number;
  pipelineStagesUpdated: number;
  errors: string[];
  durationMs: number;
}

interface SyncStatus {
  lastSyncAt: Date | null;
  lastSyncResult: SyncResult | null;
  isRunning: boolean;
  nextSyncAt: Date | null;
}
```

**Lógica de mapeamento Paperclip → Portal:**
1. Busca issues da empresa `a360-company` via `GET /api/companies/{slug}/issues`
2. Parent Issues com projetos associados → `client_records` (nome extraído do título, setor da descrição)
3. Sub Issues de cada Parent Issue → `pipeline_stages` (status: closed=concluído, open+assigned=em andamento, não criada=pendente)
4. Comentários com attachments → `deliverables` (tipo inferido pela extensão: .pdf, .pptx, .html, .md)
5. Upsert em todas as tabelas usando `paperclip_issue_id` como chave natural

### 5. RAG Service (`server/services/rag-service.ts`)

Extrai texto dos entregáveis e busca trechos relevantes.

```typescript
interface RAGService {
  /** Indexa/atualiza texto de um entregável no SQLite */
  indexDeliverable(deliverableId: string): Promise<void>;

  /** Busca trechos relevantes para uma query */
  search(clientRecordId: string, query: string, topK?: number): Promise<RAGResult[]>;

  /** Reindexar todos os entregáveis de um client */
  reindexClient(clientRecordId: string): Promise<number>;
}

interface RAGResult {
  deliverableId: string;
  deliverableType: string;
  chunk: string;              // Trecho de ~500 tokens
  score: number;              // Relevância (0-1)
}
```

**Estratégia de extração de texto:**
- **PDF**: Lê o texto extraído durante a geração (armazenado como metadado no comentário do Paperclip) ou usa `pdf-parse` como fallback
- **Markdown**: Leitura direta do arquivo `.md`
- **HTML**: Strip tags com cheerio, extrai texto limpo
- **PPTX**: Não indexado (conteúdo já coberto pelo deck HTML e PDF)

**Estratégia de busca:**
- Texto de cada entregável é dividido em chunks de ~500 tokens com overlap de 50 tokens
- Chunks armazenados na tabela `rag_chunks` do SQLite
- Busca por TF-IDF: tokeniza query, calcula score de relevância por chunk
- Retorna top-K chunks (default K=5) ordenados por score

### 6. Chat Service (`server/services/chat-service.ts`)

Orquestra conversação com RAG e Anthropic API.

```typescript
interface ChatService {
  /** Envia mensagem e retorna resposta do LLM */
  sendMessage(params: {
    clientRecordId: string;
    sessionId: string;
    message: string;
    actorType: 'operator' | 'client';
  }): Promise<ChatResponse>;

  /** Retorna histórico da sessão */
  getHistory(sessionId: string): Promise<ChatMessage[]>;

  /** Detecta intenção de geração na mensagem */
  detectGenerationIntent(message: string): GenerationIntent | null;
}

interface ChatResponse {
  role: 'assistant';
  content: string;              // Markdown formatado
  sources: {                    // Referências aos documentos usados
    deliverableId: string;
    deliverableType: string;
    excerpt: string;
  }[];
  generationTriggered?: boolean; // Se detectou intenção de geração
}

interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: Date;
}

type GenerationIntent = {
  type: 'standard';             // Entregável padrão (PDF, PPTX, proposta)
  deliverableType: string;
} | {
  type: 'adhoc';                // Conteúdo ad-hoc (resumo, email, narrativa)
  description: string;
};
```

**System prompt para o Claude:**
```
Você é o assistente de IA da Accelera 360 — Business Accelerator.
Você tem acesso aos entregáveis gerados para o cliente {clientName}.
Responda em Português Brasil. Use Markdown para formatação.
Quando citar informações dos documentos, indique a fonte.
Se o operador solicitar geração de conteúdo, identifique o tipo e confirme antes de gerar.
Aplique o tom profissional da Accelera 360 em todas as respostas.
```

### 7. Generation Service (`server/services/generation-service.ts`)

Invoca o a360-deliverables-generator para geração on-demand.

```typescript
interface GenerationService {
  /** Gera entregável padrão via CLI */
  generateStandard(params: {
    clientRecordId: string;
    deliverableTypes: string[];
    operatorId: string;
  }): Promise<GenerationResult>;

  /** Gera conteúdo ad-hoc via Anthropic API */
  generateAdhoc(params: {
    clientRecordId: string;
    description: string;
    context: string;            // Trechos RAG relevantes
    operatorId: string;
  }): Promise<AdhocResult>;

  /** Retorna status de geração em andamento */
  getStatus(jobId: string): Promise<GenerationStatus>;
}

interface GenerationResult {
  jobId: string;
  success: boolean;
  deliverables: { type: string; path: string; size: number }[];
  errors: string[];
}

interface AdhocResult {
  content: string;              // Markdown gerado pelo LLM
  savedAs?: string;             // Path se salvo como deliverable
}

type GenerationStatus = {
  state: 'pending' | 'running' | 'completed' | 'failed';
  progress?: string;
  result?: GenerationResult;
};
```

**Invocação do CLI:**
```typescript
// Exemplo de invocação
const child = spawn('npx', [
  'a360-deliver', 'generate',
  '--client', clientName,
  '--from-issue', paperclipIssueId,
  '--types', types.join(','),
  '--output-dir', outputDir
], { cwd: deliverableGeneratorPath });
```

### 8. File Service (`server/services/file-service.ts`)

Resolve e serve arquivos de entregáveis.

```typescript
interface FileService {
  /** Resolve o caminho físico de um entregável */
  resolvePath(deliverableId: string): Promise<string | null>;

  /** Retorna o arquivo com headers apropriados */
  serveFile(deliverableId: string, mode: 'preview' | 'download'): Promise<{
    stream: ReadableStream;
    contentType: string;
    contentDisposition: string;
    size: number;
  }>;
}
```

**Estratégia de resolução de path:**
1. Busca `storage_path` do deliverable no SQLite
2. Tenta resolver no Paperclip storage (`config.storagePath + path`)
3. Tenta resolver no output directory do generator (`entregaveis/`)
4. Se não encontrado, retorna null

**Content-Type mapping:**
| Extensão | Content-Type | Preview |
|---|---|---|
| `.pdf` | `application/pdf` | `Content-Disposition: inline` |
| `.pptx` | `application/vnd.openxmlformats-officedocument.presentationml.presentation` | `Content-Disposition: attachment` |
| `.html` | `text/html` | `Content-Disposition: inline` |
| `.md` | `text/markdown` | Renderizado como HTML pelo backend |

### 9. Paperclip Client (`server/lib/paperclip-client.ts`)

Cliente HTTP para a Paperclip API, reutilizando o padrão do a360-deliverables.

```typescript
interface PortalPaperclipClient {
  /** Lista issues de uma empresa */
  getCompanyIssues(companySlug: string): Promise<PaperclipIssue[]>;

  /** Busca sub-issues de uma issue */
  getSubIssues(issueId: string): Promise<PaperclipIssue[]>;

  /** Busca comentários de uma issue */
  getComments(issueId: string): Promise<PaperclipComment[]>;

  /** Busca detalhes de uma issue */
  getIssue(issueId: string): Promise<PaperclipIssue>;

  /** Health check */
  ping(): Promise<boolean>;
}
```

**Implementação:** `fetch` nativo (Node.js 20+), timeout 30s, retry com backoff para 5xx (max 3 tentativas).

### 10. Anthropic Client (`server/lib/anthropic-client.ts`)

Wrapper para a Anthropic Messages API.

```typescript
interface AnthropicClient {
  /** Envia mensagem com contexto e retorna resposta */
  chat(params: {
    system: string;
    messages: { role: 'user' | 'assistant'; content: string }[];
    maxTokens?: number;         // default: 4096
  }): Promise<string>;

  /** Health check */
  ping(): Promise<boolean>;
}
```

**Implementação:** Usa o SDK oficial `@anthropic-ai/sdk`. Modelo configurável via `ANTHROPIC_MODEL`.

### 11. Frontend API Client (`src/api/client.ts`)

Wrapper fetch para o frontend com auth automática.

```typescript
interface APIClient {
  /** GET com auth */
  get<T>(path: string): Promise<T>;

  /** POST com auth */
  post<T>(path: string, body?: unknown): Promise<T>;

  /** DELETE com auth */
  delete<T>(path: string): Promise<T>;

  /** GET que retorna blob (para file download) */
  getBlob(path: string): Promise<Blob>;
}
```

**Lógica:** Injeta `Authorization: Bearer <jwt>` automaticamente do localStorage. Para share links, injeta `?token=<share_token>` da URL.

### 12. Frontend Pages

#### LoginPage (`src/pages/LoginPage.tsx`)
- Form com username + password
- Branding Accelera 360 (logo, cores, tagline)
- Redirect para dashboard após login

#### DashboardPage (`src/pages/DashboardPage.tsx`)
- Grid de `ClientCard` com nome, setor, pipeline, contagem de entregáveis, última atualização
- Barra de filtros: busca por nome, filtro por setor, filtro por status do pipeline
- Ordenação: nome, data de criação, última atualização
- Botão "Sincronizar agora" + `SyncIndicator`
- Click em card → navega para `/clients/:id`

#### ClientDetailPage (`src/pages/ClientDetailPage.tsx`)
- Header com nome do cliente e setor
- `PipelineProgress` — visualização de etapas do pipeline
- `DeliverableGallery` — grid de entregáveis com preview/download
- `ChatPanel` — painel lateral de chat com RAG
- `ShareLinkManager` — CRUD de share links (apenas operator)
- Botão "Gerar Entregável" (apenas operator)

#### ShareViewPage (`src/pages/ShareViewPage.tsx`)
- Acesso via `/share/:token`
- `BrandHeader` com logo Accelera 360 + nome do cliente
- `DeliverableGallery` filtrada pelos tipos permitidos no share link
- `PipelineProgress` (somente leitura)
- `ChatPanel` (se habilitado no share link, escopo restrito)
- Sem navegação de operator, sem botões de geração/compartilhamento

---


## Data Models

### SQLite Schema (Drizzle ORM)

```typescript
// server/db/schema.ts

import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

// ── Operators ────────────────────────────────────────────────────────────────
export const operators = sqliteTable('operators', {
  id: text('id').primaryKey(),                    // UUID
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),  // bcrypt hash
  displayName: text('display_name').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

// ── Client Records ───────────────────────────────────────────────────────────
export const clientRecords = sqliteTable('client_records', {
  id: text('id').primaryKey(),                    // UUID
  paperclipIssueId: text('paperclip_issue_id').unique(),  // FK para Paperclip
  name: text('name').notNull(),                   // Nome do cliente/prospect
  sector: text('sector'),                         // Setor de atuação
  activePipeline: text('active_pipeline'),        // Slug do pipeline ativo
  pipelineStatus: text('pipeline_status').notNull().default('pending'),  // pending | in_progress | completed
  deliverableCount: integer('deliverable_count').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

// ── Pipeline Stages ──────────────────────────────────────────────────────────
export const pipelineStages = sqliteTable('pipeline_stages', {
  id: text('id').primaryKey(),                    // UUID
  clientRecordId: text('client_record_id').notNull().references(() => clientRecords.id),
  pipelineSlug: text('pipeline_slug').notNull(),  // ex: "prospect-meeting"
  stageIndex: integer('stage_index').notNull(),   // Ordem da etapa (0-based)
  skillSlug: text('skill_slug').notNull(),        // ex: "cliente-radar"
  agentSlug: text('agent_slug'),                  // ex: "client-analyst"
  status: text('status').notNull().default('pending'),  // pending | in_progress | completed
  paperclipIssueId: text('paperclip_issue_id'),   // FK para Sub Issue no Paperclip
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// ── Deliverables ─────────────────────────────────────────────────────────────
export const deliverables = sqliteTable('deliverables', {
  id: text('id').primaryKey(),                    // UUID
  clientRecordId: text('client_record_id').notNull().references(() => clientRecords.id),
  type: text('type').notNull(),                   // pdf | pptx | html | markdown
  label: text('label').notNull(),                 // Ex: "Briefing do Prospect", "Pitch Deck"
  fileName: text('file_name').notNull(),          // Nome do arquivo
  storagePath: text('storage_path').notNull(),    // Caminho relativo no storage
  fileSize: integer('file_size'),                 // Bytes
  mimeType: text('mime_type').notNull(),
  source: text('source').notNull().default('paperclip'),  // paperclip | generated | adhoc
  paperclipCommentId: text('paperclip_comment_id'),       // FK para Comment no Paperclip
  generatedAt: integer('generated_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// ── Share Links ──────────────────────────────────────────────────────────────
export const shareLinks = sqliteTable('share_links', {
  id: text('id').primaryKey(),                    // UUID
  clientRecordId: text('client_record_id').notNull().references(() => clientRecords.id),
  token: text('token').notNull().unique(),        // 32 bytes, base64url
  allowedTypes: text('allowed_types'),            // JSON array de tipos, null = todos
  chatEnabled: integer('chat_enabled', { mode: 'boolean' }).notNull().default(true),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  revokedAt: integer('revoked_at', { mode: 'timestamp' }),
  createdBy: text('created_by').notNull().references(() => operators.id),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// ── Share Link Access Log ────────────────────────────────────────────────────
export const shareLinkAccesses = sqliteTable('share_link_accesses', {
  id: text('id').primaryKey(),                    // UUID
  shareLinkId: text('share_link_id').notNull().references(() => shareLinks.id),
  accessedAt: integer('accessed_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
});

// ── Chat Sessions ────────────────────────────────────────────────────────────
export const chatSessions = sqliteTable('chat_sessions', {
  id: text('id').primaryKey(),                    // UUID
  clientRecordId: text('client_record_id').notNull().references(() => clientRecords.id),
  actorType: text('actor_type').notNull(),        // operator | client
  actorId: text('actor_id'),                      // operatorId ou shareLinkId
  messageCount: integer('message_count').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  lastMessageAt: integer('last_message_at', { mode: 'timestamp' }),
});

// ── Chat Messages ────────────────────────────────────────────────────────────
export const chatMessages = sqliteTable('chat_messages', {
  id: text('id').primaryKey(),                    // UUID
  sessionId: text('session_id').notNull().references(() => chatSessions.id),
  role: text('role').notNull(),                   // user | assistant
  content: text('content').notNull(),
  sources: text('sources'),                       // JSON array de referências a deliverables
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// ── RAG Chunks ───────────────────────────────────────────────────────────────
export const ragChunks = sqliteTable('rag_chunks', {
  id: text('id').primaryKey(),                    // UUID
  deliverableId: text('deliverable_id').notNull().references(() => deliverables.id),
  clientRecordId: text('client_record_id').notNull().references(() => clientRecords.id),
  chunkIndex: integer('chunk_index').notNull(),   // Ordem do chunk no documento
  content: text('content').notNull(),             // Texto do chunk (~500 tokens)
  tokenCount: integer('token_count').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// ── Sync Metadata ────────────────────────────────────────────────────────────
export const syncMetadata = sqliteTable('sync_metadata', {
  id: text('id').primaryKey().default('singleton'),
  lastSyncAt: integer('last_sync_at', { mode: 'timestamp' }),
  lastSyncSuccess: integer('last_sync_success', { mode: 'boolean' }),
  lastSyncDurationMs: integer('last_sync_duration_ms'),
  lastSyncError: text('last_sync_error'),
});
```

### Shared Types (`shared/types.ts`)

```typescript
// ── Deliverable Type Labels (PT-BR) ──────────────────────────────────────────
export const DELIVERABLE_LABELS: Record<string, string> = {
  'briefing-prospect': 'Briefing do Prospect',
  'mapeamento-nicho': 'Mapeamento de Nicho',
  'pitch-deck-pptx': 'Pitch Deck (PPTX)',
  'pitch-deck-pdf': 'Pitch Deck (PDF)',
  'briefing-reuniao': 'Briefing de Reunião',
  'proposta-comercial': 'Proposta Comercial',
  'email-followup': 'Email de Follow-up',
  'one-pager': 'One-Pager',
  'playbook-vendas': 'Playbook de Vendas',
  'landing-page': 'Landing Page',
  'gtm-strategy': 'GTM Strategy',
};

// ── Pipeline Definitions ─────────────────────────────────────────────────────
export interface PipelineDefinition {
  slug: string;
  name: string;
  stages: { skillSlug: string; agentSlug: string; label: string }[];
}

export const PIPELINES: PipelineDefinition[] = [
  {
    slug: 'prospect-meeting',
    name: 'Preparação para Reunião',
    stages: [
      { skillSlug: 'cliente-radar', agentSlug: 'client-analyst', label: 'Briefing do Prospect' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'pitch-deck-builder', agentSlug: 'content-producer', label: 'Pitch Deck' },
      { skillSlug: 'meeting-prep', agentSlug: 'commercial-strategist', label: 'Preparação de Reunião' },
    ],
  },
  {
    slug: 'business-foundation',
    name: 'Estruturação de Empresa',
    stages: [
      { skillSlug: 'nicho-explorer', agentSlug: 'market-researcher', label: 'Exploração de Nicho' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'gtm-architect', agentSlug: 'commercial-strategist', label: 'Estratégia GTM' },
      { skillSlug: 'lp-builder', agentSlug: 'content-producer', label: 'Landing Page' },
    ],
  },
  {
    slug: 'client-deliverable',
    name: 'Pacote de Entregáveis',
    stages: [
      { skillSlug: 'cliente-radar', agentSlug: 'client-analyst', label: 'Briefing do Prospect' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'lp-builder', agentSlug: 'content-producer', label: 'Landing Page' },
      { skillSlug: 'pitch-deck-builder', agentSlug: 'content-producer', label: 'Pitch Deck' },
    ],
  },
  {
    slug: 'niche-discovery',
    name: 'Descoberta de Nicho',
    stages: [
      { skillSlug: 'nicho-explorer', agentSlug: 'market-researcher', label: 'Exploração de Nicho' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
    ],
  },
  {
    slug: 'quick-pitch-deck',
    name: 'Pitch Deck Rápido',
    stages: [
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'pitch-deck-builder', agentSlug: 'content-producer', label: 'Pitch Deck' },
    ],
  },
];

// ── API Response Types ───────────────────────────────────────────────────────
export interface ClientRecordDTO {
  id: string;
  name: string;
  sector: string | null;
  activePipeline: string | null;
  pipelineStatus: string;
  deliverableCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliverableDTO {
  id: string;
  type: string;
  label: string;
  fileName: string;
  fileSize: number | null;
  mimeType: string;
  source: string;
  generatedAt: string;
}

export interface PipelineStageDTO {
  id: string;
  pipelineSlug: string;
  stageIndex: number;
  skillSlug: string;
  agentSlug: string | null;
  status: string;
  completedAt: string | null;
}

export interface ShareLinkDTO {
  id: string;
  clientRecordId: string;
  token: string;
  allowedTypes: string[] | null;
  chatEnabled: boolean;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  accessCount: number;
}

export interface ChatMessageDTO {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources: { deliverableId: string; deliverableType: string; excerpt: string }[] | null;
  createdAt: string;
}

export interface SyncStatusDTO {
  lastSyncAt: string | null;
  isRunning: boolean;
  lastSyncSuccess: boolean | null;
  nextSyncAt: string | null;
}
```

### API Routes Summary

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/login` | None | Login de operador |
| `POST` | `/api/auth/operators` | Operator | Criar operador (setup inicial) |
| `GET` | `/api/clients` | Operator | Listar client records |
| `GET` | `/api/clients/:id` | Operator/Client | Detalhes de um client record |
| `GET` | `/api/clients/:id/deliverables` | Operator/Client | Listar entregáveis |
| `GET` | `/api/clients/:id/pipeline` | Operator/Client | Status do pipeline |
| `GET` | `/api/deliverables/:id/file` | Operator/Client | Download de arquivo |
| `GET` | `/api/deliverables/:id/preview` | Operator/Client | Preview inline |
| `POST` | `/api/chat/:clientId/message` | Operator/Client | Enviar mensagem no chat |
| `GET` | `/api/chat/:clientId/history` | Operator/Client | Histórico do chat |
| `GET` | `/api/chat/:clientId/suggestions` | Operator/Client | Sugestões de perguntas |
| `POST` | `/api/share` | Operator | Criar share link |
| `GET` | `/api/share/:token` | None (token is auth) | Acessar share link |
| `GET` | `/api/share/links/:clientId` | Operator | Listar share links |
| `DELETE` | `/api/share/:id` | Operator | Revogar share link |
| `POST` | `/api/sync/trigger` | Operator | Forçar sincronização |
| `GET` | `/api/sync/status` | Operator | Status da sincronização |
| `POST` | `/api/generate/:clientId` | Operator | Gerar entregável on-demand |
| `GET` | `/api/generate/:jobId/status` | Operator | Status da geração |

---


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Auth Context Resolution

*For any* valid JWT token (representing an operator) or valid share link token (representing a client), the auth middleware SHALL resolve an `AuthContext` where: (a) operator tokens produce `type: 'operator'` with all permissions set to `true`, and (b) share link tokens produce `type: 'client'` with `canViewAllClients: false`, `canGenerateDeliverables: false`, `canManageShareLinks: false`, and `chatClientScope` set to the associated `clientRecordId`.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 2: Password Hash Round-Trip

*For any* non-empty password string, creating an operator with that password SHALL store a hash that: (a) is not equal to the plaintext password, (b) successfully verifies via `bcrypt.compare(password, hash)`, and (c) does not verify for any different password string.

**Validates: Requirements 2.4**

### Property 3: Share Token Cryptographic Security

*For any* generated share link, the token SHALL: (a) decode from base64url to at least 32 bytes, (b) contain only URL-safe characters matching `[A-Za-z0-9_-]`, and (c) be unique across all generated tokens (no two calls produce the same token).

**Validates: Requirements 2.6, 9.1**

### Property 4: Share Token Expiration Enforcement

*For any* share link with an expiration date in the past, `validateShareToken` SHALL return `null`. *For any* share link with an expiration date in the future and not revoked, `validateShareToken` SHALL return the share link with correct permissions.

**Validates: Requirements 2.5**

### Property 5: Sync Mapping — Issues to Client Records and Pipeline Stages

*For any* valid Paperclip issue hierarchy (parent issue with title, description, sub-issues with statuses, and comments with attachments), the sync mapping SHALL produce: (a) a `client_record` with name extracted from the parent issue title and sector from the description, (b) `pipeline_stages` where closed sub-issues map to `completed`, open+assigned sub-issues map to `in_progress`, and missing sub-issues map to `pending`, (c) a pipeline overall status of `completed` only when all stages are `completed`, and (d) `deliverables` for each comment attachment with type inferred from file extension.

**Validates: Requirements 3.2, 4.7, 5.2, 5.4, 10.4**

### Property 6: Client Record Filtering

*For any* list of client records and any filter criteria (name substring, sector, pipeline status), the filtered result SHALL contain only records that match all specified criteria, and SHALL contain every record from the original list that matches all criteria.

**Validates: Requirements 3.4**

### Property 7: Client Record Sorting

*For any* list of client records and any sort field (name, createdAt, updatedAt) with direction (asc, desc), the sorted result SHALL be in the correct order according to the specified field and direction, and SHALL contain exactly the same records as the input.

**Validates: Requirements 3.5**

### Property 8: Deliverable Grouping by Type

*For any* set of deliverables with various types, grouping by type SHALL produce categories where: (a) every deliverable appears in exactly one category, (b) all deliverables in a category have the same type, and (c) the total count across all categories equals the input count.

**Validates: Requirements 4.1**

### Property 9: RAG Text Chunking

*For any* text content of length > 0, the chunking function SHALL produce chunks where: (a) each chunk has approximately 500 tokens (within 10% tolerance for non-final chunks), (b) consecutive chunks overlap by approximately 50 tokens, (c) concatenating all chunks (accounting for overlap) reproduces the original text, and (d) no chunk is empty.

**Validates: Requirements 6.3**

### Property 10: RAG Search Relevance

*For any* indexed text content and a search query containing at least one word present in that content, the RAG search SHALL return at least one result with a positive relevance score, and all returned results SHALL be ordered by descending relevance score.

**Validates: Requirements 6.2**

### Property 11: RAG Scope Restriction for Share Links

*For any* share link scoped to client record A, and indexed content from both client A and client B, a RAG search performed in the context of that share link SHALL return only chunks belonging to client A and never chunks belonging to client B.

**Validates: Requirements 6.7**

### Property 12: Share Link Configuration Round-Trip

*For any* share link configuration (expiry days, allowed deliverable types, chat enabled), creating a share link with that configuration and then reading it back SHALL preserve all configuration values exactly.

**Validates: Requirements 9.2**

### Property 13: Share Link Deliverable Type Filtering

*For any* share link with a specific set of allowed deliverable types and a set of deliverables of various types, accessing the share link SHALL return only deliverables whose type is in the allowed set, and SHALL return all deliverables of allowed types.

**Validates: Requirements 9.3**

### Property 14: File Serving Access Control

*For any* deliverable belonging to client record A and a user (operator or client) whose auth context does not include access to client A, the file serving endpoint SHALL return 403 Forbidden.

**Validates: Requirements 11.1**

### Property 15: File Serving Correct Headers

*For any* file extension in the supported set (`.pdf`, `.pptx`, `.html`, `.md`), the file serving endpoint SHALL return the correct `Content-Type` header and the correct `Content-Disposition` header (`inline` for preview-capable types, `attachment` for download-only types).

**Validates: Requirements 11.2**

### Property 16: Chat History Limit

*For any* chat session with N messages where N > 50, the messages sent to the Anthropic API SHALL contain at most 50 messages, and those messages SHALL be the most recent 50 from the session history.

**Validates: Requirements 12.6**

### Property 17: Configuration Validation

*For any* combination of environment variables where at least one required variable (`PAPERCLIP_API_URL`, `ANTHROPIC_API_KEY`, `PORTAL_SECRET`) is absent, `loadConfig` SHALL throw an error whose message lists exactly the missing required variables. *For any* combination where all required variables are present, `loadConfig` SHALL return a config object where optional variables use their default values when not set in the environment.

**Validates: Requirements 14.1, 14.2, 14.3**

### Property 18: Error Messages in PT-BR with Structured Logging

*For any* error produced by the portal (API errors, sync failures, generation failures), the user-facing error message SHALL be in Portuguese Brasil, and the structured log entry SHALL contain `timestamp`, `errorType`, and `context` fields.

**Validates: Requirements 13.4, 13.5**

---

## Error Handling

### Error Categories

| Category | HTTP Status | User Message (PT-BR) | Behavior |
|---|---|---|---|
| **Auth: credenciais inválidas** | 401 | "Credenciais inválidas. Verifique seu usuário e senha." | Return error, no retry |
| **Auth: token JWT expirado** | 401 | "Sessão expirada. Faça login novamente." | Frontend redirects to login |
| **Auth: share link expirado** | 403 | "Este link não é mais válido. Entre em contato com o operador." | Show branded error page |
| **Auth: share link revogado** | 403 | "Este link foi revogado. Entre em contato com o operador." | Show branded error page |
| **Auth: acesso negado** | 403 | "Você não tem permissão para acessar este recurso." | Return error |
| **Recurso não encontrado** | 404 | "Recurso não encontrado." | Return error |
| **Arquivo não encontrado** | 404 | "Arquivo não disponível. Tente regenerar o entregável." | Suggest regeneration |
| **Paperclip API indisponível** | 200 (degraded) | Banner: "Dados offline — última sincronização em {data}" | Serve from cache |
| **Anthropic API indisponível** | 503 | "Chat temporariamente indisponível. Tente novamente em alguns minutos." | Disable chat UI |
| **Anthropic API rate limit** | 429 | "Limite de requisições atingido. Aguarde um momento." | Retry with backoff |
| **Geração falhou** | 500 | "Erro ao gerar entregável: {detalhe}. Tente novamente." | Show in chat |
| **Config: variáveis faltantes** | N/A (startup) | "Variáveis de ambiente obrigatórias não configuradas: {lista}" | Exit code 1 |
| **Sync falhou** | 200 (degraded) | Indicator: "Sincronização falhou — usando dados em cache" | Continue with cache |
| **Validação de input** | 400 | "Dados inválidos: {detalhe}" | Return error |

### Error Response Format

```typescript
interface ErrorResponse {
  error: {
    code: string;           // Machine-readable: "AUTH_EXPIRED", "FILE_NOT_FOUND", etc.
    message: string;        // PT-BR user-facing message
    details?: string;       // Technical details (only in development)
  };
}
```

### Structured Log Format

```typescript
interface LogEntry {
  timestamp: string;        // ISO 8601
  level: 'info' | 'warn' | 'error';
  errorType: string;        // "PAPERCLIP_SYNC_FAILED", "ANTHROPIC_ERROR", etc.
  context: {
    service: string;        // "sync", "chat", "generation", "auth", "file"
    clientRecordId?: string;
    operatorId?: string;
    shareLinkId?: string;
    requestId?: string;
  };
  message: string;
  stack?: string;           // Stack trace for errors
}
```

### Resilience Strategy

```mermaid
flowchart TD
    Request["Incoming Request"] --> AuthCheck{"Auth valid?"}
    AuthCheck -->|No| AuthError["401/403 Error"]
    AuthCheck -->|Yes| RouteHandler["Route Handler"]

    RouteHandler --> NeedsSync{"Needs fresh data?"}
    NeedsSync -->|Yes| TrySync{"Paperclip available?"}
    TrySync -->|Yes| Sync["Sync + serve fresh"]
    TrySync -->|No| Cache["Serve from cache + banner"]
    NeedsSync -->|No| ServeCache["Serve from cache"]

    RouteHandler --> NeedsChat{"Chat request?"}
    NeedsChat -->|Yes| TryClaude{"Anthropic available?"}
    TryClaude -->|Yes| Chat["Process chat"]
    TryClaude -->|No| ChatError["503: Chat indisponível"]

    RouteHandler --> NeedsFile{"File request?"}
    NeedsFile -->|Yes| TryFile{"File exists?"}
    TryFile -->|Yes| ServeFile["Serve file"]
    TryFile -->|No| FileError["404: Arquivo não disponível"]
```

---

## Testing Strategy

### Testing Framework

- **Test runner:** Vitest (consistent with a360-deliverables and the Paperclip monorepo)
- **Property-based testing:** `fast-check` (same as a360-deliverables, most popular PBT library for TypeScript/Vitest)
- **Mocking:** Vitest built-in `vi.mock()` for module mocking
- **HTTP testing:** `supertest` for Express route testing
- **Database:** In-memory SQLite for test isolation

### Dual Testing Approach

| Test Type | What It Covers | Library |
|---|---|---|
| **Unit tests (example-based)** | Config loading, error messages, API response format, UI component rendering, CRUD operations | Vitest |
| **Property-based tests** | Auth resolution, password hashing, token security, sync mapping, filtering/sorting, RAG chunking/search, share link scoping, file headers, config validation | Vitest + fast-check |
| **Integration tests** | Full API routes with auth, Paperclip sync with mock API, chat flow with mock Anthropic, file serving from disk | Vitest + supertest |

### Property-Based Tests

Each property test runs a minimum of **100 iterations** and references its design document property.

#### Property 1: Auth Context Resolution
```
Tag: Feature: a360-client-portal, Property 1: Auth Context Resolution
```
- **Generator:** Produces random operator usernames/passwords and random share link configs (clientRecordId, allowed types, chat enabled)
- **Property:** JWT tokens resolve to operator context with full permissions; share tokens resolve to client context with restricted permissions scoped to the correct clientRecordId
- **Iterations:** 100 minimum

#### Property 2: Password Hash Round-Trip
```
Tag: Feature: a360-client-portal, Property 2: Password Hash Round-Trip
```
- **Generator:** Produces random non-empty strings (ASCII, unicode, special characters, varying lengths 1-128)
- **Property:** `bcrypt.compare(password, hash)` returns true for original password, false for any mutation
- **Iterations:** 100 minimum

#### Property 3: Share Token Cryptographic Security
```
Tag: Feature: a360-client-portal, Property 3: Share Token Cryptographic Security
```
- **Generator:** Produces random share link creation params
- **Property:** Generated token decodes to >= 32 bytes, matches `[A-Za-z0-9_-]+`, unique across batch
- **Iterations:** 100 minimum

#### Property 4: Share Token Expiration Enforcement
```
Tag: Feature: a360-client-portal, Property 4: Share Token Expiration Enforcement
```
- **Generator:** Produces random share links with expiry dates in the past and future
- **Property:** Past expiry → null, future expiry + not revoked → valid share link
- **Iterations:** 100 minimum

#### Property 5: Sync Mapping
```
Tag: Feature: a360-client-portal, Property 5: Sync Mapping — Issues to Client Records and Pipeline Stages
```
- **Generator:** Produces random Paperclip issue hierarchies with parent issues (random titles/descriptions), sub-issues (random statuses: open/closed/assigned), and comments with attachments (random file extensions)
- **Property:** Mapping produces correct client records, pipeline stages with correct status derivation, and deliverables with correct type inference
- **Iterations:** 100 minimum

#### Property 6: Client Record Filtering
```
Tag: Feature: a360-client-portal, Property 6: Client Record Filtering
```
- **Generator:** Produces random lists of client records (1-50) with random names, sectors, pipeline statuses, and random filter criteria
- **Property:** Filtered results contain exactly the records matching all criteria
- **Iterations:** 100 minimum

#### Property 7: Client Record Sorting
```
Tag: Feature: a360-client-portal, Property 7: Client Record Sorting
```
- **Generator:** Produces random lists of client records (1-50) with random dates and names, and random sort field + direction
- **Property:** Result is correctly ordered and contains same elements as input
- **Iterations:** 100 minimum

#### Property 8: Deliverable Grouping by Type
```
Tag: Feature: a360-client-portal, Property 8: Deliverable Grouping by Type
```
- **Generator:** Produces random lists of deliverables (1-30) with random types from the supported set
- **Property:** Every deliverable in exactly one group, all in group have same type, total count preserved
- **Iterations:** 100 minimum

#### Property 9: RAG Text Chunking
```
Tag: Feature: a360-client-portal, Property 9: RAG Text Chunking
```
- **Generator:** Produces random text strings (100-10000 characters) with varying word lengths and paragraph structures
- **Property:** Chunks are approximately 500 tokens, consecutive chunks overlap by ~50 tokens, reconstruction preserves original text, no empty chunks
- **Iterations:** 100 minimum

#### Property 10: RAG Search Relevance
```
Tag: Feature: a360-client-portal, Property 10: RAG Search Relevance
```
- **Generator:** Produces random text content, indexes it, then generates queries containing words from the content
- **Property:** At least one result with positive score, results ordered by descending score
- **Iterations:** 100 minimum

#### Property 11: RAG Scope Restriction
```
Tag: Feature: a360-client-portal, Property 11: RAG Scope Restriction for Share Links
```
- **Generator:** Produces two client records with distinct indexed content, and a share link scoped to one
- **Property:** Search in share link context returns only chunks from the scoped client
- **Iterations:** 100 minimum

#### Property 12: Share Link Configuration Round-Trip
```
Tag: Feature: a360-client-portal, Property 12: Share Link Configuration Round-Trip
```
- **Generator:** Produces random share link configs (expiry 1-365 days, random subset of deliverable types, chat enabled/disabled)
- **Property:** Create then read preserves all config values
- **Iterations:** 100 minimum

#### Property 13: Share Link Deliverable Type Filtering
```
Tag: Feature: a360-client-portal, Property 13: Share Link Deliverable Type Filtering
```
- **Generator:** Produces random allowed type sets and random deliverable lists
- **Property:** Only deliverables with allowed types are returned, all allowed-type deliverables are included
- **Iterations:** 100 minimum

#### Property 14: File Serving Access Control
```
Tag: Feature: a360-client-portal, Property 14: File Serving Access Control
```
- **Generator:** Produces random deliverables assigned to random client records, and auth contexts with various scopes
- **Property:** Access denied (403) when auth context doesn't include the deliverable's client record
- **Iterations:** 100 minimum

#### Property 15: File Serving Correct Headers
```
Tag: Feature: a360-client-portal, Property 15: File Serving Correct Headers
```
- **Generator:** Produces random file names with supported extensions (.pdf, .pptx, .html, .md)
- **Property:** Correct Content-Type and Content-Disposition for each extension
- **Iterations:** 100 minimum

#### Property 16: Chat History Limit
```
Tag: Feature: a360-client-portal, Property 16: Chat History Limit
```
- **Generator:** Produces random chat sessions with 1-200 messages
- **Property:** Messages sent to API are at most 50, and are the most recent 50
- **Iterations:** 100 minimum

#### Property 17: Configuration Validation
```
Tag: Feature: a360-client-portal, Property 17: Configuration Validation
```
- **Generator:** Produces random combinations of present/absent env vars (3 required + 4 optional)
- **Property:** All required present → success with correct defaults; any required missing → error listing exactly the missing vars
- **Iterations:** 100 minimum

#### Property 18: Error Messages in PT-BR
```
Tag: Feature: a360-client-portal, Property 18: Error Messages in PT-BR with Structured Logging
```
- **Generator:** Produces random error types from the error catalog
- **Property:** User-facing message is in PT-BR, structured log has timestamp + errorType + context
- **Iterations:** 100 minimum

### Unit Tests (Example-Based)

#### Config Tests (`tests/server/config.test.ts`)
- Loads valid config from env vars
- Throws with PT-BR message listing missing required vars
- Uses defaults for optional vars
- Reads from .env file

#### Auth Service Tests (`tests/server/auth-service.test.ts`)
- Creates operator with hashed password
- Login with correct credentials returns JWT
- Login with wrong password returns error
- Creates share link with correct token format
- Validates valid share link
- Rejects expired share link
- Rejects revoked share link
- Lists share links for a client record

#### Sync Service Tests (`tests/server/sync-service.test.ts`)
- Maps parent issue to client record
- Maps sub-issues to pipeline stages
- Maps comments with attachments to deliverables
- Handles missing sub-issues as pending stages
- Upserts on re-sync (no duplicates)
- Falls back to cache when Paperclip unavailable

#### RAG Service Tests (`tests/server/rag-service.test.ts`)
- Indexes Markdown content
- Indexes HTML content (strips tags)
- Chunks text at approximately 500 tokens
- Search returns relevant chunks
- Search returns empty for unrelated query
- Reindex replaces old chunks

#### Chat Service Tests (`tests/server/chat-service.test.ts`)
- Sends message with RAG context to Anthropic
- Maintains session history
- Limits history to 50 messages
- Detects generation intent in message
- Returns sources in response
- Handles Anthropic API error gracefully

#### Generation Service Tests (`tests/server/generation-service.test.ts`)
- Spawns correct CLI command for standard generation
- Generates ad-hoc content via Anthropic
- Reports generation status
- Handles CLI failure with error message

#### File Service Tests (`tests/server/file-service.test.ts`)
- Resolves file from Paperclip storage
- Resolves file from output directory
- Returns null for missing file
- Serves PDF with correct headers
- Serves PPTX with attachment disposition
- Serves HTML with inline disposition