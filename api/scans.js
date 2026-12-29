// Scan history for the signed-in account.
//   GET    /api/scans?q=&mode=&cursor=     newest first, 20 a page, search words and type filter
//   GET    /api/scans?id=<id>              one scan
//   POST   /api/scans { scan }             save or update (follow-ups); thumbnail optional, ~100 KB at most
//   DELETE /api/scans?id=<id>              delete one
const { requireUser } = require('../server/auth');
const { param, readBody, route } = require('../server/http');
const { deleteScan, getScan, listScans, saveScan } = require('../server/scans');

module.exports = route({
  GET: async (req) => {
    const user = await requireUser(req);
    const id = param(req, 'id');
    if (id) return { body: { scan: await getScan(user.id, id) } };
    return {
      body: await listScans(user.id, { q: param(req, 'q'), mode: param(req, 'mode'), cursor: param(req, 'cursor') }),
    };
  },
  POST: async (req) => {
    const user = await requireUser(req);
    return { body: await saveScan(user.id, readBody(req).scan) };
  },
  DELETE: async (req) => {
    const user = await requireUser(req);
    return { body: await deleteScan(user.id, param(req, 'id')) };
  },
});
