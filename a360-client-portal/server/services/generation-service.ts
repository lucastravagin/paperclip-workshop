/**
 * Generation Service — Orquestração de geração de entregáveis.
 *
 * Substitui completamente a abordagem anterior baseada em child_process.spawn.
 * Toda geração é feita in-process usando PDF Engine, PPTX Engine e Anthropic API.
 */

import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import { eq } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { loadConfig } from '../config.js';
import { loadBrandConfig, type BrandConfig } from '../lib/brand-config.js';
import { chat as anthropicChat } from '../lib/anthropic-client.js';
import { search as ragSearch } from './rag-service.js';
import {
  initBrowser,
  closeBrowser,
  generateMarkdownPDF,
  generateRevealPDF,
  generatePropostaPDF,
} from './pdf-engine.js';
import { generatePPTX } from './pptx-engine.js';
import { logger } from '../lib/logger.js';
import { DELIVERABLE_LABELS } from '../../shared/constants.js';
import type { GenerationStatusDTO } from '../../shared/types.js';

// ---------------------------------------------------------------------------
// Generation Event Emitter (SSE)
// ---------------------------------------------------------------------------

export interface GenerationEvent {
  jobId: string;
  timestamp: string;
  type: 'step_start' | 'step_progress' | 'step_complete' | 'step_error' | 'job_complete';
  deliverableType?: string;
  deliverableLabel?: string;
  message: string;
  detail?: string;
  fileSize?: number;
  filePath?: string;
}

export const generationEvents = new EventEmitter();
generationEvents.setMaxListeners(50);

function emitEvent(event: GenerationEvent) {
  generationEvents.emit('progress', event);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Mapeamento de skills do pipeline → tipos de entregáveis gerados.
 */
export const SKILL_DELIVERABLE_MAP: Record<string, string[]> = {
  'cliente-radar': ['briefing-prospect'],
  'mapear-nicho-lite': ['mapeamento-nicho', 'one-pager'],
  'pitch-deck-builder': ['pitch-deck-pptx', 'pitch-deck-pdf'],
  'meeting-prep': ['briefing-reuniao', 'email-followup'],
  'gtm-architect': ['gtm-strategy'],
  'lp-builder': ['landing-page'],
  'playbook-vendas': ['playbook-vendas'],
};

/**
 * Mapa de nomes de arquivo por tipo de entregável.
 */
export const FILE_NAME_MAP: Record<string, string> = {
  'briefing-prospect': '01-briefing-prospect.pdf',
  'mapeamento-nicho': '02-mapeamento-nicho.pdf',
  'pitch-deck-pptx': '03-pitch-deck.pptx',
  'pitch-deck-pdf': '03-pitch-deck.pdf',
  'briefing-reuniao': '04-briefing-reuniao.pdf',
  'proposta-comercial': '05-proposta-comercial.pdf',
  'email-followup': '06-email-followup.md',
  'one-pager': '07-one-pager.pdf',
  'playbook-vendas': '08-playbook-vendas.pdf',
  'gtm-strategy': '09-gtm-strategy.pdf',
  'landing-page': 'site/index.html',
};

/**
 * MIME types por tipo de entregável.
 */
const MIME_TYPE_MAP: Record<string, string> = {
  'briefing-prospect': 'application/pdf',
  'mapeamento-nicho': 'application/pdf',
  'pitch-deck-pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'pitch-deck-pdf': 'application/pdf',
  'briefing-reuniao': 'application/pdf',
  'proposta-comercial': 'application/pdf',
  'email-followup': 'text/markdown',
  'one-pager': 'application/pdf',
  'playbook-vendas': 'application/pdf',
  'gtm-strategy': 'application/pdf',
  'landing-page': 'text/html',
};

// ---------------------------------------------------------------------------
// Job Tracking
// ---------------------------------------------------------------------------

interface GenerationJob {
  id: string;
  state: 'pending' | 'running' | 'completed' | 'failed';
  progress?: string;
  results: Array<{
    type: string;
    status: 'success' | 'failed' | 'skipped';
    filePath?: string;
    fileSize?: number;
    error?: string;
  }>;
  createdAt: Date;
}

const _jobs = new Map<string, GenerationJob>();

// ---------------------------------------------------------------------------
// Utility Functions
// ---------------------------------------------------------------------------

/**
 * Converte nome em slug: lowercase, hyphens, sem caracteres especiais.
 */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos
    .replace(/[^a-z0-9\s-]/g, '')    // remove caracteres especiais
    .replace(/\s+/g, '-')            // espaços → hyphens
    .replace(/-+/g, '-')             // múltiplos hyphens → um
    .replace(/^-|-$/g, '');          // remove hyphens no início/fim
}

/**
 * Gera caminho de saída: `{baseDir}/{slug}-{YYYY-MM-DD}/`
 * Se o diretório já existir, adiciona sufixo incremental (-2, -3, ...).
 */
export function generateOutputPath(clientName: string, baseDir: string): string {
  const slug = slugify(clientName);
  const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  const basePath = path.join(baseDir, `${slug}-${date}`);

  if (!fs.existsSync(basePath)) {
    fs.mkdirSync(basePath, { recursive: true });
    return basePath;
  }

  // Colisão — adicionar sufixo incremental
  let suffix = 2;
  while (fs.existsSync(`${basePath}-${suffix}`)) {
    suffix++;
  }

  const finalPath = `${basePath}-${suffix}`;
  fs.mkdirSync(finalPath, { recursive: true });
  return finalPath;
}

/**
 * Valida se o HTML é standalone (contém <html, <head, <body).
 */
export function validateStandaloneHtml(html: string): boolean {
  const lower = html.toLowerCase();
  return lower.includes('<html') && lower.includes('<head') && lower.includes('<body');
}

/**
 * Determina tipos de entregáveis aplicáveis com base nos stages do pipeline.
 */
