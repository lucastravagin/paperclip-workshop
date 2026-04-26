import { v4 as uuidv4 } from 'uuid';
import { eq, and } from 'drizzle-orm';
import path from 'path';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { loadConfig } from '../config.js';
import { logger } from '../lib/logger.js';
import {
  getCompanyIssues,
  getSubIssues,
  getComments,
  type PaperclipIssue,
  type PaperclipComment,
  type PaperclipAttachment,
} from '../lib/paperclip-client.js';
import { CONTENT_TYPE_MAP, DELIVERABLE_LABELS, PIPELINES } from '../../shared/constants.js';

// ── Types ────────────────────────────────────────────────────────────────────

export interface SyncResult {
  success: boolean;
  clientsUpserted: number;
  deliverablesFound: number;
  pipelineStagesUpdated: number;
  errors: string[];
  durationMs: number;
}

export interface SyncStatus {
  lastSyncAt: Date | null;
  lastSyncResult: SyncResult | null;
  isRunning: boolean;
  nextSyncAt: Date | null;
}

// ── State ────────────────────────────────────────────────────────────────────

let _isRunning = false;
let _lastResult: SyncResult | null = null;
let _pollingTimer: ReturnType<typeof setInterval> | null = null;
let _nextSyncAt: Date | null = null;

// ── Sync Logic ───────────────────────────────────────────────────────────────

