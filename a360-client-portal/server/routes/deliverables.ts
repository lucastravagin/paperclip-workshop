import { Router } from 'express';
import { serveFile, getDeliverableWithAccess } from '../services/file-service.js';
import { requireAuth } from '../middleware/auth.js';
import { PortalError } from '../middleware/error-handler.js';

const router = Router();

/**
 * GET /api/deliverables/:id/file
 * Downloads a deliverable file.
 */
router.get('/:id/file', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = req.params.id as string;

    // Check access
    const deliverable = await getDeliverableWithAccess(id, auth);
    if (!deliverable) {
      throw new PortalError('FILE_NOT_FOUND', 404);
    }

    const file = await serveFile(id, 'download');
    if (!file) {
      throw new PortalError('FILE_NOT_FOUND', 404);
    }

    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', file.contentDisposition);
    res.setHeader('Content-Length', file.size);

    if (file.renderedHtml) {
      res.send(file.renderedHtml);
    } else {
      file.stream.pipe(res);
    }
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/deliverables/:id/preview
 * Serves a deliverable for inline preview.
 */
router.get('/:id/preview', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const id = req.params.id as string;

    // Check access
    const deliverable = await getDeliverableWithAccess(id, auth);
    if (!deliverable) {
      throw new PortalError('FILE_NOT_FOUND', 404);
    }

    const file = await serveFile(id, 'preview');
    if (!file) {
      throw new PortalError('FILE_NOT_FOUND', 404);
    }

    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', file.contentDisposition);

    if (file.renderedHtml) {
      res.send(file.renderedHtml);
    } else {
      res.setHeader('Content-Length', file.size);
      file.stream.pipe(res);
    }
  } catch (error) {
    next(error);
  }
});

export default router;
