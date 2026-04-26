import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { sendMessage, getHistory } from '../services/chat-service.js';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { PortalError } from '../middleware/error-handler.js';
import { DELIVERABLE_LABELS } from '../../shared/constants.js';
import type { ChatRequest } from '../../shared/types.js';

const router = Router();

/**
 * POST /api/chat/:clientId/message
 * Sends a message in the chat for a specific client.
 */
router.post('/:clientId/message', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const clientId = req.params.clientId as string;

    // Client scope check
    if (auth.type === 'client') {
      if (auth.clientRecordId !== clientId) {
        throw new PortalError('AUTH_ACCESS_DENIED', 403);
      }
      if (!auth.permissions.canChat) {
        throw new PortalError('CHAT_UNAVAILABLE', 403, 'Chat não habilitado para este link.');
      }
    }

    const { message, sessionId } = req.body as ChatRequest;

    if (!message?.trim()) {
      throw new PortalError('VALIDATION_ERROR', 400, 'Dados inválidos: mensagem é obrigatória.');
    }

    const result = await sendMessage({
      clientRecordId: clientId,
      sessionId,
      message: message.trim(),
      actorType: auth.type,
      actorId: auth.type === 'operator' ? auth.operatorId : auth.shareToken,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/chat/:clientId/history
 * Returns chat history for a client.
 */
router.get('/:clientId/history', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const clientId = req.params.clientId as string;

    // Client scope check
    if (auth.type === 'client' && auth.clientRecordId !== clientId) {
      throw new PortalError('AUTH_ACCESS_DENIED', 403);
    }

    const sessionId = req.query.sessionId as string | undefined;

    if (!sessionId) {
      // Return all sessions for this client
      const db = getDb();
      const sessions = await db
        .select()
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.clientRecordId, clientId));

      return res.json(sessions.map((s) => ({
        id: s.id,
        messageCount: s.messageCount,
        createdAt: s.createdAt.toISOString(),
        lastMessageAt: s.lastMessageAt?.toISOString() ?? null,
      })));
    }

    const messages = await getHistory(sessionId);
    res.json(messages);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/chat/:clientId/suggestions
 * Returns suggested questions based on available deliverables.
 */
router.get('/:clientId/suggestions', requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth!;
    const clientId = req.params.clientId as string;

    // Client scope check
    if (auth.type === 'client' && auth.clientRecordId !== clientId) {
      throw new PortalError('AUTH_ACCESS_DENIED', 403);
    }

    const db = getDb();
    const delivs = await db
      .select()
      .from(schema.deliverables)
      .where(eq(schema.deliverables.clientRecordId, clientId));

    const types = [...new Set(delivs.map((d) => d.type))];

    const suggestions: string[] = [];

    if (types.length > 0) {
      suggestions.push('Quais são os principais pontos dos entregáveis gerados?');
    }

    if (types.includes('briefing-prospect') || types.includes('mapeamento-nicho')) {
      suggestions.push('Resuma o perfil do cliente e seu nicho de mercado.');
    }

    if (types.includes('pitch-deck-pptx') || types.includes('pitch-deck-pdf')) {
      suggestions.push('Quais são os diferenciais apresentados no pitch deck?');
    }

    if (types.includes('proposta-comercial')) {
      suggestions.push('Quais são os valores e condições da proposta comercial?');
    }

    if (types.includes('landing-page')) {
      suggestions.push('Qual é a estrutura e CTA da landing page?');
    }

    if (types.includes('gtm-strategy')) {
      suggestions.push('Qual é a estratégia de go-to-market recomendada?');
    }

    if (suggestions.length === 0) {
      suggestions.push(
        'Ainda não há entregáveis indexados para este cliente.',
        'Solicite uma sincronização ou geração de entregáveis.',
      );
    }

    res.json({ suggestions });
  } catch (error) {
    next(error);
  }
});

export default router;
