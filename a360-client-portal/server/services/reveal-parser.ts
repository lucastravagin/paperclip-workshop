/**
 * Reveal.js HTML → Slide[] parser.
 *
 * Uses cheerio to parse the static DOM of a Reveal.js presentation
 * and extract a structured array of Slide objects.
 *
 * Ported from a360-deliverables/src/parsers/reveal-parser.ts — self-contained
 * with locally defined types.
 */

import * as cheerio from 'cheerio';

// ---------------------------------------------------------------------------
// Types (local — ported from a360-deliverables/src/types.ts)
// ---------------------------------------------------------------------------

export interface SlideContent {
  text: string[];
  lists: string[][];
  images: string[];
  tables: {
    headers: string[];
    rows: string[][];
  }[];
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

// ---------------------------------------------------------------------------
// Error
// ---------------------------------------------------------------------------

export class RevealParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RevealParseError';
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type $ = cheerio.CheerioAPI;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type El = cheerio.Cheerio<any>;

/** Remove fragment wrappers so their children become part of the slide. */
function consolidateFragments($: $, section: El): void {
  section.find('.fragment').each((_, el) => {
    const $el = $(el);
    // Remove the fragment class but keep the element and its content
    $el.removeClass('fragment');
  });
}

/** Extract trimmed text content from an element, or null. */
function textOrNull($el: El): string | null {
  const t = $el.text().trim();
  return t.length > 0 ? t : null;
}

/** Extract title from the first h1/h2/h3 in the section. */
function extractTitle($: $, section: El): string | null {
  const heading = section.children('h1, h2, h3').first();
  if (heading.length === 0) return null;
  return textOrNull(heading);
}

/** Extract subtitle from .label-uppercase or the second heading. */
function extractSubtitle($: $, section: El): string | null {
  // First try .label-uppercase
  const label = section.find('.label-uppercase').first();
  if (label.length > 0) return textOrNull(label);

  // Fall back to second heading
  const headings = section.children('h1, h2, h3');
  if (headings.length >= 2) {
    return textOrNull($(headings[1]));
  }
  return null;
}

/** Extract presenter notes from <aside class="notes">. */
function extractNotes($: $, section: El): string | null {
  const aside = section.children('aside.notes').first();
  if (aside.length === 0) return null;
  return textOrNull(aside);
}

/** Extract text paragraphs, skipping those already captured as subtitle. */
function extractText($: $, section: El): string[] {
  const texts: string[] = [];
  section.children('p').each((_, el) => {
    const $el = $(el);
    // Skip <p class="label-uppercase"> — already captured as subtitle
    if ($el.hasClass('label-uppercase')) return;
    const t = $el.text().trim();
    if (t.length > 0) texts.push(t);
  });
  return texts;
}

/** Extract lists (ul, ol) — each list becomes an array of item strings. */
function extractLists($: $, section: El): string[][] {
  const lists: string[][] = [];
  section.children('ul, ol').each((_, el) => {
    const items: string[] = [];
    $(el)
      .children('li')
      .each((_, li) => {
        const t = $(li).text().trim();
        if (t.length > 0) items.push(t);
      });
    if (items.length > 0) lists.push(items);
  });
  return lists;
}

/** Extract image src URLs. */
function extractImages($: $, section: El): string[] {
  const urls: string[] = [];
  section.find('img').each((_, el) => {
    const src = $(el).attr('src');
    if (src) urls.push(src);
  });
  return urls;
}

/** Extract tables. */
function extractTables(
  $: $,
  section: El,
): { headers: string[]; rows: string[][] }[] {
  const tables: { headers: string[]; rows: string[][] }[] = [];
  section.children('table').each((_, el) => {
    const $table = $(el);
    const headers: string[] = [];
    $table.find('thead th, thead td').each((_, th) => {
      headers.push($(th).text().trim());
    });
    const rows: string[][] = [];
    $table.find('tbody tr').each((_, tr) => {
      const row: string[] = [];
      $(tr)
        .children('td, th')
        .each((_, td) => {
          row.push($(td).text().trim());
        });
      rows.push(row);
    });
    tables.push({ headers, rows });
  });
  return tables;
}

/** Get the raw inner HTML of the section (excluding notes, title heading, and subtitle). */
function extractRawHtml($: $, section: El, title: string | null, subtitle: string | null): string {
  // Clone so we can remove elements without mutating the original
  const clone = section.clone();
  clone.find('aside.notes').remove();

  // Remove the first heading that was captured as title
  if (title !== null) {
    const heading = clone.children('h1, h2, h3').first();
    if (heading.length > 0) heading.remove();
  }

  // Remove .label-uppercase that was captured as subtitle
  if (subtitle !== null) {
    const label = clone.find('.label-uppercase').first();
    if (label.length > 0) label.remove();
  }

  return clone.html()?.trim() ?? '';
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parse a Reveal.js HTML string into an array of Slide objects.
 *
 * @throws {RevealParseError} when the HTML does not contain `.reveal .slides`.
 */
export function parseRevealHtml(html: string): Slide[] {
  const $ = cheerio.load(html);

  const slidesContainer = $('.reveal .slides');
  if (slidesContainer.length === 0) {
    throw new RevealParseError(
      'HTML não contém a estrutura esperada de Reveal.js: elemento .reveal .slides não encontrado',
    );
  }

  const slides: Slide[] = [];

  // Direct <section> children represent individual slides
  slidesContainer.children('section').each((index, el) => {
    const section = $(el);

    // Consolidate fragments before extraction
    consolidateFragments($, section);

    const dataState = section.attr('data-state') ?? null;
    const title = extractTitle($, section);
    const subtitle = extractSubtitle($, section);
    const notes = extractNotes($, section);

    const content: SlideContent = {
      text: extractText($, section),
      lists: extractLists($, section),
      images: extractImages($, section),
      tables: extractTables($, section),
      html: extractRawHtml($, section, title, subtitle),
    };

    slides.push({
      index,
      title,
      subtitle,
      content,
      notes,
      dataState: dataState && dataState.length > 0 ? dataState : null,
    });
  });

  return slides;
}
