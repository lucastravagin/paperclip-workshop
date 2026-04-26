# Design — a360-deliverables-generator

## Overview

O **a360-deliverables-generator** é um pacote Node.js standalone (dentro do workspace root em `a360-deliverables/`) que converte outputs dos agentes Accelera 360 em entregáveis profissionais formatados. O projeto expõe uma CLI baseada em `commander.js` que agentes Paperclip chamam como última etapa de um pipeline.

### Fluxo Principal

```
Inputs (Markdown, HTML Reveal.js, HTML LP)
  → CLI (commander.js)
    → Input Resolver (local files ou Paperclip API)
      → Pipeline Orchestrator
        → Converters (PDF, PPTX, Site, Email, One-Pager, Proposta)
          → Output Directory organizado por cliente/data
```

### Decisões de Design

1. **Playwright sobre Puppeteer** — Playwright oferece melhor suporte cross-platform, auto-download de browsers, e API mais estável para PDF generation. Usado para todas as conversões HTML→PDF (Markdown renderizado, Reveal.js deck, proposta comercial, one-pager).

2. **cheerio para parsing de Reveal.js** — Parser leve de HTML que opera sobre o DOM estático sem precisar de browser. Ideal para extrair a estrutura de `<section>` do Reveal.js e mapear para a estrutura de dados intermediária de slides.

3. **Pipeline fail-soft** — Cada converter roda independentemente. Falha em um tipo de entregável não impede a geração dos demais. O orchestrator coleta resultados (sucesso/falha) e produz um relatório final.

4. **Brand config com fallback** — O sistema de branding carrega `brand.config.json` se disponível, mas tem valores default hardcoded que correspondem à identidade Accelera 360 (paleta `#0A0A12`/`#7C5CFC`/`#00E639`, Inter font, CTA padrão). Isso garante que o Generator funciona mesmo sem o arquivo de config.

5. **Projeto standalone, não workspace package** — O Generator vive em `a360-deliverables/` no workspace root com seu próprio `package.json`, sem ser um `workspace:*` package do Paperclip. Isso simplifica o deploy e evita acoplamento com o build do monorepo principal.

6. **Estrutura de dados intermediária para slides** — O parser de Reveal.js produz um array de objetos `Slide` tipados, que serve como formato canônico consumido tanto pelo PPTX_Builder quanto pelo serializer de volta para HTML. Isso desacopla parsing de rendering.

---

## Architecture

### Diagrama de Componentes

```mermaid
graph TD
    CLI["CLI (commander.js)"]
    IR["Input Resolver"]
    PO["Pipeline Orchestrator"]
    BC["Brand Config Loader"]

    PDF["PDF Renderer<br/>(Playwright + marked)"]
    PPTX["PPTX Builder<br/>(pptxgenjs)"]
    SITE["Site Deployer"]
    EMAIL["Email Generator"]
    ONEP["One-Pager Generator"]
    PROP["Proposta Comercial Generator"]
    PLAY["Playbook PDF Generator"]

    RP["Reveal.js Parser<br/>(cheerio)"]
    RS["Reveal.js Serializer"]

    API["Paperclip API Client"]
    OUT["Output Directory Manager"]

    CLI --> IR
    CLI --> BC
    IR --> PO
    IR -.->|--from-issue| API
    BC --> PO

    PO --> PDF
    PO --> PPTX
    PO --> SITE
    PO --> EMAIL
    PO --> ONEP
    PO --> PROP
    PO --> PLAY

    PPTX --> RP
    PROP --> PDF
    PROP --> RP

    PO --> OUT
```

### Diagrama de Fluxo de Dados

```mermaid
sequenceDiagram
    participant Agent as Paperclip Agent
    participant CLI as CLI
    participant IR as Input Resolver
    participant PO as Pipeline Orchestrator
    participant Conv as Converters
    participant Out as Output Dir

    Agent->>CLI: a360-deliver generate --client "Acme" --input-dir ./outputs
    CLI->>IR: Resolve inputs (scan dir ou fetch API)
    IR-->>CLI: InputManifest {briefing?, nicho?, deck?, lp?, ...}
    CLI->>PO: Run pipeline(manifest, brandConfig, options)
    loop Para cada tipo de entregável solicitado
        PO->>Conv: Convert(input, brandConfig)
        Conv-->>PO: Result {ok: true, path} | {ok: false, error}
    end
    PO->>Out: Organize files in output directory
    Out-->>CLI: Summary report
    CLI-->>Agent: stdout: summary, exit code 0|1
```

