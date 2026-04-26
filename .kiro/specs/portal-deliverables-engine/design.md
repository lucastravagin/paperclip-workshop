# Design Document — portal-deliverables-engine

## Overview

This design describes the embedded deliverable generation engine for `a360-client-portal`. The engine replaces the current dependency on the standalone `a360-deliverables` CLI package (which is invoked via `child_process.spawn`) with in-process generation services that run directly inside the Express backend.

The engine introduces two AI-enhanced generation strategies:

1. **PDF Engine** — Uses the Anthropic API (Claude) to transform Markdown content into polished, branded HTML, then renders to PDF via Playwright. Falls back to `marked` + CSS when the API is unavailable.
2. **PPTX Engine** — Uses the Google Gemini Image API to generate visual slide PNGs from structured slide content + brand guidelines, then assembles them into PPTX via `pptxgenjs`. Falls back to text-based slide generation when Gemini is unavailable.

Supporting components include a Gemini API client, a Reveal.js parser (ported from `a360-deliverables`), and modifications to the existing Generation Service and Sync Service.

### Key Design Decisions

- **In-process generation over CLI spawning**: Eliminates the fragile `child_process.spawn` dependency, simplifies error handling, and enables direct access to the SQLite database and RAG service.
- **Lazy Playwright browser**: A single Playwright browser instance is created on first PDF generation and reused across all PDFs in a job, then closed. This avoids the overhead of launching a browser per file.
- **Sequential Gemini calls**: Slide PNGs are generated one at a time with a configurable delay to respect API rate limits (Gemini image generation takes 30-60s per slide).
- **Graceful degradation**: Both engines have fallback modes. The system remains fully functional without `GEMINI_API_KEY` — only PPTX visual quality degrades.
- **Port existing parser**: The Reveal.js parser and serializer are ported from `a360-deliverables` with the same interface and round-trip property, avoiding a cross-package dependency.

## Architecture

```mermaid
graph TB
    subgraph "a360-client-portal/server"
        SyncSvc["Sync Service<br/>(sync-service.ts)"]
        GenSvc["Generation Service<br/>(generation-service.ts)"]
        PDFEng["PDF Engine<br/>(pdf-engine.ts)"]
        PPTXEng["PPTX Engine<br/>(pptx-engine.ts)"]
        RevParser["Reveal Parser<br/>(reveal-parser.ts)"]
        RevSerializer["Reveal Serializer<br/>(reveal-serializer.ts)"]
        AnthClient["Anthropic Client<br/>(anthropic-client.ts)"]
        GemClient["Gemini Client<br/>(gemini-client.ts)"]
        Config["Config<br/>(config.ts)"]
        DB["SQLite DB<br/>(drizzle)"]
        FS["Local Filesystem<br/>(storage/entregaveis/)"]
    end

    subgraph "External APIs"
        Claude["Anthropic Claude API"]
        Gemini["Google Gemini API"]
    end

    SyncSvc -->|"auto-trigger on<br/>pipeline completion"| GenSvc
    GenSvc -->|"Markdown → PDF"| PDFEng
    GenSvc -->|"Reveal HTML → PPTX"| PPTXEng
    GenSvc -->|"Reveal HTML → PDF"| PDFEng
    PDFEng --> AnthClient
    PDFEng -->|"HTML → PDF"| Playwright["Playwright<br/>(headless browser)"]
    PPTXEng --> RevParser
    PPTXEng --> GemClient
    PPTXEng -->|"assemble PPTX"| PptxGenJs["pptxgenjs"]
    AnthClient --> Claude
    GemClient --> Gemini
    GenSvc --> DB
    GenSvc --> FS
    Config -->|"env vars"| GemClient
    Config -->|"env vars"| AnthClient
```

### Request Flow

**On-Demand Generation:**
1. Operator calls `POST /api/generate/:clientId` with `{ deliverableTypes: [...] }`
2. Generation Service creates a job (pending → running), resolves client data from SQLite
3. For each deliverable type, the appropriate converter is invoked (PDF Engine, PPTX Engine, or direct copy)
4. Each converter runs independently — failures are captured per-type, not propagated
5. Results are saved to filesystem and registered in the `deliverables` table
6. Job status transitions to completed (or failed if all types failed)

