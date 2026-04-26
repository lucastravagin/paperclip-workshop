# Accelera 360 — Arquitetura dos Agentes

> Diagramas da organização de agentes, skills e pipelines da Accelera 360 rodando no Paperclip.

---

## 1. Organograma dos Agentes

```mermaid
graph TD
    CEO["🎯 CEO<br/><i>Coordenador Geral</i><br/><br/>Classifica intenção<br/>Delega sub-issues<br/>Consolida resultados"]

    MR["🔬 Market Researcher<br/><i>Pesquisador de Mercado</i>"]
    CA["🎯 Client Analyst<br/><i>Analista de Clientes</i>"]
    CP["🎨 Content Producer<br/><i>Produtor de Conteúdo</i>"]
    CS["💼 Commercial Strategist<br/><i>Estrategista Comercial</i>"]

    CEO -->|delega| MR
    CEO -->|delega| CA
    CEO -->|delega| CP
    CEO -->|delega| CS

    MR --- S_NE["nicho-explorer"]
    MR --- S_MN["mapear-nicho-lite"]

    CA --- S_CR["cliente-radar"]

    CP --- S_LP["lp-builder"]
    CP --- S_PD["pitch-deck-builder"]

    CS --- S_GTM["gtm-architect"]
    CS --- S_PV["playbook-vendas"]
    CS --- S_MP["meeting-prep"]

    style CEO fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style MR fill:#1A1A2E,stroke:#7C5CFC,color:#fff
    style CA fill:#1A1A2E,stroke:#7C5CFC,color:#fff
    style CP fill:#1A1A2E,stroke:#7C5CFC,color:#fff
    style CS fill:#1A1A2E,stroke:#7C5CFC,color:#fff

    style S_NE fill:#0A0A12,stroke:#00E639,color:#00E639
    style S_MN fill:#0A0A12,stroke:#00E639,color:#00E639
    style S_CR fill:#0A0A12,stroke:#00E639,color:#00E639
    style S_LP fill:#0A0A12,stroke:#00E639,color:#00E639
    style S_PD fill:#0A0A12,stroke:#00E639,color:#00E639
    style S_GTM fill:#0A0A12,stroke:#00E639,color:#00E639
    style S_PV fill:#0A0A12,stroke:#00E639,color:#00E639
    style S_MP fill:#0A0A12,stroke:#00E639,color:#00E639
```

---

## 2. Mapa de Skills por Agente

```mermaid
block-beta
    columns 5

    block:header:5
        title["Accelera 360 — 5 Agentes × 9 Skills"]
    end

    block:ceo:1
        CEO["🎯 CEO"]
        sk_fw["a360-framework-lite<br/>(roteamento)"]
    end

    block:mr:1
        MR["🔬 Market<br/>Researcher"]
        sk_ne["nicho-explorer<br/>(top 10 nichos)"]
        sk_mn["mapear-nicho-lite<br/>(mapeamento)"]
    end

    block:ca:1
        CA["🎯 Client<br/>Analyst"]
        sk_cr["cliente-radar<br/>(briefing prospect)"]
    end

    block:cp:1
        CP["🎨 Content<br/>Producer"]
        sk_lp["lp-builder<br/>(landing page)"]
        sk_pd["pitch-deck-builder<br/>(20 slides)"]
    end

    block:cs:1
        CS["💼 Commercial<br/>Strategist"]
        sk_gtm["gtm-architect<br/>(estratégia GTM)"]
        sk_pv["playbook-vendas<br/>(scripts vendas)"]
        sk_mp["meeting-prep<br/>(briefing reunião)"]
    end

    style header fill:transparent,stroke:none
    style ceo fill:#7C5CFC22,stroke:#7C5CFC
    style mr fill:#1A1A2E,stroke:#7C5CFC
    style ca fill:#1A1A2E,stroke:#7C5CFC
    style cp fill:#1A1A2E,stroke:#7C5CFC
    style cs fill:#1A1A2E,stroke:#7C5CFC
```

---

## 3. Pipelines — Fluxo de Execução

### 3.1 Prospect Meeting

> *"Vou apresentar pra SolarTech Brasil amanhã"*