### Estrutura do Projeto

```
a360-deliverables/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── brand.config.json              # Brand config default
├── assets/
│   ├── logo-a360.png              # Logo Accelera 360
│   ├── pdf-styles.css             # CSS para PDFs de Markdown
│   ├── one-pager-template.html    # Template HTML do one-pager
│   └── proposta-capa.html         # Template HTML da capa da proposta
├── src/
│   ├── index.ts                   # Entry point CLI
│   ├── cli.ts                     # Commander.js setup
│   ├── types.ts                   # TypeScript types/interfaces
│   ├── brand.ts                   # Brand config loader
│   ├── input-resolver.ts          # Resolve inputs (local ou API)
│   ├── pipeline.ts                # Pipeline orchestrator
│   ├── output-manager.ts          # Output directory management
│   ├── slug.ts                    # Client name → slug normalization
│   ├── converters/
│   │   ├── pdf-renderer.ts        # Markdown/HTML → PDF
│   │   ├── pptx-builder.ts        # Reveal.js → PPTX
│   │   ├── site-deployer.ts       # LP HTML → site/
│   │   ├── email-generator.ts     # Meeting-prep → email template
│   │   ├── one-pager.ts           # Nicho mapping → 1-page PDF
│   │   ├── proposta-comercial.ts  # Consolidated proposal PDF
│   │   └── playbook-pdf.ts        # Playbook → PDF
│   ├── parsers/
│   │   ├── reveal-parser.ts       # HTML Reveal.js → Slide[]
│   │   └── reveal-serializer.ts   # Slide[] → HTML Reveal.js
│   └── api/
│       └── paperclip-client.ts    # Paperclip API client
└── tests/
    ├── reveal-parser.test.ts      # Unit + property tests for parser
    ├── reveal-serializer.test.ts  # Unit tests for serializer
    ├── reveal-roundtrip.test.ts   # Property-based round-trip test
    ├── slug.test.ts               # Slug normalization tests
    ├── brand.test.ts              # Brand config loading tests
    ├── input-resolver.test.ts     # Input resolution tests
    ├── output-manager.test.ts     # Output directory tests
    ├── pipeline.test.ts           # Pipeline orchestrator tests
    └── converters/
        ├── pdf-renderer.test.ts
        ├── pptx-builder.test.ts
        └── email-generator.test.ts
```

---

## Components and Interfaces

### 1. CLI (`src/cli.ts`)

Interface de linha de comando usando `commander.js`.

```typescript
// Comando principal
a360-deliver generate
  --client <name>          // Nome do cliente (obrigatório se não --from-issue)
  --date <YYYY-MM-DD>      // Data (default: hoje)
  --input-dir <path>       // Diretório com inputs
  --output-dir <path>      // Diretório de saída (default: "entregaveis/")
  --types <list>           // Tipos: pdf,pptx,site,proposta,email,one-pager,playbook,all
  --from-issue <issue-id>  // Buscar inputs da Paperclip API
  --deploy                 // Deploy do site (opcional)
  --config <path>          // Caminho para config file (opcional)
```

**Interface:**

```typescript
interface CLIOptions {
  client?: string;
  date?: string;          // YYYY-MM-DD
  inputDir?: string;
  outputDir?: string;
  types?: string[];
  fromIssue?: string;
  deploy?: boolean;
  config?: string;
}
```

### 2. Input Resolver (`src/input-resolver.ts`)

Responsável por localizar e classificar os arquivos de input.

```typescript
interface InputManifest {
  briefing?: string;       // Path para Markdown do cliente-radar
  nicho?: string;          // Path para Markdown do mapear-nicho-lite
  deckHtml?: string;       // Path para HTML Reveal.js do pitch-deck-builder
  meetingPrep?: string;    // Path para Markdown do meeting-prep
  landingPage?: string;    // Path para HTML da landing page (lp-builder)
  playbook?: string;       // Path para Markdown do playbook-vendas
  gtm?: string;            // Path para Markdown do gtm-architect
}

interface InputResolver {
  /** Scan de diretório local para identificar inputs por nome/conteúdo */
  resolveFromDirectory(dir: string): Promise<InputManifest>;

  /** Busca inputs de uma issue do Paperclip via API */
  resolveFromIssue(issueId: string, apiClient: PaperclipClient): Promise<InputManifest>;
}
```

