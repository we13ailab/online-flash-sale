import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.QUICKDROP_PORT ?? 4174);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('QUICKDROP_PORT must be an integer from 1 to 65535');
}

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ...['hero', 'headphones', 'watch', 'speaker', 'lamp'].map(name => [
    `/images/${name}.webp`, [`images/${name}.webp`, 'image/webp'],
  ]),
]);

createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const file = files.get(request.url.split('?')[0]);
  if (!file) {
    response.writeHead(404).end('Not found');
    return;
  }

  try {
    const [path, type] = file;
    const body = await readFile(new URL(`./public/${path}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(500).end('Could not load page');
  }
}).listen(port, '127.0.0.1', () => console.log(`Quickdrop is running at http://127.0.0.1:${port}`));
