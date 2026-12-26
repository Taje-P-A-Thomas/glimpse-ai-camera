import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import { HOSTED_PER_DAY, HostedError, analyseHosted, hostedAvailable } from '../src/lib/hosted.ts';

const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });

describe('hosted web scans', () => {
  afterEach(() => mock.restoreAll());

  it('are only offered on the web', () => {
    assert.equal(hostedAvailable, false); // these tests run as a phone
    assert.equal(HOSTED_PER_DAY, 5);
  });

  it('posts the photo and returns the result with scans left', async () => {
    const fetchMock = mock.method(globalThis, 'fetch', async () => reply(200, { result: { total: 9 }, remaining: 3 }));
    assert.deepEqual(await analyseHosted('receipt', 'QUJD', 'image/jpeg'), { result: { total: 9 }, remaining: 3 });
    const [url, init] = fetchMock.mock.calls[0].arguments;
    assert.equal(url, '/api/analyze');
    assert.deepEqual(JSON.parse(init.body), { mode: 'receipt', image: 'QUJD', mediaType: 'image/jpeg' });
  });

  it('refuses very large photos before uploading', async () => {
    const fetchMock = mock.method(globalThis, 'fetch', async () => reply(200, {}));
    await assert.rejects(analyseHosted('menu', 'A'.repeat(1_400_001), 'image/jpeg'), { kind: 'failed' });
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  const cases = [
    [429, { error: 'limit' }, 'limit'],
    [429, { error: 'busy' }, 'busy'],
    [503, {}, 'unavailable'],
    [422, {}, 'failed'],
    [500, {}, 'failed'],
  ];
  for (const [status, body, kind] of cases) {
    it(`maps HTTP ${status} ${body.error ?? ''} to "${kind}"`, async () => {
      mock.method(globalThis, 'fetch', async () => reply(status, body));
      await assert.rejects(
        analyseHosted('plant', 'A', 'image/jpeg'),
        (e) => e instanceof HostedError && e.kind === kind,
      );
    });
  }

  it('says so when there is no connection', async () => {
    mock.method(globalThis, 'fetch', async () => {
      throw new TypeError('offline');
    });
    await assert.rejects(analyseHosted('plant', 'A', 'image/jpeg'), {
      message: 'No connection. Check your internet and try again.',
    });
  });
});
