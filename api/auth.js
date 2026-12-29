// Accounts.
//   GET  /api/auth                                   the signed-in user (Authorization: Bearer <token>)
//   POST /api/auth { action: 'signup', email, password, name? }
//   POST /api/auth { action: 'signin', email, password }
//   POST /api/auth { action: 'demo' }                a private demo account with the sample scans
//   POST /api/auth { action: 'signout' }
const { createDemoUser, createSession, requireUser, signIn, signOut, signUp } = require('../server/auth');
const { HttpError, clientIp, readBody, route } = require('../server/http');
const { seedSamples } = require('../server/scans');

module.exports = route({
  GET: async (req) => ({ body: { user: await requireUser(req) } }),
  POST: async (req) => {
    const body = readBody(req);
    const ip = clientIp(req);
    switch (body.action) {
      case 'signup':
        return { status: 201, body: await signUp(body, ip) };
      case 'signin':
        return { body: await signIn(body, ip) };
      case 'demo': {
        const user = await createDemoUser(ip);
        await seedSamples(user.id);
        return { body: await createSession(user) };
      }
      case 'signout':
        await signOut(req);
        return { body: { ok: true } };
      default:
        throw new HttpError(400, 'Unknown action.', 'bad_action');
    }
  },
});
