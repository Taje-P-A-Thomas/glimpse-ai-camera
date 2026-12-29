// Scan history kept on the server, per account: the AI result JSON, follow-up questions,
// and at most a small thumbnail (about 100 KB), or no image at all.
const spec = require('../src/lib/spec.json');
const sampleResults = require('../src/lib/samples.json');
const { query } = require('./db');
const { HttpError } = require('./http');

const MODES = new Set(['receipt', 'menu', 'plant']);
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const THUMB = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const MAX_THUMB = 140_000; // characters of base64, about 100 KB of image
const MAX_RESULT = 60_000;
const MAX_SCANS = 200; // per account; the oldest go first
const PAGE = 20;

/** A short title like the app's (merchant and total, restaurant and dish count, plant name). */
function titleOf(mode, r) {
  if (mode === 'receipt') {
    const total = Number(r.total);
    return `${r.merchant || 'Receipt'} · ${r.currency || ''}${Number.isFinite(total) ? total.toFixed(2) : ''}`;
  }
  if (mode === 'menu')
    return `${r.restaurant || r.cuisine || 'Menu'} · ${Array.isArray(r.dishes) ? r.dishes.length : 0} dishes`;
  return String(r.common_name || 'Plant');
}

/** The words a search should find: names, items, dishes and categories. */
function searchTextOf(mode, r) {
  const parts = [titleOf(mode, r), mode];
  if (mode === 'receipt') {
    parts.push(r.merchant, r.category, r.summary);
    for (const it of Array.isArray(r.items) ? r.items : []) parts.push(it && it.name);
  } else if (mode === 'menu') {
    parts.push(r.restaurant, r.cuisine, r.language, r.recommendation);
    for (const d of Array.isArray(r.dishes) ? r.dishes : [])
      parts.push(d && d.english, d && d.original, ...(d?.tags || []));
  } else {
    parts.push(r.common_name, r.scientific_name, r.summary, r.health && r.health.status);
  }
  return parts
    .filter((p) => typeof p === 'string' && p)
    .join(' ')
    .toLowerCase()
    .slice(0, 4000);
}

/** Checks a scan from the app; returns a clean copy or throws a 400 with a clear reason. */
function cleanScan(s, now = Date.now()) {
  if (!s || typeof s !== 'object') throw new HttpError(400, 'Send the scan as an object.', 'bad_scan');
  if (typeof s.id !== 'string' || !ID.test(s.id)) throw new HttpError(400, 'That scan id is not valid.', 'bad_scan');
  if (!MODES.has(s.mode)) throw new HttpError(400, 'Unknown scan type.', 'bad_scan');
  const r = s.result;
  if (!r || typeof r !== 'object' || Array.isArray(r)) throw new HttpError(400, 'The scan has no result.', 'bad_scan');
  for (const key of spec.schemas[s.mode].required)
    if (!(key in r)) throw new HttpError(400, `The ${s.mode} result is missing "${key}".`, 'bad_scan');
  const resultJson = JSON.stringify(r);
  if (resultJson.length > MAX_RESULT) throw new HttpError(413, 'That result is too big to save.', 'too_big');
  const createdAt = Number(s.createdAt);
  if (!Number.isFinite(createdAt) || createdAt < Date.UTC(2020, 0, 1) || createdAt > now + 86400000)
    throw new HttpError(400, 'The scan time is not valid.', 'bad_scan');
  const sample = typeof s.sample === 'string' && s.sample in sampleResults ? s.sample : null;
  const thumb = typeof s.imageUri === 'string' && THUMB.test(s.imageUri.slice(0, 40)) ? s.imageUri : null;
  const thumbOk = Boolean(thumb && thumb.length <= MAX_THUMB && THUMB.test(thumb));
  const followUps = (Array.isArray(s.followUps) ? s.followUps : [])
    .filter((f) => f && typeof f.q === 'string' && typeof f.a === 'string')
    .slice(0, 30)
    .map((f) => ({ q: f.q.slice(0, 500), a: f.a.slice(0, 6000) }));
  return {
    id: s.id,
    mode: s.mode,
    result: r,
    resultJson,
    createdAt: Math.round(createdAt),
    sample,
    thumb: thumbOk ? thumb : null,
    thumbDropped: Boolean(thumb) && !thumbOk,
    followUps,
  };
}

/** @param {any} row */
const toScan = (row) => ({
  id: row.id,
  mode: row.mode,
  title: row.title,
  imageUri: row.thumb || '',
  createdAt: row.created_at,
  ...(row.sample ? { sample: row.sample } : {}),
  result: row.result,
  followUps: row.follow_ups,
});

