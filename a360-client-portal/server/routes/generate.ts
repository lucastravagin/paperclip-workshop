import { Router } from 'express';
import { generateStandard, generateAdhoc, getStatus, generationEvents } from '../services/generation-service.js';
import type { GenerationEvent } from '../services/generation-service.js';
import { requireOperator } from '../middleware/auth.js';
import { PortalError } from '../middleware/error-handler.js';
import type { GenerationRequest } from '../../shared/types.js';

const router = Router();

/**
 * POST /api/generate/:clientId
 * Starts a deliverable generation job. Requires operator auth.
 */
router.post('/:clientId', requireOperator, async (req, res, next) => {
  try {
    const clientId = req.params.clientId as string;
    const auth = req.auth!;
    const body = req.body as GenerationRequest & { adhoc?: boolean; description?: string };

    if (body.adhoc && body.description) {
      // Ad-hoc generation via Anthropic
      const result = await generateAdhoc({
        clientRecordId: clientId,
        description: body.description,
        operatorId: auth.operatorId!,
      });

      return res.json({
        jobId: result.jobId,
        content: result.content,
      });
    }

    if (!body.deliverableTypes?.length) {
      throw new PortalError(
        'VALIDATION_ERROR',
        400,
        'Dados inválidos: tipos de entregáveis são obrigatórios.',
      );
    }

    // Standard generation via CLI
    const result = await generateStandard({
      clientRecordId: clientId as string,
      deliverableTypes: body.deliverableTypes,
      operatorId: auth.operatorId!,
    });

    res.status(202).json(result);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/generate/:jobId/status
 * Returns the status of a generation job.
 */
router.get('/:jobId/status', requireOperator, async (req, res, next) => {
  try {
    const jobId = req.params.jobId as string;
    const status = getStatus(jobId);

    if (!status) {
      throw new PortalError('RESOURCE_NOT_FOUND', 404);
    }

    res.json(status);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/generate/:jobId/stream
 * Server-Sent Events stream for real-time generation progress.
 */
router.get('/:jobId/stream', requireOperator, (req, res) => {
  const jobId = req.params.jobId as string;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Send initial keepalive
  res.write(': connected\n\n');

  const handler = (event: GenerationEvent) => {
    if (event.jobId === jobId) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
      if (event.type === 'job_complete') {
        // Give client time to process the final event before closing
        setTimeout(() => {
          res.end();
        }, 500);
      }
    }
  };

  generationEvents.on('progress', handler);

  req.on('close', () => {
    generationEvents.off('progress', handler);
  });
});

export default router;
