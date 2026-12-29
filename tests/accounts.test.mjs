import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, describe, it } from 'node:test';
import { call, freshSchema, skip } from './support/database.mjs';

const require = createRequire(import.meta.url);
const { hashPassword, verifyPassword, validateCredentials } = require('../server/auth.js');

describe('passwords and fields', () => {
  it('hashes with a salt and verifies', async () => {
    const a = await hashPassword('correct horse');
    const b = await hashPassword('correct horse');
    assert.notEqual(a.salt, b.salt);
    assert.equal(await verifyPassword('correct horse', a.salt, a.hash), true);
    assert.equal(await verifyPassword('wrong', a.salt, a.hash), false);
  });

  it('explains bad fields', () => {
    assert.throws(() => validateCredentials({ email: '', password: 'x' }, false), /Enter your email/);
    assert.throws(() => validateCredentials({ email: 'a@b', password: 'longenough' }, true), /does not look right/);
    assert.throws(() => validateCredentials({ email: 'a@b.co', password: 'short' }, true), /8 characters/);
    assert.throws(
      () => validateCredentials({ email: 'x@demo.glimpse.example', password: 'longenough' }, true),
      /demo accounts/,
    );
    assert.equal(validateCredentials({ email: ' A@B.CO ', password: 'longenough' }, true).email, 'a@b.co');
  });
});

describe('accounts (Postgres)', { skip }, () => {
  let auth;
  let db;
  before(async () => {
    await freshSchema('test_accounts');
    auth = require('../api/auth.js');
    db = require('../server/db.js');
  });
  after(() => db?.closeDatabase());

  const post = (body, opts = {}) => call(auth, { method: 'POST', body, ...opts });

  it('signs up, reads the account, signs in and out', async () => {
    const up = await post({ action: 'signup', email: 'sam@example.com', password: 'longenough', name: 'Sam' });
    assert.equal(up.status, 201);
    assert.equal(up.data.user.role, 'member');
    const { rows } = await db.query('SELECT token_hash, (SELECT password_hash FROM users LIMIT 1) AS pw FROM sessions');
    assert.notEqual(rows[0].token_hash, up.data.token);
    assert.ok(!rows[0].pw.includes('longenough'));
    const me = await call(auth, { token: up.data.token });
    assert.equal(me.data.user.name, 'Sam');
    assert.equal((await post({ action: 'signin', email: 'SAM@example.com', password: 'longenough' })).status, 200);
    await post({ action: 'signout' }, { token: up.data.token });
    assert.equal((await call(auth, { token: up.data.token })).status, 401);
    assert.equal((await post({ action: 'signup', email: 'sam@example.com', password: 'longenough' })).status, 409);
    assert.equal((await post({ action: 'signin', email: 'sam@example.com', password: 'nope-nope' })).status, 401);
  });

  it('rate-limits sign-in per IP', async () => {
    const ip = '192.0.2.40';
    for (let i = 0; i < 10; i++)
      assert.equal(
        (await post({ action: 'signin', email: 'sam@example.com', password: 'bad-bad-bad' }, { ip })).status,
        401,
      );
    const blocked = await post({ action: 'signin', email: 'sam@example.com', password: 'longenough' }, { ip });
    assert.equal(blocked.status, 429);
    assert.match(blocked.data.error, /Too many tries/);
  });

  it('gives each demo visitor a private sandbox with the sample scans', async () => {
    const one = await post({ action: 'demo' }, { ip: '192.0.2.50' });
    const two = await post({ action: 'demo' }, { ip: '192.0.2.50' });
    assert.equal(one.data.user.role, 'demo');
    assert.notEqual(one.data.user.id, two.data.user.id);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM scans WHERE user_id = $1', [one.data.user.id]);
    assert.equal(rows[0].n, 3);
    const pw = await post(
      { action: 'signin', email: one.data.user.email, password: 'anything-1' },
      { ip: '192.0.2.51' },
    );
    assert.equal(pw.status, 401);
    await db.query(`UPDATE users SET created_at = now() - interval '2 days' WHERE id = $1`, [one.data.user.id]);
    await post({ action: 'demo' }, { ip: '192.0.2.52' });
    const gone = await db.query('SELECT count(*)::int AS n FROM users WHERE id = $1', [one.data.user.id]);
    assert.equal(gone.rows[0].n, 0, 'old demo sandboxes are removed');
  });

  it('makes owners admins through ADMIN_EMAILS and answers 503 without a database', async () => {
    process.env.ADMIN_EMAILS = 'owner@example.com';
    const r = await post(
      { action: 'signup', email: 'owner@example.com', password: 'longenough' },
      { ip: '192.0.2.60' },
    );
    assert.equal(r.data.user.role, 'admin');
    delete process.env.ADMIN_EMAILS;
    const url = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    const health = require('../api/health.js');
    assert.equal((await call(health)).status, 503);
    assert.equal((await post({ action: 'signin', email: 'a@b.co', password: 'x' })).data.code, 'no_database');
    process.env.DATABASE_URL = url;
    const ok = await call(health, { ip: '192.0.2.61' });
    assert.deepEqual(ok.data, { ok: true, database: true, freeScansLeft: 5 });
  });
});