**Estratégia de identificação de inputs:**
- Por nome de arquivo: `briefing-*.md`, `nicho-*.md`, `deck.html`, `meeting-prep*.md`, `lp.html`, `playbook*.md`
- Por conteúdo: presença de `class="reveal"` para deck HTML, presença de `<html>` + `<body>` sem Reveal.js para LP
- Por metadados da issue (quando via API): tipo do comentário/artefato

### 3. Brand Config (`src/brand.ts`)

Carrega e fornece a configuração de branding.

```typescript
interface BrandConfig {
  logo: {
    path: string;          // Caminho para o arquivo do logo
    width: number;         // Largura em px para PDFs
    height: number;        // Altura em px para PDFs
  };
  colors: {
    primary: string;       // #0A0A12 (background)
    secondary: string;     // #1A1A2E (background secundário)
    accent: string;        // #7C5CFC (roxo Accelera)
    success: string;       // #00E639 (verde neon)
    danger: string;        // #FF4D6D (vermelho)
    text: string;          // #FFFFFF
    textMuted: string;     // #C0C0CC
    textDim: string;       // #737373
  };
  typography: {
    fontFamily: string;    // "Inter"
    fontUrl: string;       // Google Fonts URL
  };
  cta: {
    markdown: string;      // CTA padrão versão Markdown
    html: string;          // CTA padrão versão HTML
    compact: string;       // CTA padrão versão compacta (1 linha)
  };
  company: {
    name: string;          // "Accelera 360 — Business Accelerator"
    tagline: string;       // "Construa o tipo de negócio que lidera a próxima década."
    url: string;           // "https://accelera360.com.br/"
    applyUrl: string;      // "https://yayforms.link/4bRG5aE"
  };
}

function loadBrandConfig(configPath?: string): BrandConfig;
```

### 4. Pipeline Orchestrator (`src/pipeline.ts`)

Coordena a execução dos converters com fail-soft.

```typescript
type DeliverableType = 'pdf' | 'pptx' | 'site' | 'proposta' | 'email' | 'one-pager' | 'playbook';

interface ConversionResult {
  type: DeliverableType;
  ok: boolean;
  outputPath?: string;
  fileSize?: number;
  error?: string;
}

interface PipelineReport {
  outputDir: string;
  results: ConversionResult[];
  succeeded: number;
  failed: number;
  skipped: number;
}

async function runPipeline(
  manifest: InputManifest,
  brand: BrandConfig,
  options: {
    types: DeliverableType[];
    outputDir: string;
    client: string;
    date: string;
    deploy?: boolean;
  }
): Promise<PipelineReport>;
```

**Ordem de execução:**
1. PDFs individuais (briefing, nicho, meeting-prep, playbook) — paralelo
2. Deck HTML → PDF e Deck HTML → PPTX — paralelo
3. Proposta comercial (depende dos PDFs anteriores) — sequencial
4. Email follow-up — paralelo com proposta
5. One-pager — paralelo com proposta
6. Site deployer — paralelo com proposta

### 5. PDF Renderer (`src/converters/pdf-renderer.ts`)

Converte Markdown ou HTML em PDF usando Playwright.

```typescript
interface PDFOptions {
  format?: 'A4' | 'Letter';
  landscape?: boolean;
  margin?: { top: string; bottom: string; left: string; right: string };
  headerTemplate?: string;
  footerTemplate?: string;
  displayHeaderFooter?: boolean;
}

interface PDFRenderer {
  /** Converte Markdown em PDF com branding */
  renderMarkdownToPdf(
    markdownPath: string,
    outputPath: string,
    brand: BrandConfig,
    options?: PDFOptions
  ): Promise<void>;

  /** Converte HTML (Reveal.js) em PDF com 1 slide por página */
  renderRevealToPdf(
    htmlPath: string,
    outputPath: string,
    options?: PDFOptions
  ): Promise<void>;

  /** Renderiza HTML arbitrário em PDF */
  renderHtmlToPdf(
    html: string,
    outputPath: string,
    options?: PDFOptions
  ): Promise<void>;
}
```

