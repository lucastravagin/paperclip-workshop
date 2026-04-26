import type { Request, Response, NextFunction } from 'express';
import { logger } from '../lib/logger.js';
import { ERROR_MESSAGES } from '../../shared/constants.js';
import type { ErrorResponse } from '../../shared/types.js';

export class PortalError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message?: string,
    public readonly details?: string,
  ) {
    super(message || ERROR_MESSAGES[code] || ERROR_MESSAGES.INTERNAL_ERROR);
    this.name = 'PortalError';
  }
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const isPortalError = err instanceof PortalError;

  const code = isPortalError ? err.code : 'INTERNAL_ERROR';
  const statusCode = isPortalError ? err.statusCode : 500;
  const userMessage = isPortalError
    ? err.message
    : ERROR_MESSAGES.INTERNAL_ERROR;

  // Log structured error
  logger.error(
    code,
    err.message,
    {
      service: 'http',
      requestId: (req as unknown as Record<string, unknown>).requestId as string | undefined,
    },
    err,
  );

  const body: ErrorResponse = {
    error: {
      code,
      message: userMessage,
      ...(process.env.NODE_ENV !== 'production' && { details: err.stack }),
    },
  };

  res.status(statusCode).json(body);
}
