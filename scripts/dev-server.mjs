import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

const preview = process.argv.includes('--preview');
const root = process.cwd();
const port = Number(process.env.PORT || 5173);
const vite = preview
  ? null
  : await (await import('vite')).createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

const apiRoutes = {
  '/api/notes': () => import('../api/notes.js'),
  '/api/note': () => import('../api/note.js'),
  '/api/search': () => import('../api/search.js'),
};

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function decorateResponse(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (value) => {
    if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(value));
    return res;
  };
}

function servePreview(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.statusCode = 400;
    res.end('URL invalide');
    return;
  }

  const dist = resolve(root, 'dist');
  let file = resolve(dist, `.${pathname}`);
  if (file !== dist && !file.startsWith(`${dist}${sep}`)) {
    res.statusCode = 403;
    res.end('Accès refusé');
    return;
  }
  const isVaultRoute = pathname === '/coffre' || pathname === '/graph' || pathname.startsWith('/note/');
  if (isVaultRoute) file = resolve(dist, 'coffre/index.html');
  else if (existsSync(file) && statSync(file).isDirectory()) file = resolve(file, 'index.html');
  if (!isVaultRoute && (!existsSync(file) || !statSync(file).isFile())) file = resolve(dist, 'index.html');
  if (!existsSync(file)) {
    res.statusCode = 503;
    res.end('Build absent. Exécutez npm run build.');
    return;
  }
  res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
  createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  decorateResponse(res);
  const pathname = new URL(req.url, 'http://localhost').pathname;

  if (apiRoutes[pathname]) {
    try {
      const url = new URL(req.url, 'http://localhost');
      req.query = Object.fromEntries(url.searchParams);
      const { default: handler } = await apiRoutes[pathname]();
      await handler(req, res);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) res.status(500).json({ error: 'Erreur interne du serveur.' });
    }
    return;
  }

  if (preview) {
    servePreview(req, res);
    return;
  }

  if (pathname === '/coffre' || pathname === '/coffre/' || pathname === '/graph' || pathname.startsWith('/note/')) {
    req.url = '/coffre/index.html';
  }

  vite.middlewares(req, res, (error) => {
    if (error) {
      console.error(error);
      res.statusCode = 500;
      res.end('Erreur du serveur de développement.');
    }
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`\n  ZALS AtlasLog — ${preview ? 'aperçu production' : 'développement'}`);
  console.log(`  http://localhost:${port}\n`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await vite?.close();
    server.close(() => process.exit(0));
  });
}
