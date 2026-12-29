import { scanToText } from './export';
import type { Mode, Scan } from './types';

/** Filters scans on the phone the same way the server does: by type, then by words anywhere in the result. */
export function filterScans(scans: Scan[], q: string, mode: Mode | '') {
  const words = q.trim().toLowerCase();
  return scans.filter((s) => (!mode || s.mode === mode) && (!words || scanToText(s).toLowerCase().includes(words)));
}
