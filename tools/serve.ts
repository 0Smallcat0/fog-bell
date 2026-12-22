import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const page = new URL('../dist/index.html', import.meta.url);
const port = Number(process.env['PORT'] ?? 4173);
createServer((_, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(readFileSync(page));
}).listen(port, '127.0.0.1', () => console.log(`Fog Bell: http://127.0.0.1:${port}`));
