# Implementation Plan: a360-deliverables-generator

## Overview

Implementação incremental do a360-deliverables-generator como projeto TypeScript standalone em `a360-deliverables/`. Cada tarefa constrói sobre as anteriores, começando pela estrutura do projeto e tipos core, passando pelos parsers e converters individuais, e terminando com a integração do pipeline e CLI. Testes de propriedade validam invariantes do parser Reveal.js e do slugify. Testes de integração validam a geração real de PDF e PPTX.

## Tasks

- [x] 1. Set up project scaffolding and configuration
  - [x] 1.1 Initialize project structure with package.json, tsconfig.json, and vitest.config.ts
    - Create `a360-deliverables/` directory at workspace root
    - Create `package.json` with name `a360-deliverables-generator`, Node.js >= 20 engine, TypeScript, and dependencies: `commander`, `marked`, `cheerio`, `pptxgenjs`, `playwright`
    - Add devDependencies: `vitest`, `fast-check`, `@types/node`, `typescript`
    - Create `tsconfig.json` targeting ES2022, NodeNext module resolution, strict mode
    - Create `vitest.config.ts` with node environment, `tests/**/*.test.ts` include pattern, 10s timeout
    - Create `src/` and `tests/` directories
    - _Requirements: 1.1_

  - [x] 1.2 Create brand.config.json and static assets
    - Create `brand.config.json` with full Accelera 360 branding: logo path, color palette (#0A0A12, #7C5CFC, #00E639, etc.), Inter typography, CTA padrão in markdown/html/compact versions, company info
    - Create `assets/` directory with placeholder `logo-a360.png`
    - Create `assets/pdf-styles.css` with Inter font import, Accelera 360 color palette, A4 page layout, header/footer styles, table/list/code formatting
    - Create `assets/one-pager-template.html` with single-page A4 layout template
    - Create `assets/proposta-capa.html` with cover page template for proposta comercial
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [x] 2. Implement core types and utility modules
  - [x] 2.1 Create TypeScript types and interfaces in src/types.ts
    - Define `BrandConfig` interface (logo, colors, typography, cta, company)
    - Define `CLIOptions` interface (client, date, inputDir, outputDir, types, fromIssue, deploy, config)
    - Define `InputManifest` interface (briefing?, nicho?, deckHtml?, meetingPrep?, landingPage?, playbook?, gtm?)
    - Define `DeliverableType` union type: `'pdf' | 'pptx' | 'site' | 'proposta' | 'email' | 'one-pager' | 'playbook'`
    - Define `ConversionResult` interface (type, ok, outputPath?, fileSize?, error?)
    - Define `PipelineReport` interface (outputDir, results, succeeded, failed, skipped)
    - Define `Slide`, `SlideContent` interfaces for Reveal.js parser
    - Define `PDFOptions` interface (format, landscape, margin, headerTemplate, footerTemplate, displayHeaderFooter)
    - Define Paperclip API types: `Issue`, `Comment`, `PaperclipClient` interface
    - _Requirements: 1.2, 3.1, 14.1_

  - [x] 2.2 Implement slug normalizer in src/slug.ts
    - Implement `slugify(name: string): string` function
    - Normalize to NFD and strip combining marks (remove accents)
    - Convert to lowercase, replace spaces and special characters with hyphens
    - Remove consecutive hyphens, trim leading/trailing hyphens
    - Remove non-alphanumeric characters except hyphens
    - _Requirements: 10.1_

  - [ ]* 2.3 Write property test for slugify (Property 2)
    - **Property 2: Slugify Produces Valid Directory-Safe Strings**
    - **Validates: Requirements 10.1**
    - Use fast-check to generate random strings with accents, unicode, spaces, special characters, mixed case
    - Filter to non-empty strings containing at least one alphanumeric character
    - Assert output is: entirely lowercase, only `[a-z0-9-]`, no leading/trailing hyphens, no consecutive hyphens, non-empty
    - Minimum 100 iterations

  - [ ]* 2.4 Write unit tests for slug normalizer
    - Test `"Acme Corp Ltda."` → `"acme-corp-ltda"`
    - Test accented characters: `"São Paulo Café"` → `"sao-paulo-cafe"`
    - Test special characters: `"Company @#$ Name!"` → `"company-name"`
    - Test multiple spaces: `"  Acme   Corp  "` → `"acme-corp"`
    - Test unicode: CJK, Cyrillic characters
    - _Requirements: 10.1_

  - [x] 2.5 Implement brand config loader in src/brand.ts
    - Implement `loadBrandConfig(configPath?: string): BrandConfig` function
    - Load and parse `brand.config.json` from provided path or default location
    - Define hardcoded default values matching Accelera 360 identity as fallback
    - Emit warning to stderr when config file not found and using defaults
    - Validate loaded config structure
    - _Requirements: 9.1, 9.5_

  - [ ]* 2.6 Write unit tests for brand config loader
    - Test loading valid `brand.config.json`
    - Test fallback to defaults when file not found
    - Test stderr warning emission when using defaults
    - Test default values match Accelera 360 identity (colors, font, CTA)
    - _Requirements: 9.1, 9.5_

- [x] 3. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement Reveal.js parser and serializer
  - [x] 4.1 Implement Reveal.js parser in src/parsers/reveal-parser.ts
    - Implement `parseRevealHtml(html: string): Slide[]` using cheerio
    - Locate `.reveal .slides` container; throw `RevealParseError` if not found
    - Iterate over direct `<section>` children (each = 1 slide)
    - Extract `data-state` attribute, title from first `h1`/`h2`/`h3`, subtitle from `.label-uppercase` or second heading
    - Extract `<aside class="notes">` as presenter notes
    - Consolidate `class="fragment"` elements into parent slide content
    - Extract lists (`<ul>`, `<ol>`), images (`<img>`), tables (`<table>`), text (`<p>`)
    - Store raw HTML content as fallback in `SlideContent.html`
    - _Requirements: 14.1, 14.4, 14.5_

  - [x] 4.2 Implement Reveal.js serializer in src/parsers/reveal-serializer.ts
    - Implement `serializeToRevealHtml(slides: Slide[], options?): string`
    - Generate complete HTML document with Reveal.js CDN, Tailwind CDN, Inter font in `<head>`
    - For each `Slide`, generate `<section>` with `data-state`, heading for title, `.label-uppercase` for subtitle
    - Reconstruct content from `SlideContent` (text, lists, images, tables)
    - Use `content.html` raw as fallback when semantic reconstruction is insufficient
    - Add `<aside class="notes">` for presenter notes
    - Include Reveal.js initialization script
    - _Requirements: 14.2_

  - [ ]* 4.3 Write property test for Reveal.js round-trip (Property 1)
    - **Property 1: Reveal.js Parser Round-Trip**
    - **Validates: Requirements 14.1, 14.2, 14.3**
    - Use fast-check to generate random valid Reveal.js HTML with 1-30 `<section>` elements
    - Each section with random combinations of: h1/h2/h3 titles, .label-uppercase subtitles, `<p>` text, `<ul>`/`<ol>` lists, `<img>` elements, `<table>` elements, `<aside class="notes">`
    - Optional `data-state` attributes and `class="fragment"` elements
    - Assert `parse(html) |> serialize |> parse` produces equivalent `Slide[]` to `parse(html)`
    - Equivalence: same slide count, same title, subtitle, content text (trimmed), list items, image URLs, notes per slide
    - Minimum 100 iterations

  - [ ]* 4.4 Write unit tests for Reveal.js parser
    - Test parsing actual Accelera 360 template structure (20 slides)
    - Test title extraction from `h1`, `h2`, `h3`
    - Test subtitle extraction from `.label-uppercase`
    - Test presenter notes extraction from `<aside class="notes">`
    - Test fragment consolidation into parent slide
    - Test `RevealParseError` for non-Reveal.js HTML
    - Test `RevealParseError` for HTML without `.reveal .slides`
    - _Requirements: 14.1, 14.4, 14.5_

- [x] 5. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement PDF renderer
  - [x] 6.1 Implement PDF renderer in src/converters/pdf-renderer.ts
    - Implement `renderMarkdownToPdf(markdownPath, outputPath, brand, options?)` using `marked` for Markdown→HTML and Playwright for HTML→PDF
    - Inject CSS from `assets/pdf-styles.css` with brand colors, Inter font, header/footer with logo
    - Apply A4 format, standard margins, header with Accelera 360 logo, footer with "Accelera 360 — Business Accelerator"
    - Append CTA_Padrao as last section of each PDF
    - Preserve tables, lists, code blocks, and referenced images in rendered output
    - Implement `renderRevealToPdf(htmlPath, outputPath, options?)` for Reveal.js deck → landscape PDF (16:9, 1 slide per page)
    - Implement `renderHtmlToPdf(html, outputPath, options?)` for arbitrary HTML → PDF
    - Manage single Playwright browser instance, lazily initialized, reused across conversions, closed in `finally` block
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 4.1, 4.2, 4.3, 9.2, 9.3_

  - [ ]* 6.2 Write unit and integration tests for PDF renderer
    - Test Markdown to PDF renders file that exists and has size > 0
    - Test PDF HTML contains Inter font reference
    - Test PDF HTML contains CTA padrão text
    - Test Reveal.js deck renders to landscape PDF
    - Test browser management (lazy init, reuse, cleanup)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 7. Implement PPTX builder
  - [x] 7.1 Implement PPTX builder in src/converters/pptx-builder.ts
    - Implement `buildFromSlides(slides, outputPath, brand)` using pptxgenjs
    - Create Presentation with slide master applying Brand_Config: logo, palette, Inter font
    - Map each `Slide` to PPTX slide: title → text box (Inter 800), subtitle → text box (Inter 600), content.text → text box (Inter 400), content.lists → bulleted text, content.images → image objects
    - Apply logo in bottom-right corner of each slide
    - Set background color `#0A0A12` with subtle purple gradient
    - Generate exactly the same number of slides as input `Slide[]`
    - Save as `03-pitch-deck.pptx`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [ ]* 7.2 Write unit and integration tests for PPTX builder
    - Test generates .pptx file that exists and is valid ZIP
    - Test PPTX has correct number of slides matching input
    - Test slide master applies brand colors
    - Test error handling for unparseable slides (partial generation)
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6_

- [x] 8. Implement remaining converters
  - [x] 8.1 Implement email generator in src/converters/email-generator.ts
    - Implement `generate(meetingPrepPath, brand, outputPath)` function
    - Parse meeting-prep Markdown to extract: prospect name, discussion points, next steps
    - Generate Markdown email template with: subject line, personalized greeting, recap of discussion points, concrete next step with suggested date, signature with Accelera 360 data and compact CTA
    - Use `{{campo}}` placeholders when data is insufficient for personalization
    - Write output as `06-email-followup.md` in PT-BR with professional tone
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ]* 8.2 Write unit tests for email generator
    - Test generates email with all sections from complete meeting-prep
    - Test uses `{{campo}}` placeholders when meeting-prep lacks prospect name
    - Test includes compact CTA in signature
    - Test output is valid Markdown
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 8.3 Implement one-pager generator in src/converters/one-pager.ts
    - Implement generator that takes mapear-nicho-lite Markdown output and brand config
    - Extract: niche title, top 3 pain points, proprietary mechanism, estimated ROI
    - Render using `assets/one-pager-template.html` with compact visual layout
    - Apply Brand_Config: logo at top, sections with bullets, CTA in footer
    - Use Playwright to render to single A4 page PDF without overflow
    - Save as `07-one-pager.pdf`
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

  - [x] 8.4 Implement proposta comercial generator in src/converters/proposta-comercial.ts
    - Implement `generate(inputs, brand, client, date, outputPath)` function
    - Generate cover page HTML from `assets/proposta-capa.html` template with logo, client name, date, "Proposta Comercial" title
    - Convert briefing and nicho Markdown inputs to branded HTML
    - Parse deck HTML slides and render each as landscape page
    - Concatenate: cover → table of contents → briefing → nicho → deck slides → CTA_Padrao
    - Generate table of contents via JavaScript heading collection in HTML
    - Apply page numbering in footer (except cover), header with logo on all pages
    - Use Playwright to render consolidated HTML to single PDF
    - Handle missing inputs gracefully: generate with available inputs, include note for missing sections
    - Save as `05-proposta-comercial.pdf`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 8.5 Implement playbook PDF generator in src/converters/playbook-pdf.ts
    - Implement converter that takes playbook-vendas Markdown and renders to branded PDF
    - Preserve playbook structure: approach scripts, objection handling, qualification framework
    - Apply visual formatting for quick reference during calls (highlighted sections, clear hierarchy)
    - Use PDF Renderer's `renderMarkdownToPdf` with appropriate branding
    - Save as `08-playbook-vendas.pdf`
    - _Requirements: 12.1, 12.2, 12.3_

  - [x] 8.6 Implement site deployer in src/converters/site-deployer.ts
    - Implement `prepare(htmlPath, outputDir)`: copy LP HTML to `site/index.html` in output directory
    - Implement `validateHtml(html)`: check for `<html>`, `<head>`, `<body>` tags
    - Implement `deploy(siteDir)`: deploy to static hosting (GitHub Pages or equivalent), return public URL
    - Skip deployment if `--deploy` flag not passed; only prepare files
    - Report descriptive error and skip site step (without aborting other deliverables) if HTML is invalid
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 9. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Implement input resolver and Paperclip API client
  - [x] 10.1 Implement Paperclip API client in src/api/paperclip-client.ts
    - Implement `PaperclipClient` class with constructor taking `baseUrl` and optional `apiKey`
    - Implement `getIssue(issueId)`, `getIssueComments(issueId)`, `getSubIssues(issueId)` methods
    - Use native `fetch` (Node.js 20+)
    - Read `PAPERCLIP_API_URL` and `PAPERCLIP_API_KEY` from environment variables
    - Apply 30s timeout per request, retry with backoff for 5xx errors (max 3 attempts)
    - Return descriptive errors with URL attempted and HTTP status on failure
    - _Requirements: 11.1, 11.5_

  - [x] 10.2 Implement input resolver in src/input-resolver.ts
    - Implement `resolveFromDirectory(dir)`: scan directory for inputs by filename pattern (`briefing-*.md`, `nicho-*.md`, `deck.html`, `meeting-prep*.md`, `lp.html`, `playbook*.md`) and by content analysis (`class="reveal"` for deck, `<html>` + `<body>` without Reveal.js for LP)
    - Implement `resolveFromIssue(issueId, apiClient)`: fetch issue comments/artifacts via Paperclip API, identify output types by content/metadata, extract client name from parent issue, save outputs as temporary files
    - Return `InputManifest` with paths to identified inputs
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6_

  - [ ]* 10.3 Write unit tests for input resolver
    - Test identifies briefing by filename pattern `briefing-*.md`
    - Test identifies deck by `class="reveal"` in HTML content
    - Test identifies LP by `<html>` + `<body>` without Reveal.js
    - Test returns empty manifest for empty directory
    - Test handles mixed input types correctly
    - _Requirements: 11.1, 11.2_