export function getDeliverableTypesForPipeline(
  stages: Array<{ skillSlug: string }>,
): string[] {
  const types = new Set<string>();

  for (const stage of stages) {
    const deliverableTypes = SKILL_DELIVERABLE_MAP[stage.skillSlug];
    if (deliverableTypes) {
      for (const t of deliverableTypes) {
        types.add(t);
      }
    }
  }

  return [...types];
}

// ---------------------------------------------------------------------------
// Content Gathering
// ---------------------------------------------------------------------------

/**
 * Mapeamento de skill slug → tipo de conteúdo esperado nos comentários.
 */
const SKILL_CONTENT_KEYWORDS: Record<string, string[]> = {
  'briefing-prospect': ['briefing', 'cliente-radar', 'prospect'],
  'mapeamento-nicho': ['mapeamento', 'mapear-nicho', 'nicho'],
  'briefing-reuniao': ['meeting-prep', 'reunião', 'briefing de reunião'],
  'playbook-vendas': ['playbook', 'vendas', 'script'],
  'gtm-strategy': ['gtm', 'go-to-market', 'estratégia'],
  'pitch-deck-pptx': ['pitch-deck', 'deck', 'slides'],
  'pitch-deck-pdf': ['pitch-deck', 'deck', 'slides'],
  'one-pager': ['mapeamento', 'mapear-nicho', 'nicho'],
  'email-followup': ['meeting-prep', 'reunião'],
  'landing-page': ['lp-builder', 'landing'],
};

/**
 * Busca conteúdo de entrada dos comentários das issues do Paperclip.
 * Primeiro tenta RAG, depois busca direto da API do Paperclip.
 */
async function gatherContent(
  clientRecordId: string,
  deliverableType: string,
): Promise<string | null> {
  // 1. Tentar via RAG (se indexado)
  try {
    const results = await ragSearch(clientRecordId, deliverableType, 10);
    if (results.length > 0) {
      return results.map((r) => r.chunk).join('\n\n');
    }
  } catch {
    // RAG falhou, continuar com fallback
  }

  // 2. Fallback: buscar comentários das sub-issues do Paperclip
  try {
    const db = getDb();
    const [client] = await db
      .select()
      .from(schema.clientRecords)
      .where(eq(schema.clientRecords.id, clientRecordId))
      .limit(1);

    if (!client?.paperclipIssueId) return null;

    const config = loadConfig();
    const keywords = SKILL_CONTENT_KEYWORDS[deliverableType] ?? [deliverableType];

    // Buscar sub-issues do Paperclip
    const { getComments } = await import('../lib/paperclip-client.js');

    // Buscar stages pra encontrar as sub-issues
    const stages = await db
      .select()
      .from(schema.pipelineStages)
      .where(eq(schema.pipelineStages.clientRecordId, clientRecordId));

    // Buscar comentários das sub-issues que correspondem ao tipo
    for (const stage of stages) {
      if (!stage.paperclipIssueId) continue;

      // Verificar se esta stage corresponde ao tipo de entregável
      const stageMatches = keywords.some((kw) =>
        stage.skillSlug.includes(kw) || kw.includes(stage.skillSlug)
      );
      if (!stageMatches) continue;

      try {
        const comments = await getComments(stage.paperclipIssueId);
        if (comments && comments.length > 0) {
          // Pegar o comentário mais longo (provavelmente o output principal)
          const sorted = [...comments].sort((a, b) => (b.body?.length ?? 0) - (a.body?.length ?? 0));
          const bestComment = sorted[0];
          if (bestComment?.body && bestComment.body.length > 100) {
            return bestComment.body;
          }
        }
      } catch {
        // Skip inaccessible comments
      }
    }

    // 3. Último fallback: buscar comentários da parent issue
    try {
      const { getComments: getParentComments } = await import('../lib/paperclip-client.js');
      const parentComments = await getParentComments(client.paperclipIssueId);
      if (parentComments && parentComments.length > 0) {
        const sorted = [...parentComments].sort((a, b) => (b.body?.length ?? 0) - (a.body?.length ?? 0));
        for (const comment of sorted) {
          if (!comment.body || comment.body.length < 100) continue;
          const bodyLower = comment.body.toLowerCase();
          if (keywords.some((kw) => bodyLower.includes(kw))) {
            return comment.body;
          }
        }
      }
    } catch {
      // Skip
    }
  } catch (error) {
    logger.warn('GATHER_CONTENT_FAILED', `Falha ao buscar conteúdo para ${deliverableType}: ${(error as Error).message}`, {
      service: 'generation',
      clientRecordId,
    });
  }

  return null;
}

/**
 * Busca conteúdo HTML de deck existente.
 */
async function gatherDeckHtml(clientRecordId: string): Promise<string | null> {
  const db = getDb();

  // Procurar deliverable existente com HTML
  const delivs = await db
    .select()
    .from(schema.deliverables)
    .where(eq(schema.deliverables.clientRecordId, clientRecordId));

  for (const d of delivs) {
    if (d.storagePath && fs.existsSync(d.storagePath) && d.storagePath.endsWith('.html')) {
      return fs.readFileSync(d.storagePath, 'utf-8');
    }
  }

  // Buscar via comentários do Paperclip (procurar HTML com class="reveal")
  try {
    const [client] = await db
      .select()
      .from(schema.clientRecords)
      .where(eq(schema.clientRecords.id, clientRecordId))
      .limit(1);

    if (!client?.paperclipIssueId) return null;

    const stages = await db
      .select()
      .from(schema.pipelineStages)
      .where(eq(schema.pipelineStages.clientRecordId, clientRecordId));

    const { getComments } = await import('../lib/paperclip-client.js');

    for (const stage of stages) {
      if (!stage.paperclipIssueId) continue;
      if (!stage.skillSlug.includes('pitch-deck')) continue;

      try {
        const comments = await getComments(stage.paperclipIssueId);
        for (const comment of comments) {
          if (comment.body && (comment.body.includes('class="reveal"') || comment.body.includes("class='reveal'"))) {
            return comment.body;
          }
        }
      } catch {
        // Skip
      }
    }
  } catch {
    // Skip
  }

  // Fallback via RAG
  return gatherContent(clientRecordId, 'pitch-deck');
}