**Auto-Generation on Pipeline Completion:**
1. Sync Service detects all pipeline stages for a client are "completed"
2. Sync Service checks for existing "generated" deliverables to avoid duplicates
3. Sync Service determines applicable deliverable types from the pipeline's skill-to-deliverable mapping
4. Sync Service calls `generateStandard()` with the applicable types
5. Generation proceeds as above

## Components and Interfaces

### 1. PDF Engine (`server/services/pdf-engine.ts`)

Responsible for all PDF generation: Markdown-to-PDF (Claude-enhanced), Reveal.js-to-PDF (Playwright render), and consolidated Proposta Comercial.

```typescript
export interface PDFEngineOptions {
  brandConfig: BrandConfig;
  outputDir: string;
}

export interface PDFResult {
  ok: boolean;
  filePath?: string;
  fileSize?: number;
  error?: string;
  usedFallback?: boolean;
}

// Markdown content → branded PDF via Claude HTML generation + Playwright
export async function generateMarkdownPDF(
  markdown: string,
  fileName: string,
  options: PDFEngineOptions,
): Promise<PDFResult>;

// Reveal.js HTML → landscape PDF via Playwright direct render
export async function generateRevealPDF(
  revealHtml: string,
  fileName: string,
  options: PDFEngineOptions,
): Promise<PDFResult>;

// Consolidated Proposta Comercial (briefing + nicho + deck → single PDF)
export async function generatePropostaPDF(
  inputs: { briefing?: string; nicho?: string; deckHtml?: string; clientName: string },
  fileName: string,
  options: PDFEngineOptions,
): Promise<PDFResult>;

// Lifecycle: call once at start of job, close at end
export async function initBrowser(): Promise<void>;
export async function closeBrowser(): Promise<void>;
```

**Claude HTML Generation Strategy:**
- System prompt includes: Brand_Config colors, Inter typography, logo placement, section formatting rules, CTA_Padrao HTML
- User message contains the raw Markdown content
- Claude returns a complete HTML document with inline styles (no external CSS dependencies)
- The HTML is rendered to PDF via Playwright with A4 format, branded header/footer

**Fallback Strategy:**
- If Anthropic API fails, use `marked` to convert Markdown → HTML
- Apply the existing `pdf-styles.css` stylesheet inline
- Log a warning with the API error details
- Continue with Playwright rendering

### 2. PPTX Engine (`server/services/pptx-engine.ts`)

Responsible for generating PPTX files from Reveal.js HTML input.

```typescript
export interface PPTXEngineOptions {
  brandConfig: BrandConfig;
  outputDir: string;
  slideDelayMs?: number; // default 1000
}

export interface PPTXResult {
  ok: boolean;
  filePath?: string;
  fileSize?: number;
  error?: string;
  mode: 'gemini' | 'fallback';
  slidesGenerated?: number;
  slidesFailed?: number;
}

// Reveal.js HTML → PPTX (Gemini visual or text-based fallback)
export async function generatePPTX(
  revealHtml: string,
  fileName: string,
  options: PPTXEngineOptions,
): Promise<PPTXResult>;
```

**Gemini Visual Mode:**
1. Parse Reveal.js HTML → `Slide[]` via `reveal-parser.ts`
2. For each slide, construct a Gemini prompt with brand baseline + slide content
3. Call Gemini API sequentially (1 call at a time, configurable delay between calls)
4. Collect PNG buffers
5. Assemble PPTX with `pptxgenjs` — each slide is a single full-bleed image (10" × 5.625" at 16:9)

**Fallback Mode (text-based):**
- Used when `GEMINI_API_KEY` is not set, Gemini API is unreachable, or a slide fails after 2 retries
- Falls back to the existing `pptx-builder.ts` logic: text boxes with brand colors on a dark background
- If some slides succeed via Gemini and others fail, the entire deck falls back to text mode for visual consistency

### 3. Gemini Client (`server/lib/gemini-client.ts`)

