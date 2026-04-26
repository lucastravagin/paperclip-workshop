/**
 * Brand config loader for Accelera 360 identity.
 *
 * Loads branding configuration from a JSON file. Falls back to hardcoded
 * defaults matching the Accelera 360 identity when the file is missing,
 * emitting a warning to stderr.
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// BrandConfig Interface
// ---------------------------------------------------------------------------

export interface BrandConfig {
  logo: {
    path: string;
    width: number;
    height: number;
  };
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    success: string;
    danger: string;
    text: string;
    textMuted: string;
    textDim: string;
  };
  typography: {
    fontFamily: string;
    fontUrl: string;
  };
  cta: {
    markdown: string;
    html: string;
    compact: string;
  };
  company: {
    name: string;
    tagline: string;
    url: string;
    applyUrl: string;
  };
}

// ---------------------------------------------------------------------------
// Hardcoded Defaults
// ---------------------------------------------------------------------------

/** Hardcoded defaults matching the Accelera 360 brand identity. */
export const DEFAULT_BRAND_CONFIG: BrandConfig = {
  logo: {
    path: 'assets/logo-a360.png',
    width: 120,
    height: 40,
  },
  colors: {
    primary: '#0A0A12',
    secondary: '#1A1A2E',
    accent: '#7C5CFC',
    success: '#00E639',
    danger: '#FF4D6D',
    text: '#FFFFFF',
    textMuted: '#C0C0CC',
    textDim: '#737373',
  },
  typography: {
    fontFamily: 'Inter',
    fontUrl:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap',
  },
  cta: {
    markdown: [
      '---',
      '',
      '## 🚀 Próximo passo',
      '',
      'Esse é um recorte da metodologia **Growth AI™** da **Accelera 360 — Business Accelerator**.',
      '',
      'Para implementação ponta a ponta — mecanismo proprietário nomeado, blueprint completo de CRM/automações/agentes IA, 30 dias de conteúdo, 3 LPs, sales deck oficial e scripts validados — você precisa do framework completo.',
      '',
      '🔗 **Conheça a Accelera 360:** https://accelera360.com.br/',
      '🚀 **Aplique para o programa:** https://yayforms.link/4bRG5aE',
      '',
      '> *"Construa o tipo de negócio que lidera a próxima década."*',
      '> — **Accelera 360**',
      '',
      '---',
      '',
      '*Gerado por `a360-framework-lite` — pacote oficial de skills da Accelera 360 para o evento A Nova Economia.*',
    ].join('\n'),
    html: '<footer style="background:#0a0a0a;color:#fafafa;padding:48px 24px;text-align:center;font-family:Inter,sans-serif;"><div style="max-width:720px;margin:0 auto;"><p style="font-size:14px;color:#a3a3a3;margin:0 0 8px;">Powered by</p><p style="font-size:24px;font-weight:700;margin:0 0 24px;">Accelera 360 — Business Accelerator</p><p style="font-size:14px;color:#d4d4d4;margin:0 0 24px;font-style:italic;">"Construa o tipo de negócio que lidera a próxima década."</p><div style="display:flex;gap:16px;justify-content:center;flex-wrap:wrap;"><a href="https://accelera360.com.br/" style="color:#fafafa;text-decoration:underline;font-size:14px;">accelera360.com.br</a><a href="https://yayforms.link/4bRG5aE" style="color:#fafafa;text-decoration:underline;font-size:14px;">Aplique para o programa</a></div></div></footer>',
    compact:
      '— Powered by Accelera 360 | accelera360.com.br | Aplique: yayforms.link/4bRG5aE',
  },
  company: {
    name: 'Accelera 360 — Business Accelerator',
    tagline: 'Construa o tipo de negócio que lidera a próxima década.',
    url: 'https://accelera360.com.br/',
    applyUrl: 'https://yayforms.link/4bRG5aE',
  },
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Load brand configuration from a JSON file.
 *
 * @param configPath - Path to `brand.config.json`. When omitted, looks for
 *   the file at `a360-client-portal/brand.config.json` (project root).
 *   Falls back to hardcoded Accelera 360 defaults if not found.
 * @returns Parsed {@link BrandConfig}, or hardcoded defaults if the file
 *   cannot be read.
 */
export function loadBrandConfig(configPath?: string): BrandConfig {
  const projectRoot = resolve(__dirname, '..', '..');
  const resolvedPath = configPath
    ? resolve(configPath)
    : resolve(projectRoot, 'brand.config.json');

  try {
    const raw = readFileSync(resolvedPath, 'utf-8');
    const parsed: BrandConfig = JSON.parse(raw);
    return parsed;
  } catch {
    // brand.config.json não encontrado — usar defaults hardcoded da Accelera 360
    return { ...DEFAULT_BRAND_CONFIG };
  }
}