// ---------------------------------------------------------------------------
// Generation Lock (prevent concurrent generations)
// ---------------------------------------------------------------------------

let _generationLock = false;
const _generationQueue: Array<() => void> = [];

async function acquireGenerationLock(): Promise<void> {
  if (!_generationLock) {
    _generationLock = true;
    return;
  }
  // Wait for lock to be released
  return new Promise((resolve) => {
    _generationQueue.push(resolve);
  });
}

function releaseGenerationLock(): void {
  if (_generationQueue.length > 0) {
    const next = _generationQueue.shift()!;
    next();
  } else {
    _generationLock = false;
  }
}

// ---------------------------------------------------------------------------
// Standard Generation
// ---------------------------------------------------------------------------

/**
 * Core generation logic — runs synchronously (awaits completion).
 * Used by both the API endpoint and auto-generation.
 */
async function _executeGeneration(params: {
  clientRecordId: string;
  deliverableTypes: string[];
  operatorId: string;
  jobId: string;
  job: GenerationJob;
}): Promise<void> {
  const { clientRecordId, deliverableTypes, operatorId, jobId, job } = params;
  const db = getDb();
  const config = loadConfig();

  const [client] = await db
    .select()
    .from(schema.clientRecords)
    .where(eq(schema.clientRecords.id, clientRecordId))
    .limit(1);

  if (!client) {
    job.state = 'failed';
    job.results.push({ type: 'all', status: 'failed', error: 'Cliente não encontrado' });
    return;
  }

  job.state = 'running';
  job.progress = 'Iniciando geração...';

  emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_start', message: 'Iniciando geração de entregáveis...' });

  const brand = loadBrandConfig();
  const outputDir = generateOutputPath(client.name, config.generationOutputDir);

  let types = deliverableTypes;
  if (types.includes('all')) {
    types = Object.keys(FILE_NAME_MAP);
  }

  emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_progress', message: `${types.length} entregável(is) solicitado(s)` });

  try {
    emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_progress', message: 'Inicializando Playwright...' });
    await initBrowser();

    // Gather content
    emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_progress', message: 'Buscando conteúdo das issues...' });
    const contentCache: Record<string, string | null> = {};
    for (const type of types) {
      contentCache[type] = await gatherContent(clientRecordId, type);
    }

    let deckHtml: string | null = null;
    if (types.some(t => ['pitch-deck-pptx', 'pitch-deck-pdf', 'proposta-comercial'].includes(t))) {
      deckHtml = await gatherDeckHtml(clientRecordId);
    }

    const engineOpts = { brandConfig: brand, outputDir };
    const pptxOpts = { brandConfig: brand, outputDir, slideDelayMs: config.geminiSlideDelayMs };

    // Generate each type sequentially
    for (const type of types) {
      const label = DELIVERABLE_LABELS[type] ?? type;
      job.progress = `Gerando ${label}...`;
      emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_start', deliverableType: type, deliverableLabel: label, message: `Gerando ${label}...` });

      try {
        const result = await generateSingleDeliverable(type, contentCache[type], deckHtml, client.name, clientRecordId, engineOpts, pptxOpts, brand, jobId);
        job.results.push(result);

        if (result.status === 'success') {
          const sizeStr = result.fileSize ? ` (${formatFileSize(result.fileSize)})` : '';
          emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_complete', deliverableType: type, deliverableLabel: label, message: `✅ ${label} gerado${sizeStr}`, fileSize: result.fileSize, filePath: result.filePath });
        } else {
          emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_error', deliverableType: type, deliverableLabel: label, message: result.status === 'skipped' ? `⏭ ${label} ignorado` : `❌ Erro ao gerar ${label}`, detail: result.error });
        }
      } catch (error) {
        const errorMsg = (error as Error).message;
        logger.error('GENERATION_ERROR', `Erro ao gerar ${type}: ${errorMsg}`, { service: 'generation', clientRecordId }, error as Error);
        job.results.push({ type, status: 'failed', error: errorMsg });
        emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_error', deliverableType: type, deliverableLabel: label, message: `❌ Erro ao gerar ${label}`, detail: errorMsg });
      }
    }
  } catch (error) {
    logger.error('GENERATION_FATAL', `Erro fatal: ${(error as Error).message}`, { service: 'generation', clientRecordId }, error as Error);
    emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_error', message: '❌ Erro fatal na geração', detail: (error as Error).message });
  } finally {
    try { await closeBrowser(); } catch { /* ignore */ }
  }

  // Register deliverables in SQLite
  const successResults = job.results.filter(r => r.status === 'success');
  for (const result of successResults) {
    try {
      await db.insert(schema.deliverables).values({
        id: uuidv4(),
        clientRecordId,
        type: result.type,
        label: DELIVERABLE_LABELS[result.type] ?? result.type,
        fileName: FILE_NAME_MAP[result.type] ?? `${result.type}.pdf`,
        storagePath: result.filePath!,
        fileSize: result.fileSize ?? null,
        mimeType: MIME_TYPE_MAP[result.type] ?? 'application/octet-stream',
        source: 'generated',
        generatedAt: new Date(),
        createdAt: new Date(),
      });
    } catch (error) {
      logger.error('GENERATION_DB_ERROR', `Erro ao registrar ${result.type}: ${(error as Error).message}`, { service: 'generation', clientRecordId }, error as Error);
    }
  }

  // Update deliverableCount
  try {
    const allDelivs = await db.select().from(schema.deliverables).where(eq(schema.deliverables.clientRecordId, clientRecordId));
    await db.update(schema.clientRecords).set({ deliverableCount: allDelivs.length, updatedAt: new Date() }).where(eq(schema.clientRecords.id, clientRecordId));
  } catch (error) {
    logger.error('GENERATION_COUNT_ERROR', `Erro ao atualizar contagem: ${(error as Error).message}`, { service: 'generation', clientRecordId }, error as Error);
  }

  // Final state
  const allFailed = job.results.length > 0 && job.results.every(r => r.status === 'failed');
  job.state = allFailed ? 'failed' : 'completed';
  job.progress = allFailed ? 'Geração falhou' : 'Geração concluída';

  const failedCount = job.results.filter(r => r.status !== 'success').length;
  emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'job_complete', message: `Geração concluída: ${successResults.length}/${job.results.length} entregáveis gerados${failedCount > 0 ? ` (${failedCount} com erro)` : ''}` });
  logger.info('GENERATION_COMPLETE', `Geração concluída para ${client.name}: ${successResults.length}/${job.results.length} sucesso`, { service: 'generation', clientRecordId });
}