```typescript
export interface GeminiImageResult {
  ok: boolean;
  image?: Buffer;
  mimeType?: string;
  error?: string;
}

// Generate a single image from a text prompt
export async function generateImage(prompt: string): Promise<GeminiImageResult>;

// Check if Gemini is available (API key set + API reachable)
export async function isAvailable(): Promise<boolean>;

// Health check (API key configured + connectivity test)
export async function ping(): Promise<boolean>;
```

**Implementation Details:**
- Uses `@google/generative-ai` SDK with model `gemini-2.0-flash-preview-image-generation`
- 120-second timeout per request
- 1 retry with 5-second delay on failure
- Returns `{ ok: false }` (no throw) when API key is missing — allows graceful fallback

### 4. Reveal Parser (`server/services/reveal-parser.ts`)

Ported from `a360-deliverables/src/parsers/reveal-parser.ts` with identical interface.

```typescript
export interface SlideContent {
  text: string[];
  lists: string[][];
  images: string[];
  tables: { headers: string[]; rows: string[][] }[];
  html: string;
}

export interface Slide {
  index: number;
  title: string | null;
  subtitle: string | null;
  content: SlideContent;
  notes: string | null;
  dataState: string | null;
}

export class RevealParseError extends Error {}

export function parseRevealHtml(html: string): Slide[];
```

### 5. Reveal Serializer (`server/services/reveal-serializer.ts`)

Ported from `a360-deliverables/src/parsers/reveal-serializer.ts`.

```typescript
export function serializeToRevealHtml(slides: Slide[], options?: SerializeOptions): string;
```

### 6. Generation Service (`server/services/generation-service.ts`) — Rewrite

The existing service spawns `a360-deliverables` CLI via `child_process`. The rewrite orchestrates in-process converters.

```typescript
export interface GenerateParams {
  clientRecordId: string;
  deliverableTypes: string[];  // or ['all']
  operatorId: string;
}

export interface GenerationJobResult {
  jobId: string;
  state: 'pending' | 'running' | 'completed' | 'failed';
  results: Array<{
    type: string;
    status: 'success' | 'failed' | 'skipped';
    filePath?: string;
    fileSize?: number;
    error?: string;
  }>;
}

// Standard generation (replaces CLI spawn)
export async function generateStandard(params: GenerateParams): Promise<{ jobId: string }>;

// Ad-hoc generation via Anthropic (unchanged interface)
export async function generateAdhoc(params: {
  clientRecordId: string;
  description: string;
  operatorId: string;
}): Promise<{ content: string; jobId: string }>;

// Job status query (unchanged interface)
export function getStatus(jobId: string): GenerationStatusDTO | null;
```

**Orchestration Flow:**
1. Create job, set state to `running`
2. Resolve client record, load brand config, create output directory
3. Gather input sources (deliverable content from RAG chunks or existing files)
4. Initialize Playwright browser (lazy, shared across all PDFs in this job)
5. For each requested deliverable type, invoke the appropriate converter:
   - `briefing-prospect` → PDF Engine (Markdown → PDF)
   - `mapeamento-nicho` → PDF Engine (Markdown → PDF)
   - `pitch-deck-pptx` → PPTX Engine (Reveal HTML → PPTX)
   - `pitch-deck-pdf` → PDF Engine (Reveal HTML → PDF)
   - `briefing-reuniao` → PDF Engine (Markdown → PDF)
   - `proposta-comercial` → PDF Engine (consolidated Proposta)
   - `email-followup` → Anthropic API (generate Markdown, save as .md)
   - `one-pager` → PDF Engine (Anthropic generates 1-page summary → PDF)
   - `playbook-vendas` → PDF Engine (Markdown → PDF)
   - `landing-page` → Direct copy (validate HTML, copy to `site/index.html`)
   - `gtm-strategy` → PDF Engine (Markdown → PDF)
6. Close Playwright browser
7. Register each successful deliverable in SQLite
8. Update client's `deliverableCount`
9. Set job state to `completed` (or `failed` if all types failed)