```mermaid
graph LR
    INPUT["👤 Operador<br/><i>Nome empresa + decisor</i>"]
    CEO_R["🎯 CEO<br/>classifica intenção"]

    S1["🎯 Client Analyst<br/><b>cliente-radar</b><br/><br/>Briefing do prospect<br/>dados públicos"]
    S2["🔬 Market Researcher<br/><b>mapear-nicho-lite</b><br/><br/>Dores + oportunidades<br/>do nicho"]
    S3["🎨 Content Producer<br/><b>pitch-deck-builder</b><br/><br/>20 slides Reveal.js<br/>personalizado"]
    S4["💼 Commercial Strategist<br/><b>meeting-prep</b><br/><br/>Briefing 1-page<br/>roteiro reunião"]

    OUTPUT["📦 Entregáveis<br/><br/>• Briefing prospect (PDF)<br/>• Mapeamento nicho (PDF)<br/>• Pitch Deck (PPTX/PDF)<br/>• Briefing reunião (PDF)<br/>• Email follow-up (MD)"]

    INPUT --> CEO_R --> S1 --> S2 --> S3 --> S4 --> OUTPUT

    style INPUT fill:#0A0A12,stroke:#C0C0CC,color:#C0C0CC
    style CEO_R fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style S1 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S2 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S3 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S4 fill:#1A1A2E,stroke:#00E639,color:#fff
    style OUTPUT fill:#0A0A12,stroke:#7C5CFC,color:#C0C0CC
```

### 3.2 Business Foundation

> *"Quero estruturar minha empresa pra vender IA pra empresas de energia solar"*

```mermaid
graph LR
    INPUT["👤 Operador<br/><i>Nicho desejado</i>"]
    CEO_R["🎯 CEO<br/>classifica intenção"]

    S1["🔬 Market Researcher<br/><b>nicho-explorer</b><br/>(modo B: GO/NO-GO)<br/><br/>Validação do nicho"]
    S2["🔬 Market Researcher<br/><b>mapear-nicho-lite</b><br/><br/>Mapeamento completo<br/>dores + mecanismos"]
    S3["💼 Commercial Strategist<br/><b>gtm-architect</b><br/>(modo combo)<br/><br/>Estratégia GTM"]
    S4["🎨 Content Producer<br/><b>lp-builder</b><br/><br/>Landing page HTML<br/>CRO embutido"]

    OUTPUT["📦 Entregáveis<br/><br/>• Mapeamento nicho (PDF)<br/>• One-pager (PDF)<br/>• GTM Strategy (PDF)<br/>• Landing Page (HTML)<br/>  → Deploy Vercel"]

    INPUT --> CEO_R --> S1 --> S2 --> S3 --> S4 --> OUTPUT

    style INPUT fill:#0A0A12,stroke:#C0C0CC,color:#C0C0CC
    style CEO_R fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style S1 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S2 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S3 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S4 fill:#1A1A2E,stroke:#00E639,color:#fff
    style OUTPUT fill:#0A0A12,stroke:#7C5CFC,color:#C0C0CC
```

### 3.3 Client Deliverable

> *"Quero entregar pacote completo pro meu cliente"*

```mermaid
graph LR
    INPUT["👤 Operador<br/><i>Dados do cliente</i>"]
    CEO_R["🎯 CEO<br/>classifica intenção"]

    S1["🎯 Client Analyst<br/><b>cliente-radar</b><br/><br/>Briefing do cliente"]
    S2["🔬 Market Researcher<br/><b>mapear-nicho-lite</b><br/><br/>Mapeamento do nicho"]
    S3["🎨 Content Producer<br/><b>lp-builder</b><br/><br/>Landing page"]
    S4["🎨 Content Producer<br/><b>pitch-deck-builder</b><br/><br/>Pitch deck 20 slides"]

    OUTPUT["📦 Entregáveis<br/><br/>• Briefing prospect (PDF)<br/>• Mapeamento nicho (PDF)<br/>• Landing Page (HTML)<br/>• Pitch Deck (PPTX/PDF)<br/>• Proposta Comercial (PDF)"]

    INPUT --> CEO_R --> S1 --> S2 --> S3 --> S4 --> OUTPUT

    style INPUT fill:#0A0A12,stroke:#C0C0CC,color:#C0C0CC
    style CEO_R fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style S1 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S2 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S3 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S4 fill:#1A1A2E,stroke:#00E639,color:#fff
    style OUTPUT fill:#0A0A12,stroke:#7C5CFC,color:#C0C0CC
```

### 3.4 Niche Discovery

> *"Não sei que nicho escolher"*