/**
 * Start generation (async — returns jobId immediately, runs in background).
 * Used by the API endpoint for manual generation with SSE streaming.
 */
export async function generateStandard(params: {
  clientRecordId: string;
  deliverableTypes: string[];
  operatorId: string;
}): Promise<{ jobId: string }> {
  const jobId = uuidv4();
  const job: GenerationJob = { id: jobId, state: 'pending', results: [], createdAt: new Date() };
  _jobs.set(jobId, job);

  // Run in background with lock
  setImmediate(async () => {
    await acquireGenerationLock();
    try {
      await _executeGeneration({ ...params, jobId, job });
    } finally {
      releaseGenerationLock();
    }
  });

  return { jobId };
}

/**
 * Start generation and WAIT for completion (synchronous).
 * Used by auto-generation in sync service.
 */
export async function generateStandardSync(params: {
  clientRecordId: string;
  deliverableTypes: string[];
  operatorId: string;
}): Promise<{ jobId: string; success: boolean }> {
  const jobId = uuidv4();
  const job: GenerationJob = { id: jobId, state: 'pending', results: [], createdAt: new Date() };
  _jobs.set(jobId, job);

  await acquireGenerationLock();
  try {
    await _executeGeneration({ ...params, jobId, job });
  } finally {
    releaseGenerationLock();
  }

  return { jobId, success: job.state === 'completed' };
}

// ---------------------------------------------------------------------------
// Single Deliverable Generation
// ---------------------------------------------------------------------------