**Implementação:**
- Usa `marked` para converter Markdown → HTML
- Injeta CSS de branding (Inter font, paleta Accelera, cabeçalho/rodapé com logo)
- Usa Playwright `page.pdf()` para gerar o PDF
- Para Reveal.js: usa `?print-pdf` query param do Reveal.js para layout de impressão, com cada slide em página landscape 16:9
- Gerencia uma única instância de browser Playwright reutilizada entre conversões

### 6. PPTX Builder (`src/converters/pptx-builder.ts`)

Converte slides parseados do Reveal.js em PowerPoint.

```typescript
interface PPTXBuilder {
  buildFromSlides(
    slides: Slide[],
    outputPath: string,
    brand: BrandConfig
  ): Promise<void>;
}
```

**Implementação:**
- Usa o Reveal.js Parser para extrair `Slide[]` do HTML
- Cria um `pptxgenjs` Presentation com slide master baseado na Brand_Config
- Mapeia cada `Slide` para um slide PPTX:
  - `title` → Text box com font Inter 800, posição topo
  - `subtitle` → Text box com font Inter 600, abaixo do título
  - `content.text` → Text box com font Inter 400
  - `content.lists` → Bulleted text
  - `content.images` → Image objects (se URL acessível)
- Aplica logo no canto inferior direito de cada slide
- Background: cor `#0A0A12` com gradiente roxo sutil

### 7. Reveal.js Parser (`src/parsers/reveal-parser.ts`)

Parser que extrai a estrutura de slides do HTML Reveal.js.

```typescript
interface SlideContent {
  text: string[];          // Parágrafos de texto
  lists: string[][];       // Listas (cada lista é array de items)
  images: string[];        // URLs de imagens
  tables: {                // Tabelas
    headers: string[];
    rows: string[][];
  }[];
  html: string;            // HTML raw do conteúdo (fallback)
}

interface Slide {
  index: number;           // 0-based
  title: string | null;    // Conteúdo do primeiro h1/h2/h3
  subtitle: string | null; // Conteúdo do segundo heading ou .label-uppercase
  content: SlideContent;
  notes: string | null;    // Conteúdo de <aside class="notes">
  dataState: string | null; // Valor de data-state attribute
}

function parseRevealHtml(html: string): Slide[];
```

**Algoritmo:**
1. Carregar HTML com cheerio
2. Localizar `.reveal .slides` container
3. Se não encontrado, lançar `RevealParseError`
4. Iterar sobre `<section>` filhos diretos (cada um = 1 slide)
5. Para cada `<section>`:
   - Extrair `data-state` attribute
   - Extrair primeiro `h1`/`h2`/`h3` como `title`
   - Extrair `.label-uppercase` ou segundo heading como `subtitle`
   - Extrair `<aside class="notes">` como `notes`
   - Consolidar fragmentos (`class="fragment"`) no conteúdo do slide pai
   - Extrair listas (`<ul>`, `<ol>`), imagens (`<img>`), tabelas (`<table>`), texto (`<p>`)
   - Guardar HTML raw do conteúdo como fallback

### 8. Reveal.js Serializer (`src/parsers/reveal-serializer.ts`)

Converte a estrutura de dados de slides de volta para HTML Reveal.js.

```typescript
function serializeToRevealHtml(slides: Slide[], options?: {
  title?: string;
  theme?: string;
}): string;
```

**Implementação:**
- Gera HTML completo com `<head>` (Reveal.js CDN, Tailwind CDN, Inter font)
- Para cada `Slide`, gera um `<section>` com:
  - `data-state` attribute se presente
  - Heading para `title`
  - `.label-uppercase` para `subtitle`
  - Conteúdo reconstruído a partir de `SlideContent`
  - `<aside class="notes">` para notas
- Inclui script de inicialização do Reveal.js
- Usa o `content.html` raw como fallback quando a reconstrução semântica não é suficiente

### 9. Site Deployer (`src/converters/site-deployer.ts`)

Prepara e opcionalmente deploya a landing page.

