/**
 * PDF Engine — Geração de PDFs via Playwright + Anthropic (Claude).
 *
 * Responsável por toda geração de PDF:
 * - Markdown → PDF (com HTML gerado pelo Claude ou fallback via `marked`)
 * - Reveal.js HTML → PDF (renderização direta via Playwright, landscape)
 * - Proposta Comercial consolidada (briefing + nicho + deck → PDF único)
 *
 * Usa uma instância lazy de Playwright (browser único, reutilizado).
 */

import { chromium, type Browser } from 'playwright';
import { marked } from 'marked';
import fs from 'fs';
import path from 'path';
import { chat as anthropicChat } from '../lib/anthropic-client.js';
import { loadBrandConfig, type BrandConfig } from '../lib/brand-config.js';
import { logger } from '../lib/logger.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Browser Lifecycle (lazy singleton)
// ---------------------------------------------------------------------------

let _browser: Browser | null = null;

/**
 * Inicializa o browser Playwright (instância única, reutilizada).
 * Chamada é idempotente — se já inicializado, retorna imediatamente.
 */
export async function initBrowser(): Promise<void> {
  if (_browser) return;
  _browser = await chromium.launch({ headless: true });
}

/**
 * Fecha o browser Playwright e libera recursos.
 */
export async function closeBrowser(): Promise<void> {
  if (_browser) {
    await _browser.close();
    _browser = null;
  }
}

// ---------------------------------------------------------------------------
// Internal Helpers
// ---------------------------------------------------------------------------

function ensureBrowser(): Browser {
  if (!_browser) {
    throw new Error('Browser Playwright não inicializado. Chame initBrowser() primeiro.');
  }
  return _browser;
}

/**
 * Renderiza HTML para PDF via Playwright.
 */
async function renderHtmlToPdf(
  html: string,
  outputPath: string,
  opts: {
    landscape?: boolean;
    format?: 'A4' | 'Letter';
    headerTemplate?: string;
    footerTemplate?: string;
    margin?: { top: string; right: string; bottom: string; left: string };
  } = {},
): Promise<{ fileSize: number }> {
  const browser = ensureBrowser();
  const page = await browser.newPage();

  try {
    await page.setContent(html, { waitUntil: 'networkidle', timeout: 30_000 });

    const pdfBuffer = await page.pdf({
      format: opts.format ?? 'A4',
      landscape: opts.landscape ?? false,
      printBackground: true,
      displayHeaderFooter: !!(opts.headerTemplate || opts.footerTemplate),
      headerTemplate: opts.headerTemplate ?? '',
      footerTemplate: opts.footerTemplate ?? '',
      margin: opts.margin ?? { top: '24mm', right: '24mm', bottom: '24mm', left: '24mm' },
    });

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, pdfBuffer);

    return { fileSize: pdfBuffer.length };
  } finally {
    await page.close();
  }
}

/**
 * Gera HTML a partir de Markdown usando o Claude (Anthropic API).
 * Retorna null se a API falhar.
 */
async function markdownToHtmlViaClaude(
  markdown: string,
  brand: BrandConfig,
): Promise<string | null> {
  try {
    const systemPrompt = `You are a professional document designer. Convert the following Markdown into a beautiful, branded HTML document. Use inline CSS only (no external stylesheets). Apply these brand guidelines: background white, text color #1a1a2e, accent color ${brand.colors.accent}, success color ${brand.colors.success}, font family ${brand.typography.fontFamily} (Google Fonts link in head). Include proper heading hierarchy, styled tables, formatted lists. Append this CTA HTML at the end: ${brand.cta.html}. Return ONLY the complete HTML document starting with <!DOCTYPE html>.`;

    const html = await anthropicChat({
      system: systemPrompt,
      messages: [{ role: 'user', content: markdown }],
      maxTokens: 8192,
    });

    // Validar que o Claude retornou HTML válido
    if (html && html.includes('<!DOCTYPE html>')) {
      return html;
    }

    // Tentar extrair HTML se veio com texto extra
    const match = html.match(/(<!DOCTYPE html>[\s\S]*<\/html>)/i);
    if (match) return match[1];

    logger.warn('PDF_CLAUDE_INVALID', 'Claude retornou HTML inválido, usando fallback', {
      service: 'pdf-engine',
    });
    return null;
  } catch (error) {
    logger.warn('PDF_CLAUDE_FAILED', `Erro na API Anthropic: ${(error as Error).message}. Usando fallback via marked.`, {
      service: 'pdf-engine',
    });
    return null;
  }
}

