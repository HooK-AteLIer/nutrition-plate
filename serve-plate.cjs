const {createServer} = require('node:http');
const {createReadStream, statSync} = require('node:fs');
const {join, extname} = require('node:path');
const {analyzePhoto} = require('./photo-analysis.cjs');

const port = Number(process.argv[2] || 8766);
const host = process.env.PLATE_BIND_ADDRESS || '127.0.0.1';
const types = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.avif':'image/avif'};
types['.webmanifest'] = 'application/manifest+json; charset=utf-8';
const allowed = /^(?:manifest\.webmanifest|[a-zA-Z0-9-]+\.(?:html|js|png)|menu-photo-files\/[a-f0-9]{32}\.(?:jpg|png|webp|avif))$/;

createServer((request,response) => {
  const path = (request.url || '').split('?')[0].slice(1) || 'index.html';
  if (path === 'api/photo-analysis') return void analyzePhoto(request, response);
  if (!allowed.test(path)) return response.writeHead(404).end();
  const file = join(__dirname,path);
  let stats;
  try { stats = statSync(file); } catch { return response.writeHead(404).end(); }
  if (!stats.isFile()) return response.writeHead(404).end();
  response.writeHead(200, {
    'Content-Type':types[extname(path)],
    'Content-Length':stats.size,
    'X-Content-Type-Options':'nosniff'
  });
  if (request.method === 'HEAD') return response.end();
  createReadStream(file).on('error',() => response.destroy()).pipe(response);
}).listen(port,host,() => console.log(`http://${host}:${port}/`));