```typescript
interface SiteDeployer {
  prepare(htmlPath: string, outputDir: string): Promise<string>;
  deploy(siteDir: string): Promise<string>; // Retorna URL pública
  validateHtml(html: string): boolean;
}
```

### 10. Email Generator (`src/converters/email-generator.ts`)

Gera template de email de follow-up.

```typescript
interface EmailGenerator {
  generate(
    meetingPrepPath: string,
    brand: BrandConfig,
    outputPath: string
  ): Promise<void>;
}
```

**Implementação:**
- Parseia o Markdown do meeting-prep para extrair: nome do prospect, pontos discutidos, próximos passos
- Usa regex/heurísticas para identificar seções relevantes
- Gera Markdown com: assunto, saudação, recapitulação, próximo passo, assinatura com CTA compacto
- Se dados insuficientes, usa placeholders `{{campo}}`

### 11. Proposta Comercial (`src/converters/proposta-comercial.ts`)

Consolida múltiplos inputs em um único PDF.

```typescript
interface PropostaGenerator {
  generate(
    inputs: {
      briefing?: string;
      nicho?: string;
      deckHtml?: string;
    },
    brand: BrandConfig,
    client: string,
    date: string,
    outputPath: string
  ): Promise<void>;
}
```

**Implementação:**
- Gera HTML da capa usando template (`assets/proposta-capa.html`) com dados do cliente
- Converte cada input Markdown em HTML com branding
- Para o deck: parseia slides e renderiza cada um como página landscape
- Concatena tudo em um único HTML longo
- Usa Playwright para gerar PDF com numeração de páginas e sumário
- Sumário gerado via JavaScript no HTML (coleta headings, calcula páginas)

### 12. Paperclip API Client (`src/api/paperclip-client.ts`)

Cliente HTTP para a Paperclip API.

```typescript
interface PaperclipClient {
  constructor(baseUrl: string, apiKey?: string);

  getIssue(issueId: string): Promise<Issue>;
  getIssueComments(issueId: string): Promise<Comment[]>;
  getSubIssues(issueId: string): Promise<Issue[]>;
}

interface Issue {
  id: string;
  title: string;
  description: string;
  companySlug: string;
}

interface Comment {
  id: string;
  content: string;
  agentSlug?: string;
  metadata?: Record<string, unknown>;
}
```

**Implementação:**
- Usa `fetch` nativo (Node.js 20+)
- URL base via `PAPERCLIP_API_URL` env var
- API key via `PAPERCLIP_API_KEY` env var (opcional, para agent auth)
- Timeout de 30s por request
- Retry com backoff para erros 5xx (max 3 tentativas)

### 13. Output Manager (`src/output-manager.ts`)

Gerencia a criação e organização do diretório de saída.

```typescript
interface OutputManager {
  /** Cria o output directory, adicionando sufixo se já existir */
  createOutputDir(baseDir: string, clientSlug: string, date: string): Promise<string>;

  /** Imprime sumário dos arquivos gerados */
  printSummary(report: PipelineReport): void;
}
```

### 14. Slug Normalizer (`src/slug.ts`)

Normaliza nomes de clientes para uso em paths.

```typescript
/** Converte "Acme Corp Ltda." → "acme-corp-ltda" */
function slugify(name: string): string;
```

**Regras:**
- Lowercase
- Remove acentos (normalize NFD + strip combining marks)
- Substitui espaços e caracteres especiais por hífens
- Remove hífens duplicados e trailing hífens
- Remove caracteres não-alfanuméricos exceto hífens

---

## Data Models

### brand.config.json Schema

