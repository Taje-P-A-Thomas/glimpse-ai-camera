// Hosted analysis for web visitors who have no Claude API key of their own.
// The key stays on the server (ANTHROPIC_API_KEY); the browser only sends a small,
// already-downscaled photo. Each visitor gets a few scans a day, then the app shows samples.
const Anthropic = require('@anthropic-ai/sdk').default;
const spec = require('../src/lib/spec.json');

const MODEL = 'claude-opus-5-5'; // the same model the app uses with a personal key
const PER_IP_PER_DAY = 5;
const PER_INSTANCE_PER_DAY = 60; // a ceiling on top, in case many addresses arrive at once
const MAX_BASE64 = 1_400_000; // about 1 MB of JPEG; the app sends ~150-400 KB
const MODES = new Set(['receipt', 'menu', 'plant']);

let client;
const day = () => new Date().toISOString().slice(0, 10);
let counts = { day: day(), total: 0, ip: new Map() };

function ipOf(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '')
    .split(',')[0]
    .trim();
  return fwd || String(req.headers['x-real-ip'] || '') || 'unknown';
}

function take(ip) {
  if (counts.day !== day()) counts = { day: day(), total: 0, ip: new Map() };
  const used = counts.ip.get(ip) || 0;
  if (used >= PER_IP_PER_DAY || counts.total >= PER_INSTANCE_PER_DAY) return -1;
  counts.ip.set(ip, used + 1);
  counts.total += 1;
  return PER_IP_PER_DAY - used - 1;
}

function giveBack(ip) {
  const used = counts.ip.get(ip) || 0;
  if (used > 0) counts.ip.set(ip, used - 1);
  if (counts.total > 0) counts.total -= 1;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'unavailable' });

  let body = req.body;
  try {
    if (typeof body === 'string') body = JSON.parse(body || '{}');
  } catch {
    body = {};
  }
  const { mode, image, mediaType } = body || {};
  if (!MODES.has(mode) || typeof image !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200)))
    return res.status(400).json({ error: 'bad request' });
  if (image.length > MAX_BASE64) return res.status(413).json({ error: 'too big' });
  const media = mediaType === 'image/png' ? 'image/png' : 'image/jpeg';

  const ip = ipOf(req);
  const left = take(ip);
  if (left < 0) return res.status(429).json({ error: 'limit', limit: PER_IP_PER_DAY });

  try {
    client ||= new Anthropic({ maxRetries: 1, timeout: 55_000 });
    const msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 6000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: spec.schemas[mode] } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: media, data: image } },
            { type: 'text', text: spec.prompts[mode] },
          ],
        },
      ],
    });
    if (msg.stop_reason === 'refusal') {
      giveBack(ip);
      return res.status(422).json({ error: 'refused' });
    }
    const text = msg.content.find((b) => b.type === 'text');
    if (!text) {
      giveBack(ip);
      return res.status(502).json({ error: 'empty' });
    }
    return res.status(200).json({ result: JSON.parse(text.text), remaining: left });
  } catch (e) {
    giveBack(ip);
    const status = e && e.status === 429 ? 429 : 502;
    return res.status(status).json({ error: status === 429 ? 'busy' : 'failed' });
  }
};
