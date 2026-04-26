import Anthropic from '@anthropic-ai/sdk';
import { loadConfig } from '../config.js';
import { logger } from './logger.js';

let _client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!_client) {
    const config = loadConfig();
    _client = new Anthropic({
      apiKey: config.anthropicApiKey,
    });
  }
  return _client;
}

/**
 * Sends a chat message to the Anthropic API and returns the response text.
 */
export async function chat(params: {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
}): Promise<string> {
  const config = loadConfig();
  const client = getClient();

  try {
    const response = await client.messages.create({
      model: config.anthropicModel,
      max_tokens: params.maxTokens ?? 4096,
      system: params.system,
      messages: params.messages,
    });

    // Extract text from response
    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock?.text ?? '';
  } catch (error) {
    logger.error('ANTHROPIC_ERROR', `Erro na API Anthropic: ${(error as Error).message}`, {
      service: 'chat',
    }, error as Error);
    throw error;
  }
}

/**
 * Health check for the Anthropic API.
 */
export async function ping(): Promise<boolean> {
  try {
    const client = getClient();
    const config = loadConfig();
    // Send a minimal request to check connectivity
    await client.messages.create({
      model: config.anthropicModel,
      max_tokens: 10,
      messages: [{ role: 'user', content: 'ping' }],
    });
    return true;
  } catch {
    return false;
  }
}
