import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { eq, desc } from 'drizzle-orm';
import { requireOperator } from '../middleware/auth.js';
import { PortalError } from '../middleware/error-handler.js';
import { getDb } from '../db/client.js';
import { deliverables, clientRecords } from '../db/schema.js';
import { deployLandingPage, isAvailable } from '../lib/vercel-client.js';
import { loadConfig } from '../config.js';
import { logger } from '../lib/logger.js';

const router = Router();

// In-memory deploy status cache (keyed by clientRecordId)
const deployStatus = new Map<
  string,
  { deployed: boolean; url?: string; projectId?: string; deploymentId?: string; deployedAt?: string }
>();

/**
 * GET /api/deploy/available
 * Check if Vercel deployment is configured.
 */
router.get('/available', (_req, res) => {
  res.json({ available: isAvailable() });
});

/**
 * POST /api/deploy/:clientId/lp
 * Deploy the client's landing page to Vercel.
 */
router.post('/:clientId/lp', requireOperator, async (req, res, next) => {
  try {
    const clientId = req.params.clientId as string;
    const logCtx = { service: 'deploy', clientRecordId: clientId, operatorId: req.auth?.operatorId };

    if (!isAvailable()) {
      throw new PortalError('CONFIG_MISSING_VARS', 503, 'Deploy indisponível: VERCEL_TOKEN não configurado.');
    }

    // Fetch client record
    const db = getDb();
    const [client] = await db
      .select()
      .from(clientRecords)
      .where(eq(clientRecords.id, clientId))
      .limit(1);

    if (!client) {
      throw new PortalError('RESOURCE_NOT_FOUND', 404, 'Cliente não encontrado.');
    }

    // Find the latest landing-page HTML deliverable
    const allDeliverables = await db
      .select()
      .from(deliverables)
      .where(eq(deliverables.clientRecordId, clientId))
      .orderBy(desc(deliverables.generatedAt));

    const lpRecord = allDeliverables.find(
      (d) => d.type === 'landing-page' && (d.mimeType === 'text/html' || d.fileName.endsWith('.html')),
    );

    let html: string | null = null;

    if (lpRecord) {
      // Read HTML from storage
      const config = loadConfig();
      const filePath = path.isAbsolute(lpRecord.storagePath)
        ? lpRecord.storagePath
        : path.resolve(config.storagePath, lpRecord.storagePath);

      // Also try relative to project root
      const candidates = [
        filePath,
        path.resolve(lpRecord.storagePath),
      ];

      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
          html = fs.readFileSync(candidate, 'utf-8');
          break;
        }
      }

      if (!html) {
        logger.warn('DEPLOY_FILE_MISSING', `Arquivo LP não encontrado: ${lpRecord.storagePath}`, logCtx);
      }
    }

    if (!html) {
      throw new PortalError(
        'FILE_NOT_FOUND',
        404,
        'Landing page não encontrada. Gere o entregável "Landing Page" primeiro.',
      );
    }

    // Deploy to Vercel
    const result = await deployLandingPage({
      html,
      projectName: client.name,
      clientName: client.name,
    });

    if (!result.ok) {
      logger.error('DEPLOY_FAILED', result.error ?? 'Erro desconhecido', logCtx);
      throw new PortalError('INTERNAL_ERROR', 502, result.error ?? 'Erro ao publicar landing page.');
    }

    // Cache deploy status
    deployStatus.set(clientId, {
      deployed: true,
      url: result.url,
      projectId: result.projectId,
      deploymentId: result.deploymentId,
      deployedAt: new Date().toISOString(),
    });

    logger.info('DEPLOY_SUCCESS', `LP publicada: ${result.url}`, logCtx);

    res.json({
      url: result.url,
      projectId: result.projectId,
      deploymentId: result.deploymentId,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/deploy/:clientId/status
 * Get deployment status for a client.
 */
router.get('/:clientId/status', requireOperator, (req, res) => {
  const clientId = req.params.clientId as string;
  const status = deployStatus.get(clientId);

  if (!status) {
    return res.json({ deployed: false });
  }

  res.json(status);
});

export default router;