**Skill-to-Deliverable Mapping** (for auto-generation):
```typescript
const SKILL_DELIVERABLE_MAP: Record<string, string[]> = {
  'cliente-radar': ['briefing-prospect'],
  'mapear-nicho-lite': ['mapeamento-nicho', 'one-pager'],
  'pitch-deck-builder': ['pitch-deck-pptx', 'pitch-deck-pdf'],
  'meeting-prep': ['briefing-reuniao', 'email-followup'],
  'gtm-architect': ['gtm-strategy'],
  'lp-builder': ['landing-page'],
  'playbook-vendas': ['playbook-vendas'],
};
```

### 7. Sync Service Changes (`server/services/sync-service.ts`)

Minimal changes to the existing sync service:

- Replace the current auto-generation check (`deliverableCount === 0`) with a smarter check:
  - Query for existing deliverables with `source = 'generated'` for this client
  - If none exist and pipeline is completed, trigger auto-generation
  - Record the auto-generation trigger timestamp on the client record (new column `lastAutoGeneratedAt`)
- Use the `SKILL_DELIVERABLE_MAP` to determine which types to generate based on the pipeline's stages
- Log the auto-generation event with client name, pipeline slug, and deliverable types

### 8. Config Changes (`server/config.ts`)

Extend `PortalConfig` interface and `loadConfig()`:

```typescript
// New fields in PortalConfig
export interface PortalConfig {
  // ... existing fields ...
  
  // Gemini (optional)
  geminiApiKey: string | null;
  geminiModel: string;
  geminiSlideDelayMs: number;
  
  // Generation
  generationOutputDir: string;
}

// New defaults
const DEFAULTS = {
  // ... existing ...
  GEMINI_MODEL: 'gemini-2.0-flash-preview-image-generation',
  GEMINI_SLIDE_DELAY_MS: 1000,
  GENERATION_OUTPUT_DIR: 'storage/entregaveis',
};
```

`GEMINI_API_KEY` is **not** added to `REQUIRED_VARS` — it remains optional. When absent, `geminiApiKey` is `null` and the PPTX Engine uses fallback mode.

## Data Models

### Existing Tables (no schema changes needed)

The `deliverables` table already supports the engine's needs:
- `source` field distinguishes `'paperclip'` (synced) from `'generated'` (engine-produced)
- `storagePath` stores the local filesystem path
- `fileSize`, `mimeType`, `fileName` are all present

### New Column on `client_records`

```sql
ALTER TABLE client_records ADD COLUMN last_auto_generated_at INTEGER;
```

This timestamp prevents re-triggering auto-generation on subsequent sync cycles. The Sync Service checks: if `lastAutoGeneratedAt` is set and the pipeline hasn't changed since, skip auto-generation.

### File Storage Convention

```
storage/entregaveis/
  {client-slug}-{YYYY-MM-DD}/
    01-briefing-prospect.pdf
    02-mapeamento-nicho.pdf
    03-pitch-deck.pptx
    03-pitch-deck.pdf
    04-briefing-reuniao.pdf
    05-proposta-comercial.pdf
    06-email-followup.md
    07-one-pager.pdf
    08-playbook-vendas.pdf
    09-gtm-strategy.pdf
    site/
      index.html
```

If the directory already exists, an incremental suffix is added: `acme-corp-2026-01-15-2/`.

### Brand Config Loading

The engine loads `BrandConfig` from `a360-deliverables/brand.config.json` at generation time. If the file is not found, hardcoded Accelera 360 defaults are used (matching the values in the existing `brand.config.json`). The `BrandConfig` interface is defined locally in the portal (ported from `a360-deliverables/src/types.ts`).



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Reveal.js Parser Round-Trip

*For any* valid Reveal.js HTML document containing 1–20 slides with arbitrary combinations of titles, subtitles, paragraphs, lists, images, tables, presenter notes, data-state attributes, and fragment elements, parsing the HTML into a `Slide[]` array, serializing it back to Reveal.js HTML, and parsing again SHALL produce a structurally equivalent `Slide[]` array (same titles, subtitles, text content, list items, image URLs, table data, notes, and data-state values).

**Validates: Requirements 13.1, 13.2, 13.3, 13.4**

