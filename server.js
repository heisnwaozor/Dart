import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { handleApiRequest } from './server/api.js';
import { getDatabase } from './server/db.js';

const PORT = process.env.PORT || 5173;
const DIST_DIR = path.join(process.cwd(), 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

export function checkReadiness(dbProvider = getDatabase) {
  try {
    const db = dbProvider();
    const row = db.prepare('SELECT 1 AS ok').get();
    if (row && row.ok === 1) {
      return { ready: true, database: 'ok' };
    }
    return { ready: false, database: 'unexpected_result' };
  } catch (err) {
    return { ready: false, database: 'unreachable', error: err.message };
  }
}

export function createAppServer({ distDir = DIST_DIR, dbProvider = getDatabase } = {}) {
  return http.createServer(async (req, res) => {
    const pathname = req.url ? req.url.split('?')[0] : '/';

    if (req.method === 'GET' && pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() }));
      return;
    }

    if (req.method === 'GET' && pathname === '/ready') {
      const status = checkReadiness(dbProvider);
      res.writeHead(status.ready ? 200 : 503, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ status: status.ready ? 'ready' : 'not_ready', ...status, timestamp: new Date().toISOString() }));
      return;
    }

    // Try API routes first
    if (req.url && req.url.startsWith('/api/')) {
      const handled = await handleApiRequest(req, res);
      if (handled) return;
    }

    // Serve static files from dist/ if built
    let filePath = path.join(distDir, pathname === '/' ? 'index.html' : pathname);

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }

    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>Dart Server Running</h1><p>API is active. Run "npm run build" to serve client assets.</p>');
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createAppServer();
  server.listen(PORT, () => {
    console.log(`Dart SQLite Server listening on http://localhost:${PORT}`);
  });
}
