// Daily limits for the hosted AI scans, kept in Postgres so they hold across every
// server instance. The numbers are the same as (or lower than) the in-memory limits in
// api/analyze.js, which still apply on top: 5 per visitor (IP) a day, 5 per account a
// day, and 60 for everyone together a day.
const { createHash } = require('node:crypto');
const { query, transaction } = require('./db');

const PER_IP = 5;
const PER_ACCOUNT = 5;
const PER_DAY_TOTAL = 60;

const today = () => new Date().toISOString().slice(0, 10);
const hashIp = (ip) =>
  createHash('sha256')
    .update('glimpse-ip:' + ip)
    .digest('hex');

/**
 * Reserves one scan. Returns { ok: true, id, left } or { ok: false, scope } where scope says
 * which limit was hit ('visitor', 'account' or 'everyone'). Limit hits are recorded too.
 * @param {{ ip: string, userId: number | null, mode: string }} who
 */
async function reserve({ ip, userId, mode }) {
  const day = today();
  const ipHash = hashIp(ip);
  return transaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(8152, $1)', [Number(day.replace(/-/g, ''))]);
    const { rows } = await db.query(
      `SELECT count(*) FILTER (WHERE ip_hash = $2)::int AS ip,
              count(*) FILTER (WHERE user_id = $3)::int AS account,
              count(*)::int AS total
       FROM analyze_calls WHERE day = $1 AND outcome IN ('pending', 'ok')`,
      [day, ipHash, userId],
    );
    const used = rows[0];
    const scope =
      used.ip >= PER_IP
        ? 'visitor'
        : userId && used.account >= PER_ACCOUNT
          ? 'account'
          : used.total >= PER_DAY_TOTAL
            ? 'everyone'
            : null;
    if (scope) {
      await db.query(
        `INSERT INTO analyze_calls (day, ip_hash, user_id, mode, outcome, scope) VALUES ($1, $2, $3, $4, 'limit', $5)`,
        [day, ipHash, userId, mode, scope],
      );
      return { ok: false, scope };
    }
    const ins = await db.query(
      `INSERT INTO analyze_calls (day, ip_hash, user_id, mode, outcome) VALUES ($1, $2, $3, $4, 'pending') RETURNING id`,
      [day, ipHash, userId, mode],
    );
    const left =
      Math.min(PER_IP - used.ip, userId ? PER_ACCOUNT - used.account : PER_IP, PER_DAY_TOTAL - used.total) - 1;
    return { ok: true, id: ins.rows[0].id, left };
  });
}

/** Records how a reserved scan ended; anything but 'ok' gives the scan back. */
async function settle(id, outcome) {
  await query(`UPDATE analyze_calls SET outcome = $2 WHERE id = $1 AND outcome = 'pending'`, [id, outcome]);
}

/** How many hosted scans the account has left today (for the app's banner). */
async function leftFor(ip, userId) {
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE ip_hash = $2)::int AS ip,
            count(*) FILTER (WHERE user_id = $3)::int AS account
     FROM analyze_calls WHERE day = $1 AND outcome IN ('pending', 'ok')`,
    [today(), hashIp(ip), userId],
  );
  return Math.max(0, Math.min(PER_IP - rows[0].ip, userId ? PER_ACCOUNT - rows[0].account : PER_IP));
}

module.exports = { PER_IP, PER_ACCOUNT, PER_DAY_TOTAL, hashIp, reserve, settle, leftFor };
