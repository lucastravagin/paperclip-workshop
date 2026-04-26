/**
 * PPTX Engine — Geração de apresentações PPTX via Gemini + pptxgenjs.
 *
 * Dois modos de operação:
 * - **Gemini mode**: gera imagens visuais para cada slide via Gemini API,
 *   monta PPTX com slides full-bleed (10" × 5.625" a 16:9).
 * - **Fallback mode**: gera slides baseados em texto com cores da marca
 *   quando Gemini não está disponível ou falha.
 *
 * Se QUALQUER slide falhar via Gemini, o deck inteiro usa fallback
 * para manter consistência visual.
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
import PptxGenJSModule from 'pptxgenjs';
import fs from 'fs';
import path from 'path';
import { parseRevealHtml, type Slide } from './reveal-parser.js';
import { generateImage, isAvailable as geminiIsAvailable } from '../lib/gemini-client.js';
import type { BrandConfig } from '../lib/brand-config.js';
import { logger } from '../lib/logger.js';

// pptxgenjs exports both a namespace and a class with the same name.
// The default import in ESM/NodeNext resolves to the namespace at type level
// but the class constructor at runtime. We cast to work around this.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const PptxGenJS = PptxGenJSModule as any;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SLIDE_WIDTH = 10; // inches (16:9)
const SLIDE_HEIGHT = 5.625; // inches (16:9)
const DEFAULT_SLIDE_DELAY_MS = 1000;

// Brand colors for fallback mode
const FALLBACK_BG = '0A0A12';
const FALLBACK_ACCENT = '7C5CFC';
const FALLBACK_SUCCESS = '00E639';
const FALLBACK_TEXT = 'FFFFFF';
const FALLBACK_TEXT_MUTED = 'C0C0CC';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Constrói o prompt Gemini para gerar imagem de um slide.
 */
export function buildSlidePrompt(slide: Slide): string {
  const parts: string[] = [
    'Generate a professional presentation slide image.',
    '16:9 aspect ratio (1920x1080).',
    'Dark navy-black background (#0A0A12).',
    'Purple atmospheric glow (#7C5CFC).',
    'Neon green accents for key numbers (#00E639).',
    'Inter typography.',
    'Cinematic premium style.',
    'Slide content:',
  ];

  if (slide.title) {
    parts.push(`Title: ${slide.title}.`);
  }

  if (slide.subtitle) {
    parts.push(`Subtitle: ${slide.subtitle}.`);
  }

  // Adicionar texto do slide
  if (slide.content.text.length > 0) {
    parts.push(slide.content.text.join(' '));
  }

  // Adicionar bullets
  for (const list of slide.content.lists) {
    parts.push(`Bullet points: ${list.join('; ')}.`);
  }

  // Adicionar dados de tabelas
  for (const table of slide.content.tables) {
    if (table.headers.length > 0) {
      parts.push(`Table headers: ${table.headers.join(', ')}.`);
    }
  }

  parts.push('Make it look like a premium agency deck.');

  return parts.join(' ');
}

/**
 * Gera slides via Gemini (modo visual).
 * Retorna array de buffers PNG (null para slides que falharam).
 */
