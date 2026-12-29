// Database tests run against a local Postgres when TEST_DATABASE_URL is set, for example
//   TEST_DATABASE_URL=postgres://postgres:pg@localhost:5432/glimpse_ai_camera npm test
// Each test file gets its own empty schema, so files can run in parallel.
// Without TEST_DATABASE_URL these tests are skipped (CI provides a Postgres service).
import pg from 'pg';

export const TEST_DB = process.env.TEST_DATABASE_URL || '';
export const skip = TEST_DB ? false : 'set TEST_DATABASE_URL to run the database tests';

/** Points the server code at a fresh schema. */
export async function freshSchema(name) {
  const admin = new pg.Client({ connectionString: TEST_DB });
  await admin.connect();
  await admin.query(`DROP SCHEMA IF EXISTS ${name} CASCADE`);
  await admin.query(`CREATE SCHEMA ${name}`);
  await admin.end();
  const sep = TEST_DB.includes('?') ? '&' : '?';
  process.env.DATABASE_URL = `${TEST_DB}${sep}options=${encodeURIComponent(`-c search_path=${name}`)}`;
}

/**
 * Calls a Vercel Node-style function the way Vercel would and resolves with
 * { status, data, headers }.
 */
export function call(handler, { method = 'GET', body, token, ip = '203.0.113.9', query = {} } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { 'x-forwarded-for': ip };
    if (token) headers.authorization = `Bearer ${token}`;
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
      end() {
        resolve({ status: this.statusCode, data: undefined, headers: this.headers });
      },
    };
    const qs = new URLSearchParams(query).toString();
    Promise.resolve(handler({ method, body, headers, query, url: `/api${qs ? `?${qs}` : ''}` }, res)).catch(reject);
  });
}
