import { Platform } from 'react-native';
import type { Mode } from './types';

/**
 * Web visitors without their own key can run a few real scans a day through Glimpse's
 * own endpoint (api/analyze.js), which holds the key on the server. Installed apps keep
 * using the person's own key from Settings.
 */
export const hostedAvailable = Platform.OS === 'web';
export const HOSTED_PER_DAY = 5;

export class HostedError extends Error {
  constructor(
    public kind: 'limit' | 'busy' | 'unavailable' | 'failed',
    message: string,
  ) {
    super(message);
  }
}

/** `token` (when signed in) lets the server count the scan against the account's own daily limit too. */
export async function analyseHosted(
  mode: Mode,
  base64: string,
  mediaType: 'image/jpeg' | 'image/png',
  token?: string | null,
) {
  if (base64.length > 1_400_000) throw new HostedError('failed', 'That photo is too large. Try a smaller one.');
  let res: Response;
  try {
    res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ mode, image: base64, mediaType }),
    });
  } catch {
    throw new HostedError('failed', 'No connection. Check your internet and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.result) return { result: data.result, remaining: Number(data.remaining ?? 0) };
  if (res.status === 429 && data.error === 'limit' && data.scope === 'everyone')
    throw new HostedError(
      'limit',
      "Today's free scans for everyone are used up. Here's a sample instead, or add your own Claude API key in Settings.",
    );
  if (res.status === 429 && data.error === 'limit')
    throw new HostedError(
      'limit',
      `You've used today's ${HOSTED_PER_DAY} free scans${data.scope === 'account' ? ' on your account' : ' on the web'}. Here's a sample instead, or add your own Claude API key in Settings for unlimited scans.`,
    );
  if (res.status === 429)
    throw new HostedError('busy', 'Glimpse is busy right now. Here is a sample while you wait a moment.');
  if (res.status === 503)
    throw new HostedError('unavailable', 'Free web scans are switched off right now. Here is a sample instead.');
  if (res.status === 422) throw new HostedError('failed', "Claude couldn't help with this photo. Try a different one.");
  throw new HostedError('failed', "That scan didn't work. Here is a sample instead, or try again.");
}
