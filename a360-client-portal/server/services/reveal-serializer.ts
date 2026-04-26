/**
 * Slide[] → Reveal.js HTML serializer.
 *
 * Generates a complete, self-contained Reveal.js HTML document from
 * an array of Slide objects, including CDN links for Reveal.js,
 * Tailwind CSS, and the Inter font.
 *
 * Ported from a360-deliverables/src/parsers/reveal-serializer.ts — uses
 * locally defined types from reveal-parser.ts.
 */

import type { Slide, SlideContent } from './reveal-parser.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Escape HTML special characters. */
function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Try to reconstruct semantic HTML from SlideContent fields.
 * Returns the reconstructed HTML string, or falls back to content.html
 * when there is no semantic data to reconstruct from.
 */
function renderContent(content: SlideContent): string {
  const parts: string[] = [];

  // Text paragraphs
  for (const t of content.text) {
    parts.push(`<p>${esc(t)}</p>`);
  }

  // Lists
  for (const list of content.lists) {
    const items = list.map((item) => `<li>${esc(item)}</li>`).join('\n');
    parts.push(`<ul>\n${items}\n</ul>`);
  }

  // Images
  for (const src of content.images) {
    parts.push(`<img src="${esc(src)}" />`);
  }

  // Tables
  for (const table of content.tables) {
    const thead =
      table.headers.length > 0
        ? `<thead><tr>${table.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>`
        : '';
    const tbody = table.rows
      .map(
        (row) =>
          `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`,
      )
      .join('\n');
    parts.push(`<table>${thead}<tbody>${tbody}</tbody></table>`);
  }

  // If we produced nothing from semantic fields, fall back to raw HTML
  if (parts.length === 0 && content.html.length > 0) {
    return content.html;
  }

  return parts.join('\n');
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface SerializeOptions {
  title?: string;
  theme?: string;
}

/**
 * Serialize an array of Slide objects into a complete Reveal.js HTML document.
 */
export function serializeToRevealHtml(
  slides: Slide[],
  options?: SerializeOptions,
): string {
  const title = options?.title ?? 'Presentation';
  const theme = options?.theme ?? 'black';

  const sections = slides
    .map((slide) => {
      const attrs: string[] = [];
      if (slide.dataState) {
        attrs.push(`data-state="${esc(slide.dataState)}"`);
      }

      const inner: string[] = [];

      // Title
      if (slide.title) {
        inner.push(`<h2>${esc(slide.title)}</h2>`);
      }

      // Subtitle
      if (slide.subtitle) {
        inner.push(
          `<p class="label-uppercase">${esc(slide.subtitle)}</p>`,
        );
      }

      // Content
      const contentHtml = renderContent(slide.content);
      if (contentHtml.length > 0) {
        inner.push(contentHtml);
      }

      // Notes
      if (slide.notes) {
        inner.push(`<aside class="notes">${esc(slide.notes)}</aside>`);
      }

      const attrStr = attrs.length > 0 ? ' ' + attrs.join(' ') : '';
      return `<section${attrStr}>\n${inner.join('\n')}\n</section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/reveal.js@5/dist/reveal.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/reveal.js@5/dist/theme/${esc(theme)}.css">
<script src="https://cdn.tailwindcss.com"></script>
<style>
  .reveal, .reveal h1, .reveal h2, .reveal h3, .reveal p, .reveal li, .reveal td, .reveal th {
    font-family: 'Inter', sans-serif;
  }
</style>
</head>
<body>
<div class="reveal">
<div class="slides">
${sections}
</div>
</div>
<script src="https://cdn.jsdelivr.net/npm/reveal.js@5/dist/reveal.js"></script>
<script>
Reveal.initialize({ hash: true });
</script>
</body>
</html>`;
}