async function generateGeminiSlides(
  slides: Slide[],
  delayMs: number,
): Promise<{ images: (Buffer | null)[]; failed: number }> {
  const images: (Buffer | null)[] = [];
  let failed = 0;

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const prompt = buildSlidePrompt(slide);

    try {
      const result = await generateImage(prompt);

      if (result.ok && result.image) {
        images.push(result.image);
      } else {
        logger.warn('PPTX_SLIDE_FAILED', `Slide ${i + 1} falhou via Gemini: ${result.error ?? 'sem imagem'}`, {
          service: 'pptx-engine',
        });
        images.push(null);
        failed++;
      }
    } catch (error) {
      logger.warn('PPTX_SLIDE_ERROR', `Erro no slide ${i + 1}: ${(error as Error).message}`, {
        service: 'pptx-engine',
      });
      images.push(null);
      failed++;
    }

    // Delay entre chamadas (exceto após o último slide)
    if (i < slides.length - 1 && delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return { images, failed };
}

/**
 * Monta PPTX com imagens full-bleed (modo Gemini).
 */
function assembleGeminiPptx(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pptx: any,
  slides: Slide[],
  images: Buffer[],
): void {
  for (let i = 0; i < slides.length; i++) {
    const pptxSlide = pptx.addSlide();
    const imageData = `data:image/png;base64,${images[i].toString('base64')}`;

    pptxSlide.addImage({
      data: imageData,
      x: 0,
      y: 0,
      w: SLIDE_WIDTH,
      h: SLIDE_HEIGHT,
    });
  }
}

/**
 * Monta PPTX com texto (modo fallback).
 */
function assembleFallbackPptx(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pptx: any,
  slides: Slide[],
  brand: BrandConfig,
): void {
  for (const slide of slides) {
    const pptxSlide = pptx.addSlide();
    pptxSlide.background = { color: FALLBACK_BG };

    // Barra de acento no topo
    pptxSlide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: SLIDE_WIDTH,
      h: 0.05,
      fill: { color: FALLBACK_ACCENT },
    });

    let yPos = 0.6;

    // Subtitle (label)
    if (slide.subtitle) {
      pptxSlide.addText(slide.subtitle.toUpperCase(), {
        x: 0.8,
        y: yPos,
        w: SLIDE_WIDTH - 1.6,
        h: 0.4,
        fontSize: 11,
        fontFace: 'Inter',
        color: FALLBACK_ACCENT,
        bold: true,
        letterSpacing: 2,
      });
      yPos += 0.5;
    }

    // Title
    if (slide.title) {
      pptxSlide.addText(slide.title, {
        x: 0.8,
        y: yPos,
        w: SLIDE_WIDTH - 1.6,
        h: 0.8,
        fontSize: 28,
        fontFace: 'Inter',
        color: FALLBACK_TEXT,
        bold: true,
      });
      yPos += 1.0;
    }

    // Text content
    for (const text of slide.content.text) {
      if (yPos > SLIDE_HEIGHT - 1) break;
      pptxSlide.addText(text, {
        x: 0.8,
        y: yPos,
        w: SLIDE_WIDTH - 1.6,
        h: 0.5,
        fontSize: 14,
        fontFace: 'Inter',
        color: FALLBACK_TEXT_MUTED,
      });
      yPos += 0.6;
    }

    // Bullet lists
    for (const list of slide.content.lists) {
      for (const item of list) {
        if (yPos > SLIDE_HEIGHT - 0.8) break;
        pptxSlide.addText(`• ${item}`, {
          x: 1.0,
          y: yPos,
          w: SLIDE_WIDTH - 2.0,
          h: 0.4,
          fontSize: 13,
          fontFace: 'Inter',
          color: FALLBACK_TEXT_MUTED,
        });
        yPos += 0.45;
      }
    }

    // Footer com nome da empresa
    pptxSlide.addText(brand.company.name, {
      x: 0.8,
      y: SLIDE_HEIGHT - 0.5,
      w: SLIDE_WIDTH - 1.6,
      h: 0.3,
      fontSize: 8,
      fontFace: 'Inter',
      color: FALLBACK_TEXT_MUTED,
      align: 'right',
    });
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Gera PPTX a partir de HTML Reveal.js.
 *
 * Tenta modo Gemini (imagens visuais). Se qualquer slide falhar,
 * o deck inteiro usa fallback (texto com cores da marca).
 */
export async function generatePPTX(
  revealHtml: string,
  fileName: string,
  options: PPTXEngineOptions,
): Promise<PPTXResult> {
  const outputPath = path.join(options.outputDir, fileName);
  const delayMs = options.slideDelayMs ?? DEFAULT_SLIDE_DELAY_MS;

  try {
    // Parse Reveal.js HTML → Slide[]
    const slides = parseRevealHtml(revealHtml);

    if (slides.length === 0) {
      return { ok: false, error: 'Nenhum slide encontrado no HTML Reveal.js', mode: 'fallback' };
    }

    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE'; // 13.33" × 7.5" — we'll use custom sizing
    pptx.defineLayout({ name: 'CUSTOM_16x9', width: SLIDE_WIDTH, height: SLIDE_HEIGHT });
    pptx.layout = 'CUSTOM_16x9';

    let mode: 'gemini' | 'fallback' = 'fallback';
    let slidesGenerated = 0;
    let slidesFailed = 0;

    // Tentar modo Gemini
    const geminiAvailable = await geminiIsAvailable();

    if (geminiAvailable) {
      const result = await generateGeminiSlides(slides, delayMs);
      slidesFailed = result.failed;

      if (result.failed === 0) {
        // Todos os slides geraram com sucesso
        mode = 'gemini';
        slidesGenerated = slides.length;
        assembleGeminiPptx(pptx, slides, result.images as Buffer[]);
      } else {
        // Algum slide falhou — fallback total para consistência visual
        logger.warn('PPTX_PARTIAL_FAILURE', `${result.failed}/${slides.length} slides falharam via Gemini. Usando fallback total.`, {
          service: 'pptx-engine',
        });
        mode = 'fallback';
        slidesGenerated = slides.length;
        assembleFallbackPptx(pptx, slides, options.brandConfig);
      }
    } else {
      // Gemini não disponível — fallback direto
      logger.info('PPTX_FALLBACK', 'Gemini não disponível. Usando modo texto como fallback.', {
        service: 'pptx-engine',
      });
      mode = 'fallback';
      slidesGenerated = slides.length;
      assembleFallbackPptx(pptx, slides, options.brandConfig);
    }

    // Salvar PPTX
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const pptxBuffer = await pptx.write({ outputType: 'nodebuffer' }) as Buffer;
    fs.writeFileSync(outputPath, pptxBuffer);
    const fileSize = fs.statSync(outputPath).size;

    logger.info('PPTX_GENERATED', `PPTX gerado: ${fileName} (modo: ${mode}, slides: ${slidesGenerated}, falhas: ${slidesFailed})`, {
      service: 'pptx-engine',
    });

    return {
      ok: true,
      filePath: outputPath,
      fileSize,
      mode,
      slidesGenerated,
      slidesFailed,
    };
  } catch (error) {
    const msg = `Erro ao gerar PPTX: ${(error as Error).message}`;
    logger.error('PPTX_ERROR', msg, { service: 'pptx-engine' }, error as Error);
    return { ok: false, error: msg, mode: 'fallback' };
  }
}
