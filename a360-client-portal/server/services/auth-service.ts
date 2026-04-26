import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { eq, and, isNull } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { loadConfig } from '../config.js';
import { logger } from '../lib/logger.js';
import type { AuthContext } from '../../shared/types.js';

const BCRYPT_ROUNDS = 12;
const JWT_EXPIRY = '24h';

// ── Operator Management ──────────────────────────────────────────────────────

export async function createOperator(
  username: string,
  password: string,
  displayName: string,
): Promise<{ id: string; username: string; displayName: string }> {
  const db = getDb();
  const config = loadConfig();

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const id = uuidv4();
  const now = new Date();

  await db.insert(schema.operators).values({
    id,
    username,
    passwordHash,
    displayName,
    createdAt: now,
    updatedAt: now,
  });

  logger.info('OPERATOR_CREATED', `Operador ${username} criado`, {
    service: 'auth',
    operatorId: id,
  });

  return { id, username, displayName };
}

export async function login(
  username: string,
  password: string,
): Promise<{ token: string; operator: { id: string; username: string; displayName: string } }> {
  const db = getDb();
  const config = loadConfig();

  const [operator] = await db
    .select()
    .from(schema.operators)
    .where(eq(schema.operators.username, username))
    .limit(1);

  if (!operator) {
    throw new AuthError('AUTH_INVALID_CREDENTIALS', 401);
  }

  const valid = await bcrypt.compare(password, operator.passwordHash);
  if (!valid) {
    throw new AuthError('AUTH_INVALID_CREDENTIALS', 401);
  }

  const token = jwt.sign(
    { operatorId: operator.id, username: operator.username },
    config.portalSecret,
    { expiresIn: JWT_EXPIRY },
  );

  logger.info('OPERATOR_LOGIN', `Operador ${username} autenticado`, {
    service: 'auth',
    operatorId: operator.id,
  });

  return {
    token,
    operator: {
      id: operator.id,
      username: operator.username,
      displayName: operator.displayName,
    },
  };
}

// ── Share Link Management ────────────────────────────────────────────────────

export async function createShareLink(params: {
  clientRecordId: string;
  expiresInDays?: number;
  allowedDeliverableTypes?: string[];
  chatEnabled?: boolean;
  createdBy: string;
}): Promise<{
  id: string;
  token: string;
  clientRecordId: string;
  allowedTypes: string[] | null;
  chatEnabled: boolean;
  expiresAt: Date;
  createdAt: Date;
}> {
  const db = getDb();
  const config = loadConfig();

  const id = uuidv4();
  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresInDays = params.expiresInDays ?? config.shareLinkExpiryDays;
  const expiresAt = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);
  const chatEnabled = params.chatEnabled ?? true;
  const allowedTypes = params.allowedDeliverableTypes ?? null;

  await db.insert(schema.shareLinks).values({
    id,
    clientRecordId: params.clientRecordId,
    token,
    allowedTypes: allowedTypes ? JSON.stringify(allowedTypes) : null,
    chatEnabled,
    expiresAt,
    revokedAt: null,
    createdBy: params.createdBy,
    createdAt: now,
  });

  logger.info('SHARE_LINK_CREATED', `Share link criado para cliente ${params.clientRecordId}`, {
    service: 'auth',
    clientRecordId: params.clientRecordId,
    operatorId: params.createdBy,
    shareLinkId: id,
  });

  return {
    id,
    token,
    clientRecordId: params.clientRecordId,
    allowedTypes,
    chatEnabled,
    expiresAt,
    createdAt: now,
  };
}

export async function validateShareToken(token: string): Promise<{
  id: string;
  clientRecordId: string;
  allowedTypes: string[] | null;
  chatEnabled: boolean;
  expiresAt: Date;
} | null> {
  const db = getDb();

  const [link] = await db
    .select()
    .from(schema.shareLinks)
    .where(
      and(
        eq(schema.shareLinks.token, token),
        isNull(schema.shareLinks.revokedAt),
      ),
    )
    .limit(1);

  if (!link) return null;

  // Check expiration
  if (link.expiresAt < new Date()) {
    return null;
  }

  return {
    id: link.id,
    clientRecordId: link.clientRecordId,
    allowedTypes: link.allowedTypes ? JSON.parse(link.allowedTypes) : null,
    chatEnabled: link.chatEnabled,
    expiresAt: link.expiresAt,
  };
}

export async function revokeShareLink(id: string): Promise<void> {
  const db = getDb();

  await db
    .update(schema.shareLinks)
    .set({ revokedAt: new Date() })
    .where(eq(schema.shareLinks.id, id));

  logger.info('SHARE_LINK_REVOKED', `Share link ${id} revogado`, {
    service: 'auth',
    shareLinkId: id,
  });
}

export async function listShareLinks(clientRecordId: string): Promise<Array<{
  id: string;
  clientRecordId: string;
  token: string;
  allowedTypes: string[] | null;
  chatEnabled: boolean;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  accessCount: number;
}>> {
  const db = getDb();

  const links = await db
    .select()
    .from(schema.shareLinks)
    .where(eq(schema.shareLinks.clientRecordId, clientRecordId));

  const result = [];
  for (const link of links) {
    const accesses = await db
      .select()
      .from(schema.shareLinkAccesses)
      .where(eq(schema.shareLinkAccesses.shareLinkId, link.id));

    result.push({
      id: link.id,
      clientRecordId: link.clientRecordId,
      token: link.token,
      allowedTypes: link.allowedTypes ? JSON.parse(link.allowedTypes) : null,
      chatEnabled: link.chatEnabled,
      expiresAt: link.expiresAt,
      revokedAt: link.revokedAt,
      createdAt: link.createdAt,
      accessCount: accesses.length,
    });
  }

  return result;
}

// ── JWT Verification ─────────────────────────────────────────────────────────

export function verifyJwt(token: string): { operatorId: string; username: string } | null {
  try {
    const config = loadConfig();
    const payload = jwt.verify(token, config.portalSecret) as {
      operatorId: string;
      username: string;
    };
    return payload;
  } catch {
    return null;
  }
}

// ── Auth Error ───────────────────────────────────────────────────────────────

import { PortalError } from '../middleware/error-handler.js';

class AuthError extends PortalError {
  constructor(code: string, statusCode: number) {
    super(code, statusCode);
  }
}
