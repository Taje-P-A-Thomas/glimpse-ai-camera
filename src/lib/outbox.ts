import type { Scan } from './types';

/**
 * Changes to the saved history that wait on the phone until the server can take them.
 * Only the latest change per scan is kept: a save then a delete is just a delete.
 */
export type OutboxItem = { kind: 'save'; scan: Scan } | { kind: 'delete'; id: string };
export type Outbox = OutboxItem[];

const idOf = (item: OutboxItem) => (item.kind === 'save' ? item.scan.id : item.id);

export function queue(box: Outbox, item: OutboxItem): Outbox {
  return [...box.filter((x) => idOf(x) !== idOf(item)), item];
}

/**
 * The phone's list after a download: the server's newest scans, plus scans still
 * waiting to upload, minus scans waiting to be deleted, newest first.
 */
export function mergeScans(server: Scan[], local: Scan[], box: Outbox, max: number): Scan[] {
  const deleting = new Set(box.filter((x) => x.kind === 'delete').map(idOf));
  const waiting = new Set(box.filter((x) => x.kind === 'save').map(idOf));
  const byId = new Map<string, Scan>();
  for (const s of server) if (!deleting.has(s.id)) byId.set(s.id, s);
  for (const s of local) if (waiting.has(s.id)) byId.set(s.id, s);
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, max);
}
