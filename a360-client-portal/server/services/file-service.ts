import fs from 'fs';
import path from 'path';
import { eq } from 'drizzle-orm';
import { marked } from 'marked';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { loadConfig } from '../config.js';
import { logger } from '../lib/logger.js';
import { CONTENT_TYPE_MAP } from '../../shared/constants.js';

export interface ServedFile {
  stream: fs.ReadStream;
  contentType: string;
  contentDisposition: string;
  size: number;
  renderedHtml?: string; // For .md files rendered as HTML
}

/**
 * Resolves the physical path of a deliverable file.
 * Tries: 1) storage_path directly, 2) config.storagePath + storage_path, 3) entregaveis/ output dir
 */
export async function resolvePath(deliverableId: string): Promise<string | null> {
  const db = getDb();
  const config = loadConfig();

  const [deliverable] = await db
    .select()
    .from(schema.deliverables)
    .where(eq(schema.deliverables.id, deliverableId))
    .limit(1);

  if (!deliverable) return null;

  const storagePath = deliverable.storagePath;

  // 1) Try absolute/relative path directly
  if (fs.existsSync(storagePath)) {
    return storagePath;
  }

  // 2) Try config.storagePath + storagePath
  const withStorage = path.join(config.storagePath, storagePath);
  if (fs.existsSync(withStorage)) {
    return withStorage;
  }

  // 3) Try output directory (entregaveis/)
  const outputDir = path.join(config.storagePath, 'entregaveis', storagePath);
  if (fs.existsSync(outputDir)) {
    return outputDir;
  }

  logger.warn('FILE_NOT_FOUND', `Arquivo não encontrado: ${storagePath}`, {
    service: 'file',
  });

  return null;
}

/**
 * Serves a deliverable file with correct Content-Type and Content-Disposition headers.
 */
export async function serveFile(
  deliverableId: string,
  mode: 'preview' | 'download',
): Promise<ServedFile | null> {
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
  const contentInfo = CONTENT_TYPE_MAP[ext] || {
    mimeType: 'application/octet-stream',
    disposition: 'attachment' as const,
  };

  const stat = fs.statSync(filePath);

  // For .md files in preview mode, render as HTML
  if (ext === '.md' && mode === 'preview') {
    const mdContent = fs.readFileSync(filePath, 'utf-8');
    const html = await marked(mdContent);
    const renderedHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>${deliverable.label}</title>
<style>body{font-family:Inter,sans-serif;max-width:800px;margin:2rem auto;padding:0 1rem;color:#333;line-height:1.6}h1,h2,h3{color:#0A0A12}a{color:#7C5CFC}code{background:#f4f4f4;padding:2px 6px;border-radius:3px}pre{background:#f4f4f4;padding:1rem;border-radius:6px;overflow-x:auto}</style>
</head><body>${html}</body></html>`;

    return {
      stream: fs.createReadStream(filePath),
      contentType: 'text/html',
      contentDisposition: `inline; filename="${deliverable.fileName.replace('.md', '.html')}"`,
      size: Buffer.byteLength(renderedHtml, 'utf-8'),
      renderedHtml,
    };
  }

  // Determine disposition based on mode and file type
  const disposition = mode === 'download' ? 'attachment' : contentInfo.disposition;

  return {
    stream: fs.createReadStream(filePath),
    contentType: contentInfo.mimeType,
    contentDisposition: `${disposition}; filename="${deliverable.fileName}"`,
    size: stat.size,
  };
}

/**
 * Gets the deliverable record and checks access permissions.
 */
export async function getDeliverableWithAccess(
  deliverableId: string,
  auth: { type: string; clientRecordId?: string },
): Promise<typeof schema.deliverables.$inferSelect | null> {
  const db = getDb();

  const [deliverable] = await db
    .select()
    .from(schema.deliverables)
    .where(eq(schema.deliverables.id, deliverableId))
    .limit(1);

  if (!deliverable) return null;

  // Client scope check
  if (auth.type === 'client' && auth.clientRecordId !== deliverable.clientRecordId) {
    return null;
  }

  return deliverable;
}
