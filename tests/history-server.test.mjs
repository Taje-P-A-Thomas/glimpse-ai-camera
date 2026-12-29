import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, describe, it } from 'node:test';
import { call, freshSchema, skip } from './support/database.mjs';

const require = createRequire(import.meta.url);
const samples = require('../src/lib/samples.json');

const scan = (id, over = {}) => ({
  id,
  mode: 'receipt',
  imageUri: 'data:image/jpeg;base64,QUJDRA==',
  createdAt: Date.now() - 1000,
  result: samples['sample-receipt'],
  followUps: [],
  ...over,
});

describe('saved scan history (Postgres)', { skip }, () => {
  let api;
  let db;
  let a;
  let b;
  before(async () => {
    await freshSchema('test_history');
    api = { auth: require('../api/auth.js'), scans: require('../api/scans.js'), admin: require('../api/admin.js') };
    db = require('../server/db.js');
    const signup = async (email, ip) =>
      (await call(api.auth, { method: 'POST', body: { action: 'signup', email, password: 'longenough' }, ip })).data;
    a = await signup('a@example.com', '10.1.0.1');
    b = await signup('b@example.com', '10.1.0.2');
  });
  after(() => db?.closeDatabase());

  const save = (s, who = a) => call(api.scans, { method: 'POST', token: who.token, body: { scan: s } });
  const list = (query = {}, who = a) => call(api.scans, { token: who.token, query });

  it('saves the result JSON and a small thumbnail, and lists newest first', async () => {
    assert.deepEqual((await save(scan('s1', { createdAt: Date.now() - 5000 }))).data, {
      id: 's1',
      thumbSaved: true,
      thumbDropped: false,
    });
    await save(scan('s2', { mode: 'plant', result: samples['sample-plant'], imageUri: '' }));
    const r = await list();
    assert.deepEqual(
      r.data.scans.map((s) => s.id),
      ['s2', 's1'],
    );
    assert.equal(r.data.scans[1].result.merchant, 'Brew Lab Cafe');
    assert.equal(r.data.scans[1].imageUri, 'data:image/jpeg;base64,QUJDRA==');
    assert.equal(r.data.scans[0].imageUri, '');
  });

  it('keeps thumbnails small: a big one is dropped and the scan saved without it', async () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(150_000);
    const r = await save(scan('s3', { imageUri: big }));
    assert.equal(r.data.thumbDropped, true);
    const one = await call(api.scans, { token: a.token, query: { id: 's3' } });
    assert.equal(one.data.scan.imageUri, '');
  });

  it('searches the words in results and filters by type', async () => {
    assert.deepEqual((await list({ q: 'croissant' })).data.scans.map((s) => s.id).sort(), ['s1', 's3']);
    assert.deepEqual(
      (await list({ mode: 'plant' })).data.scans.map((s) => s.id),
      ['s2'],
    );
    assert.equal((await list({ q: '100%_' })).data.scans.length, 0, 'wildcards are taken literally');
    assert.equal((await list({ mode: 'selfie' })).status, 400);
  });

  it('pages with a cursor', async () => {
    for (let i = 0; i < 25; i++) await save(scan(`p${i}`, { createdAt: Date.now() - 100000 - i }));
    const first = await list();
    assert.equal(first.data.scans.length, 20);
    const second = await list({ cursor: first.data.nextCursor });
    const ids = new Set([...first.data.scans, ...second.data.scans].map((s) => s.id));
    assert.equal(ids.size, 28);
    assert.equal(second.data.nextCursor, null);
  });

  it('updates follow-ups, keeps accounts apart, and deletes', async () => {
    await save(scan('s1', { followUps: [{ q: 'Tip?', a: 'Yes, $5.' }] }));
    assert.equal((await call(api.scans, { token: a.token, query: { id: 's1' } })).data.scan.followUps.length, 1);
    assert.equal((await call(api.scans, { token: b.token, query: { id: 's1' } })).status, 404);
    assert.equal((await list({}, b)).data.scans.length, 0);
    const del = await call(api.scans, { method: 'DELETE', token: b.token, query: { id: 's1' } });
    assert.deepEqual(del.data, { deleted: false }, "b cannot delete a's scan");
    const mine = await call(api.scans, { method: 'DELETE', token: a.token, query: { id: 's1' } });
    assert.deepEqual(mine.data, { deleted: true });
    assert.equal(
      (await call(api.scans, { token: a.token })).data.scans.some((s) => s.id === 's1'),
      false,
    );
  });

  it('refuses broken scans with a reason, and anyone signed out', async () => {
    const missing = await save(scan('bad', { result: { merchant: 'x' } }));
    assert.equal(missing.status, 400);
    assert.match(missing.data.error, /missing/);
    assert.equal((await save(scan('bad id!'))).status, 400);
    assert.equal((await save(scan('later', { createdAt: Date.now() + 5 * 86400000 }))).status, 400);
    assert.equal((await call(api.scans, {})).status, 401);
  });

  it('shows the owner view to admins, read-only to demos, and not to members', async () => {
    assert.equal((await call(api.admin, { token: a.token })).status, 403);
    await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [b.user.id]);
    const view = await call(api.admin, { token: b.token });
    assert.equal(view.status, 200);
    assert.equal(view.data.viewer, 'admin');
    assert.equal(view.data.daily.length, 14);
    assert.equal(view.data.accounts.members, 2);
    assert.equal(view.data.saved.total, 27);
    const demo = (await call(api.auth, { method: 'POST', body: { action: 'demo' }, ip: '10.1.0.9' })).data;
    assert.equal((await call(api.admin, { token: demo.token })).data.viewer, 'demo');
  });
});
