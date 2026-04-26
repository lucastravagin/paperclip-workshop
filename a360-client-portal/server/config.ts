import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env from the project root (a360-client-portal/)
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

export interface PortalConfig {
  // Obrigatórias
  paperclipApiUrl: string;
  anthropicApiKey: string;
  portalSecret: string;

  // Opcionais com defaults
  portalPort: number;
  companySlug: string;
  storagePath: string;
  syncIntervalMs: number;
  shareLinkExpiryDays: number;
  anthropicModel: string;

  // Gemini (opcional — null quando ausente)
  geminiApiKey: string | null;
  geminiModel: string;
  geminiSlideDelayMs: number;

  // Geração de entregáveis
  generationOutputDir: string;

  // Vercel (opcional — null quando ausente)
  vercelToken: string | null;
}

const REQUIRED_VARS = [
  'PAPERCLIP_API_URL',
  'ANTHROPIC_API_KEY',
  'PORTAL_SECRET',
] as const;

const DEFAULTS = {
  PORTAL_PORT: 3200,
  COMPANY_SLUG: 'a360-company',
  STORAGE_PATH: './storage',
  SYNC_INTERVAL_MS: 300_000,
  SHARE_LINK_EXPIRY_DAYS: 30,
  ANTHROPIC_MODEL: 'claude-sonnet-4-20250514',
  GEMINI_MODEL: 'gemini-2.0-flash-preview-image-generation',
  GEMINI_SLIDE_DELAY_MS: 1000,
  GENERATION_OUTPUT_DIR: 'storage/entregaveis',
} as const;

export function loadConfig(env: Record<string, string | undefined> = process.env): PortalConfig {
  const missing = REQUIRED_VARS.filter((key) => !env[key]?.trim());

  if (missing.length > 0) {
    throw new Error(
      `Variáveis de ambiente obrigatórias não configuradas: ${missing.join(', ')}`
    );
  }

  return {
    paperclipApiUrl: env.PAPERCLIP_API_URL!.trim(),
    anthropicApiKey: env.ANTHROPIC_API_KEY!.trim(),
    portalSecret: env.PORTAL_SECRET!.trim(),

    portalPort: parseInt(env.PORTAL_PORT || String(DEFAULTS.PORTAL_PORT), 10),
    companySlug: env.COMPANY_SLUG?.trim() || DEFAULTS.COMPANY_SLUG,
    storagePath: env.STORAGE_PATH?.trim() || DEFAULTS.STORAGE_PATH,
    syncIntervalMs: parseInt(env.SYNC_INTERVAL_MS || String(DEFAULTS.SYNC_INTERVAL_MS), 10),
    shareLinkExpiryDays: parseInt(env.SHARE_LINK_EXPIRY_DAYS || String(DEFAULTS.SHARE_LINK_EXPIRY_DAYS), 10),
    anthropicModel: env.ANTHROPIC_MODEL?.trim() || DEFAULTS.ANTHROPIC_MODEL,

    geminiApiKey: env.GEMINI_API_KEY?.trim() || null,
    geminiModel: env.GEMINI_MODEL?.trim() || DEFAULTS.GEMINI_MODEL,
    geminiSlideDelayMs: parseInt(env.GEMINI_SLIDE_DELAY_MS || String(DEFAULTS.GEMINI_SLIDE_DELAY_MS), 10),
    generationOutputDir: env.GENERATION_OUTPUT_DIR?.trim() || DEFAULTS.GENERATION_OUTPUT_DIR,

    vercelToken: env.VERCEL_TOKEN?.trim() || null,
  };
}