/** Saves (or updates) one scan for the account. */
async function saveScan(userId, input) {
  const s = cleanScan(input);
  await query(
    `INSERT INTO scans (user_id, id, mode, title, result, thumb, sample, follow_ups, created_at, search)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8::jsonb, $9, $10)
     ON CONFLICT (user_id, id) DO UPDATE SET
       follow_ups = EXCLUDED.follow_ups, thumb = coalesce(EXCLUDED.thumb, scans.thumb), updated_at = now()`,
    [
      userId,
      s.id,
      s.mode,
      titleOf(s.mode, s.result),
      s.resultJson,
      s.thumb,
      s.sample,
      JSON.stringify(s.followUps),
      s.createdAt,
      searchTextOf(s.mode, s.result),
    ],
  );
  await query(
    `DELETE FROM scans WHERE user_id = $1 AND id IN (
       SELECT id FROM scans WHERE user_id = $1 ORDER BY created_at DESC, id DESC OFFSET $2)`,
    [userId, MAX_SCANS],
  );
  return { id: s.id, thumbSaved: Boolean(s.thumb), thumbDropped: s.thumbDropped };
}

const escapeLike = (q) => q.replace(/[\\%_]/g, (c) => '\\' + c);

/**
 * The account's scans, newest first, optionally filtered by type and words.
 * `cursor` is the "createdAt|id" of the last scan of the previous page.
 */
async function listScans(userId, { q = '', mode = '', cursor = '', limit = PAGE } = {}) {
  if (mode && !MODES.has(mode)) throw new HttpError(400, 'Unknown scan type.', 'bad_param');
  const words = q.trim().toLowerCase().slice(0, 80);
  let before = null;
  if (cursor) {
    const m = /^(\d{1,16})\|([A-Za-z0-9_-]{1,80})$/.exec(cursor);
    if (!m) throw new HttpError(400, 'That page cursor is not valid.', 'bad_param');
    before = { at: Number(m[1]), id: m[2] };
  }
  const size = Math.min(Math.max(1, limit), 50);
  const { rows } = await query(
    `SELECT id, mode, title, result, thumb, sample, follow_ups, created_at FROM scans
     WHERE user_id = $1
       AND ($2 = '' OR mode = $2)
       AND ($3 = '' OR search LIKE '%' || $3 || '%' ESCAPE '\\')
       AND ($4::bigint IS NULL OR (created_at, id) < ($4::bigint, $5::text))
     ORDER BY created_at DESC, id DESC LIMIT $6`,
    [userId, mode, escapeLike(words), before ? before.at : null, before ? before.id : '', size + 1],
  );
  const page = rows.slice(0, size).map(toScan);
  const last = page[page.length - 1];
  return { scans: page, nextCursor: rows.length > size && last ? `${last.createdAt}|${last.id}` : null };
}

async function getScan(userId, id) {
  if (!ID.test(id)) throw new HttpError(400, 'That scan id is not valid.', 'bad_param');
  const { rows } = await query(
    `SELECT id, mode, title, result, thumb, sample, follow_ups, created_at FROM scans WHERE user_id = $1 AND id = $2`,
    [userId, id],
  );
  if (!rows[0]) throw new HttpError(404, 'That scan is not in your history.', 'not_found');
  return toScan(rows[0]);
}

/** Deletes one of the account's scans. Deleting one that is already gone is fine. */
async function deleteScan(userId, id) {
  if (!ID.test(id)) throw new HttpError(400, 'That scan id is not valid.', 'bad_param');
  const { rowCount } = await query(`DELETE FROM scans WHERE user_id = $1 AND id = $2`, [userId, id]);
  return { deleted: rowCount > 0 };
}

/** Gives a new demo account the three bundled samples. */
async function seedSamples(userId, now = Date.now()) {
  const ids = Object.keys(sampleResults);
  const modes = { 'sample-receipt': 'receipt', 'sample-menu': 'menu', 'sample-plant': 'plant' };
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    await saveScan(userId, {
      id: `${id}-demo`,
      mode: modes[id],
      sample: id,
      createdAt: now - (i + 1) * 3600000,
      result: sampleResults[id],
      followUps: [],
    });
  }
}

module.exports = {
  MAX_SCANS,
  MAX_THUMB,
  titleOf,
  searchTextOf,
  cleanScan,
  saveScan,
  listScans,
  getScan,
  deleteScan,
  seedSamples,
};