```json
{
  "logo": {
    "path": "assets/logo-a360.png",
    "width": 120,
    "height": 40
  },
  "colors": {
    "primary": "#0A0A12",
    "secondary": "#1A1A2E",
    "accent": "#7C5CFC",
    "success": "#00E639",
    "danger": "#FF4D6D",
    "text": "#FFFFFF",
    "textMuted": "#C0C0CC",
    "textDim": "#737373"
  },
  "typography": {
    "fontFamily": "Inter",
    "fontUrl": "https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap"
  },
  "cta": {
    "markdown": "---\n\n## 🚀 Próximo passo\n\nEsse é um recorte da metodologia **Growth AI™** da **Accelera 360 — Business Accelerator**.\n\n🔗 **Conheça a Accelera 360:** https://accelera360.com.br/\n🚀 **Aplique para o programa:** https://yayforms.link/4bRG5aE\n\n> *\"Construa o tipo de negócio que lidera a próxima década.\"*\n> — **Accelera 360**",
    "html": "<footer>...</footer>",
    "compact": "— Powered by Accelera 360 | accelera360.com.br | Aplique: yayforms.link/4bRG5aE"
  },
  "company": {
    "name": "Accelera 360 — Business Accelerator",
    "tagline": "Construa o tipo de negócio que lidera a próxima década.",
    "url": "https://accelera360.com.br/",
    "applyUrl": "https://yayforms.link/4bRG5aE"
  }
}
```

### a360-deliverables.config.json Schema

```json
{
  "outputDir": "entregaveis/",
  "types": ["all"],
  "brandConfigPath": "brand.config.json",
  "paperclipApiUrl": "http://localhost:3100/api",
  "assets": {
    "logoPath": "assets/logo-a360.png",
    "pdfStylesPath": "assets/pdf-styles.css",
    "onePagerTemplatePath": "assets/one-pager-template.html",
    "propostaCapaPath": "assets/proposta-capa.html"
  }
}
```

### Output Directory Structure

```
entregaveis/
└── acme-corp-2026-04-26/
    ├── 01-briefing-prospect.pdf
    ├── 02-mapeamento-nicho.pdf
    ├── 03-pitch-deck.pptx
    ├── 03-pitch-deck.pdf
    ├── 04-briefing-reuniao.pdf
    ├── 05-proposta-comercial.pdf
    ├── 06-email-followup.md
    ├── 07-one-pager.pdf
    ├── 08-playbook-vendas.pdf
    └── site/
        └── index.html
```

### Mapeamento Input → Output

| Input Source | Skill de Origem | Output File | Converter |
|---|---|---|---|
| `briefing-*.md` | cliente-radar | `01-briefing-prospect.pdf` | PDF Renderer |
| `nicho-*.md` | mapear-nicho-lite | `02-mapeamento-nicho.pdf` | PDF Renderer |
| `deck.html` | pitch-deck-builder | `03-pitch-deck.pptx` | PPTX Builder |
| `deck.html` | pitch-deck-builder | `03-pitch-deck.pdf` | PDF Renderer |
| `meeting-prep*.md` | meeting-prep | `04-briefing-reuniao.pdf` | PDF Renderer |
| briefing + nicho + deck | múltiplas | `05-proposta-comercial.pdf` | Proposta Comercial |
| `meeting-prep*.md` | meeting-prep | `06-email-followup.md` | Email Generator |
| `nicho-*.md` | mapear-nicho-lite | `07-one-pager.pdf` | One-Pager |
| `playbook*.md` | playbook-vendas | `08-playbook-vendas.pdf` | PDF Renderer |
| `lp.html` | lp-builder | `site/index.html` | Site Deployer |



---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Reveal.js Parser Round-Trip

*For any* valid Reveal.js HTML document containing N slides (where each `<section>` within `.reveal .slides` represents a slide with arbitrary combinations of titles, subtitles, text, lists, images, tables, and presenter notes), parsing the HTML into a `Slide[]` array and then serializing that array back to HTML and parsing again SHALL produce an equivalent `Slide[]` array — meaning each slide has the same index, title, subtitle, content text, list items, image URLs, and notes as the original parse.

**Validates: Requirements 14.1, 14.2, 14.3**

### Property 2: Slugify Produces Valid Directory-Safe Strings

*For any* non-empty string input (including strings with accents, unicode characters, spaces, special characters, and mixed case), the `slugify` function SHALL produce a string that is: (a) entirely lowercase, (b) contains only alphanumeric characters and hyphens, (c) does not start or end with a hyphen, (d) contains no consecutive hyphens, and (e) is non-empty.

**Validates: Requirements 10.1**

---

## Error Handling

### Error Categories

