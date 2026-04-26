import type { ErrorResponse } from '../../shared/types.js';

const AUTH_TOKEN_KEY = 'a360_jwt';

function getJwt(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setJwt(token: string): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearJwt(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

function getShareToken(): string | null {
  const match = window.location.pathname.match(/^\/share\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };

  const jwt = getJwt();
  if (jwt) {
    headers['Authorization'] = `Bearer ${jwt}`;
  }

  return headers;
}

function appendShareToken(path: string): string {
  const shareToken = getShareToken();
  if (!shareToken) return path;
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}token=${shareToken}`;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    clearJwt();
    window.location.href = '/login';
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (!res.ok) {
    let message = 'Erro interno do servidor. Tente novamente.';
    try {
      const body: ErrorResponse = await res.json();
      if (body.error?.message) {
        message = body.error.message;
      }
    } catch {
      // use default message
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json();
}

export async function get<T>(path: string): Promise<T> {
  const url = appendShareToken(path);
  const res = await fetch(url, {
    method: 'GET',
    headers: buildHeaders(),
  });
  return handleResponse<T>(res);
}

export async function post<T>(path: string, body?: unknown): Promise<T> {
  const url = appendShareToken(path);
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(),
    body: body ? JSON.stringify(body) : undefined,
  });
  return handleResponse<T>(res);
}

export async function del<T>(path: string): Promise<T> {
  const url = appendShareToken(path);
  const res = await fetch(url, {
    method: 'DELETE',
    headers: buildHeaders(),
  });
  return handleResponse<T>(res);
}

export async function getBlob(path: string): Promise<Blob> {
  const url = appendShareToken(path);
  const headers: Record<string, string> = {};
  const jwt = getJwt();
  if (jwt) {
    headers['Authorization'] = `Bearer ${jwt}`;
  }

  const res = await fetch(url, {
    method: 'GET',
    headers,
  });

  if (res.status === 401) {
    clearJwt();
    window.location.href = '/login';
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  if (!res.ok) {
    throw new Error('Erro ao baixar arquivo. Tente novamente.');
  }

  return res.blob();
}

export const api = { get, post, delete: del, getBlob };
