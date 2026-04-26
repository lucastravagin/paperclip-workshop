import { Router } from 'express';
import { createOperator, login } from '../services/auth-service.js';
import { requireOperator } from '../middleware/auth.js';
import { PortalError } from '../middleware/error-handler.js';
import type { LoginRequest, LoginResponse } from '../../shared/types.js';

const router = Router();

/**
 * POST /api/auth/login
 * Authenticates an operator and returns a JWT token.
 */
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body as LoginRequest;

    if (!username?.trim() || !password) {
      throw new PortalError('VALIDATION_ERROR', 400, 'Dados inválidos: usuário e senha são obrigatórios.');
    }

    const result = await login(username.trim(), password);

    const response: LoginResponse = {
      token: result.token,
      operator: result.operator,
    };

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/operators
 * Creates a new operator. Requires operator authentication.
 */
router.post('/operators', requireOperator, async (req, res, next) => {
  try {
    const { username, password, displayName } = req.body as {
      username: string;
      password: string;
      displayName: string;
    };

    if (!username?.trim() || !password || !displayName?.trim()) {
      throw new PortalError(
        'VALIDATION_ERROR',
        400,
        'Dados inválidos: usuário, senha e nome de exibição são obrigatórios.',
      );
    }

    const operator = await createOperator(username.trim(), password, displayName.trim());
    res.status(201).json(operator);
  } catch (error) {
    next(error);
  }
});

export default router;
