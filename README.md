# Accelera 360 — Arquitetura do Sistema

> Documentação técnica da organização Accelera 360 rodando no Paperclip.

---

## Visão Geral

A Accelera 360 é uma empresa de IA autônoma que roda dentro do [Paperclip](https://github.com/paperclipai/paperclip) — um control plane para empresas de agentes IA. O sistema é composto por 3 projetos que trabalham juntos:

```
┌─────────────────────────────────────────────────────────────┐
│                        PAPERCLIP                            │
│                    (porta 3100)                              │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │           a360-company (Agent Company Package)       │    │
│  │                                                     │    │
│  │  CEO ──┬── Market Researcher (nicho-explorer,       │    │
│  │        │                      mapear-nicho-lite)    │    │
│  │        ├── Client Analyst (cliente-radar)            │    │
│  │        ├── Content Producer (lp-builder,             │    │
│  │        │                    pitch-deck-builder)      │    │
│  │        └── Commercial Strategist (gtm-architect,     │    │
│  │                                   playbook-vendas,   │    │
│  │                                   meeting-prep)      │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  9 skills │ 5 pipelines │ 5 agentes │ adapter claude_local  │
└──────────────────────────┬──────────────────────────────────┘
                           │ API REST
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                   a360-client-portal                         │
│                    (porta 3200)                              │
│                                                             │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌───────────┐  │
│  │  Sync    │  │  PDF     │  │  PPTX    │  │  Vercel   │  │
│  │  Service │  │  Engine  │  │  Engine  │  │  Deploy   │  │
│  │(Paperclip│  │(Claude + │  │(Gemini + │  │  (LPs)    │  │
│  │  polling)│  │Playwright│  │pptxgenjs)│  │           │  │
│  └──────────┘  └──────────┘  └──────────┘  └───────────┘  │
│                                                             │
│  React UI │ Express API │ SQLite │ RAG + Chat LLM          │
└─────────────────────────────────────────────────────────────┘
```

---

## Projetos

### 1. `a360-company/` — Agent Company Package

Pacote de arquivos Markdown/YAML que define a empresa Accelera 360 dentro do Paperclip. Importado via `paperclipai company import a360-company/`.

**Estrutura:**
```
a360-company/
├── COMPANY.md              # Metadados da empresa (agentcompanies/v1)
├── .paperclip.yaml         # Adapter config (claude_local pra todos)
├── LICENSE                  # MIT + atribuição Accelera 360
├── README.md               # Documentação do pacote
├── agents/                 # 5 agentes
│   ├── ceo/AGENTS.md
│   ├── market-researcher/AGENTS.md
│   ├── client-analyst/AGENTS.md
│   ├── content-producer/AGENTS.md
│   └── commercial-strategist/AGENTS.md
├── skills/                 # 9 skills (conteúdo real do framework)
│   ├── a360-framework-lite/
│   ├── nicho-explorer/
│   ├── mapear-nicho-lite/
│   ├── cliente-radar/
│   ├── lp-builder/
│   ├── pitch-deck-builder/
│   ├── gtm-architect/
│   ├── playbook-vendas/
│   ├── meeting-prep/
│   └── _shared/cta-padrao.md
└── projects/               # 5 pipelines
    ├── prospect-meeting/PROJECT.md
    ├── business-foundation/PROJECT.md
    ├── client-deliverable/PROJECT.md
    ├── niche-discovery/PROJECT.md
    └── quick-pitch-deck/PROJECT.md
```

**Agentes:**

| Agente | Título | Reports To | Skills |
|---|---|---|---|
| CEO | Coordenador Geral | — | a360-framework-lite |
| Market Researcher | Pesquisador de Mercado | CEO | nicho-explorer, mapear-nicho-lite |
| Client Analyst | Analista de Clientes | CEO | cliente-radar |
| Content Producer | Produtor de Conteúdo | CEO | lp-builder, pitch-deck-builder |
| Commercial Strategist | Estrategista Comercial | CEO | gtm-architect, playbook-vendas, meeting-prep |

**Pipelines:**

| Pipeline | Trigger | Etapas |
|---|---|---|
| Prospect Meeting | "Vou apresentar pra cliente X" | cliente-radar → mapear-nicho-lite → pitch-deck-builder → meeting-prep |
| Business Foundation | "Quero estruturar minha empresa pra [nicho]" | nicho-explorer → mapear-nicho-lite → gtm-architect → lp-builder |
| Client Deliverable | "Quero entregar pacote completo pro cliente" | cliente-radar → mapear-nicho-lite → lp-builder → pitch-deck-builder |
| Niche Discovery | "Não sei que nicho escolher" | nicho-explorer → mapear-nicho-lite |
| Quick Pitch Deck | "Só preciso do deck pra amanhã" | mapear-nicho-lite → pitch-deck-builder |

---

### 2. `a360-client-portal/` — Portal do Cliente

Aplicação web standalone (React + Express + SQLite) que expõe os entregáveis gerados pelos agentes a operadores e clientes.

**Stack:**
- Frontend: React 18 + Vite + Tailwind CSS (design system Paperclip)
- Backend: Express + TypeScript + better-sqlite3 + Drizzle ORM
- LLM: Anthropic Claude (chat, PDF generation, email)
- Imagens: Google Gemini (slides visuais do PPTX)
- Deploy: Vercel API (landing pages)
- PDF: Playwright (headless Chromium)

**Funcionalidades:**
- Dashboard de clientes com status de pipeline
- Galeria de entregáveis com preview inline e download
- Geração automática de PDFs, PPTX, emails quando pipeline completa
- Chat LLM com RAG sobre os entregáveis do cliente
- Links compartilháveis pra clientes acessarem sem login
- Deploy de landing pages na Vercel com um clique
- Painel de progresso em tempo real (SSE) durante geração

**Entregáveis gerados:**

| # | Arquivo | Formato | Origem |
|---|---|---|---|
| 01 | briefing-prospect.pdf | PDF | cliente-radar |
| 02 | mapeamento-nicho.pdf | PDF | mapear-nicho-lite |
| 03 | pitch-deck.pptx | PPTX (Gemini visual) | pitch-deck-builder |
| 03 | pitch-deck.pdf | PDF | pitch-deck-builder |
| 04 | briefing-reuniao.pdf | PDF | meeting-prep |
| 05 | proposta-comercial.pdf | PDF consolidado | briefing + nicho + deck |
| 06 | email-followup.md | Markdown | meeting-prep (LLM) |
| 07 | one-pager.pdf | PDF 1 página | mapear-nicho-lite (LLM) |
| 08 | playbook-vendas.pdf | PDF | playbook-vendas |
| 09 | gtm-strategy.pdf | PDF | gtm-architect |
| — | site/index.html | HTML | lp-builder → Vercel |

**Estrutura:**
```
a360-client-portal/
├── .env                    # Variáveis de ambiente
├── package.json
├── server/                 # Backend Express
│   ├── index.ts            # Entry point
│   ├── config.ts           # Config loader
│   ├── db/                 # SQLite (Drizzle ORM)
│   ├── lib/                # Clients (Anthropic, Gemini, Paperclip, Vercel)
│   ├── middleware/          # Auth, error handler
│   ├── routes/             # API endpoints
│   └── services/           # Business logic (sync, generation, RAG, chat)
├── src/                    # Frontend React
│   ├── App.tsx
│   ├── api/client.ts       # API client com auth
│   ├── components/         # UI components
│   ├── hooks/              # State hooks
│   ├── pages/              # Login, Dashboard, ClientDetail, ShareView
│   └── styles/globals.css
├── shared/                 # Types compartilhados frontend/backend
├── data/                   # SQLite database (auto-criado)
└── storage/                # Entregáveis gerados (auto-criado)
```

---

### 3. `a360-framework-lite/` — Framework Upstream

Repositório original das skills da Accelera 360. Usado como referência — o conteúdo real das skills foi copiado pra dentro do `a360-company/skills/`.

**Não modificar** — é o upstream. Mudanças nas skills devem ser feitas em `a360-company/skills/`.

---

## Como Rodar

### Pré-requisitos

- Node.js >= 20
- pnpm (pra Paperclip)
- npm (pra portal)
- Claude Code CLI (`npm install -g @anthropic-ai/claude-code`)
- Chaves de API:
  - `ANTHROPIC_API_KEY` — Anthropic Claude
  - `GEMINI_API_KEY` — Google Gemini (opcional, pra PPTX visual)
  - `VERCEL_TOKEN` — Vercel (opcional, pra deploy de LPs)

### 1. Paperclip (porta 3100)

```bash
# Na raiz do projeto
source .env && export ANTHROPIC_API_KEY && export PAPERCLIP_AGENT_JWT_SECRET
pnpm dev
```

### 2. Importar a empresa (primeira vez)

```bash
npx paperclipai company import a360-company/
```

### 3. Habilitar heartbeat do CEO

```bash
# Pegar o CEO ID
curl -s "http://localhost:3100/api/companies/<COMPANY_ID>/agents" | python3 -c "import sys,json; print([a['id'] for a in json.load(sys.stdin) if a['name']=='CEO'][0])"

# Habilitar
curl -s -X PATCH "http://localhost:3100/api/agents/<CEO_ID>" -H "Content-Type: application/json" -d '{"runtimeConfig":{"heartbeat":{"enabled":true,"maxConcurrentRuns":5}}}'
```

### 4. Portal do Cliente (porta 3200)

```bash
cd a360-client-portal

# Primeira vez: criar operador
npx tsx server/seed.ts

# Rodar
npm run dev
```

Login: `admin` / `admin123`

### 5. Criar uma issue de teste

```bash
curl -s -X POST "http://localhost:3100/api/companies/<COMPANY_ID>/issues" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Vou apresentar pra SolarTech Brasil amanhã",
    "description": "Empresa de energia solar, decisor Carlos Mendes, diretor comercial.",
    "assigneeAgentId": "<CEO_ID>",
    "status": "todo",
    "priority": "high"
  }'
```

---

## Variáveis de Ambiente

### Paperclip (`.env` na raiz)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `ANTHROPIC_API_KEY` | Sim | Chave da API Anthropic (Claude) |
| `PAPERCLIP_AGENT_JWT_SECRET` | Sim | Segredo pra JWT dos agentes |

### Portal (`a360-client-portal/.env`)

| Variável | Obrigatória | Descrição | Default |
|---|---|---|---|
| `PAPERCLIP_API_URL` | Sim | URL da API do Paperclip | — |
| `ANTHROPIC_API_KEY` | Sim | Chave da API Anthropic | — |
| `PORTAL_SECRET` | Sim | Segredo pra JWT do portal | — |
| `COMPANY_SLUG` | Não | UUID da empresa no Paperclip | `a360-company` |
| `GEMINI_API_KEY` | Não | Chave do Google Gemini (PPTX visual) | — |
| `VERCEL_TOKEN` | Não | Token da Vercel (deploy de LPs) | — |
| `PORTAL_PORT` | Não | Porta do servidor | `3200` |
| `SYNC_INTERVAL_MS` | Não | Intervalo de sync em ms | `300000` |
| `DISABLE_AUTO_GENERATION` | Não | Desabilitar auto-geração no sync | `false` |

---

## Fluxo de Trabalho

```
1. Operador cria issue no Paperclip
   "Vou apresentar pra SolarTech Brasil amanhã"
        │
        ▼
2. CEO classifica intenção → Pipeline "Prospect Meeting"
   Cria 4 sub-issues delegadas aos especialistas
        │
        ▼
3. Agentes executam skills sequencialmente
   cliente-radar → mapear-nicho-lite → pitch-deck-builder → meeting-prep
   Cada agente posta resultado como comentário na sub-issue
        │
        ▼
4. Portal sincroniza com Paperclip (polling 5min)
   Detecta pipeline completo → dispara auto-geração
        │
        ▼
5. Engine gera entregáveis profissionais
   Claude → HTML bonito → Playwright → PDF
   Gemini → imagens visuais → pptxgenjs → PPTX
        │
        ▼
6. Operador acessa portal
   Visualiza entregáveis, baixa PDFs/PPTX
   Publica LP na Vercel
   Compartilha link com cliente
   Conversa com LLM sobre os documentos
```

---

## Specs (Documentação de Design)

Todas as specs estão em `.kiro/specs/`:

| Spec | Descrição |
|---|---|
| `a360-company-package` | Pacote de agentes e skills |
| `a360-deliverables-generator` | Gerador de entregáveis (deprecated — substituído pelo portal engine) |
| `a360-client-portal` | Portal do cliente |
| `portal-deliverables-engine` | Engine de geração embutido no portal |

---

## Troubleshooting

### Agentes não pegam issues
- Verificar se o heartbeat do CEO está habilitado
- Verificar se `ANTHROPIC_API_KEY` está exportada no ambiente do Paperclip
- Verificar se `PAPERCLIP_AGENT_JWT_SECRET` está configurado

### Portal não sincroniza
- Verificar se `COMPANY_SLUG` no `.env` do portal é o UUID da empresa (não o slug)
- Verificar se o Paperclip está rodando na porta 3100
- Clicar "Sincronizar agora" no portal

### PDFs não são gerados
- Verificar se `ANTHROPIC_API_KEY` está no `.env` do portal
- Se Claude falhar, o fallback via `marked` gera PDFs básicos
- Verificar se Playwright/Chromium está instalado: `npx playwright install chromium`

### PPTX só tem texto (sem imagens visuais)
- Verificar se `GEMINI_API_KEY` está no `.env` do portal
- Sem Gemini, o PPTX usa fallback texto com cores da marca

### Deploy de LP falha
- Verificar se `VERCEL_TOKEN` está no `.env` do portal
- Verificar se a LP foi gerada (pipeline precisa incluir `lp-builder`)

### Banco do portal corrompido
```bash
cd a360-client-portal
rm -rf data/
npx tsx server/seed.ts
```

### Banco do Paperclip corrompido
```bash
rm -rf ~/.paperclip/instances/default/db
# Reiniciar Paperclip e reimportar empresa
```