```mermaid
graph LR
    INPUT["👤 Operador<br/><i>Contexto geral</i>"]
    CEO_R["🎯 CEO<br/>classifica intenção"]

    S1["🔬 Market Researcher<br/><b>nicho-explorer</b><br/>(modo A: top 10)<br/><br/>10 nichos ranqueados<br/>score 1-10 em 4 critérios"]
    PAUSE["⏸️ Pausa<br/><i>Usuário escolhe<br/>nicho do top 10</i>"]
    S2["🔬 Market Researcher<br/><b>mapear-nicho-lite</b><br/><br/>Mapeamento detalhado<br/>do nicho escolhido"]

    OUTPUT["📦 Entregáveis<br/><br/>• Mapeamento nicho (PDF)<br/>• One-pager (PDF)"]

    INPUT --> CEO_R --> S1 --> PAUSE --> S2 --> OUTPUT

    style INPUT fill:#0A0A12,stroke:#C0C0CC,color:#C0C0CC
    style CEO_R fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style S1 fill:#1A1A2E,stroke:#00E639,color:#fff
    style PAUSE fill:#FF4D6D22,stroke:#FF4D6D,color:#FF4D6D
    style S2 fill:#1A1A2E,stroke:#00E639,color:#fff
    style OUTPUT fill:#0A0A12,stroke:#7C5CFC,color:#C0C0CC
```

### 3.5 Quick Pitch Deck

> *"Só preciso do deck pra amanhã"*

```mermaid
graph LR
    INPUT["👤 Operador<br/><i>Nicho</i>"]
    CEO_R["🎯 CEO<br/>classifica intenção"]

    S1["🔬 Market Researcher<br/><b>mapear-nicho-lite</b><br/>(modo rápido)<br/><br/>Mapeamento express"]
    S2["🎨 Content Producer<br/><b>pitch-deck-builder</b><br/><br/>20 slides Reveal.js"]

    OUTPUT["📦 Entregáveis<br/><br/>• Pitch Deck (PPTX/PDF)"]

    INPUT --> CEO_R --> S1 --> S2 --> OUTPUT

    style INPUT fill:#0A0A12,stroke:#C0C0CC,color:#C0C0CC
    style CEO_R fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style S1 fill:#1A1A2E,stroke:#00E639,color:#fff
    style S2 fill:#1A1A2E,stroke:#00E639,color:#fff
    style OUTPUT fill:#0A0A12,stroke:#7C5CFC,color:#C0C0CC
```

---

## 4. Fluxo Completo — Da Issue ao Entregável

```mermaid
sequenceDiagram
    actor Op as Operador
    participant PK as Paperclip<br/>(porta 3100)
    participant CEO as 🎯 CEO
    participant Agent as 🤖 Agente<br/>Especialista
    participant Portal as Client Portal<br/>(porta 3200)
    participant Claude as Anthropic<br/>Claude API
    participant Gemini as Google<br/>Gemini API

    Op->>PK: Cria issue<br/>"Vou apresentar pra SolarTech"
    PK->>CEO: Heartbeat detecta issue

    Note over CEO: Classifica intenção<br/>→ Pipeline "Prospect Meeting"

    CEO->>PK: Cria 4 sub-issues<br/>(1 por etapa do pipeline)

    loop Para cada etapa do pipeline
        PK->>Agent: Heartbeat atribui sub-issue
        Agent->>Agent: Executa skill
        Agent->>PK: Posta resultado como<br/>comentário + arquivo
        PK->>PK: Marca sub-issue como done
    end

    CEO->>PK: Consolida resultados<br/>+ CTA Accelera 360

    Note over Portal: Sync polling (5 min)

    Portal->>PK: GET /api/companies/.../issues
    PK-->>Portal: Issues + sub-issues + comentários

    Note over Portal: Detecta pipeline completo<br/>→ Dispara auto-geração

    Portal->>Claude: Markdown → HTML branded
    Claude-->>Portal: HTML com inline CSS
    Portal->>Portal: Playwright → PDF

    Portal->>Gemini: Prompt slide → PNG
    Gemini-->>Portal: Imagem 1920×1080
    Portal->>Portal: pptxgenjs → PPTX

    Portal->>Portal: Salva em storage/<br/>Registra no SQLite

    Op->>Portal: Acessa dashboard
    Portal-->>Op: Entregáveis prontos<br/>PDF, PPTX, HTML
    Op->>Portal: Deploy LP na Vercel
    Op->>Portal: Compartilha link com cliente
```