/**
 * Fallback: converte Markdown → HTML usando `marked` com template básico.
 */
export function markdownToHtmlFallback(markdown: string, brand: BrandConfig): string {
  const htmlBody = marked.parse(markdown, { async: false }) as string;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="${brand.typography.fontUrl}" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: '${brand.typography.fontFamily}', sans-serif;
    color: #1a1a2e;
    background: #ffffff;
    line-height: 1.7;
    padding: 48px 32px;
    max-width: 900px;
    margin: 0 auto;
  }
  h1 { font-size: 2rem; font-weight: 800; color: ${brand.colors.accent}; margin: 1.5em 0 0.5em; }
  h2 { font-size: 1.5rem; font-weight: 700; color: #1a1a2e; margin: 1.3em 0 0.4em; border-bottom: 2px solid ${brand.colors.accent}; padding-bottom: 0.3em; }
  h3 { font-size: 1.2rem; font-weight: 600; color: #1a1a2e; margin: 1em 0 0.3em; }
  p { margin: 0.8em 0; }
  ul, ol { margin: 0.8em 0; padding-left: 2em; }
  li { margin: 0.3em 0; }
  table { width: 100%; border-collapse: collapse; margin: 1em 0; }
  th { background: ${brand.colors.accent}; color: #fff; padding: 10px 12px; text-align: left; font-weight: 600; }
  td { padding: 8px 12px; border-bottom: 1px solid #e0e0e0; }
  tr:nth-child(even) td { background: #f8f8fc; }
  blockquote { border-left: 4px solid ${brand.colors.accent}; padding: 12px 16px; margin: 1em 0; background: #f8f8fc; font-style: italic; }
  code { background: #f4f4f4; padding: 2px 6px; border-radius: 3px; font-size: 0.9em; }
  pre { background: #f4f4f4; padding: 16px; border-radius: 6px; overflow-x: auto; margin: 1em 0; }
  hr { border: none; border-top: 2px solid #e0e0e0; margin: 2em 0; }
  a { color: ${brand.colors.accent}; text-decoration: underline; }
  strong { font-weight: 700; }
</style>
</head>
<body>
${htmlBody}
${brand.cta.html}
</body>
</html>`;
}

function buildHeaderTemplate(brand: BrandConfig): string {
  return `<div style="font-family: '${brand.typography.fontFamily}', sans-serif; font-size: 9px; color: ${brand.colors.textMuted}; width: 100%; padding: 0 24mm; display: flex; justify-content: space-between; align-items: center;">
  <span style="font-weight: 700; color: ${brand.colors.accent};">${brand.company.name}</span>
  <span></span>
</div>`;
}

function buildFooterTemplate(brand: BrandConfig): string {
  return `<div style="font-family: '${brand.typography.fontFamily}', sans-serif; font-size: 8px; color: ${brand.colors.textMuted}; width: 100%; padding: 0 24mm; display: flex; justify-content: space-between; align-items: center;">
  <span>${brand.company.name}</span>
  <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
</div>`;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Gera PDF a partir de conteúdo Markdown.
 *
 * 1. Envia Markdown ao Claude para gerar HTML branded
 * 2. Se Claude falhar, usa `marked` como fallback
 * 3. Renderiza HTML → PDF via Playwright (A4, margens 24mm)
 */
export async function generateMarkdownPDF(
  markdown: string,
  fileName: string,
  options: PDFEngineOptions,
): Promise<PDFResult> {
  const outputPath = path.join(options.outputDir, fileName);

  try {
    // Tentar gerar HTML via Claude
    let html = await markdownToHtmlViaClaude(markdown, options.brandConfig);
    let usedFallback = false;

    if (!html) {
      html = markdownToHtmlFallback(markdown, options.brandConfig);
      usedFallback = true;
    }

    const { fileSize } = await renderHtmlToPdf(html, outputPath, {
      format: 'A4',
      headerTemplate: buildHeaderTemplate(options.brandConfig),
      footerTemplate: buildFooterTemplate(options.brandConfig),
      margin: { top: '24mm', right: '24mm', bottom: '24mm', left: '24mm' },
    });

    return { ok: true, filePath: outputPath, fileSize, usedFallback };
  } catch (error) {
    const msg = `Erro ao gerar PDF de Markdown: ${(error as Error).message}`;
    logger.error('PDF_MARKDOWN_ERROR', msg, { service: 'pdf-engine' }, error as Error);
    return { ok: false, error: msg };
  }
}

/**
 * Gera PDF a partir de HTML Reveal.js (landscape, 16:9).
 */
export async function generateRevealPDF(
  revealHtml: string,
  fileName: string,
  options: PDFEngineOptions,
): Promise<PDFResult> {
  const outputPath = path.join(options.outputDir, fileName);

  try {
    const { fileSize } = await renderHtmlToPdf(revealHtml, outputPath, {
      landscape: true,
      format: 'A4',
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    });

    return { ok: true, filePath: outputPath, fileSize };
  } catch (error) {
    const msg = `Erro ao gerar PDF de Reveal.js: ${(error as Error).message}`;
    logger.error('PDF_REVEAL_ERROR', msg, { service: 'pdf-engine' }, error as Error);
    return { ok: false, error: msg };
  }
}

/**
 * Gera PDF consolidado da Proposta Comercial.
 *
 * Ordem: capa → sumário → briefing → nicho → deck slides → CTA
 * Seções ausentes são indicadas com nota.
 */
export async function generatePropostaPDF(
  inputs: { briefing?: string; nicho?: string; deckHtml?: string; clientName: string },
  fileName: string,
  options: PDFEngineOptions,
): Promise<PDFResult> {
  const outputPath = path.join(options.outputDir, fileName);
  const brand = options.brandConfig;
  const today = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

  try {
    // ── Capa ──
    const coverHtml = `
<div style="display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100vh; background: ${brand.colors.primary}; color: ${brand.colors.text}; font-family: '${brand.typography.fontFamily}', sans-serif; text-align: center;">
  <div style="font-size: 14px; color: ${brand.colors.accent}; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 24px;">${brand.company.name}</div>
  <h1 style="font-size: 48px; font-weight: 800; margin: 0 0 16px; color: ${brand.colors.text};">Proposta Comercial</h1>
  <p style="font-size: 24px; color: ${brand.colors.textMuted}; margin: 0 0 48px;">${inputs.clientName}</p>
  <p style="font-size: 14px; color: ${brand.colors.textDim};">${today}</p>
</div>`;

    // ── Sumário ──
    const tocItems: string[] = [];
    if (inputs.briefing) tocItems.push('Briefing do Prospect');
    if (inputs.nicho) tocItems.push('Mapeamento de Nicho');
    if (inputs.deckHtml) tocItems.push('Pitch Deck');
    tocItems.push('Próximos Passos');

    const tocHtml = `
<div style="page-break-before: always; padding: 48px 32px; font-family: '${brand.typography.fontFamily}', sans-serif;">
  <h2 style="font-size: 28px; font-weight: 700; color: ${brand.colors.accent}; margin-bottom: 32px;">Sumário</h2>
  <ol style="font-size: 18px; line-height: 2.2; color: #1a1a2e; padding-left: 24px;">
    ${tocItems.map((item) => `<li>${item}</li>`).join('\n    ')}
  </ol>
</div>`;

    // ── Seções de conteúdo ──
    const sections: string[] = [];

    // Briefing
    if (inputs.briefing) {
      const briefingHtml = await generateSectionHtml(inputs.briefing, 'Briefing do Prospect', brand);
      sections.push(briefingHtml);
    } else {
      sections.push(buildMissingSectionNote('Briefing do Prospect', brand));
    }

    // Nicho
    if (inputs.nicho) {
      const nichoHtml = await generateSectionHtml(inputs.nicho, 'Mapeamento de Nicho', brand);
      sections.push(nichoHtml);
    } else {
      sections.push(buildMissingSectionNote('Mapeamento de Nicho', brand));
    }

    // Deck (se disponível, incluir como seção com nota)
    if (inputs.deckHtml) {
      sections.push(`
<div style="page-break-before: always; padding: 48px 32px; font-family: '${brand.typography.fontFamily}', sans-serif;">
  <h2 style="font-size: 28px; font-weight: 700; color: ${brand.colors.accent}; margin-bottom: 16px;">Pitch Deck</h2>
  <p style="color: ${brand.colors.textDim}; font-style: italic;">O Pitch Deck completo está disponível como arquivo separado (PPTX/PDF).</p>
</div>`);
    }

    // CTA
    sections.push(`
<div style="page-break-before: always;">
  ${brand.cta.html}
</div>`);

    // ── Montar documento completo ──
    const fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="${brand.typography.fontUrl}" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: '${brand.typography.fontFamily}', sans-serif; color: #1a1a2e; background: #ffffff; }
</style>
</head>
<body>
${coverHtml}
${tocHtml}
${sections.join('\n')}
</body>
</html>`;

    const { fileSize } = await renderHtmlToPdf(fullHtml, outputPath, {
      format: 'A4',
      headerTemplate: buildHeaderTemplate(brand),
      footerTemplate: buildFooterTemplate(brand),
      margin: { top: '24mm', right: '24mm', bottom: '24mm', left: '24mm' },
    });

    return { ok: true, filePath: outputPath, fileSize };
  } catch (error) {
    const msg = `Erro ao gerar Proposta Comercial: ${(error as Error).message}`;
    logger.error('PDF_PROPOSTA_ERROR', msg, { service: 'pdf-engine' }, error as Error);
    return { ok: false, error: msg };
  }
}

// ---------------------------------------------------------------------------
// Proposta Helpers
// ---------------------------------------------------------------------------

async function generateSectionHtml(
  markdown: string,
  sectionTitle: string,
  brand: BrandConfig,
): Promise<string> {
  try {
    const html = await anthropicChat({
      system: `You are a professional document designer. Convert the following Markdown section into clean, styled HTML using inline CSS. Brand: accent color ${brand.colors.accent}, font family ${brand.typography.fontFamily}. Return ONLY the HTML content (no doctype, no html/head/body tags). Start with the content directly.`,
      messages: [{ role: 'user', content: `## ${sectionTitle}\n\n${markdown}` }],
      maxTokens: 4096,
    });

    return `<div style="page-break-before: always; padding: 48px 32px; font-family: '${brand.typography.fontFamily}', sans-serif; line-height: 1.7;">${html}</div>`;
  } catch {
    // Fallback via marked
    const htmlBody = marked.parse(markdown, { async: false }) as string;
    return `<div style="page-break-before: always; padding: 48px 32px; font-family: '${brand.typography.fontFamily}', sans-serif; line-height: 1.7;">
  <h2 style="font-size: 28px; font-weight: 700; color: ${brand.colors.accent}; margin-bottom: 24px;">${sectionTitle}</h2>
  ${htmlBody}
</div>`;
  }
}

function buildMissingSectionNote(sectionTitle: string, brand: BrandConfig): string {
  return `
<div style="page-break-before: always; padding: 48px 32px; font-family: '${brand.typography.fontFamily}', sans-serif;">
  <h2 style="font-size: 28px; font-weight: 700; color: ${brand.colors.accent}; margin-bottom: 16px;">${sectionTitle}</h2>
  <p style="color: ${brand.colors.textDim}; font-style: italic;">Esta seção não está disponível. O conteúdo será adicionado quando o pipeline correspondente for concluído.</p>
</div>`;
}
