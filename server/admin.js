// The owner view: scans per day, how often the daily limits were hit, and accounts.
// Admins (ADMIN_EMAILS) see it; demo accounts see the same totals read-only.
const { query } = require('./db');
const { HttpError } = require('./http');
const { PER_DAY_TOTAL } = require('./limits');

/** @param {{ role: string }} viewer */
async function overview(viewer) {
  if (viewer.role !== 'admin' && viewer.role !== 'demo')
    throw new HttpError(403, 'Only the owner can open this view.', 'forbidden');
  await query(`DELETE FROM analyze_calls WHERE day < (now() - interval '60 days')::date`);

  const [users, saved, daily, today] = await Promise.all([
    query(
      `SELECT count(*) FILTER (WHERE role <> 'demo')::int AS members,
              count(*) FILTER (WHERE role <> 'demo' AND created_at > now() - interval '7 days')::int AS new_week,
              count(*) FILTER (WHERE role = 'demo')::int AS demos
       FROM users`,
    ),
    query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE mode = 'receipt')::int AS receipt,
              count(*) FILTER (WHERE mode = 'menu')::int AS menu,
              count(*) FILTER (WHERE mode = 'plant')::int AS plant,
              count(*) FILTER (WHERE thumb IS NOT NULL)::int AS with_photo
       FROM scans`,
    ),
    query(
      `SELECT d::date AS day,
              count(c.id) FILTER (WHERE c.outcome = 'ok')::int AS scans,
              count(c.id) FILTER (WHERE c.outcome = 'limit')::int AS limit_hits,
              count(c.id) FILTER (WHERE c.outcome IN ('failed', 'refused'))::int AS failed
       FROM generate_series((now() - interval '13 days')::date, now()::date, interval '1 day') AS d
       LEFT JOIN analyze_calls c ON c.day = d::date
       GROUP BY d ORDER BY d`,
    ),
    query(
      `SELECT count(*) FILTER (WHERE outcome IN ('ok', 'pending'))::int AS used,
              count(*) FILTER (WHERE outcome = 'limit' AND scope = 'visitor')::int AS visitor,
              count(*) FILTER (WHERE outcome = 'limit' AND scope = 'account')::int AS account,
              count(*) FILTER (WHERE outcome = 'limit' AND scope = 'everyone')::int AS everyone
       FROM analyze_calls WHERE day = now()::date`,
    ),
  ]);

  const t = today.rows[0];
  return {
    viewer: viewer.role,
    accounts: {
      members: users.rows[0].members,
      newThisWeek: users.rows[0].new_week,
      demoSandboxes: users.rows[0].demos,
    },
    saved: saved.rows[0],
    today: {
      used: t.used,
      ceiling: PER_DAY_TOTAL,
      limitHits: { visitor: t.visitor, account: t.account, everyone: t.everyone },
    },
    daily: daily.rows.map((r) => ({ day: r.day, scans: r.scans, limitHits: r.limit_hits, failed: r.failed })),
  };
}

module.exports = { overview };