---

## 5. Arquitetura de Sistema

```mermaid
graph TB
    subgraph "Operador"
        USER["👤 Operador / Cliente"]
    end

    subgraph "Paperclip (porta 3100)"
        PK_API["API REST"]
        PK_HB["Heartbeat Engine"]
        PK_DB["PostgreSQL (PGlite)"]

        subgraph "a360-company"
            A_CEO["🎯 CEO"]
            A_MR["🔬 Market Researcher"]
            A_CA["🎯 Client Analyst"]
            A_CP["🎨 Content Producer"]
            A_CS["💼 Commercial Strategist"]
        end

        PK_HB --> A_CEO
        PK_HB --> A_MR
        PK_HB --> A_CA
        PK_HB --> A_CP
        PK_HB --> A_CS
    end

    subgraph "Client Portal (porta 3200)"
        P_SYNC["Sync Service<br/>(polling 5min)"]
        P_GEN["Generation Service"]
        P_PDF["PDF Engine<br/>(Claude + Playwright)"]
        P_PPTX["PPTX Engine<br/>(Gemini + pptxgenjs)"]
        P_RAG["RAG + Chat LLM"]
        P_VERCEL["Vercel Deploy"]
        P_UI["React UI"]
        P_DB["SQLite (Drizzle)"]
        P_FS["storage/entregaveis/"]
    end

    subgraph "APIs Externas"
        CLAUDE["Anthropic Claude"]
        GEMINI["Google Gemini"]
        VERCEL["Vercel API"]
    end

    USER -->|"cria issue"| PK_API
    USER -->|"acessa portal"| P_UI

    PK_API --> PK_DB
    PK_HB --> PK_DB

    A_CEO -->|"claude_local"| CLAUDE
    A_MR -->|"claude_local"| CLAUDE
    A_CA -->|"claude_local"| CLAUDE
    A_CP -->|"claude_local"| CLAUDE
    A_CS -->|"claude_local"| CLAUDE

    P_SYNC -->|"GET /api/..."| PK_API
    P_GEN --> P_PDF
    P_GEN --> P_PPTX
    P_GEN --> P_DB
    P_GEN --> P_FS
    P_PDF --> CLAUDE
    P_PPTX --> GEMINI
    P_VERCEL --> VERCEL
    P_RAG --> CLAUDE

    style USER fill:#C0C0CC,stroke:#737373,color:#0A0A12
    style A_CEO fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style A_MR fill:#1A1A2E,stroke:#7C5CFC,color:#fff
    style A_CA fill:#1A1A2E,stroke:#7C5CFC,color:#fff
    style A_CP fill:#1A1A2E,stroke:#7C5CFC,color:#fff
    style A_CS fill:#1A1A2E,stroke:#7C5CFC,color:#fff
    style CLAUDE fill:#D97706,stroke:#B45309,color:#fff
    style GEMINI fill:#4285F4,stroke:#1A73E8,color:#fff
    style VERCEL fill:#000,stroke:#333,color:#fff
```

---

## 6. Tabela de Roteamento do CEO

```mermaid
graph TD
    INPUT["📝 Issue em linguagem natural"]

    INPUT --> D{{"🎯 CEO classifica intenção"}}

    D -->|"apresentar / reunião / meeting"| PM["<b>Prospect Meeting</b><br/>4 etapas · ~20min"]
    D -->|"estruturar / minha empresa"| BF["<b>Business Foundation</b><br/>4 etapas · ~25min"]
    D -->|"pacote completo / cliente"| CD["<b>Client Deliverable</b><br/>4 etapas · ~20min"]
    D -->|"não sei / nicho / escolher"| ND["<b>Niche Discovery</b><br/>2 etapas · ~12min"]
    D -->|"deck / amanhã / rápido"| QP["<b>Quick Pitch Deck</b><br/>2 etapas · ~12min"]
    D -->|"fora do escopo"| OOS["❌ Fora do escopo<br/>Sugere contato Accelera 360"]

    PM --> PM_S["cliente-radar → mapear-nicho-lite<br/>→ pitch-deck-builder → meeting-prep"]
    BF --> BF_S["nicho-explorer → mapear-nicho-lite<br/>→ gtm-architect → lp-builder"]
    CD --> CD_S["cliente-radar → mapear-nicho-lite<br/>→ lp-builder → pitch-deck-builder"]
    ND --> ND_S["nicho-explorer → mapear-nicho-lite"]
    QP --> QP_S["mapear-nicho-lite → pitch-deck-builder"]

    style INPUT fill:#0A0A12,stroke:#C0C0CC,color:#C0C0CC
    style D fill:#7C5CFC,stroke:#5a3fd4,color:#fff
    style PM fill:#1A1A2E,stroke:#00E639,color:#fff
    style BF fill:#1A1A2E,stroke:#00E639,color:#fff
    style CD fill:#1A1A2E,stroke:#00E639,color:#fff
    style ND fill:#1A1A2E,stroke:#00E639,color:#fff
    style QP fill:#1A1A2E,stroke:#00E639,color:#fff
    style OOS fill:#FF4D6D22,stroke:#FF4D6D,color:#FF4D6D
    style PM_S fill:#0A0A12,stroke:#737373,color:#C0C0CC
    style BF_S fill:#0A0A12,stroke:#737373,color:#C0C0CC
    style CD_S fill:#0A0A12,stroke:#737373,color:#C0C0CC
    style ND_S fill:#0A0A12,stroke:#737373,color:#C0C0CC
    style QP_S fill:#0A0A12,stroke:#737373,color:#C0C0CC
```

