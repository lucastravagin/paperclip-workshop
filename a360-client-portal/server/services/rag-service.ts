import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { eq, and } from 'drizzle-orm';
import * as cheerio from 'cheerio';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { resolvePath } from './file-service.js';
import { logger } from '../lib/logger.js';

// ── Constants ────────────────────────────────────────────────────────────────

const TARGET_CHUNK_TOKENS = 500;
const OVERLAP_TOKENS = 50;

// ── Text Extraction ──────────────────────────────────────────────────────────

async function extractText(deliverableId: string): Promise<string | null> {
  const db = getDb();

  const [deliverable] = await db
    .select()
    .from(schema.deliverables)
    .where(eq(schema.deliverables.id, deliverableId))
    .limit(1);

  if (!deliverable) return null;

  const filePath = await resolvePath(deliverableId);
  if (!filePath) return null;

  const ext = path.extname(deliverable.fileName).toLowerCase();

  try {
    switch (ext) {
      case '.md': {
        return fs.readFileSync(filePath, 'utf-8');
      }
      case '.html': {
        const html = fs.readFileSync(filePath, 'utf-8');
        const $ = cheerio.load(html);
        // Remove script and style tags
        $('script, style').remove();
        return $.text().replace(/\s+/g, ' ').trim();
      }
      case '.pdf': {
        // PDF text extraction — skip if pdf-parse not available
        try {
          // Dynamic import to handle optional dependency
          const pdfParseModule = await (Function('return import("pdf-parse")')() as Promise<{ default: (buffer: Buffer) => Promise<{ text: string }> }>);
          const buffer = fs.readFileSync(filePath);
          const parse = pdfParseModule.default;
          const data = await parse(buffer);
          return data.text;
        } catch {
          logger.warn('RAG_PDF_SKIP', `Não foi possível extrair texto do PDF: ${deliverable.fileName}`, {
            service: 'rag',
          });
          return null;
        }
      }
      default:
        return null;
    }
  } catch (error) {
    logger.error('RAG_EXTRACT_ERROR', `Erro ao extrair texto: ${(error as Error).message}`, {
      service: 'rag',
    }, error as Error);
    return null;
  }
}

// ── Tokenization (simple word-based) ─────────────────────────────────────────

export function tokenize(text: string): string[] {
  return text.split(/\s+/).filter((t) => t.length > 0);
}

// ── Chunking ─────────────────────────────────────────────────────────────────

export function chunkText(text: string, targetTokens = TARGET_CHUNK_TOKENS, overlapTokens = OVERLAP_TOKENS): string[] {
  const tokens = tokenize(text);
  if (tokens.length === 0) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < tokens.length) {
    const end = Math.min(start + targetTokens, tokens.length);
    const chunk = tokens.slice(start, end).join(' ');
    chunks.push(chunk);

    if (end >= tokens.length) break;

    // Move forward by (targetTokens - overlapTokens) to create overlap
    start += targetTokens - overlapTokens;
  }

  return chunks;
}

// ── Indexing ─────────────────────────────────────────────────────────────────

export async function indexDeliverable(deliverableId: string): Promise<number> {
  const db = getDb();

  const [deliverable] = await db
    .select()
    .from(schema.deliverables)
    .where(eq(schema.deliverables.id, deliverableId))
    .limit(1);

  if (!deliverable) return 0;

  const text = await extractText(deliverableId);
  if (!text || text.trim().length === 0) return 0;

  // Remove existing chunks for this deliverable
  await db
    .delete(schema.ragChunks)
    .where(eq(schema.ragChunks.deliverableId, deliverableId));

  const chunks = chunkText(text);
  const now = new Date();

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const tokenCount = tokenize(chunk).length;

    await db.insert(schema.ragChunks).values({
      id: uuidv4(),
      deliverableId,
      clientRecordId: deliverable.clientRecordId,
      chunkIndex: i,
      content: chunk,
      tokenCount,
      createdAt: now,
    });
  }

  logger.info('RAG_INDEXED', `Indexado ${chunks.length} chunks para deliverable ${deliverableId}`, {
    service: 'rag',
  });

  return chunks.length;
}

// ── TF-IDF Search ────────────────────────────────────────────────────────────

export interface RAGResult {
  deliverableId: string;
  deliverableType: string;
  chunk: string;
  score: number;
}

export async function search(
  clientRecordId: string,
  query: string,
  topK = 5,
): Promise<RAGResult[]> {
  const db = getDb();

  // Get all chunks for this client
  const chunks = await db
    .select()
    .from(schema.ragChunks)
    .where(eq(schema.ragChunks.clientRecordId, clientRecordId));

  if (chunks.length === 0) return [];

  // Tokenize query
  const queryTokens = tokenize(query.toLowerCase());
  if (queryTokens.length === 0) return [];

  // Calculate TF-IDF scores
  const totalDocs = chunks.length;
  const scored: Array<{ chunk: typeof chunks[0]; score: number }> = [];

  // Document frequency for each query term
  const df: Record<string, number> = {};
  for (const token of queryTokens) {
    df[token] = 0;
    for (const chunk of chunks) {
      if (chunk.content.toLowerCase().includes(token)) {
        df[token]++;
      }
    }
  }

  for (const chunk of chunks) {
    const chunkTokens = tokenize(chunk.content.toLowerCase());
    let score = 0;

    for (const queryToken of queryTokens) {
      // Term frequency in this chunk
      const tf = chunkTokens.filter((t) => t === queryToken || t.includes(queryToken)).length / chunkTokens.length;

      // Inverse document frequency
      const idf = df[queryToken] > 0
        ? Math.log(totalDocs / df[queryToken])
        : 0;

      score += tf * idf;
    }

    if (score > 0) {
      scored.push({ chunk, score });
    }
  }

  // Sort by score descending and take top-K
  scored.sort((a, b) => b.score - a.score);
  const topResults = scored.slice(0, topK);

  // Get deliverable types
  const deliverableIds = [...new Set(topResults.map((r) => r.chunk.deliverableId))];
  const deliverableMap = new Map<string, string>();

  for (const dId of deliverableIds) {
    const [d] = await db
      .select()
      .from(schema.deliverables)
      .where(eq(schema.deliverables.id, dId))
      .limit(1);
    if (d) {
      deliverableMap.set(dId, d.type);
    }
  }

  return topResults.map((r) => ({
    deliverableId: r.chunk.deliverableId,
    deliverableType: deliverableMap.get(r.chunk.deliverableId) || 'unknown',
    chunk: r.chunk.content,
    score: r.score,
  }));
}

// ── Reindex Client ───────────────────────────────────────────────────────────

export async function reindexClient(clientRecordId: string): Promise<number> {
  const db = getDb();

  const delivs = await db
    .select()
    .from(schema.deliverables)
    .where(eq(schema.deliverables.clientRecordId, clientRecordId));

  let totalChunks = 0;
  for (const d of delivs) {
    totalChunks += await indexDeliverable(d.id);
  }

  logger.info('RAG_REINDEX', `Reindexado ${totalChunks} chunks para cliente ${clientRecordId}`, {
    service: 'rag',
    clientRecordId,
  });

  return totalChunks;
}