| Category | Behavior | Exit Code |
|---|---|---|
| **Missing required CLI param** | Print PT-BR error message + usage to stderr | 1 |
| **Invalid --date format** | Print format error + expected format to stderr | 1 |
| **No valid inputs found** | Print "nenhum input encontrado" to stderr | 1 |
| **Individual converter failure** | Log error to stderr, continue with remaining converters | 0 (if at least one succeeds) |
| **All converters failed** | Log all errors, print failure report | 1 |
| **Headless browser unavailable** | Print dependency error + install instructions to stderr | 1 |
| **Paperclip API unreachable** | Print URL attempted + HTTP status to stderr | 1 |
| **Issue not found** | Print issue ID + 404 message to stderr | 1 |
| **Brand config not found** | Warn on stderr, use hardcoded defaults, continue | 0 |
| **Reveal.js parse error** | Log which slides failed, generate partial PPTX if possible | 0 (partial) |
| **Output directory exists** | Warn on stderr, add incremental suffix, continue | 0 |
| **Invalid LP HTML** | Log validation error, skip site deployer, continue | 0 |

### Fail-Soft Pipeline Strategy

```mermaid
flowchart TD
    Start["Pipeline Start"] --> Check["Check available inputs"]
    Check -->|No inputs| Fail["Exit 1: No inputs"]
    Check -->|Has inputs| Loop["For each requested deliverable type"]
    Loop --> HasInput{"Input available?"}
    HasInput -->|No| Skip["Skip + log warning"]
    HasInput -->|Yes| Convert["Run converter"]
    Convert -->|Success| Record["Record success"]
    Convert -->|Error| LogErr["Log error to stderr"]
    LogErr --> Record2["Record failure"]
    Skip --> Next["Next type"]
    Record --> Next
    Record2 --> Next
    Next -->|More types| Loop
    Next -->|Done| Report["Print summary report"]
    Report --> ExitCode{"Any successes?"}
    ExitCode -->|Yes| Exit0["Exit 0"]
    ExitCode -->|No| Exit1["Exit 1"]
```

### Error Message Format

All error messages follow the pattern:

```
[a360-deliver] ERRO: {descrição em PT-BR}
  Tipo: {tipo do entregável}
  Input: {caminho esperado}
  Detalhe: {mensagem técnica}
```

### Playwright Browser Management

- Browser instance is lazily initialized on first PDF conversion
- Single browser instance is reused across all PDF conversions in a pipeline run
- Browser is closed in a `finally` block after pipeline completion
- If browser launch fails, all PDF-dependent converters are skipped (PDF, proposta, one-pager, deck PDF)
- PPTX and email converters do not depend on the browser and continue normally

---

## Testing Strategy

### Testing Framework

- **Test runner:** Vitest (consistent with the Paperclip monorepo)
- **Property-based testing:** `fast-check` (most popular PBT library for TypeScript/Vitest)
- **Mocking:** Vitest built-in `vi.mock()` for module mocking

### Dual Testing Approach

The testing strategy combines unit tests for specific examples/edge cases with property-based tests for universal properties:

| Test Type | What It Covers | Library |
|---|---|---|
| **Unit tests (example-based)** | CLI parsing, converter output structure, error handling, file naming, config loading | Vitest |
| **Property-based tests** | Reveal.js round-trip, slugify invariants | Vitest + fast-check |
| **Integration tests** | PDF rendering, PPTX generation, full pipeline with real files | Vitest (longer timeout) |

### Property-Based Tests

Each property test runs a minimum of **100 iterations** and references its design document property.

#### Property 1: Reveal.js Round-Trip

```
Tag: Feature: a360-deliverables-generator, Property 1: Reveal.js Parser Round-Trip
```

- **Generator:** Produces random valid Reveal.js HTML documents with:
  - 1-30 `<section>` elements (slides)
  - Each section with random combinations of: `h1`/`h2`/`h3` titles, `.label-uppercase` subtitles, `<p>` text, `<ul>`/`<ol>` lists, `<img>` elements, `<table>` elements, `<aside class="notes">` presenter notes
  - Optional `data-state` attributes
  - Optional `class="fragment"` elements within slides
  - Wrapped in the standard `.reveal .slides` container with Reveal.js boilerplate
- **Property:** `parse(html) |> serialize |> parse` produces `Slide[]` equivalent to `parse(html)`
- **Equivalence:** Same number of slides, each slide has same title, subtitle, content text (trimmed), list items, image URLs, and notes
- **Iterations:** 100 minimum

