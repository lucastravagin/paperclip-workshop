import { loadConfig } from '../config.js';
import { logger } from './logger.js';

const TIMEOUT_MS = 30_000;
const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000;

// ── Paperclip API Types ──────────────────────────────────────────────────────

export interface PaperclipIssue {
  id: string;
  title: string;
  description?: string;
  status: string;
  parentId?: string | null;
  assignee?: string;
  assigneeAgentId?: string | null;
  project?: string;
  labels?: string[];
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
}

export interface PaperclipComment {
  id: string;
  body: string;
  author: string;
  createdAt: string;
  attachments?: PaperclipAttachment[];
}

export interface PaperclipAttachment {
  id: string;
  fileName: string;
  url: string;
  mimeType: string;
  size: number;
}

// ── HTTP Client ──────────────────────────────────────────────────────────────

async function fetchWithRetry(url: string, retries = MAX_RETRIES): Promise<Response> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      // Retry on 5xx
      if (response.status >= 500 && attempt < retries - 1) {
        const backoff = INITIAL_BACKOFF_MS * Math.pow(2, attempt);
        logger.warn('PAPERCLIP_RETRY', `Retrying ${url} after ${response.status} (attempt ${attempt + 1})`, {
          service: 'paperclip',
        });
        await new Promise((resolve) => setTimeout(resolve, backoff));
        continue;
      }

      return response;
    } catch (error) {
      lastError = error as Error;
      if (attempt < retries - 1) {
        const backoff = INITIAL_BACKOFF_MS * Math.pow(2, attempt);
        logger.warn('PAPERCLIP_RETRY', `Retrying ${url} after error: ${lastError.message} (attempt ${attempt + 1})`, {
          service: 'paperclip',
        });
        await new Promise((resolve) => setTimeout(resolve, backoff));
      }
    }
  }

  throw lastError || new Error(`Failed to fetch ${url}`);
}

function getBaseUrl(): string {
  return loadConfig().paperclipApiUrl.replace(/\/+$/, '');
}

// ── Public API ───────────────────────────────────────────────────────────────

export async function getCompanyIssues(companySlug: string): Promise<PaperclipIssue[]> {
  const url = `${getBaseUrl()}/companies/${companySlug}/issues`;
  const response = await fetchWithRetry(url);

  if (!response.ok) {
    throw new Error(`Paperclip API error: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<PaperclipIssue[]>;
}

export async function getSubIssues(issueId: string): Promise<PaperclipIssue[]> {
  const url = `${getBaseUrl()}/issues/${issueId}/sub-issues`;
  const response = await fetchWithRetry(url);

  if (!response.ok) {
    throw new Error(`Paperclip API error: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<PaperclipIssue[]>;
}

export async function getComments(issueId: string): Promise<PaperclipComment[]> {
  const url = `${getBaseUrl()}/issues/${issueId}/comments`;
  const response = await fetchWithRetry(url);

  if (!response.ok) {
    throw new Error(`Paperclip API error: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<PaperclipComment[]>;
}

export async function getIssue(issueId: string): Promise<PaperclipIssue> {
  const url = `${getBaseUrl()}/issues/${issueId}`;
  const response = await fetchWithRetry(url);

  if (!response.ok) {
    throw new Error(`Paperclip API error: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<PaperclipIssue>;
}

export async function ping(): Promise<boolean> {
  try {
    const url = `${getBaseUrl()}/health`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    return response.ok;
  } catch {
    return false;
  }
}
