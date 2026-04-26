import { useState, useCallback, useEffect } from 'react';
import { api, setJwt, clearJwt } from '../api/client';
import type { LoginResponse } from '../../shared/types.js';

const AUTH_TOKEN_KEY = 'a360_jwt';

export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return !!localStorage.getItem(AUTH_TOKEN_KEY);
  });
  const [operator, setOperator] = useState<LoginResponse['operator'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    setIsAuthenticated(!!token);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<LoginResponse>('/api/auth/login', { username, password });
      setJwt(res.token);
      setOperator(res.operator);
      setIsAuthenticated(true);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao fazer login.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    clearJwt();
    setIsAuthenticated(false);
    setOperator(null);
  }, []);

  return { isAuthenticated, operator, loading, error, login, logout };
}
