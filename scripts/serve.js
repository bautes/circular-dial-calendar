// Zero-dependency static server for the demo: `npm run demo` then open the URL.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT) || 5173;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  let path = normalize(decodeURIComponent(url.pathname));
  // let the demo's relative asset URLs resolve against /demo/
  if (path === sep || path === '/') {
    response.writeHead(302, { location: '/demo/index.html' }).end();
    return;
  }
  if (path === '/demo') path = join('demo', 'index.html');

  const file = join(root, path);
  // refuse anything that escapes the package directory
  if (!file.startsWith(root)) {
    response.writeHead(403).end('forbidden');
    return;
  }

  let stat;
  try {
    stat = statSync(file);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' }).end(`not found: ${path}`);
    return;
  }
  if (stat.isDirectory()) {
    response.writeHead(302, { location: `${path.replace(/\/$/, '')}/index.html` }).end();
    return;
  }

  response.writeHead(200, {
    'content-type': types[extname(file)] || 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  createReadStream(file).pipe(response);
}).listen(port, () => {
  console.log(`demo → http://localhost:${port}/`);
});
