import { api } from './api';
import type { Mode, Scan } from './types';

/**
 * The app's side of the saved-history API (api/scans.js). Scans are stored per account
 * with their AI result, follow-ups and, when small enough, a thumbnail.
 */
export const MAX_THUMB = 140_000; // characters of base64; bigger thumbnails are saved without the image

export type HistoryPage = { scans: Scan[]; nextCursor: string | null };
export type HistoryQuery = { q?: string; mode?: Mode | ''; cursor?: string | null };

export type Overview = {
  viewer: 'admin' | 'demo';
  accounts: { members: number; newThisWeek: number; demoSandboxes: number };
  saved: { total: number; receipt: number; menu: number; plant: number; with_photo: number };
  today: { used: number; ceiling: number; limitHits: { visitor: number; account: number; everyone: number } };
  daily: { day: string; scans: number; limitHits: number; failed: number }[];
};

/** What gets uploaded: the scan without a thumbnail that is too big. */
export function forUpload(scan: Scan): Scan {
  const thumbOk = scan.imageUri.startsWith('data:image/') && scan.imageUri.length <= MAX_THUMB;
  return { ...scan, imageUri: thumbOk ? scan.imageUri : '' };
}

export const history = {
  list(token: string, { q = '', mode = '', cursor = null }: HistoryQuery = {}) {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (mode) params.set('mode', mode);
    if (cursor) params.set('cursor', cursor);
    const qs = params.toString();
    return api<HistoryPage>(`/api/scans${qs ? `?${qs}` : ''}`, { token });
  },
  save(token: string, scan: Scan) {
    return api<{ id: string; thumbSaved: boolean }>('/api/scans', {
      method: 'POST',
      token,
      body: { scan: forUpload(scan) },
      timeoutMs: 20000,
    });
  },
  remove(token: string, id: string) {
    return api<{ deleted: boolean }>(`/api/scans?id=${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },
  overview(token: string) {
    return api<Overview>('/api/admin', { token });
  },
};
