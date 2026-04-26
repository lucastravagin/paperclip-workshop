import { Router } from 'express';
import { eq, like, and, asc, desc } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { PortalError } from '../middleware/error-handler.js';
import type { ClientRecordDTO, DeliverableDTO, PipelineStageDTO } from '../../shared/types.js';

const router = Router();

/**
 * GET /api/clients
 * Lists client records with optional filtering and sorting.
 * Operators see all clients; clients see only their scoped client.
 */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const auth = req.auth!;

    // Client scope: only their own client record
    if (auth.type === 'client') {
      const [client] = await db
        .select()
        .from(schema.clientRecords)
        .where(eq(schema.clientRecords.id, auth.clientRecordId!))
        .limit(1);

      if (!client) {
        throw new PortalError('RESOURCE_NOT_FOUND', 404);
      }

      return res.json([mapClientToDTO(client)]);
    }

    // Operator: full access with filters
    const { name, sector, status, sortBy, sortDir } = req.query as {
      name?: string;
      sector?: string;
      status?: string;
      sortBy?: string;
      sortDir?: string;
    };

    const conditions = [];
    if (name) {
      conditions.push(like(schema.clientRecords.name, `%${name}%`));
    }
    if (sector) {
      conditions.push(eq(schema.clientRecords.sector, sector));
    }
    if (status) {
      conditions.push(eq(schema.clientRecords.pipelineStatus, status));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Determine sort
    const direction = sortDir === 'desc' ? desc : asc;
    let orderColumn;
    switch (sortBy) {
      case 'name':
        orderColumn = schema.clientRecords.name;
        break;
      case 'createdAt':
        orderColumn = schema.clientRecords.createdAt;
        break;
      case 'updatedAt':
        orderColumn = schema.clientRecords.updatedAt;
        break;
      default:
        orderColumn = schema.clientRecords.name;
    }

    let query = db.select().from(schema.clientRecords);
    if (whereClause) {
      query = query.where(whereClause) as typeof query;
    }

    const clients = await query.orderBy(direction(orderColumn));
    res.json(clients.map(mapClientToDTO));
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/clients/:id
 * Returns details of a single client record.
 */
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const auth = req.auth!;
    const id = req.params.id as string;

    // Client scope check
    if (auth.type === 'client' && auth.clientRecordId !== id) {
      throw new PortalError('AUTH_ACCESS_DENIED', 403);
    }

    const [client] = await db
      .select()
      .from(schema.clientRecords)
      .where(eq(schema.clientRecords.id, id))
      .limit(1);

    if (!client) {
      throw new PortalError('RESOURCE_NOT_FOUND', 404);
    }

    res.json(mapClientToDTO(client));
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/clients/:id/pipeline
 * Returns pipeline stages for a client.
 */
router.get('/:id/pipeline', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const auth = req.auth!;
    const id = req.params.id as string;

    // Client scope check
    if (auth.type === 'client' && auth.clientRecordId !== id) {
      throw new PortalError('AUTH_ACCESS_DENIED', 403);
    }

    const stages = await db
      .select()
      .from(schema.pipelineStages)
      .where(eq(schema.pipelineStages.clientRecordId, id))
      .orderBy(asc(schema.pipelineStages.stageIndex));

    const dtos: PipelineStageDTO[] = stages.map((s) => ({
      id: s.id,
      pipelineSlug: s.pipelineSlug,
      stageIndex: s.stageIndex,
      skillSlug: s.skillSlug,
      agentSlug: s.agentSlug,
      status: s.status,
      completedAt: s.completedAt?.toISOString() ?? null,
    }));

    res.json(dtos);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/clients/:id/deliverables
 * Returns deliverables for a client.
 */
router.get('/:id/deliverables', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const auth = req.auth!;
    const id = req.params.id as string;

    // Client scope check
    if (auth.type === 'client' && auth.clientRecordId !== id) {
      throw new PortalError('AUTH_ACCESS_DENIED', 403);
    }

    const delivs = await db
      .select()
      .from(schema.deliverables)
      .where(eq(schema.deliverables.clientRecordId, id));

    const dtos: DeliverableDTO[] = delivs.map((d) => ({
      id: d.id,
      type: d.type,
      label: d.label,
      fileName: d.fileName,
      fileSize: d.fileSize,
      mimeType: d.mimeType,
      source: d.source,
      generatedAt: d.generatedAt.toISOString(),
    }));

    res.json(dtos);
  } catch (error) {
    next(error);
  }
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function mapClientToDTO(client: typeof schema.clientRecords.$inferSelect): ClientRecordDTO {
  return {
    id: client.id,
    name: client.name,
    sector: client.sector,
    activePipeline: client.activePipeline,
    pipelineStatus: client.pipelineStatus,
    deliverableCount: client.deliverableCount,
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
  };
}

export default router;
