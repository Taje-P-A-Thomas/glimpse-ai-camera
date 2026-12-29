// GET /api/health  whether accounts and saved history are available, and today's free scans left.
const { optionalUser } = require('../server/auth');
const { hasDatabase, query } = require('../server/db');
const { HttpError, clientIp, route } = require('../server/http');
const { leftFor } = require('../server/limits');

module.exports = route({
  GET: async (req) => {
    if (!hasDatabase()) throw new HttpError(503, 'Accounts are offline right now.', 'no_database');
    await query('SELECT 1');
    const user = await optionalUser(req);
    return { body: { ok: true, database: true, freeScansLeft: await leftFor(clientIp(req), user ? user.id : null) } };
  },
});
