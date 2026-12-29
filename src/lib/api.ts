import { Platform } from 'react-native';

/**
 * Talks to Glimpse's Vercel functions. The web app uses its own site; the phone apps
 * use the live web address. Every call has a timeout, and any failure to reach the
 * server comes back as an ApiError with status 0, so the app can keep working on the phone.
 */
export const LIVE_URL = 'https://glimpse-ai-camera.vercel.app';
export const API_BASE = Platform.OS === 'web' ? '' : LIVE_URL;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'error',
  ) {
    super(message);
  }
  /** The server could not be reached, or has no database right now. */
  get unreachable() {
    return this.status === 0 || this.status === 503;
  }
}

type Options = { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; token?: string | null; timeoutMs?: number };

function timeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  if (typeof AbortController === 'undefined') return undefined;
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

export async function api<T>(
  path: string,
  { method = 'GET', body, token, timeoutMs = 12000 }: Options = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeoutSignal(timeoutMs),
    });
  } catch {
    throw new ApiError(0, 'Could not reach the Glimpse server.', 'offline');
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // A page that is not JSON (for example the local dev server) means there is no API here.
    throw new ApiError(0, 'The Glimpse server is not available here.', 'offline');
  }
  if (!res.ok) {
    const d = (data ?? {}) as { error?: string; code?: string };
    throw new ApiError(res.status, d.error || `Request failed (${res.status})`, d.code);
  }
  return data as T;
}

/** A friendly line for any error from api(). */
export function describeError(err: unknown, offline = 'Offline: your scans are saved on this phone.') {
  if (err instanceof ApiError) {
    if (err.unreachable) return offline;
    return err.message;
  }
  return 'Something went wrong. Try again.';
}