export async function syncAll(): Promise<SyncResult> {
  if (_isRunning) {
    return {
      success: false,
      clientsUpserted: 0,
      deliverablesFound: 0,
      pipelineStagesUpdated: 0,
      errors: ['Sincronização já em andamento'],
      durationMs: 0,
    };
  }

  _isRunning = true;
  const startTime = Date.now();
  const errors: string[] = [];
  let clientsUpserted = 0;
  let deliverablesFound = 0;
  let pipelineStagesUpdated = 0;

  try {
    const config = loadConfig();
    const db = getDb();

    // Fetch all issues from Paperclip
    const allIssues = await getCompanyIssues(config.companySlug);

    // Only root issues (no parentId) become client records
    const parentIssues = allIssues.filter((issue) => !issue.parentId);
    // Sub-issues indexed by parentId for pipeline stage mapping
    const subIssuesByParent = new Map<string, typeof allIssues>();
    for (const issue of allIssues) {
      if (issue.parentId) {
        const existing = subIssuesByParent.get(issue.parentId) ?? [];
        existing.push(issue);
        subIssuesByParent.set(issue.parentId, existing);
      }
    }

    for (const issue of parentIssues) {
      try {
        // Upsert client record (pass sub-issues for pipeline detection)
        const subIssues = subIssuesByParent.get(issue.id) ?? [];
        const clientId = await upsertClientRecord(issue, subIssues);
        clientsUpserted++;

        // Map sub-issues → pipeline stages (use pre-fetched data, no extra API call)
        try {
          const stagesUpdated = await upsertPipelineStages(clientId, issue, subIssues);
          pipelineStagesUpdated += stagesUpdated;
        } catch (err) {
          errors.push(`Erro ao sincronizar pipeline de ${issue.title}: ${(err as Error).message}`);
        }

        // Fetch comments from parent + sub-issues → deliverables
        try {
          const parentComments = await getComments(issue.id);
          let delivCount = await upsertDeliverables(clientId, parentComments);

          // Also check sub-issue comments for deliverables
          for (const sub of subIssues) {
            try {
              const subComments = await getComments(sub.id);
              delivCount += await upsertDeliverables(clientId, subComments);
            } catch {
              // Skip inaccessible sub-issue comments
            }
          }
          deliverablesFound += delivCount;
        } catch (err) {
          errors.push(`Erro ao sincronizar entregáveis de ${issue.title}: ${(err as Error).message}`);
        }

        // Update deliverable count
        await updateDeliverableCount(clientId);

        // Auto-generate: smart check for pipeline completion
        try {
          const [clientRecord] = await db
            .select()
            .from(schema.clientRecords)
            .where(eq(schema.clientRecords.id, clientId))
            .limit(1);

          if (clientRecord && clientRecord.pipelineStatus === 'completed') {
            // Skip auto-generation if disabled via env var
            if (process.env.DISABLE_AUTO_GENERATION === 'true') {
              logger.info('AUTO_GENERATION_DISABLED', `Auto-geração desabilitada via env para ${issue.title}`, { service: 'sync', clientRecordId: clientId });
            } else {
              // Verificar se já existem deliverables gerados — pular se já tem
              const existingGenerated = await db
                .select()
                .from(schema.deliverables)
                .where(
                  and(
                    eq(schema.deliverables.clientRecordId, clientId),
                    eq(schema.deliverables.source, 'generated'),
                  ),
                );

              if (existingGenerated.length > 0) {
                // Já tem deliverables gerados — não precisa gerar de novo
              } else {
                // Determinar tipos aplicáveis com base nos skills do pipeline
                const { getDeliverableTypesForPipeline, generateStandardSync } = await import('./generation-service.js');

                const clientStages = await db
                  .select()
                  .from(schema.pipelineStages)
                  .where(eq(schema.pipelineStages.clientRecordId, clientId));

                const allStagesCompleted = clientStages.length > 0 &&
                  clientStages.every((s) => s.status === 'completed');

                if (allStagesCompleted) {
                  const applicableTypes = getDeliverableTypesForPipeline(clientStages);

                  if (applicableTypes.length > 0) {
                    logger.info('AUTO_GENERATION_STARTING', `Iniciando geração automática para ${issue.title} — tipos: ${applicableTypes.join(', ')}`, {
                      service: 'sync',
                      clientRecordId: clientId,
                    });

                    await generateStandardSync({
                      clientRecordId: clientId,
                      deliverableTypes: applicableTypes,
                      operatorId: 'auto-sync',
                    });

                    // Registrar timestamp de auto-geração
                    await db
                      .update(schema.clientRecords)
                      .set({ lastAutoGeneratedAt: new Date() })
                      .where(eq(schema.clientRecords.id, clientId));

                    logger.info('AUTO_GENERATION_TRIGGERED', `Geração automática concluída para ${issue.title} — tipos: ${applicableTypes.join(', ')}`, {
                      service: 'sync',
                      clientRecordId: clientId,
                    });
                  }
                }
              }
            }
          }
        } catch (err) {
          // Falhas na auto-geração não afetam o sync
          logger.warn('AUTO_GENERATION_FAILED', `Geração automática falhou para ${issue.title}: ${(err as Error).message}`, {
            service: 'sync',
            clientRecordId: clientId,
          });
        }
      } catch (err) {
        errors.push(`Erro ao sincronizar cliente ${issue.title}: ${(err as Error).message}`);
      }
    }

    const durationMs = Date.now() - startTime;
    const result: SyncResult = {
      success: errors.length === 0,
      clientsUpserted,
      deliverablesFound,
      pipelineStagesUpdated,
      errors,
      durationMs,
    };

    _lastResult = result;

    // Update sync metadata
    await db
      .insert(schema.syncMetadata)
      .values({
        id: 'singleton',
        lastSyncAt: new Date(),
        lastSyncSuccess: result.success,
        lastSyncDurationMs: durationMs,
        lastSyncError: errors.length > 0 ? errors.join('; ') : null,
      })
      .onConflictDoUpdate({
        target: schema.syncMetadata.id,
        set: {
          lastSyncAt: new Date(),
          lastSyncSuccess: result.success,
          lastSyncDurationMs: durationMs,
          lastSyncError: errors.length > 0 ? errors.join('; ') : null,
        },
      });

    logger.info('SYNC_COMPLETE', `Sincronização concluída: ${clientsUpserted} clientes, ${deliverablesFound} entregáveis`, {
      service: 'sync',
    });

    return result;
  } catch (error) {
    const durationMs = Date.now() - startTime;
    const result: SyncResult = {
      success: false,
      clientsUpserted,
      deliverablesFound,
      pipelineStagesUpdated,
      errors: [(error as Error).message],
      durationMs,
    };

    _lastResult = result;

    logger.error('SYNC_FAILED', `Sincronização falhou: ${(error as Error).message}`, {
      service: 'sync',
    }, error as Error);

    return result;
  } finally {
    _isRunning = false;
  }
}

// ── Polling ──────────────────────────────────────────────────────────────────

export function startPolling(intervalMs?: number): void {
  const config = loadConfig();
  const interval = intervalMs ?? config.syncIntervalMs;

  if (_pollingTimer) {
    clearInterval(_pollingTimer);
  }

  _nextSyncAt = new Date(Date.now() + interval);

  _pollingTimer = setInterval(async () => {
    _nextSyncAt = new Date(Date.now() + interval);
    await syncAll();
  }, interval);

  logger.info('SYNC_POLLING_STARTED', `Polling iniciado com intervalo de ${interval}ms`, {
    service: 'sync',
  });
}

export function stopPolling(): void {
  if (_pollingTimer) {
    clearInterval(_pollingTimer);
    _pollingTimer = null;
    _nextSyncAt = null;

    logger.info('SYNC_POLLING_STOPPED', 'Polling parado', { service: 'sync' });
  }
}

export async function getStatus(): Promise<SyncStatus> {
  const db = getDb();
  const results = await db.select().from(schema.syncMetadata).limit(1);
  const meta = results[0];

  return {
    lastSyncAt: meta?.lastSyncAt ?? null,
    lastSyncResult: _lastResult,
    isRunning: _isRunning,
    nextSyncAt: _nextSyncAt,
  };
}

