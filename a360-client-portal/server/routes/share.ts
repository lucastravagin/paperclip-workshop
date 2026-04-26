import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { eq } from 'drizzle-orm';
import {
  createShareLink,
  validateShareToken,
  revokeShareLink,
  listShareLinks,
} from '../services/auth-service.js';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { requireAuth, requireOperator } from '../middleware/auth.js';
import { PortalError } from '../middleware/error-handler.js';
import type { CreateShareLinkRequest, ShareLinkDTO } from '../../shared/types.js';

const router = Router();

/**
 * POST /api/share
 * Creates a new share link. Requires operator auth.
 */
router.post('/', requireOperator, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const body = req.body as CreateShareLinkRequest;

    if (!body.clientRecordId) {
      throw new PortalError('VALIDATION_ERROR', 400, 'Dados inválidos: clientRecordId é obrigatório.');
    }

    const link = await createShareLink({
      clientRecordId: body.clientRecordId,
      expiresInDays: body.expiresInDays,
      allowedDeliverableTypes: body.allowedDeliverableTypes,
      chatEnabled: body.chatEnabled,
      createdBy: auth.operatorId!,
    });

    res.status(201).json({
      id: link.id,
      clientRecordId: link.clientRecordId,
      token: link.token,
      allowedTypes: link.allowedTypes,
      chatEnabled: link.chatEnabled,
      expiresAt: link.expiresAt.toISOString(),
      revokedAt: null,
      createdAt: link.createdAt.toISOString(),
      accessCount: 0,
    } satisfies ShareLinkDTO);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/share/:token
 * Accesses a share link. Resolves the token, logs access, returns client data.
 * No auth required — the token IS the auth.
 */
router.get('/:token', async (req, res, next) => {
  try {
    const { token } = req.params;
    const db = getDb();

    // Validate the token
    const shareLink = await validateShareToken(token);
    if (!shareLink) {
      throw new PortalError('AUTH_SHARE_LINK_EXPIRED', 403);
    }

    // Log access
    await db.insert(schema.shareLinkAccesses).values({
      id: uuidv4(),
      shareLinkId: shareLink.id,
      accessedAt: new Date(),
      ipAddress: req.ip || req.socket.remoteAddress || null,
      userAgent: req.headers['user-agent'] || null,
    });

    // Get client data
    const [client] = await db
      .select()
      .from(schema.clientRecords)
      .where(eq(schema.clientRecords.id, shareLink.clientRecordId))
      .limit(1);

    if (!client) {
      throw new PortalError('RESOURCE_NOT_FOUND', 404);
    }

    res.json({
      clientRecordId: shareLink.clientRecordId,
      clientName: client.name,
      clientSector: client.sector,
      allowedTypes: shareLink.allowedTypes,
      chatEnabled: shareLink.chatEnabled,
      expiresAt: shareLink.expiresAt.toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/share/links/:clientId
 * Lists share links for a client. Requires operator auth.
 */
router.get('/links/:clientId', requireOperator, async (req, res, next) => {
  try {
    const clientId = req.params.clientId as string;
    const links = await listShareLinks(clientId);

    const dtos: ShareLinkDTO[] = links.map((link) => ({
      id: link.id,
      clientRecordId: link.clientRecordId,
      token: link.token,
      allowedTypes: link.allowedTypes,
      chatEnabled: link.chatEnabled,
      expiresAt: link.expiresAt.toISOString(),
      revokedAt: link.revokedAt?.toISOString() ?? null,
      createdAt: link.createdAt.toISOString(),
      accessCount: link.accessCount,
    }));

    res.json(dtos);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/share/:id
 * Revokes a share link. Requires operator auth.
 */
router.delete('/:id', requireOperator, async (req, res, next) => {
  try {
    const id = req.params.id as string;
    await revokeShareLink(id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
