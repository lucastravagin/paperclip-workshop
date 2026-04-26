import { createHash } from 'crypto';
import { loadConfig } from '../config.js';
import { logger } from './logger.js';

// ── Types ────────────────────────────────────────────────────────────────────

export interface DeployResult {
  ok: boolean;
  url?: string;
  projectId?: string;
  deploymentId?: string;
  error?: string;
}

interface AddDomainResult {
  ok: boolean;
  dnsRecords?: Record<string, unknown>[];
  error?: string;
}

interface VercelFile {
  file: string;
  sha: string;
  size: number;
  data: string;
}

interface VercelDeploymentResponse {
  id: string;
  url: string;
  readyState?: string;
  projectId?: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function getToken(): string | null {
  const config = loadConfig();
  return config.vercelToken;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildFileEntry(content: string, filePath: string): VercelFile {
  const sha = createHash('sha1').update(content).digest('hex');
  const data = Buffer.from(content, 'utf-8').toString('base64');
  return {
    file: filePath,
    sha,
    size: Buffer.byteLength(content, 'utf-8'),
    data,
  };
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Check if Vercel integration is configured (token present).
 */
export function isAvailable(): boolean {
  return !!getToken();
}

/**
 * Deploy a single HTML file as a static site to Vercel.
 */
export async function deployLandingPage(params: {
  html: string;
  projectName: string;
  clientName: string;
}): Promise<DeployResult> {
  const token = getToken();
  if (!token) {
    return { ok: false, error: 'VERCEL_TOKEN não configurado.' };
  }

  const projectSlug = `lp-${slugify(params.projectName)}`;
  const logCtx = { service: 'vercel', clientRecordId: projectSlug };

  try {
    const indexFile = buildFileEntry(params.html, 'index.html');

    const payload = {
      name: projectSlug,
      files: [indexFile],
      target: 'production',
      projectSettings: {
        framework: null,
        outputDirectory: '.',
      },
    };

    logger.info('VERCEL_DEPLOY_START', `Iniciando deploy: ${projectSlug}`, logCtx);

    const res = await fetch('https://api.vercel.com/v13/deployments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const body = await res.text();
      logger.error('VERCEL_DEPLOY_FAILED', `Vercel API ${res.status}: ${body}`, logCtx);
      return { ok: false, error: `Vercel API retornou ${res.status}: ${body}` };
    }

    const data = (await res.json()) as VercelDeploymentResponse;

    const url = data.url.startsWith('https://') ? data.url : `https://${data.url}`;

    logger.info('VERCEL_DEPLOY_OK', `Deploy concluído: ${url}`, logCtx);

    return {
      ok: true,
      url,
      projectId: data.projectId ?? undefined,
      deploymentId: data.id,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('VERCEL_DEPLOY_ERROR', message, logCtx, err instanceof Error ? err : undefined);
    return { ok: false, error: `Erro ao conectar com Vercel: ${message}` };
  }
}

/**
 * Add a custom domain to a Vercel project.
 */
export async function addDomain(
  projectId: string,
  domain: string,
): Promise<AddDomainResult> {
  const token = getToken();
  if (!token) {
    return { ok: false, error: 'VERCEL_TOKEN não configurado.' };
  }

  const logCtx = { service: 'vercel' };

  try {
    const res = await fetch(
      `https://api.vercel.com/v10/projects/${projectId}/domains`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: domain }),
      },
    );

    if (!res.ok) {
      const body = await res.text();
      logger.error('VERCEL_DOMAIN_FAILED', `Vercel domain API ${res.status}: ${body}`, logCtx);
      return { ok: false, error: `Vercel API retornou ${res.status}: ${body}` };
    }

    const data = (await res.json()) as { verification?: Record<string, unknown>[] };

    logger.info('VERCEL_DOMAIN_OK', `Domínio ${domain} adicionado ao projeto ${projectId}`, logCtx);

    return {
      ok: true,
      dnsRecords: data.verification ?? [],
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('VERCEL_DOMAIN_ERROR', message, logCtx, err instanceof Error ? err : undefined);
    return { ok: false, error: `Erro ao adicionar domínio: ${message}` };
  }
}
