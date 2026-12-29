// Local stand-in for Vercel: serves the exported web app (dist/) and the functions in api/
// on one address, so the whole stack runs on a laptop against a local Postgres.
//   npx expo export -p web
//   DATABASE_URL=postgres://postgres:pg@localhost:5432/glimpse_ai_camera npm run dev:server
// then open http://localhost:3000 (ANTHROPIC_API_KEY is optional; without it scans fall back to samples)
const { Buffer } = require('node:buffer');
const { createReadStream, existsSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { extname, join, normalize } = require('node:path');

const PORT = Number(process.env.PORT || 3000);
const DIST = join(process.cwd(), 'dist');
const FUNCTIONS = ['admin', 'analyze', 'auth', 'health', 'scans'];
const handlers = Object.fromEntries(FUNCTIONS.map((n) => [n, require(`../api/${n}.js`)]));
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.ttf': 'font/ttf',
};

function withHelpers(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(data));
  };
  return res;
}

createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const name = url.pathname.match(/^\/api\/([a-z]+)$/)?.[1];
  if (name && handlers[name]) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    let body = raw;
    try {
      body = raw ? JSON.parse(raw) : undefined;
    } catch {
      // the function answers a bad body itself
    }
    req.body = body;
    req.query = Object.fromEntries(url.searchParams);
    req.headers['x-forwarded-for'] ||= req.socket.remoteAddress || 'local';
    await handlers[name](req, withHelpers(res));
    return;
  }
  let file = normalize(join(DIST, decodeURIComponent(url.pathname)));
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  if (!existsSync(file)) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Build the web app first: npx expo export -p web');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Glimpse on http://localhost:${PORT} (functions: ${FUNCTIONS.join(', ')})`));