async function generateSingleDeliverable(
  type: string,
  content: string | null,
  deckHtml: string | null,
  clientName: string,
  clientRecordId: string,
  engineOpts: { brandConfig: BrandConfig; outputDir: string },
  pptxOpts: { brandConfig: BrandConfig; outputDir: string; slideDelayMs: number },
  brand: BrandConfig,
  jobId: string,
): Promise<{
  type: string;
  status: 'success' | 'failed' | 'skipped';
  filePath?: string;
  fileSize?: number;
  error?: string;
}> {
  const fileName = FILE_NAME_MAP[type];
  const label = DELIVERABLE_LABELS[type] ?? type;
  if (!fileName) {
    return { type, status: 'skipped', error: `Tipo desconhecido: ${type}` };
  }

  switch (type) {
    case 'briefing-prospect':
    case 'mapeamento-nicho':
    case 'briefing-reuniao':
    case 'playbook-vendas':
    case 'gtm-strategy': {
      if (!content) {
        return { type, status: 'skipped', error: `Conteúdo de entrada não encontrado para ${type}. Verifique se o pipeline correspondente foi concluído.` };
      }
      emitEvent({
        jobId,
        timestamp: new Date().toISOString(),
        type: 'step_progress',
        deliverableType: type,
        deliverableLabel: label,
        message: `Gerando HTML via Claude para ${label}...`,
      });
      const result = await generateMarkdownPDF(content, fileName, engineOpts);
      if (result.ok) {
        if (result.usedFallback) {
          emitEvent({
            jobId,
            timestamp: new Date().toISOString(),
            type: 'step_progress',
            deliverableType: type,
            deliverableLabel: label,
            message: `⚠ Claude indisponível. Usando fallback via marked para ${label}.`,
          });
        }
        emitEvent({
          jobId,
          timestamp: new Date().toISOString(),
          type: 'step_progress',
          deliverableType: type,
          deliverableLabel: label,
          message: `Renderizando PDF via Playwright para ${label}...`,
        });
        return { type, status: 'success', filePath: result.filePath, fileSize: result.fileSize };
      }
      return { type, status: 'failed', error: result.error };
    }

    case 'pitch-deck-pptx': {
      if (!deckHtml) {
        return { type, status: 'skipped', error: 'HTML do deck não encontrado. Verifique se o pitch-deck-builder foi concluído.' };
      }
      if (!deckHtml.includes('class="reveal"') && !deckHtml.includes("class='reveal'")) {
        // Conteúdo é texto/Markdown — usar Claude pra estruturar slides + Gemini pra gerar imagens
        emitEvent({
          jobId,
          timestamp: new Date().toISOString(),
          type: 'step_progress',
          deliverableType: type,
          deliverableLabel: label,
          message: `Conteúdo não é Reveal.js. Usando Claude pra estruturar slides...`,
        });

        try {
          // 1. Claude estrutura o conteúdo em slides
          const slideStructurePrompt = `Você é um designer sênior de apresentações comerciais da ${brand.company.name}.

Sua tarefa: transformar o conteúdo abaixo em exatamente 20 slides para um pitch deck comercial de alto impacto.

REGRAS IMPORTANTES:
- Cada slide DEVE conter dados REAIS extraídos do conteúdo (números, nomes, métricas, percentuais)
- NÃO use textos genéricos como "Nosso diferencial" — use dados específicos do conteúdo
- Bullets devem ser frases completas e impactantes, não palavras soltas
- Inclua números e métricas sempre que disponíveis no conteúdo
- Use o nome real da empresa/cliente quando mencionado
- Cada slide deve ter 3-5 bullets substantivos

Retorne em formato JSON:
[
  { "title": "Título Impactante", "subtitle": "Subtítulo contextual", "bullets": ["Frase completa com dado real 1", "Frase completa com dado real 2", "Frase completa com dado real 3"], "visual_hint": "tipo de visual sugerido: gráfico/ícones/tabela/destaque numérico" },
  ...
]

Estrutura dos 20 slides:
- Slide 1: Capa (nome da empresa + tagline + logo Accelera 360)
- Slide 2: Agenda / O que vamos cobrir
- Slides 3-4: Contexto do mercado (TAM, CAGR, tendências com números reais)
- Slides 5-7: Dores do cliente (3 dores principais com impacto em R$ ou %)
- Slide 8: Consequência de não agir (custo da inação com números)
- Slides 9-11: Solução / Mecanismo proprietário (nome, fases, como funciona)
- Slide 12: Stack de entrega (o que está incluso)
- Slides 13-14: Cases / Prova social (resultados com números)
- Slide 15: ROI projetado (tabela antes/depois com métricas)
- Slide 16: Comparativo (com vs sem a solução)
- Slide 17: Investimento (preço, condições, garantia)
- Slide 18: Objeções comuns (3 objeções com quebra)
- Slide 19: Próximos passos concretos
- Slide 20: CTA final + contato Accelera 360

Retorne APENAS o JSON, sem texto adicional.`;

          let slides: Array<{ title: string; subtitle?: string; bullets: string[]; visual_hint?: string }> = [];

          try {
            const slideJson = await anthropicChat({
              system: slideStructurePrompt,
              messages: [{ role: 'user', content: deckHtml }],
              maxTokens: 8192,
            });

            // Parse JSON from Claude response
            const jsonMatch = slideJson.match(/\[[\s\S]*\]/);
            if (jsonMatch) {
              slides = JSON.parse(jsonMatch[0]);
            }
          } catch {
            // Claude failed — create basic slides from content
            emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_progress', deliverableType: type, deliverableLabel: label, message: '⚠ Claude indisponível. Criando slides básicos do conteúdo...' });
          }

          // Fallback: create basic slides if Claude failed
          if (slides.length === 0) {
            const lines = deckHtml.split('\n').filter(l => l.trim().length > 0);
            const chunkSize = Math.ceil(lines.length / 20);
            for (let i = 0; i < 20 && i * chunkSize < lines.length; i++) {
              const chunk = lines.slice(i * chunkSize, (i + 1) * chunkSize);
              slides.push({
                title: chunk[0]?.replace(/^#+\s*/, '').trim() || `Slide ${i + 1}`,
                bullets: chunk.slice(1, 4).map(l => l.replace(/^[-*•]\s*/, '').trim()).filter(Boolean),
              });
            }
          }

          // Ensure exactly 20 slides
          while (slides.length < 20) {
            slides.push({ title: `Slide ${slides.length + 1}`, bullets: [] });
          }
          slides = slides.slice(0, 20);

          emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_progress', deliverableType: type, deliverableLabel: label, message: `${slides.length} slides estruturados. Gerando imagens via Gemini...` });

          // 2. Convert to Slide[] format for PPTX engine
          const { generateImage, isAvailable: geminiIsAvailable } = await import('../lib/gemini-client.js');
          const useGemini = await geminiIsAvailable();

          // Dynamic import pptxgenjs
          const PptxGenJSModule = await import('pptxgenjs');
          const PptxGenJS = (PptxGenJSModule as any).default ?? PptxGenJSModule;
          const pptx = new (PptxGenJS as any)();
          pptx.defineLayout({ name: 'CUSTOM_16x9', width: 10, height: 5.625 });
          pptx.layout = 'CUSTOM_16x9';

          let geminiSuccess = 0;
          let geminiFailed = 0;
          const slideImages: (Buffer | null)[] = [];

          if (useGemini) {
            for (let i = 0; i < slides.length; i++) {
              const slide = slides[i];
              const prompt = `Create a premium presentation slide image for a business pitch deck.

VISUAL SPECIFICATIONS:
- Exact dimensions: 1920x1080 pixels (16:9 widescreen)
- Background: deep navy-black (#0A0A12) with subtle purple gradient glow from center
- Accent color: electric purple (#7C5CFC) for highlights, borders, and decorative elements
- Numbers and key metrics: bright neon green (#00E639) to stand out
- Text color: white (#FFFFFF) for titles, light gray (#C0C0CC) for body text
- Typography: clean sans-serif (Inter style), professional weight hierarchy
- Style: cinematic, premium, modern — like a top-tier consulting firm deck

SLIDE CONTENT:
Title: "${slide.title}"
${slide.subtitle ? `Subtitle: "${slide.subtitle}"` : ''}
${slide.bullets.length > 0 ? `Key points:\n${slide.bullets.map((b, i) => `${i + 1}. ${b}`).join('\n')}` : ''}
${slide.visual_hint ? `Visual suggestion: ${slide.visual_hint}` : ''}

LAYOUT RULES:
- Title at top-left, large and bold
- ${slide.subtitle ? 'Subtitle below title in purple accent' : ''}
- Bullet points with clear spacing and visual hierarchy
- If there are numbers/metrics, make them LARGE and in neon green
- Add subtle decorative elements (thin purple lines, geometric shapes)
- Include small "Accelera 360" watermark in bottom-right corner
- Professional, clean, not cluttered — breathing room between elements

Generate the slide as a single image. Do NOT include any text outside the slide boundaries.`;

              emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_progress', deliverableType: type, deliverableLabel: label, message: `Gerando slide ${i + 1}/${slides.length} via Gemini...` });

              const result = await generateImage(prompt);
              if (result.ok && result.image) {
                slideImages.push(result.image);
                geminiSuccess++;
              } else {
                slideImages.push(null);
                geminiFailed++;
              }

              // Delay between calls
              if (i < slides.length - 1 && pptxOpts.slideDelayMs > 0) {
                await new Promise(r => setTimeout(r, pptxOpts.slideDelayMs));
              }
            }
          }

          // 3. Assemble PPTX
          const useImages = useGemini && geminiFailed === 0;

          for (let i = 0; i < slides.length; i++) {
            const pptxSlide = pptx.addSlide();

            if (useImages && slideImages[i]) {
              // Gemini mode: full-bleed image
              const imageData = `data:image/png;base64,${slideImages[i]!.toString('base64')}`;
              pptxSlide.addImage({ data: imageData, x: 0, y: 0, w: 10, h: 5.625 });
            } else {
              // Fallback: text-based slide with brand colors
              pptxSlide.background = { color: '0A0A12' };
              pptxSlide.addShape(pptx.ShapeType?.rect ?? 'rect', { x: 0, y: 0, w: 10, h: 0.05, fill: { color: '7C5CFC' } });

              let yPos = 0.5;

              // Subtitle (label)
              if (slides[i].subtitle) {
                pptxSlide.addText(slides[i].subtitle!.toUpperCase(), { x: 0.8, y: yPos, w: 8.4, h: 0.35, fontSize: 11, fontFace: 'Inter', bold: true, color: '7C5CFC', letterSpacing: 2 });
                yPos += 0.4;
              }

              // Title
              pptxSlide.addText(slides[i].title, { x: 0.8, y: yPos, w: 8.4, h: 0.8, fontSize: 28, fontFace: 'Inter', bold: true, color: 'FFFFFF' });
              yPos += 1.0;

              // Bullets with better formatting
              for (const bullet of slides[i].bullets) {
                if (yPos > 4.8) break;
                // Highlight numbers in green
                const hasNumber = /\d+[%xX]|R\$[\d,.]+|\d+[\d,.]*%/.test(bullet);
                pptxSlide.addText(`▸ ${bullet}`, {
                  x: 1.0, y: yPos, w: 8.0, h: 0.45,
                  fontSize: 13, fontFace: 'Inter',
                  color: hasNumber ? '00E639' : 'C0C0CC',
                  lineSpacing: 18,
                });
                yPos += 0.5;
              }

              // Footer
              pptxSlide.addText(brand.company.name, { x: 0.8, y: 5.1, w: 8.4, h: 0.3, fontSize: 8, fontFace: 'Inter', color: '737373', align: 'right' });
            }
          }

          const outputPath = path.join(engineOpts.outputDir, fileName);
          fs.mkdirSync(path.dirname(outputPath), { recursive: true });
          const pptxBuffer = await pptx.write({ outputType: 'nodebuffer' }) as Buffer;
          fs.writeFileSync(outputPath, pptxBuffer);
          const fileSize = fs.statSync(outputPath).size;

          const mode = useImages ? 'gemini' : 'fallback';
          emitEvent({ jobId, timestamp: new Date().toISOString(), type: 'step_progress', deliverableType: type, deliverableLabel: label, message: `PPTX gerado (modo: ${mode}, ${slides.length} slides)` });

          logger.info('PPTX_FROM_TEXT', `PPTX gerado a partir de texto: modo=${mode}, slides=${slides.length}, gemini=${geminiSuccess}/${slides.length}`, { service: 'generation', clientRecordId });

          return { type, status: 'success', filePath: outputPath, fileSize };
        } catch (error) {
          return { type, status: 'failed', error: `Erro ao gerar PPTX: ${(error as Error).message}` };
        }
      }
      emitEvent({
        jobId,
        timestamp: new Date().toISOString(),
        type: 'step_progress',
        deliverableType: type,
        deliverableLabel: label,
        message: `Gerando slides via Gemini para ${label}...`,
      });
      const result = await generatePPTX(deckHtml, fileName, pptxOpts);
      if (result.ok) {
        return { type, status: 'success', filePath: result.filePath, fileSize: result.fileSize };
      }
      return { type, status: 'failed', error: result.error };
    }

    case 'pitch-deck-pdf': {
      if (!deckHtml) {
        return { type, status: 'skipped', error: 'HTML do deck não encontrado. Verifique se o pitch-deck-builder foi concluído.' };
      }
      if (!deckHtml.includes('class="reveal"') && !deckHtml.includes("class='reveal'")) {
        emitEvent({
          jobId,
          timestamp: new Date().toISOString(),
          type: 'step_progress',
          deliverableType: type,
          deliverableLabel: label,
          message: `⚠ Conteúdo não é Reveal.js. Usando Markdown para ${label}.`,
        });
        const result = await generateMarkdownPDF(deckHtml, fileName, engineOpts);
        if (result.ok) {
          return { type, status: 'success', filePath: result.filePath, fileSize: result.fileSize };
        }
        return { type, status: 'failed', error: result.error };
      }
      emitEvent({
        jobId,
        timestamp: new Date().toISOString(),
        type: 'step_progress',
        deliverableType: type,
        deliverableLabel: label,
        message: `Renderizando PDF Reveal.js via Playwright para ${label}...`,
      });
      const result = await generateRevealPDF(deckHtml, fileName, engineOpts);
      if (result.ok) {
        return { type, status: 'success', filePath: result.filePath, fileSize: result.fileSize };
      }
      return { type, status: 'failed', error: result.error };
    }

    case 'proposta-comercial': {
      emitEvent({
        jobId,
        timestamp: new Date().toISOString(),
        type: 'step_progress',
        deliverableType: type,
        deliverableLabel: label,
        message: `Consolidando seções da Proposta Comercial...`,
      });
      const briefingContent = content ?? (await gatherContent(clientRecordId, 'briefing-prospect'));
      const nichoContent = await gatherContent(clientRecordId, 'mapeamento-nicho');

      emitEvent({
        jobId,
        timestamp: new Date().toISOString(),
        type: 'step_progress',
        deliverableType: type,
        deliverableLabel: label,
        message: `Renderizando PDF da Proposta Comercial via Playwright...`,
      });
      const result = await generatePropostaPDF(
        {
          briefing: briefingContent ?? undefined,
          nicho: nichoContent ?? undefined,
          deckHtml: deckHtml ?? undefined,
          clientName,
        },
        fileName,
        engineOpts,
      );
      if (result.ok) {
        return { type, status: 'success', filePath: result.filePath, fileSize: result.fileSize };
      }
      return { type, status: 'failed', error: result.error };
    }

    case 'email-followup': {
      try {
        const ragContext = content ?? '';
        emitEvent({
          jobId,
          timestamp: new Date().toISOString(),
          type: 'step_progress',
          deliverableType: type,
          deliverableLabel: label,
          message: `Gerando email via Claude...`,
        });
        const emailContent = await anthropicChat({
          system: `Você é o assistente de IA da ${brand.company.name}. Gere um email profissional de follow-up para o cliente ${clientName}. Use tom profissional e cordial. Inclua referências aos entregáveis gerados. Formate em Markdown. Cores da marca: acento ${brand.colors.accent}, sucesso ${brand.colors.success}. ${brand.cta.compact}`,
          messages: [{ role: 'user', content: `Gere um email de follow-up profissional para ${clientName}.\n\nContexto:\n${ragContext}` }],
        });

        const outputPath = path.join(engineOpts.outputDir, fileName);
        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
        fs.writeFileSync(outputPath, emailContent, 'utf-8');
        const fileSize = fs.statSync(outputPath).size;

        return { type, status: 'success', filePath: outputPath, fileSize };
      } catch (error) {
        return { type, status: 'failed', error: `Erro ao gerar email: ${(error as Error).message}` };
      }
    }

    case 'one-pager': {
      try {
        const ragContext = content ?? '';
        emitEvent({
          jobId,
          timestamp: new Date().toISOString(),
          type: 'step_progress',
          deliverableType: type,
          deliverableLabel: label,
          message: `Gerando conteúdo do One-Pager via Claude...`,
        });
        const onePagerMd = await anthropicChat({
          system: `Você é o assistente de IA da ${brand.company.name}. Gere um resumo executivo de 1 página (one-pager) para o cliente ${clientName}. Seja conciso e impactante. Use Markdown. Inclua: visão geral, proposta de valor, métricas-chave, próximos passos. Cores da marca: acento ${brand.colors.accent}, sucesso ${brand.colors.success}.`,
          messages: [{ role: 'user', content: `Gere um one-pager executivo para ${clientName}.\n\nContexto:\n${ragContext}` }],
        });

        emitEvent({
          jobId,
          timestamp: new Date().toISOString(),
          type: 'step_progress',
          deliverableType: type,
          deliverableLabel: label,
          message: `Renderizando PDF do One-Pager via Playwright...`,
        });
        const result = await generateMarkdownPDF(onePagerMd, fileName, engineOpts);
        if (result.ok) {
          return { type, status: 'success', filePath: result.filePath, fileSize: result.fileSize };
        }
        return { type, status: 'failed', error: result.error };
      } catch (error) {
        return { type, status: 'failed', error: `Erro ao gerar one-pager: ${(error as Error).message}` };
      }
    }

    case 'landing-page': {
      // Tentar múltiplas fontes de HTML da LP
      let lpHtml = content;

      // Se não veio via comentários/RAG, buscar nos workspaces do Paperclip
      if (!lpHtml || !validateStandaloneHtml(lpHtml)) {
        try {
          const foundHtml = await findLpHtmlInWorkspaces(clientRecordId, jobId);
          if (foundHtml) {
            lpHtml = foundHtml;
            emitEvent({
              jobId,
              timestamp: new Date().toISOString(),
              type: 'step_progress',
              deliverableType: type,
              deliverableLabel: label,
              message: `HTML encontrado no workspace do Paperclip.`,
            });
          }
        } catch (err) {
          logger.warn('LP_WORKSPACE_SEARCH_FAILED', `Erro ao buscar LP nos workspaces: ${(err as Error).message}`, {
            service: 'generation',
            clientRecordId,
          });
        }
      }

      if (!lpHtml) {
        return { type, status: 'skipped', error: 'HTML da landing page não encontrado nos comentários nem nos workspaces. Verifique se o lp-builder foi concluído.' };
      }

      if (!validateStandaloneHtml(lpHtml)) {
        return { type, status: 'failed', error: 'HTML da landing page não é standalone (faltam tags <html>, <head> ou <body>).' };
      }

      emitEvent({
        jobId,
        timestamp: new Date().toISOString(),
        type: 'step_progress',
        deliverableType: type,
        deliverableLabel: label,
        message: `Salvando HTML da Landing Page...`,
      });

      const outputPath = path.join(engineOpts.outputDir, fileName);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, lpHtml, 'utf-8');
      const fileSize = fs.statSync(outputPath).size;

      return { type, status: 'success', filePath: outputPath, fileSize };
    }

    default:
      return { type, status: 'skipped', error: `Tipo de entregável não suportado: ${type}` };
  }
}