- [x] 11. Implement output manager and pipeline orchestrator
  - [x] 11.1 Implement output manager in src/output-manager.ts
    - Implement `createOutputDir(baseDir, clientSlug, date)`: create directory at `{baseDir}/{clientSlug}-{date}/`, add incremental suffix (`-2`, `-3`, etc.) if directory already exists, emit warning to stderr on collision
    - Implement `printSummary(report)`: print to stdout a summary listing all generated files with relative paths and sizes, plus counts of succeeded/failed/skipped deliverables
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

  - [ ]* 11.2 Write unit tests for output manager
    - Test creates directory in correct pattern `{client-slug}-{date}/`
    - Test adds `-2` suffix when directory exists
    - Test adds `-3` suffix when `-2` also exists
    - Test prints summary with file paths and sizes
    - _Requirements: 10.1, 10.3, 10.4_

  - [x] 11.3 Implement pipeline orchestrator in src/pipeline.ts
    - Implement `runPipeline(manifest, brand, options)` function
    - Execute converters in correct order: individual PDFs (parallel) → deck PDF + PPTX (parallel) → proposta comercial (sequential, depends on prior PDFs) → email + one-pager + site (parallel with proposta)
    - Apply fail-soft strategy: catch errors per converter, log to stderr, continue with remaining
    - Collect `ConversionResult` for each deliverable type
    - Filter by `options.types` — only run requested deliverable types
    - Skip converters when corresponding input is missing (log warning, no error)
    - Return `PipelineReport` with outputDir, results array, succeeded/failed/skipped counts
    - Manage Playwright browser lifecycle: lazy init, reuse, close in `finally`
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 15.2, 15.4_

  - [ ]* 11.4 Write unit tests for pipeline orchestrator
    - Test runs all converters when all inputs available
    - Test skips converters when inputs missing (no error)
    - Test continues after individual converter failure
    - Test reports correct success/failure/skipped counts
    - Test returns exit code 0 when at least one succeeds
    - Test returns exit code 1 when all fail
    - _Requirements: 13.1, 13.2, 13.3_

