// One small Postgres pool per serverless instance. DATABASE_URL is set on Vercel (Neon);
// without it the account endpoints answer 503 and the app keeps history on the phone.
const pg = require('pg');
const { SCHEMA } = require('./schema');

// BIGINT values here stay well under 2^53; DATE stays a YYYY-MM-DD string.
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1082, (v) => v);

class NoDatabaseError extends Error {
  constructor() {
    super('DATABASE_URL is not set');
  }
}

/** @type {import('pg').Pool | null} */
let pool = null;
/** @type {Promise<void> | null} */
let schemaReady = null;

const isLocal = (url) => /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
const hasDatabase = () => Boolean(process.env.DATABASE_URL);

/** @returns {import('pg').Pool} */
function getPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new NoDatabaseError();
  if (!pool) {
    pool = new pg.Pool({
      connectionString: url,
      max: 3,
      ssl: isLocal(url) ? false : true,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
    });
    pool.on('error', () => {
      // An idle client dropped (Neon scales to zero). The next query opens a new one.
    });
  }
  return pool;
}

/** Creates the tables once per instance; safe to run from many instances at once. */
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const client = await getPool().connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(724200)');
        await client.query(SCHEMA);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    })().catch((err) => {
      schemaReady = null; // try again on the next request
      throw err;
    });
  }
  return schemaReady;
}

/**
 * Runs one parameterised statement.
 * @param {string} text
 * @param {unknown[]} [params]
 */
async function query(text, params = []) {
  await ensureSchema();
  return getPool().query(text, params);
}

/**
 * Runs `fn` inside one transaction, rolling back if it throws.
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function transaction(fn) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Closes the pool (tests only). */
async function closeDatabase() {
  const p = pool;
  pool = null;
  schemaReady = null;
  if (p) await p.end();
}

module.exports = { NoDatabaseError, hasDatabase, query, transaction, closeDatabase };
