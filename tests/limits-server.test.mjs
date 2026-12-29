// api/analyze.js with the daily limits counted in Postgres (the Anthropic SDK is a stand-in).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, beforeEach, describe, it } from 'node:test';
import { call, freshSchema, skip } from './support/database.mjs';

const require = createRequire(import.meta.url);
const sdk = await import('./support/mocks/anthropic-sdk.mjs');
require.cache[require.resolve('@anthropic-ai/sdk')] = {
  id: 'sdk-stand-in',
  loaded: true,
  exports: { default: sdk.default },
};

const body = { mode: 'menu', image: 'QUJDRA==', mediaType: 'image/jpeg' };

describe('hosted scan limits in Postgres', { skip }, () => {
  let analyze;
  let auth;
  let db;
  before(async () => {
    await freshSchema('test_limits');
    process.env.ANTHROPIC_API_KEY = 'placeholder-for-tests';
    analyze = require('../api/analyze.js');
    auth = require('../api/auth.js');
    db = require('../server/db.js');
  });
  after(async () => {
    delete process.env.ANTHROPIC_API_KEY;
    await db?.closeDatabase();
  });
  beforeEach(() => {
    sdk.requests.length = 0;
    sdk.replies.length = 0;
  });

  const scanAs = (ip, token) => {
    sdk.replies.push(sdk.textReply('{}'));
    return call(analyze, { method: 'POST', body, ip, token });
  };

  it('records each scan and gives failures back', async () => {
    assert.equal((await scanAs('10.2.0.1')).status, 200);
    sdk.replies.length = 0;
    sdk.replies.push(new Error('boom'));
    assert.equal((await call(analyze, { method: 'POST', body, ip: '10.2.0.1' })).status, 502);
    const { rows } = await db.query(`SELECT outcome FROM analyze_calls ORDER BY id`);
    assert.deepEqual(
      rows.map((r) => r.outcome),
      ['ok', 'failed'],
    );
  });

  it('holds a signed-in account to 5 a day, even from different networks', async () => {
    const s = (
      await call(auth, { method: 'POST', body: { action: 'signup', email: 'z@example.com', password: 'longenough' } })
    ).data;
    for (let i = 0; i < 5; i++) assert.equal((await scanAs(`10.3.0.${i}`, s.token)).status, 200);
    const sixth = await scanAs('10.3.0.99', s.token);
    assert.equal(sixth.status, 429);
    assert.deepEqual(sixth.data, { error: 'limit', limit: 5, scope: 'account' });
    const hits = await db.query(`SELECT scope FROM analyze_calls WHERE outcome = 'limit'`);
    assert.deepEqual(
      hits.rows.map((r) => r.scope),
      ['account'],
    );
  });

  it('stops everyone at 60 a day in total and never calls Claude past a limit', async () => {
    await db.query(
      `INSERT INTO analyze_calls (day, ip_hash, mode, outcome) SELECT current_date, 'x' || g, 'menu', 'ok' FROM generate_series(1, 60) g`,
    );
    sdk.replies.length = 0;
    const r = await call(analyze, { method: 'POST', body, ip: '10.4.0.1' });
    assert.equal(r.status, 429);
    assert.equal(r.data.scope, 'everyone');
    assert.equal(sdk.requests.length, 0);
  });
});
