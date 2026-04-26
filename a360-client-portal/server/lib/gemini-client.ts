/**
 * Gemini API client for image generation.
 *
 * Uses @google/generative-ai SDK to generate slide images via
 * the Gemini image generation model. Provides graceful degradation
 * when the API key is missing — returns { ok: false } without throwing.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { loadConfig } from '../config.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GeminiImageResult {
  ok: boolean;
  image?: Buffer;
  mimeType?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const REQUEST_TIMEOUT_MS = 120_000; // 120 seconds
const RETRY_DELAY_MS = 5_000; // 5 seconds
const MAX_RETRIES = 1;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function getConfig() {
  try {
    return loadConfig();
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wraps a promise with a timeout. Rejects with a timeout error if the
 * promise does not resolve within the given duration.
 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout após ${ms}ms`)), ms);
    promise.then(
      (val) => { clearTimeout(timer); resolve(val); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generate an image from a text prompt using the Gemini API.
 *
 * - Returns `{ ok: false }` (no throw) when GEMINI_API_KEY is missing.
 * - 120-second timeout per request.
 * - 1 retry with 5-second delay on failure.
 */
export async function generateImage(prompt: string): Promise<GeminiImageResult> {
  const config = getConfig();
  if (!config?.geminiApiKey) {
    return { ok: false, error: 'GEMINI_API_KEY não configurada' };
  }

  const genAI = new GoogleGenerativeAI(config.geminiApiKey);
  const model = genAI.getGenerativeModel({
    model: config.geminiModel,
    generationConfig: {
      // @ts-expect-error — responseModalities is supported by the image generation model
      responseModalities: ['image', 'text'],
    },
  });

  let lastError: string | undefined;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await withTimeout(
        model.generateContent(prompt),
        REQUEST_TIMEOUT_MS,
      );

      const response = result.response;
      const candidates = response.candidates;

      if (!candidates || candidates.length === 0) {
        lastError = 'Nenhum candidato retornado pela API Gemini';
        if (attempt < MAX_RETRIES) {
          await sleep(RETRY_DELAY_MS);
          continue;
        }
        return { ok: false, error: lastError };
      }

      // Look for inline image data in the response parts
      for (const part of candidates[0].content.parts) {
        if (part.inlineData) {
          const imageBuffer = Buffer.from(part.inlineData.data, 'base64');
          return {
            ok: true,
            image: imageBuffer,
            mimeType: part.inlineData.mimeType,
          };
        }
      }

      lastError = 'Resposta da API Gemini não contém dados de imagem';
      if (attempt < MAX_RETRIES) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < MAX_RETRIES) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
    }
  }

  return { ok: false, error: lastError };
}

/**
 * Check if the Gemini API is available (API key is configured).
 */
export async function isAvailable(): Promise<boolean> {
  const config = getConfig();
  return !!config?.geminiApiKey;
}

/**
 * Health check: verifies API key is configured and the API is reachable.
 * Makes a lightweight request to test connectivity.
 */
export async function ping(): Promise<boolean> {
  const config = getConfig();
  if (!config?.geminiApiKey) {
    return false;
  }

  try {
    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: config.geminiModel });
    // Use a minimal request to test connectivity
    await withTimeout(
      model.generateContent('ping'),
      10_000,
    );
    return true;
  } catch {
    return false;
  }
}
