// Accounts: email + password (scrypt, per-user salt), sessions as random 32-byte tokens
// of which only the SHA-256 hash is stored, a 30-day expiry, and a per-IP rate limit
// on sign-in and sign-up kept in Postgres. "Try the demo" makes a private sandbox account.
const { Buffer } = require('node:buffer');
const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { query } = require('./db');
const { HttpError, bearer } = require('./http');

/** @typedef {'member' | 'admin' | 'demo'} Role */
/** @typedef {{ id: number, email: string, name: string, role: Role }} PublicUser */
/** @typedef {{ token: string, user: PublicUser, expiresAt: string }} Session */

const SESSION_DAYS = 30;
const KEY_LEN = 64;
const DEMO_DOMAIN = 'demo.glimpse.example';
const LIMITS = { auth: { max: 10, minutes: 10 }, demo: { max: 20, minutes: 10 } };

/** @param {any} u @returns {PublicUser} */
const toPublic = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role });

/** @param {string} password @param {string} salt @returns {Promise<Buffer>} */
const derive = (password, salt) =>
  new Promise((resolve, reject) =>
    scrypt(password, salt, KEY_LEN, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
  );

/** Hashes a password with a fresh (or given) salt. @param {string} password */
async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { hash: (await derive(password, salt)).toString('hex'), salt };
}

/** Constant-time check of a password against a stored hash. */
async function verifyPassword(password, salt, hash) {
  const expected = Buffer.from(hash, 'hex');
  const actual = await derive(password, salt);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** @param {string} token */
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,}$/;

/** Checks and normalises sign-up or sign-in fields, with messages people can act on. */
function validateCredentials(body, signingUp) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  if (!email) throw new HttpError(400, 'Enter your email address.', 'email');
  if (email.length > 254 || !EMAIL.test(email))
    throw new HttpError(400, 'That email address does not look right.', 'email');
  if (!password) throw new HttpError(400, 'Enter your password.', 'password');
  if (signingUp && password.length < 8)
    throw new HttpError(400, 'Use at least 8 characters for the password.', 'password');
  if (password.length > 200)
    throw new HttpError(400, 'That password is too long (200 characters at most).', 'password');
  if (signingUp && email.endsWith('@' + DEMO_DOMAIN))
    throw new HttpError(400, 'That address is kept for demo accounts.', 'email');
  return { email, password, name };
}

/** Counts this attempt and refuses once an IP has made too many in the window. */
async function rateLimit(ip, action) {
  const { max, minutes } = LIMITS[action];
  const { rows } = await query(
    `SELECT count(*)::int AS n FROM auth_attempts WHERE ip = $1 AND action = $2 AND at > now() - make_interval(mins => $3)`,
    [ip, action, minutes],
  );
  if (rows[0].n >= max)
    throw new HttpError(
      429,
      `Too many tries from this network. Wait ${minutes} minutes and try again.`,
      'rate_limited',
    );
  await query(`INSERT INTO auth_attempts (ip, action) VALUES ($1, $2)`, [ip, action]);
  if (Math.random() < 0.05) await query(`DELETE FROM auth_attempts WHERE at < now() - interval '1 day'`);
}

const adminEmails = () =>
  new Set(
    (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );

/** @param {PublicUser} user @returns {Promise<PublicUser>} */
async function promoteIfOwner(user) {
  if (user.role === 'member' && adminEmails().has(user.email)) {
    await query(`UPDATE users SET role = 'admin' WHERE id = $1`, [user.id]);
    return { ...user, role: 'admin' };
  }
  return user;
}

/** Starts a 30-day session and returns the only copy of its token. @returns {Promise<Session>} */
async function createSession(user) {
  const token = randomBytes(32).toString('base64url');
  const { rows } = await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3)) RETURNING expires_at`,
    [hashToken(token), user.id, SESSION_DAYS],
  );
  await query(`DELETE FROM sessions WHERE user_id = $1 AND expires_at < now()`, [user.id]);
  return { token, user, expiresAt: rows[0].expires_at.toISOString() };
}

async function signUp(body, ip) {
  const { email, password, name } = validateCredentials(body, true);
  await rateLimit(ip, 'auth');
  const { hash, salt } = await hashPassword(password);
  const { rows } = await query(
    `INSERT INTO users (email, name, password_hash, password_salt) VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role`,
    [email, name, hash, salt],
  );
  if (!rows[0]) throw new HttpError(409, 'There is already an account with that email. Sign in instead.', 'exists');
  return createSession(await promoteIfOwner(toPublic(rows[0])));
}

// Compared against when the email is unknown, so a miss takes as long as a wrong password.
const DUMMY = { salt: '00'.repeat(16), hash: '00'.repeat(KEY_LEN) };

async function signIn(body, ip) {
  const { email, password } = validateCredentials(body, false);
  await rateLimit(ip, 'auth');
  const { rows } = await query(
    `SELECT id, email, name, role, password_hash, password_salt FROM users WHERE email = $1`,
    [email],
  );
  const user = rows[0];
  const ok = await verifyPassword(
    password,
    user ? user.password_salt : DUMMY.salt,
    user ? user.password_hash : DUMMY.hash,
  );
  if (!user || !ok || user.role === 'demo')
    throw new HttpError(401, 'That email and password do not match.', 'credentials');
  return createSession(await promoteIfOwner(toPublic(user)));
}

/**
 * A fresh, private demo account for this visitor (nobody else sees its scans).
 * Demo accounts older than a day are removed, with their scans.
 */
async function createDemoUser(ip) {
  await rateLimit(ip, 'demo');
  await query(`DELETE FROM users WHERE role = 'demo' AND created_at < now() - interval '1 day'`);
  const { hash, salt } = await hashPassword(randomBytes(24).toString('hex'));
  const email = `visitor-${randomBytes(6).toString('hex')}@${DEMO_DOMAIN}`;
  const { rows } = await query(
    `INSERT INTO users (email, name, password_hash, password_salt, role) VALUES ($1, 'Demo visitor', $2, $3, 'demo')
     RETURNING id, email, name, role`,
    [email, hash, salt],
  );
  return toPublic(rows[0]);
}

/** The signed-in user for an `Authorization: Bearer <token>` header, or a 401. @returns {Promise<PublicUser>} */
async function requireUser(req) {
  const user = await optionalUser(req);
  if (!user) throw new HttpError(401, 'Sign in to use your account.', 'signed_out');
  return user;
}

/** The signed-in user, or null when there is no valid token. @returns {Promise<PublicUser | null>} */
async function optionalUser(req) {
  const token = bearer(req);
  if (!token || token.length > 100) return null;
  const { rows } = await query(
    `SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ? toPublic(rows[0]) : null;
}

async function signOut(req) {
  const token = bearer(req);
  if (token) await query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
}

module.exports = {
  LIMITS,
  DEMO_DOMAIN,
  hashPassword,
  verifyPassword,
  hashToken,
  validateCredentials,
  rateLimit,
  createSession,
  signUp,
  signIn,
  createDemoUser,
  requireUser,
  optionalUser,
  signOut,
};
