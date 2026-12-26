import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { Mode } from './types';
import spec from './spec.json';

/**
 * Calls Claude directly from the device with the user's own API key.
 * Fine for a personal demo build; a production app would send the photo to its
 * own backend, which holds the key.
 */
export const MODEL = 'claude-opus-5-5';

// The schemas and prompts live in spec.json so the hosted endpoint (api/analyze.js) uses exactly the same ones.
const schemas = spec.schemas as Record<Mode, Record<string, unknown>>;
const prompts = spec.prompts as Record<Mode, string>;

function client(apiKey: string) {
  // dangerouslyAllowBrowser: the key belongs to the person using the app, on their own device
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

function firstText(msg: BetaMessage) {
  if (msg.stop_reason === 'refusal') throw new Error("Claude couldn't help with this image.");
  for (const block of msg.content) if (block.type === 'text') return block.text;
  throw new Error('No answer came back. Please try again.');
}

export async function analyse(apiKey: string, mode: Mode, base64: string, mediaType: 'image/jpeg' | 'image/png') {
  const msg = await client(apiKey).beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: schemas[mode] } },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
          { type: 'text', text: prompts[mode] },
        ],
      },
    ],
  });
  try {
    return JSON.parse(firstText(msg));
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error('The answer was cut off. Please try again.');
    throw e;
  }
}

/** A plain-text follow-up question about the same photo. */
export async function askAbout(
  apiKey: string,
  mode: Mode,
  base64: string,
  mediaType: 'image/jpeg' | 'image/png',
  context: string,
  question: string,
) {
  const msg = await client(apiKey).beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: `You help people understand photos of a ${mode}. Answer in two or three short, friendly sentences of plain text with no markdown.`,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
          { type: 'text', text: `What you found earlier: ${context}\n\nQuestion: ${question}` },
        ],
      },
    ],
  });
  return firstText(msg).trim();
}

export async function testKey(apiKey: string) {
  await client(apiKey).models.retrieve(MODEL);
}

export function friendlyError(e: unknown) {
  if (e instanceof Anthropic.AuthenticationError) return 'That API key was not accepted. Check it in Settings.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'This API key does not have access to that model.';
  if (e instanceof Anthropic.RateLimitError) return 'Too many requests right now. Wait a moment and try again.';
  if (e instanceof Anthropic.APIConnectionError) return 'No connection to Claude. Check your internet.';
  if (e instanceof Anthropic.APIError) return `Claude returned an error (${e.status ?? 'unknown'}).`;
  return e instanceof Error ? e.message : 'Something went wrong.';
}