// ── Internal Helpers ─────────────────────────────────────────────────────────

async function upsertClientRecord(issue: PaperclipIssue, subIssues?: PaperclipIssue[]): Promise<string> {
  const db = getDb();

  // Check if client record already exists
  const [existing] = await db
    .select()
    .from(schema.clientRecords)
    .where(eq(schema.clientRecords.paperclipIssueId, issue.id))
    .limit(1);

  const name = issue.title;
  const sector = extractSector(issue.description);
  const activePipeline = detectPipeline(issue, subIssues);

  if (existing) {
    await db
      .update(schema.clientRecords)
      .set({
        name,
        sector,
        activePipeline,
        updatedAt: new Date(),
      })
      .where(eq(schema.clientRecords.id, existing.id));
    return existing.id;
  }

  const id = uuidv4();
  await db.insert(schema.clientRecords).values({
    id,
    paperclipIssueId: issue.id,
    name,
    sector,
    activePipeline,
    pipelineStatus: 'pending',
    deliverableCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  return id;
}

async function upsertPipelineStages(
  clientRecordId: string,
  parentIssue: PaperclipIssue,
  subIssues: PaperclipIssue[],
): Promise<number> {
  const db = getDb();
  let updated = 0;

  // Detect which pipeline this client is on
  const pipelineSlug = detectPipeline(parentIssue, subIssues);
  if (!pipelineSlug) return 0;

  const pipeline = PIPELINES.find((p) => p.slug === pipelineSlug);
  if (!pipeline) return 0;

  let allCompleted = true;
  let anyInProgress = false;

  for (let i = 0; i < pipeline.stages.length; i++) {
    const stageDef = pipeline.stages[i];
    const subIssue = subIssues.find(
      (si) =>
        si.title.toLowerCase().includes(stageDef.skillSlug) ||
        si.title.toLowerCase().includes(stageDef.label.toLowerCase()),
    );

    let status: string;
    let completedAt: Date | null = null;

    if (subIssue) {
      if (subIssue.status === 'done' || subIssue.status === 'closed') {
        status = 'completed';
        completedAt = subIssue.closedAt ? new Date(subIssue.closedAt) : new Date();
      } else if (subIssue.status === 'in_progress' || subIssue.status === 'in_review' || subIssue.assigneeAgentId) {
        status = 'in_progress';
        allCompleted = false;
        anyInProgress = true;
      } else {
        status = 'pending';
        allCompleted = false;
      }
    } else {
      status = 'pending';
      allCompleted = false;
    }

    // Check if stage already exists
    const existingStages = await db
      .select()
      .from(schema.pipelineStages)
      .where(eq(schema.pipelineStages.clientRecordId, clientRecordId));

    const existingStage = existingStages.find(
      (s) => s.pipelineSlug === pipelineSlug && s.stageIndex === i,
    );

    if (existingStage) {
      await db
        .update(schema.pipelineStages)
        .set({
          status,
          agentSlug: stageDef.agentSlug,
          paperclipIssueId: subIssue?.id ?? null,
          completedAt,
        })
        .where(eq(schema.pipelineStages.id, existingStage.id));
    } else {
      await db.insert(schema.pipelineStages).values({
        id: uuidv4(),
        clientRecordId,
        pipelineSlug,
        stageIndex: i,
        skillSlug: stageDef.skillSlug,
        agentSlug: stageDef.agentSlug,
        status,
        paperclipIssueId: subIssue?.id ?? null,
        completedAt,
        createdAt: new Date(),
      });
    }

    updated++;
  }

  // Update pipeline status on client record
  const pipelineStatus = allCompleted ? 'completed' : anyInProgress ? 'in_progress' : 'pending';
  await db
    .update(schema.clientRecords)
    .set({ pipelineStatus })
    .where(eq(schema.clientRecords.id, clientRecordId));

  return updated;
}

async function upsertDeliverables(
  clientRecordId: string,
  comments: PaperclipComment[],
): Promise<number> {
  const db = getDb();
  let count = 0;

  for (const comment of comments) {
    if (!comment.attachments?.length) continue;

    for (const attachment of comment.attachments) {
      const ext = path.extname(attachment.fileName).toLowerCase();
      const contentInfo = CONTENT_TYPE_MAP[ext];
      if (!contentInfo) continue; // Skip unsupported file types

      // Check if deliverable already exists
      const [existing] = await db
        .select()
        .from(schema.deliverables)
        .where(eq(schema.deliverables.paperclipCommentId, comment.id))
        .limit(1);

      if (existing && existing.fileName === attachment.fileName) continue;

      const type = inferDeliverableType(attachment.fileName, ext);
      const label = DELIVERABLE_LABELS[type] || attachment.fileName;

      await db.insert(schema.deliverables).values({
        id: uuidv4(),
        clientRecordId,
        type,
        label,
        fileName: attachment.fileName,
        storagePath: attachment.url,
        fileSize: attachment.size,
        mimeType: contentInfo.mimeType,
        source: 'paperclip',
        paperclipCommentId: comment.id,
        generatedAt: new Date(comment.createdAt),
        createdAt: new Date(),
      });

      count++;
    }
  }

  return count;
}

async function updateDeliverableCount(clientRecordId: string): Promise<void> {
  const db = getDb();

  const delivs = await db
    .select()
    .from(schema.deliverables)
    .where(eq(schema.deliverables.clientRecordId, clientRecordId));

  await db
    .update(schema.clientRecords)
    .set({ deliverableCount: delivs.length })
    .where(eq(schema.clientRecords.id, clientRecordId));
}

function extractSector(description?: string): string | null {
  if (!description) return null;
  // Try to extract sector from description — look for "Setor:" or "Segmento:" patterns
  const match = description.match(/(?:setor|segmento|indústria|industria)\s*:\s*(.+?)(?:\n|$)/i);
  return match ? match[1].trim() : null;
}

function detectPipeline(issue: PaperclipIssue, subIssues?: PaperclipIssue[]): string | null {
  // Try to detect pipeline from issue project or labels
  if (issue.project) {
    const pipeline = PIPELINES.find(
      (p) => p.slug === issue.project || p.name.toLowerCase() === issue.project?.toLowerCase(),
    );
    if (pipeline) return pipeline.slug;
  }

  if (issue.labels) {
    for (const label of issue.labels) {
      const pipeline = PIPELINES.find(
        (p) => p.slug === label || p.name.toLowerCase() === label.toLowerCase(),
      );
      if (pipeline) return pipeline.slug;
    }
  }

  // Detect from issue title/description content
  const text = `${issue.title} ${issue.description ?? ''}`.toLowerCase();

  if (text.includes('apresentar') || text.includes('reunião') || text.includes('meeting')) {
    return 'prospect-meeting';
  }
  if (text.includes('estruturar') || text.includes('minha empresa') || text.includes('meu negócio')) {
    return 'business-foundation';
  }
  if (text.includes('pacote completo') && text.includes('cliente')) {
    return 'client-deliverable';
  }
  if (text.includes('nicho escolher') || text.includes('não sei') || text.includes('top nicho')) {
    return 'niche-discovery';
  }
  if (text.includes('deck') && (text.includes('amanhã') || text.includes('rápido'))) {
    return 'quick-pitch-deck';
  }

  // Detect from sub-issue skill slugs
  if (subIssues && subIssues.length > 0) {
    const subTitles = subIssues.map((s) => s.title.toLowerCase()).join(' ');
    const hasSkill = (slug: string) => subTitles.includes(slug);

    // Match pipeline by skill combination
    if (hasSkill('cliente-radar') && hasSkill('meeting-prep')) return 'prospect-meeting';
    if (hasSkill('nicho-explorer') && hasSkill('gtm-architect')) return 'business-foundation';
    if (hasSkill('cliente-radar') && hasSkill('lp-builder')) return 'client-deliverable';
    if (hasSkill('nicho-explorer') && !hasSkill('gtm-architect')) return 'niche-discovery';
    if (hasSkill('mapear-nicho') && hasSkill('pitch-deck') && !hasSkill('cliente-radar')) return 'quick-pitch-deck';
  }

  return null;
}

function inferDeliverableType(fileName: string, ext: string): string {
  const nameLower = fileName.toLowerCase();

  if (nameLower.includes('briefing') && nameLower.includes('prospect')) return 'briefing-prospect';
  if (nameLower.includes('mapeamento') || nameLower.includes('nicho')) return 'mapeamento-nicho';
  if (nameLower.includes('pitch') && ext === '.pptx') return 'pitch-deck-pptx';
  if (nameLower.includes('pitch') && ext === '.pdf') return 'pitch-deck-pdf';
  if (nameLower.includes('briefing') && nameLower.includes('reuniao')) return 'briefing-reuniao';
  if (nameLower.includes('proposta')) return 'proposta-comercial';
  if (nameLower.includes('followup') || nameLower.includes('follow-up')) return 'email-followup';
  if (nameLower.includes('one-pager') || nameLower.includes('onepager')) return 'one-pager';
  if (nameLower.includes('playbook')) return 'playbook-vendas';
  if (nameLower.includes('landing')) return 'landing-page';
  if (nameLower.includes('gtm')) return 'gtm-strategy';

  // Fallback by extension
  switch (ext) {
    case '.pdf': return 'pitch-deck-pdf';
    case '.pptx': return 'pitch-deck-pptx';
    case '.html': return 'landing-page';
    case '.md': return 'mapeamento-nicho';
    default: return 'briefing-prospect';
  }
}
