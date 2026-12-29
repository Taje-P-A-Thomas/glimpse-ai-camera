// Helpers shared by the functions in api/ (Vercel's Node request/response style).
const { NoDatabaseError } = require('./db');

class HttpError extends Error {
  /**
   * @param {number} status
   * @param {string} message
   * @param {string} [code]
   */
  constructor(status, message, code = 'error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const HEADERS = {
  'Cache-Control': 'no-store',
  // The phone apps call the live site from outside a browser; the web app calls it from the same site.
  // Tokens travel in the Authorization header, never in cookies, so an open origin is safe here.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization',
};

/** @param {any} res @param {number} status @param {unknown} body */
function send(res, status, body) {
  for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v);
  if (body === undefined) return res.status(status).end();
  return res.status(status).json(body);
}

const MAX_BODY = 600_000;

/** The JSON body as an object (Vercel parses JSON bodies; strings are parsed here). @param {any} req */
function readBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    if (body.length > MAX_BODY) throw new HttpError(413, 'That upload is too big.', 'too_big');
    try {
      body = JSON.parse(body || '{}');
    } catch {
      throw new HttpError(400, 'The request body must be JSON.', 'bad_json');
    }
  }
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body))
    throw new HttpError(400, 'The request body must be a JSON object.', 'bad_json');
  return body;
}

/** One query-string value. @param {any} req @param {string} name @returns {string} */
function param(req, name) {
  const v = req.query && req.query[name];
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return String(v[0] ?? '');
  try {
    return new URL(req.url || '/', 'http://local').searchParams.get(name) || '';
  } catch {
    return '';
  }
}

/** @param {any} req */
function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '')
    .split(',')[0]
    .trim();
  return (fwd || String(req.headers['x-real-ip'] || '') || 'unknown').slice(0, 64);
}

/** The bearer token, if any. @param {any} req */
function bearer(req) {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

const OFFLINE_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01', '53300']);

/**
 * Builds a function from per-method handlers that return { status?, body }.
 * Errors become clean JSON; nothing about bodies, passwords or tokens is logged.
 * @param {Record<string, (req: any) => Promise<{ status?: number, body: unknown }>>} handlers
 */
function route(handlers) {
  return async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204);
    const fn = handlers[req.method];
    if (!fn) return send(res, 405, { error: 'That method is not supported here.', code: 'method' });
    try {
      const out = await fn(req);
      return send(res, out.status || 200, out.body);
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message, code: err.code });
      if (err instanceof NoDatabaseError)
        return send(res, 503, { error: 'Accounts are offline right now.', code: 'no_database' });
      const code = err && err.code;
      if (code && OFFLINE_CODES.has(code))
        return send(res, 503, { error: 'The database is not answering. Try again soon.', code: 'db_unavailable' });
      console.error('api error', code || '', err instanceof Error ? err.message : 'unknown');
      return send(res, 500, { error: 'Something went wrong on the server.', code: 'server_error' });
    }
  };
}

module.exports = { HttpError, send, readBody, param, clientIp, bearer, route };