// ---------------------------------------------------------------------------
// Workspace HTML Finder (for landing pages)
// ---------------------------------------------------------------------------

/**
 * Busca arquivos HTML de landing page nos workspaces do Paperclip.
 * O lp-builder salva o HTML como arquivo no workspace, não como comentário.
 * Procura em ~/.paperclip/instances/default/workspaces/ por arquivos .html
 * associados às sub-issues do cliente.
 */
async function findLpHtmlInWorkspaces(
  clientRecordId: string,
  jobId: string,
): Promise<string | null> {
  const db = getDb();

  // Buscar stages do pipeline pra encontrar a sub-issue do lp-builder
  const stages = await db
    .select()
    .from(schema.pipelineStages)
    .where(eq(schema.pipelineStages.clientRecordId, clientRecordId));

  const lpStage = stages.find((s) => s.skillSlug.includes('lp-builder'));
  if (!lpStage?.paperclipIssueId) return null;

  // Buscar execution workspaces da issue via API do Paperclip
  try {
    const config = loadConfig();
    const baseUrl = config.paperclipApiUrl.replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/issues/${lpStage.paperclipIssueId}/execution-workspaces`);

    if (res.ok) {
      const workspaces = await res.json() as Array<{ id: string; path?: string; cwd?: string }>;

      for (const ws of workspaces) {
        const wsPath = ws.path || ws.cwd;
        if (!wsPath) continue;

        // Procurar arquivos .html no workspace
        try {
          const files = fs.readdirSync(wsPath);
          for (const file of files) {
            if (!file.endsWith('.html')) continue;
            const filePath = path.join(wsPath, file);
            const content = fs.readFileSync(filePath, 'utf-8');
            if (validateStandaloneHtml(content)) {
              logger.info('LP_FOUND_IN_WORKSPACE', `LP encontrada: ${filePath}`, {
                service: 'generation',
                clientRecordId,
              });
              return content;
            }
          }
        } catch {
          // Workspace inacessível, continuar
        }
      }
    }
  } catch {
    // API falhou, tentar path local direto
  }

  // Fallback: buscar diretamente no diretório de workspaces do Paperclip
  const paperclipWorkspacesDir = path.join(
    process.env.HOME || '/tmp',
    '.paperclip', 'instances', 'default', 'workspaces',
  );

  if (!fs.existsSync(paperclipWorkspacesDir)) return null;

  try {
    const workspaceDirs = fs.readdirSync(paperclipWorkspacesDir);

    for (const wsDir of workspaceDirs) {
      const wsPath = path.join(paperclipWorkspacesDir, wsDir);
      if (!fs.statSync(wsPath).isDirectory()) continue;

      try {
        const files = fs.readdirSync(wsPath);
        for (const file of files) {
          if (!file.endsWith('.html')) continue;
          // Verificar se é um HTML standalone (LP)
          const filePath = path.join(wsPath, file);
          const stat = fs.statSync(filePath);
          // Ignorar arquivos muito pequenos (< 1KB) ou muito grandes (> 500KB)
          if (stat.size < 1024 || stat.size > 512_000) continue;

          const content = fs.readFileSync(filePath, 'utf-8');
          if (validateStandaloneHtml(content) && content.toLowerCase().includes('tailwind')) {
            logger.info('LP_FOUND_IN_WORKSPACE_FALLBACK', `LP encontrada via scan: ${filePath}`, {
              service: 'generation',
              clientRecordId,
            });
            return content;
          }
        }
      } catch {
        // Skip inaccessible workspace
      }
    }
  } catch {
    // Skip
  }

  return null;
}

// ---------------------------------------------------------------------------
// Adhoc Generation
// ---------------------------------------------------------------------------

export async function generateAdhoc(params: {
  clientRecordId: string;
  description: string;
  operatorId: string;
}): Promise<{ content: string; jobId: string }> {
  const db = getDb();

  // Buscar registro do cliente
  const [client] = await db
    .select()
    .from(schema.clientRecords)
    .where(eq(schema.clientRecords.id, params.clientRecordId))
    .limit(1);

  if (!client) {
    throw new Error('Cliente não encontrado');
  }

  const jobId = uuidv4();
  const job: GenerationJob = {
    id: jobId,
    state: 'running',
    progress: 'Gerando conteúdo...',
    results: [],
    createdAt: new Date(),
  };
  _jobs.set(jobId, job);

  try {
    // Buscar contexto RAG
    const ragResults = await ragSearch(params.clientRecordId, params.description);
    const context = ragResults
      .map((r) => `[${r.deliverableType}]\n${r.chunk}`)
      .join('\n\n---\n\n');

    // Carregar brand config para incluir no prompt
    const brand = loadBrandConfig();

    const systemPrompt = `Você é o assistente de IA da ${brand.company.name}.
Gere conteúdo profissional para o cliente ${client.name}.
Use Markdown para formatação.
Aplique o tom profissional da ${brand.company.name}.
Use as cores da marca: primária ${brand.colors.primary}, acento ${brand.colors.accent}, sucesso ${brand.colors.success}.
Tipografia: ${brand.typography.fontFamily}.
Inclua CTA padrão quando apropriado: ${brand.cta.compact}

--- Contexto dos Entregáveis ---

${context}`;

    const content = await anthropicChat({
      system: systemPrompt,
      messages: [{ role: 'user', content: params.description }],
    });

    job.state = 'completed';
    job.progress = 'Conteúdo gerado';

    logger.info('ADHOC_GENERATION_COMPLETE', `Geração ad-hoc concluída para ${client.name}`, {
      service: 'generation',
      clientRecordId: params.clientRecordId,
      operatorId: params.operatorId,
    });

    return { content, jobId };
  } catch (error) {
    job.state = 'failed';
    job.results.push({
      type: 'adhoc',
      status: 'failed',
      error: (error as Error).message,
    });

    logger.error('ADHOC_GENERATION_FAILED', `Geração ad-hoc falhou: ${(error as Error).message}`, {
      service: 'generation',
      clientRecordId: params.clientRecordId,
      operatorId: params.operatorId,
    }, error as Error);

    throw error;
  }
}

// ---------------------------------------------------------------------------
// Job Status
// ---------------------------------------------------------------------------

export function getStatus(jobId: string): GenerationStatusDTO | null {
  const job = _jobs.get(jobId);
  if (!job) return null;

  return {
    jobId: job.id,
    state: job.state,
    progress: job.progress,
    deliverables: job.results
      .filter((r) => r.status === 'success')
      .map((r) => ({ type: r.type, path: r.filePath!, size: r.fileSize! })),
    errors: job.results
      .filter((r) => r.status === 'failed')
      .map((r) => r.error!)
      .filter(Boolean),
  };
}
