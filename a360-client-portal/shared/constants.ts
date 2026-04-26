import type { PipelineDefinition } from './types.js';

// ── Deliverable Type Labels (PT-BR) ──────────────────────────────────────────
export const DELIVERABLE_LABELS: Record<string, string> = {
  'briefing-prospect': 'Briefing do Prospect',
  'mapeamento-nicho': 'Mapeamento de Nicho',
  'pitch-deck-pptx': 'Pitch Deck (PPTX)',
  'pitch-deck-pdf': 'Pitch Deck (PDF)',
  'briefing-reuniao': 'Briefing de Reunião',
  'proposta-comercial': 'Proposta Comercial',
  'email-followup': 'Email de Follow-up',
  'one-pager': 'One-Pager',
  'playbook-vendas': 'Playbook de Vendas',
  'landing-page': 'Landing Page',
  'gtm-strategy': 'GTM Strategy',
};

// ── Pipeline Definitions ─────────────────────────────────────────────────────
export const PIPELINES: PipelineDefinition[] = [
  {
    slug: 'prospect-meeting',
    name: 'Preparação para Reunião',
    stages: [
      { skillSlug: 'cliente-radar', agentSlug: 'client-analyst', label: 'Briefing do Prospect' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'pitch-deck-builder', agentSlug: 'content-producer', label: 'Pitch Deck' },
      { skillSlug: 'meeting-prep', agentSlug: 'commercial-strategist', label: 'Preparação de Reunião' },
    ],
  },
  {
    slug: 'business-foundation',
    name: 'Estruturação de Empresa',
    stages: [
      { skillSlug: 'nicho-explorer', agentSlug: 'market-researcher', label: 'Exploração de Nicho' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'gtm-architect', agentSlug: 'commercial-strategist', label: 'Estratégia GTM' },
      { skillSlug: 'lp-builder', agentSlug: 'content-producer', label: 'Landing Page' },
    ],
  },
  {
    slug: 'client-deliverable',
    name: 'Pacote de Entregáveis',
    stages: [
      { skillSlug: 'cliente-radar', agentSlug: 'client-analyst', label: 'Briefing do Prospect' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'lp-builder', agentSlug: 'content-producer', label: 'Landing Page' },
      { skillSlug: 'pitch-deck-builder', agentSlug: 'content-producer', label: 'Pitch Deck' },
    ],
  },
  {
    slug: 'niche-discovery',
    name: 'Descoberta de Nicho',
    stages: [
      { skillSlug: 'nicho-explorer', agentSlug: 'market-researcher', label: 'Exploração de Nicho' },
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
    ],
  },
  {
    slug: 'quick-pitch-deck',
    name: 'Pitch Deck Rápido',
    stages: [
      { skillSlug: 'mapear-nicho-lite', agentSlug: 'market-researcher', label: 'Mapeamento de Nicho' },
      { skillSlug: 'pitch-deck-builder', agentSlug: 'content-producer', label: 'Pitch Deck' },
    ],
  },
];

// ── Content-Type Mapping ─────────────────────────────────────────────────────
export const CONTENT_TYPE_MAP: Record<string, { mimeType: string; disposition: 'inline' | 'attachment' }> = {
  '.pdf': { mimeType: 'application/pdf', disposition: 'inline' },
  '.pptx': {
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    disposition: 'attachment',
  },
  '.html': { mimeType: 'text/html', disposition: 'inline' },
  '.md': { mimeType: 'text/markdown', disposition: 'inline' },
};

// ── Error Codes ──────────────────────────────────────────────────────────────
export const ERROR_MESSAGES: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS: 'Credenciais inválidas. Verifique seu usuário e senha.',
  AUTH_TOKEN_EXPIRED: 'Sessão expirada. Faça login novamente.',
  AUTH_SHARE_LINK_EXPIRED: 'Este link não é mais válido. Entre em contato com o operador.',
  AUTH_SHARE_LINK_REVOKED: 'Este link foi revogado. Entre em contato com o operador.',
  AUTH_ACCESS_DENIED: 'Você não tem permissão para acessar este recurso.',
  RESOURCE_NOT_FOUND: 'Recurso não encontrado.',
  FILE_NOT_FOUND: 'Arquivo não disponível. Tente regenerar o entregável.',
  CHAT_UNAVAILABLE: 'Chat temporariamente indisponível. Tente novamente em alguns minutos.',
  RATE_LIMIT: 'Limite de requisições atingido. Aguarde um momento.',
  GENERATION_FAILED: 'Erro ao gerar entregável. Tente novamente.',
  CONFIG_MISSING_VARS: 'Variáveis de ambiente obrigatórias não configuradas',
  SYNC_FAILED: 'Sincronização falhou — usando dados em cache',
  VALIDATION_ERROR: 'Dados inválidos',
  INTERNAL_ERROR: 'Erro interno do servidor. Tente novamente.',
};