---

## 7. Geração de Entregáveis — Engine do Portal

```mermaid
graph LR
    subgraph "Input (Paperclip)"
        COMMENTS["Comentários<br/>das issues"]
        WORKSPACE["Arquivos no<br/>workspace"]
    end

    subgraph "Generation Service"
        GATHER["gatherContent()<br/>RAG + API"]
        ROUTE{{"Tipo do<br/>entregável"}}
    end

    subgraph "PDF Engine"
        CLAUDE_HTML["Claude → HTML"]
        MARKED["marked (fallback)"]
        PLAYWRIGHT["Playwright → PDF"]
    end

    subgraph "PPTX Engine"
        CLAUDE_SLIDES["Claude → 20 slides JSON"]
        GEMINI_IMG["Gemini → PNG por slide"]
        PPTXGEN["pptxgenjs → PPTX"]
        FALLBACK_TXT["Texto (fallback)"]
    end

    subgraph "Outros"
        COPY_HTML["Copiar HTML<br/>(landing page)"]
        CLAUDE_EMAIL["Claude → email<br/>(follow-up)"]
    end

    subgraph "Output"
        FS["storage/entregaveis/<br/>slug-YYYY-MM-DD/"]
        DB["SQLite<br/>deliverables table"]
    end

    COMMENTS --> GATHER
    WORKSPACE --> GATHER
    GATHER --> ROUTE

    ROUTE -->|"briefing, nicho,<br/>reunião, playbook,<br/>gtm, one-pager"| CLAUDE_HTML
    ROUTE -->|"pitch-deck-pptx"| CLAUDE_SLIDES
    ROUTE -->|"pitch-deck-pdf"| PLAYWRIGHT
    ROUTE -->|"landing-page"| COPY_HTML
    ROUTE -->|"email-followup"| CLAUDE_EMAIL

    CLAUDE_HTML --> PLAYWRIGHT
    CLAUDE_HTML -.->|"API falhou"| MARKED
    MARKED --> PLAYWRIGHT

    CLAUDE_SLIDES --> GEMINI_IMG
    CLAUDE_SLIDES -.->|"Claude falhou"| FALLBACK_TXT
    GEMINI_IMG --> PPTXGEN
    GEMINI_IMG -.->|"Gemini falhou"| FALLBACK_TXT
    FALLBACK_TXT --> PPTXGEN

    PLAYWRIGHT --> FS
    PPTXGEN --> FS
    COPY_HTML --> FS
    CLAUDE_EMAIL --> FS
    FS --> DB

    style CLAUDE_HTML fill:#D97706,stroke:#B45309,color:#fff
    style CLAUDE_SLIDES fill:#D97706,stroke:#B45309,color:#fff
    style CLAUDE_EMAIL fill:#D97706,stroke:#B45309,color:#fff
    style GEMINI_IMG fill:#4285F4,stroke:#1A73E8,color:#fff
    style PLAYWRIGHT fill:#2EAD33,stroke:#1E8E23,color:#fff
    style PPTXGEN fill:#2EAD33,stroke:#1E8E23,color:#fff
    style MARKED fill:#737373,stroke:#555,color:#fff
    style FALLBACK_TXT fill:#737373,stroke:#555,color:#fff
```
