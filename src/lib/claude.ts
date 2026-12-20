import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { Mode } from './types';

/**
 * Calls Claude directly from the device with the user's own API key.
 * Fine for a personal demo build; a production app would send the photo to its
 * own backend, which holds the key.
 */
export const MODEL = 'claude-opus-5-5';

const schemas: Record<Mode, Record<string, unknown>> = {
  receipt: {
    type: 'object',
    additionalProperties: false,
    required: ['merchant', 'date', 'currency', 'category', 'items', 'subtotal', 'tax', 'tip', 'total', 'summary'],
    properties: {
      merchant: { type: 'string' },
      date: { type: 'string', description: 'As printed, or empty if not shown' },
      currency: { type: 'string', description: 'ISO code or symbol, e.g. USD or J$' },
      category: { type: 'string', description: 'e.g. Groceries, Dining, Fuel, Pharmacy' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'quantity', 'price'],
          properties: { name: { type: 'string' }, quantity: { type: 'number' }, price: { type: 'number', description: 'Line total' } },
        },
      },
      subtotal: { type: 'number' },
      tax: { type: 'number' },
      tip: { type: 'number' },
      total: { type: 'number' },
      summary: { type: 'string', description: 'One friendly sentence about the purchase' },
    },
  },
  menu: {
    type: 'object',
    additionalProperties: false,
    required: ['restaurant', 'language', 'cuisine', 'dishes', 'recommendation'],
    properties: {
      restaurant: { type: 'string', description: 'Name if visible, else empty' },
      language: { type: 'string', description: 'Language the menu is written in' },
      cuisine: { type: 'string' },
      dishes: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['original', 'english', 'description', 'price', 'spice', 'tags'],
          properties: {
            original: { type: 'string' },
            english: { type: 'string' },
            description: { type: 'string', description: 'What the dish is, in one short sentence' },
            price: { type: 'string' },
            spice: { type: 'integer', description: '0 none to 3 very hot' },
            tags: { type: 'array', items: { type: 'string', enum: ['vegetarian', 'vegan', 'gluten-free', 'contains nuts', 'seafood', 'dairy', 'pork', 'chef pick'] } },
          },
        },
      },
      recommendation: { type: 'string', description: 'What you would order and why, one or two sentences' },
    },
  },
  plant: {
    type: 'object',
    additionalProperties: false,
    required: ['common_name', 'scientific_name', 'confidence', 'summary', 'health', 'care', 'toxic_to_pets', 'fun_fact'],
    properties: {
      common_name: { type: 'string' },
      scientific_name: { type: 'string' },
      confidence: { type: 'number', description: '0 to 1' },
      summary: { type: 'string' },
      health: {
        type: 'object',
        additionalProperties: false,
        required: ['status', 'notes'],
        properties: { status: { type: 'string', enum: ['healthy', 'needs attention', 'unwell'] }, notes: { type: 'string' } },
      },
      care: {
        type: 'object',
        additionalProperties: false,
        required: ['light', 'water', 'soil', 'temperature', 'humidity'],
        properties: { light: { type: 'string' }, water: { type: 'string' }, soil: { type: 'string' }, temperature: { type: 'string' }, humidity: { type: 'string' } },
      },
      toxic_to_pets: { type: 'boolean' },
      fun_fact: { type: 'string' },
    },
  },
};

const prompts: Record<Mode, string> = {
  receipt: 'Read this receipt. Extract every line item with its line total, plus subtotal, tax, tip and total exactly as printed (use 0 when a value is missing). Pick a spending category.',
  menu: 'Read this menu. List up to 12 dishes with an English translation and a short plain description a visitor would understand. Flag spice level and dietary tags only when the menu or the dish makes them clear.',
  plant: 'Identify this plant and assess its health from what is visible (leaf colour, spots, drooping). Give practical home care advice. Say honestly if you are unsure.',
};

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
export async function askAbout(apiKey: string, mode: Mode, base64: string, mediaType: 'image/jpeg' | 'image/png', context: string, question: string) {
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
