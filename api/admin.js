// GET /api/admin  the owner view (admins; demo accounts see it read-only).
const { overview } = require('../server/admin');
const { requireUser } = require('../server/auth');
const { route } = require('../server/http');

module.exports = route({
  GET: async (req) => ({ body: await overview(await requireUser(req)) }),
});