#### Property 2: Slugify Invariants

```
Tag: Feature: a360-deliverables-generator, Property 2: Slugify Produces Valid Directory-Safe Strings
```

- **Generator:** Produces random strings including:
  - ASCII alphanumeric strings
  - Strings with accented characters (é, ã, ü, ñ, etc.)
  - Strings with spaces, underscores, dots, special characters
  - Mixed case strings
  - Unicode strings (CJK, Cyrillic, Arabic)
  - Strings with leading/trailing whitespace
  - Filter: non-empty strings that contain at least one alphanumeric character
- **Property:** `slugify(input)` always produces a string that:
  - Is entirely lowercase
  - Contains only `[a-z0-9-]`
  - Does not start or end with `-`
  - Contains no `--` (consecutive hyphens)
  - Is non-empty
- **Iterations:** 100 minimum

### Unit Tests (Example-Based)

#### CLI Tests (`tests/cli.test.ts`)
- Valid `generate` command with all options
- Missing `--client` without `--from-issue` shows PT-BR error
- Default `--date` is today's date
- Default `--output-dir` is `entregaveis/`
- Default `--types` is `all`
- `--types pdf,pptx` filters correctly
- Invalid `--types` value shows error

#### Brand Config Tests (`tests/brand.test.ts`)
- Loads valid `brand.config.json`
- Falls back to defaults when file not found
- Emits warning to stderr when using defaults
- Default values match Accelera 360 identity (colors, font, CTA)

#### Input Resolver Tests (`tests/input-resolver.test.ts`)
- Identifies briefing by filename pattern `briefing-*.md`
- Identifies deck by `class="reveal"` in HTML content
- Identifies LP by `<html>` + `<body>` without Reveal.js
- Returns empty manifest for empty directory
- Handles mixed input types correctly

#### Output Manager Tests (`tests/output-manager.test.ts`)
- Creates directory in correct pattern `{client-slug}-{date}/`
- Adds `-2` suffix when directory exists
- Adds `-3` suffix when `-2` also exists
- Prints summary with file paths and sizes

#### Reveal.js Parser Tests (`tests/reveal-parser.test.ts`)
- Parses the actual Accelera 360 template (20 slides)
- Extracts title from `h1`, `h2`, `h3`
- Extracts subtitle from `.label-uppercase`
- Extracts presenter notes from `<aside class="notes">`
- Consolidates fragments into parent slide
- Throws `RevealParseError` for non-Reveal.js HTML
- Throws `RevealParseError` for HTML without `.reveal .slides`

#### Email Generator Tests (`tests/converters/email-generator.test.ts`)
- Generates email with all sections from complete meeting-prep
- Uses placeholders when meeting-prep lacks prospect name
- Includes compact CTA in signature
- Output is valid Markdown

#### Pipeline Tests (`tests/pipeline.test.ts`)
- Runs all converters when all inputs available
- Skips converters when inputs missing (no error)
- Continues after individual converter failure
- Reports correct success/failure counts
- Returns exit code 0 when at least one succeeds
- Returns exit code 1 when all fail

### Integration Tests

Integration tests require Playwright browser and run with longer timeouts. They are tagged and can be skipped in CI if browser is unavailable.

#### PDF Renderer Integration (`tests/converters/pdf-renderer.test.ts`)
- Renders sample Markdown to PDF (verify file exists, size > 0)
- PDF contains Inter font reference in HTML
- PDF contains CTA padrão text
- Renders Reveal.js deck to landscape PDF

#### PPTX Builder Integration (`tests/converters/pptx-builder.test.ts`)
- Generates .pptx from parsed slides (verify file exists, valid ZIP)
- PPTX has correct number of slides
- Slide master applies brand colors

### Test Configuration

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 10_000,
    // Integration tests get longer timeout
    poolOptions: {
      forks: {
        execArgv: ['--experimental-vm-modules'],
      },
    },
  },
});
```

### Dependencies for Testing

```json
{
  "devDependencies": {
    "vitest": "^3.0.0",
    "fast-check": "^4.0.0",
    "@types/node": "^22.0.0",
    "typescript": "^5.7.0"
  }
}
```