- [x] 12. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Implement CLI and wire everything together
  - [x] 13.1 Implement CLI with commander.js in src/cli.ts and src/index.ts
    - Set up `commander.js` program with `a360-deliver` command name
    - Implement `generate` command with options: `--client <name>`, `--date <YYYY-MM-DD>`, `--input-dir <path>`, `--output-dir <path>` (default `entregaveis/`), `--types <list>` (default `all`), `--from-issue <issue-id>`, `--deploy`, `--config <path>`
    - Validate required parameters: `--client` is required unless `--from-issue` is provided
    - Validate `--date` format (YYYY-MM-DD), default to today
    - Validate `--types` values against allowed list: `pdf`, `pptx`, `site`, `proposta`, `email`, `one-pager`, `playbook`, `all`
    - Display PT-BR error messages for missing/invalid parameters with usage instructions
    - Create `src/index.ts` as entry point with shebang for CLI execution
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 15.1, 15.2, 15.3_

  - [x] 13.2 Wire CLI to pipeline: input resolution → brand loading → pipeline execution → output summary
    - In the `generate` command action: load config file (if `--config` provided or default path), load brand config, resolve inputs (from directory or from issue via API), create output directory via output manager, run pipeline with resolved manifest and options, print summary report, set exit code based on pipeline results
    - Handle `--from-issue` flow: instantiate PaperclipClient, resolve inputs from issue, extract client name from issue
    - Handle error cases: no inputs found (exit 1), Paperclip API unreachable (exit 1 with URL and status), browser unavailable (exit 1 with install instructions)
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 11.1, 13.3, 13.4_

  - [ ]* 13.3 Write unit tests for CLI argument parsing
    - Test valid `generate` command with all options
    - Test missing `--client` without `--from-issue` shows PT-BR error
    - Test default `--date` is today's date
    - Test default `--output-dir` is `entregaveis/`
    - Test default `--types` is `all`
    - Test `--types pdf,pptx` filters correctly
    - Test invalid `--types` value shows error
    - _Requirements: 1.2, 1.5, 1.6_

- [x] 14. Integration tests with real file generation
  - [ ]* 14.1 Write end-to-end integration tests
    - Test full pipeline with sample Markdown inputs → verify PDF files generated with correct names
    - Test full pipeline with sample Reveal.js HTML → verify PPTX and PDF generated
    - Test pipeline with partial inputs → verify only available deliverables generated, no errors for missing
    - Test output directory naming with slug and date
    - Test output directory collision handling (incremental suffix)
    - Test email generation from sample meeting-prep Markdown
    - _Requirements: 1.3, 2.6, 3.5, 10.1, 10.2, 10.4, 10.5, 13.1, 13.2_

- [x] 15. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation after each major component
- Property tests validate universal correctness properties (Reveal.js round-trip, slugify invariants)
- Unit tests validate specific examples and edge cases
- Integration tests require Playwright browser and may need longer timeouts
- The project is standalone in `a360-deliverables/` — not a workspace package of the Paperclip monorepo
- All user-facing text (CLI messages, error messages, labels) must be in PT-BR per Requirement 9.4
