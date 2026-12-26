// The Vercel function in api/analyze.js, with the Anthropic SDK replaced by a stand-in.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, beforeEach, describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const sdk = await import('./support/mocks/anthropic-sdk.mjs');
require.cache[require.resolve('@anthropic-ai/sdk')] = {
  id: 'sdk-stand-in',
  loaded: true,
  exports: { default: sdk.default },
};
const handler = require('../api/analyze.js');
const spec = require('../src/lib/spec.json');

let n = 0;
function call({ method = 'POST', body, ip } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        resolve({ status: this.statusCode, data, headers: this.headers });
      },
    };
    handler({ method, body, headers: { 'x-forwarded-for': ip ?? `10.0.0.${++n}` } }, res);
  });
}
const scan = (over = {}) => ({ mode: 'receipt', image: 'QUJDRA==', mediaType: 'image/jpeg', ...over });

describe('hosted analysis endpoint', () => {
  before(() => {
    process.env.ANTHROPIC_API_KEY = 'placeholder-for-tests';
  });
  after(() => {
    delete process.env.ANTHROPIC_API_KEY;
  });
  beforeEach(() => {
    sdk.requests.length = 0;
    sdk.replies.length = 0;
  });

  it('only accepts POST and needs a server key', async () => {
    assert.equal((await call({ method: 'GET' })).status, 405);
    delete process.env.ANTHROPIC_API_KEY;
    assert.equal((await call({ body: scan() })).status, 503);
    process.env.ANTHROPIC_API_KEY = 'placeholder-for-tests';
  });

  it('rejects bad modes, non-base64 data and oversized photos', async () => {
    assert.equal((await call({ body: scan({ mode: 'selfie' }) })).status, 400);
    assert.equal((await call({ body: scan({ image: '<script>' }) })).status, 400);
    assert.equal((await call({ body: 'not json' })).status, 400);
    assert.equal((await call({ body: scan({ image: 'A'.repeat(1_400_001) }) })).status, 413);
    assert.equal(sdk.requests.length, 0);
  });

  it("runs the same schema and prompt as the app and returns Claude's JSON", async () => {
    sdk.replies.push(sdk.textReply(JSON.stringify({ merchant: 'Brew Lab', total: 12 })));
    const r = await call({ body: JSON.stringify(scan({ mediaType: 'image/png' })), ip: '1.1.1.1' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { result: { merchant: 'Brew Lab', total: 12 }, remaining: 4 });
    assert.equal(r.headers['Cache-Control'], 'no-store');
    const body = sdk.requests[0].body;
    assert.deepEqual(body.output_config.format.schema, spec.schemas.receipt);
    assert.equal(body.messages[0].content[0].source.media_type, 'image/png');
    assert.equal(body.messages[0].content[1].text, spec.prompts.receipt);
  });

  it('allows five scans per visitor a day', async () => {
    for (let i = 0; i < 5; i++) {
      sdk.replies.push(sdk.textReply('{}'));
      assert.equal((await call({ body: scan(), ip: '2.2.2.2' })).status, 200);
    }
    const sixth = await call({ body: scan(), ip: '2.2.2.2' });
    assert.deepEqual([sixth.status, sixth.data], [429, { error: 'limit', limit: 5 }]);
  });

  it('gives the scan back when Claude refuses or fails', async () => {
    sdk.replies.push(sdk.textReply('{}', 'refusal'));
    assert.equal((await call({ body: scan(), ip: '3.3.3.3' })).status, 422);
    sdk.replies.push(Object.assign(new Error('overloaded'), { status: 429 }));
    assert.deepEqual((await call({ body: scan(), ip: '3.3.3.3' })).data, { error: 'busy' });
    sdk.replies.push(new Error('boom'));
    assert.deepEqual((await call({ body: scan(), ip: '3.3.3.3' })).data, { error: 'failed' });
    sdk.replies.push(sdk.textReply('{}'));
    assert.equal((await call({ body: scan(), ip: '3.3.3.3' })).data.remaining, 4, 'none of the failures used a scan');
  });
});
