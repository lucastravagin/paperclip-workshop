import { v4 as uuidv4 } from 'uuid';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '../db/client.js';
import * as schema from '../db/schema.js';
import { search as ragSearch, type RAGResult } from './rag-service.js';
import { chat as anthropicChat } from '../lib/anthropic-client.js';
import { logger } from '../lib/logger.js';
import type { ChatResponse, ChatSource, ChatMessageDTO } from '../../shared/types.js';

const MAX_HISTORY_MESSAGES = 50;

// ── Generation Intent Detection ──────────────────────────────────────────────

export type GenerationIntent =
  | { type: 'standard'; deliverableType: string }
  | { type: 'adhoc'; description: string };

const STANDARD_PATTERNS: Array<{ pattern: RegExp; type: string }> = [
  { pattern: /gerar?\s+(?:um\s+)?pitch\s*deck/i, type: 'pitch-deck-pptx' },
  { pattern: /gerar?\s+(?:uma?\s+)?proposta/i, type: 'proposta-comercial' },
  { pattern: /gerar?\s+(?:um\s+)?briefing/i, type: 'briefing-prospect' },
  { pattern: /gerar?\s+(?:uma?\s+)?landing\s*page/i, type: 'landing-page' },
  { pattern: /gerar?\s+(?:um\s+)?one[- ]?pager/i, type: 'one-pager' },
  { pattern: /gerar?\s+(?:um\s+)?playbook/i, type: 'playbook-vendas' },
  { pattern: /gerar?\s+(?:um\s+)?mapeamento/i, type: 'mapeamento-nicho' },
  { pattern: /gerar?\s+(?:um\s+)?email/i, type: 'email-followup' },
  { pattern: /gerar?\s+(?:uma?\s+)?estratégia\s+gtm/i, type: 'gtm-strategy' },
];

const ADHOC_PATTERNS = [
  /(?:cri(?:e|ar)|gerar?|faz(?:er)?|escrever?)\s+(?:um\s+)?resumo/i,
  /(?:cri(?:e|ar)|gerar?|faz(?:er)?|escrever?)\s+(?:um\s+)?email/i,
  /(?:cri(?:e|ar)|gerar?|faz(?:er)?|escrever?)\s+(?:uma?\s+)?narrativa/i,
  /(?:cri(?:e|ar)|gerar?|faz(?:er)?|escrever?)\s+(?:um\s+)?texto/i,
  /(?:cri(?:e|ar)|gerar?|faz(?:er)?|escrever?)\s+(?:um\s+)?documento/i,
];

export function detectGenerationIntent(message: string): GenerationIntent | null {
  // Check standard deliverable patterns
  for (const { pattern, type } of STANDARD_PATTERNS) {
    if (pattern.test(message)) {
      return { type: 'standard', deliverableType: type };
    }
  }

  // Check adhoc patterns
  for (const pattern of ADHOC_PATTERNS) {
    if (pattern.test(message)) {
      return { type: 'adhoc', description: message };
    }
  }

  return null;
}

// ── Chat Service ─────────────────────────────────────────────────────────────

export async function sendMessage(params: {
  clientRecordId: string;
  sessionId?: string;
  message: string;
  actorType: 'operator' | 'client';
  actorId?: string;
}): Promise<ChatResponse & { sessionId: string }> {
  const db = getDb();

  // Get or create session
  let sessionId = params.sessionId;
  if (!sessionId) {
    sessionId = uuidv4();
    await db.insert(schema.chatSessions).values({
      id: sessionId,
      clientRecordId: params.clientRecordId,
      actorType: params.actorType,
      actorId: params.actorId ?? null,
      messageCount: 0,
      createdAt: new Date(),
      lastMessageAt: new Date(),
    });
  }

  // Save user message
  const userMessageId = uuidv4();
  await db.insert(schema.chatMessages).values({
    id: userMessageId,
    sessionId,
    role: 'user',
    content: params.message,
    sources: null,
    createdAt: new Date(),
  });

  // Get client name for system prompt
  const [client] = await db
    .select()
    .from(schema.clientRecords)
    .where(eq(schema.clientRecords.id, params.clientRecordId))
    .limit(1);

  const clientName = client?.name ?? 'Cliente';

  // Search RAG for context
  const ragResults = await ragSearch(params.clientRecordId, params.message);

  // Build context from RAG results
  const ragContext = ragResults.length > 0
    ? ragResults
        .map((r, i) => `[Fonte ${i + 1} - ${r.deliverableType}]\n${r.chunk}`)
        .join('\n\n---\n\n')
    : '';

  // Build system prompt
  const systemPrompt = buildSystemPrompt(clientName, ragContext);

  // Get recent history (limited to MAX_HISTORY_MESSAGES)
  const history = await db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, sessionId))
    .orderBy(desc(schema.chatMessages.createdAt));

  const recentMessages = history
    .slice(0, MAX_HISTORY_MESSAGES)
    .reverse()
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

  // Detect generation intent
  const generationIntent = detectGenerationIntent(params.message);

  // Call Anthropic
  const response = await anthropicChat({
    system: systemPrompt,
    messages: recentMessages,
  });

  // Build sources from RAG results
  const sources: ChatSource[] = ragResults.map((r) => ({
    deliverableId: r.deliverableId,
    deliverableType: r.deliverableType,
    excerpt: r.chunk.slice(0, 200),
  }));

  // Save assistant message
  const assistantMessageId = uuidv4();
  await db.insert(schema.chatMessages).values({
    id: assistantMessageId,
    sessionId,
    role: 'assistant',
    content: response,
    sources: sources.length > 0 ? JSON.stringify(sources) : null,
    createdAt: new Date(),
  });

  // Update session
  await db
    .update(schema.chatSessions)
    .set({
      messageCount: history.length + 1,
      lastMessageAt: new Date(),
    })
    .where(eq(schema.chatSessions.id, sessionId));

  return {
    role: 'assistant',
    content: response,
    sources,
    generationTriggered: generationIntent !== null,
    sessionId,
  };
}

export async function getHistory(sessionId: string): Promise<ChatMessageDTO[]> {
  const db = getDb();

  const messages = await db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, sessionId))
    .orderBy(schema.chatMessages.createdAt);

  return messages.map((m) => ({
    id: m.id,
    role: m.role as 'user' | 'assistant',
    content: m.content,
    sources: m.sources ? JSON.parse(m.sources) : null,
    createdAt: m.createdAt.toISOString(),
  }));
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildSystemPrompt(clientName: string, ragContext: string): string {
  let prompt = `Você é o assistente de IA da Accelera 360 — Business Accelerator.
Você tem acesso aos entregáveis gerados para o cliente ${clientName}.
Responda em Português Brasil. Use Markdown para formatação.
Quando citar informações dos documentos, indique a fonte.
Se o operador solicitar geração de conteúdo, identifique o tipo e confirme antes de gerar.
Aplique o tom profissional da Accelera 360 em todas as respostas.`;

  if (ragContext) {
    prompt += `\n\n--- Contexto dos Entregáveis ---\n\n${ragContext}`;
  }

  return prompt;
}
