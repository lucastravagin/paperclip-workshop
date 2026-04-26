import type { Request, Response, NextFunction } from 'express';
import { verifyJwt, validateShareToken } from '../services/auth-service.js';
import { PortalError } from './error-handler.js';
import type { AuthContext } from '../../shared/types.js';

// Extend Express Request to include auth context
declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Auth middleware: extracts JWT from Authorization header or share token from query/path.
 * Sets req.auth with the resolved AuthContext.
 * Does NOT reject unauthenticated requests — downstream handlers decide.
 */
export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Try JWT from Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const payload = verifyJwt(token);
      if (payload) {
        req.auth = {
          type: 'operator',
          operatorId: payload.operatorId,
          permissions: {
            canViewAllClients: true,
            canGenerateDeliverables: true,
            canManageShareLinks: true,
            canChat: true,
          },
        };
        return next();
      }
    }

    // Try share token from query param
    const shareToken =
      (req.query.token as string) ||
      (req.params.token as string);

    if (shareToken) {
      const shareLink = await validateShareToken(shareToken);
      if (shareLink) {
        req.auth = {
          type: 'client',
          shareToken,
          clientRecordId: shareLink.clientRecordId,
          permissions: {
            canViewAllClients: false,
            canGenerateDeliverables: false,
            canManageShareLinks: false,
            canChat: shareLink.chatEnabled,
            chatClientScope: shareLink.clientRecordId,
          },
        };
        return next();
      }
    }

    // No valid auth — continue without auth context
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Requires any authenticated user (operator or client).
 */
export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.auth) {
    return next(new PortalError('AUTH_ACCESS_DENIED', 401, 'Autenticação necessária.'));
  }
  next();
}

/**
 * Requires operator-level authentication.
 */
export function requireOperator(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.auth || req.auth.type !== 'operator') {
    return next(
      new PortalError('AUTH_ACCESS_DENIED', 403, 'Você não tem permissão para acessar este recurso.'),
    );
  }
  next();
}