### Property 2: Output Path Generation

*For any* client name (non-empty string) and any valid date, the output path generation function SHALL produce a path matching the pattern `{baseDir}/{client-slug}-{YYYY-MM-DD}/` where `client-slug` is the client name lowercased with spaces replaced by hyphens and special characters removed, and the date portion is a valid ISO date string.

**Validates: Requirements 1.3, 11.1**

### Property 3: Gemini Slide Prompt Contains Brand Baseline and Slide Content

*For any* `Slide` object with a non-null title, the constructed Gemini image generation prompt SHALL contain all brand baseline elements (background color `#0A0A12`, accent color `#7C5CFC`, success color `#00E639`, Inter typography, 16:9 aspect ratio) AND the slide's title text.

**Validates: Requirements 3.2, 10.3**

### Property 4: Generation Summary Report Completeness

*For any* set of deliverable generation results (each being success or failure), the summary report SHALL contain exactly one entry per requested deliverable type, and each entry's status SHALL match the corresponding result (success entries have a file path and size, failure entries have an error message).

**Validates: Requirements 1.6**

### Property 5: Config Loading Always Returns Valid Defaults

*For any* combination of the optional environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_SLIDE_DELAY_MS`, `GENERATION_OUTPUT_DIR`) being set or unset, when the required variables (`PAPERCLIP_API_URL`, `ANTHROPIC_API_KEY`, `PORTAL_SECRET`) are present, `loadConfig()` SHALL return a valid `PortalConfig` object where `geminiModel` is a non-empty string, `geminiSlideDelayMs` is a positive integer, and `generationOutputDir` is a non-empty string.

**Validates: Requirements 9.2**

### Property 6: Directory Collision Avoidance

*For any* base directory path that already exists on the filesystem, the directory creation function SHALL produce a new directory path with an incremental numeric suffix (e.g., `-2`, `-3`) that does not collide with any existing directory.

**Validates: Requirements 11.4**

### Property 7: Standalone HTML Validation

*For any* HTML string, the validation function SHALL return `true` if and only if the string contains `<html`, `<head`, and `<body` tags (case-insensitive). Strings missing any of these three tags SHALL be classified as invalid (not standalone).

**Validates: Requirements 15.1**

### Property 8: Markdown Content Preservation in Fallback HTML

*For any* Markdown string containing headings, paragraphs, and list items, converting it to HTML via the `marked` fallback path SHALL produce HTML that contains all the plain-text content from the original Markdown (every heading text, paragraph text, and list item text appears in the output HTML).

**Validates: Requirements 2.4**

### Property 9: Skill-to-Deliverable Mapping

*For any* pipeline definition containing a subset of known skills, the mapping function SHALL return exactly the union of deliverable types associated with each skill present in the pipeline, with no duplicates and no deliverable types from skills not in the pipeline.

**Validates: Requirements 5.2**

## Error Handling

### Error Handling Strategy

The engine uses a **fail-per-type, continue-overall** strategy. Each deliverable converter runs independently inside a try/catch. Failures are captured per deliverable type and do not propagate to other types.

### Error Categories

| Category | Trigger | Behavior |
|---|---|---|
| **Anthropic API failure** | API timeout, rate limit, network error | PDF Engine falls back to `marked` + CSS. Warning logged. |
| **Gemini API failure** | API timeout, rate limit, missing key | PPTX Engine uses text-based fallback. Warning logged. |
| **Playwright failure** | Browser launch failure, render crash | All PDF-dependent types fail. Non-PDF types (email .md, landing page .html) continue. |
| **Missing input** | No Markdown/HTML content for a deliverable type | Type is skipped with "input not available" status. |
| **Filesystem error** | Disk full, permission denied | Type fails with filesystem error. Other types continue. |
| **All types failed** | Every converter in the job failed | Job status set to `failed` with consolidated error listing all failures. |

### Error Message Format

All error messages are in PT-BR with actionable language:

```
Erro ao gerar {tipo}: {motivo}. {ação sugerida}
```

Examples:
- `Erro ao gerar Pitch Deck PPTX: API Gemini indisponível. Usando modo texto como fallback.`
- `Erro ao gerar Briefing do Prospect: Conteúdo de entrada não encontrado. Verifique se o pipeline cliente-radar foi concluído.`
- `Erro ao gerar PDF: Playwright não conseguiu iniciar o navegador. Verifique a instalação do Chromium.`

### Structured Error Logging

All errors are logged via the existing `logger` with structured fields:

```typescript
logger.error('GENERATION_ERROR', message, {
  service: 'generation',
  deliverableType: string,
  clientRecordId: string,
  clientName: string,
  mode?: 'gemini' | 'fallback' | 'claude' | 'marked',
}, error);
```

### Retry Policy

| Component | Retries | Delay | Timeout |
|---|---|---|---|
| Anthropic API (PDF) | 0 (SDK handles retries) | — | SDK default |
| Gemini API (PPTX) | 1 | 5 seconds | 120 seconds |
| Playwright render | 0 | — | 30 seconds |

## Testing Strategy

### Dual Testing Approach

The testing strategy combines **property-based tests** for universal correctness guarantees with **example-based unit tests** for specific scenarios, edge cases, and integration points.

### Property-Based Tests

**Library:** `fast-check` (already in `devDependencies`)
**Configuration:** Minimum 100 iterations per property test
**Tag format:** `Feature: portal-deliverables-engine, Property {N}: {title}`

| Property | Test File | What It Validates |
|---|---|---|
| 1: Reveal.js Parser Round-Trip | `tests/reveal-roundtrip.property.test.ts` | Parser ↔ serializer structural equivalence |
| 2: Output Path Generation | `tests/generation-service.property.test.ts` | Path pattern correctness for any client name/date |
| 3: Gemini Prompt Construction | `tests/pptx-engine.property.test.ts` | Brand baseline + slide content in every prompt |
| 4: Summary Report Completeness | `tests/generation-service.property.test.ts` | 1:1 mapping between results and report entries |
| 5: Config Loading Defaults | `tests/config.property.test.ts` | Valid config for any env var combination |
| 6: Directory Collision Avoidance | `tests/generation-service.property.test.ts` | Unique directory names when collisions exist |
| 7: Standalone HTML Validation | `tests/generation-service.property.test.ts` | Correct classification of standalone vs. fragment HTML |
| 8: Markdown Content Preservation | `tests/pdf-engine.property.test.ts` | All text content preserved in fallback HTML |
| 9: Skill-to-Deliverable Mapping | `tests/generation-service.property.test.ts` | Correct deliverable types for any pipeline skill set |

Each property test must:
- Run a minimum of 100 iterations
- Reference its design document property in a comment tag
- Use `fast-check` generators to produce random valid inputs

### Example-Based Unit Tests

| Test File | Coverage |
|---|---|
| `tests/pdf-engine.test.ts` | Claude prompt structure, fallback to marked, browser lifecycle, Proposta consolidation |
| `tests/pptx-engine.test.ts` | Gemini mode vs. fallback mode, sequential processing, slide count logging |
| `tests/gemini-client.test.ts` | API key missing → unavailable, retry on failure, timeout configuration, health check |
| `tests/generation-service.test.ts` | Job status transitions, error isolation between types, deliverable registration, file naming convention |
| `tests/sync-service.test.ts` | Auto-generation trigger on pipeline completion, skip when already generated, timestamp recording |
| `tests/config.test.ts` | Backward compatibility, new env vars with defaults |

### Integration Tests

Integration tests verify the wiring between components with mocked external APIs (Anthropic, Gemini) but real filesystem and SQLite operations:

- Full generation flow: trigger generation → verify files on disk + rows in SQLite
- Auto-generation flow: complete pipeline stages → verify generation is triggered
- Fallback flows: disable APIs → verify fallback modes produce valid output

### Test Dependencies

- `vitest` — test runner (already configured)
- `fast-check` — property-based testing (already in devDependencies)
- `supertest` — HTTP endpoint testing (already in devDependencies)
- Mocks for `@anthropic-ai/sdk` and `@google/generative-ai` — vi.mock()
