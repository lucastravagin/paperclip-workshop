import { Router } from 'express';
import { syncAll, getStatus } from '../services/sync-service.js';
import { requireOperator } from '../middleware/auth.js';

const router = Router();

/**
 * POST /api/sync/trigger
 * Forces a full sync with Paperclip. Requires operator auth.
 */
router.post('/trigger', requireOperator, async (_req, res, next) => {
  try {
    const result = await syncAll();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/sync/status
 * Returns the status of the last sync.
 */
router.get('/status', async (_req, res, next) => {
  try {
    const status = await getStatus();
    res.json({
      lastSyncAt: status.lastSyncAt?.toISOString() ?? null,
      isRunning: status.isRunning,
      lastSyncSuccess: status.lastSyncResult?.success ?? null,
      nextSyncAt: status.nextSyncAt?.toISOString() ?? null,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
