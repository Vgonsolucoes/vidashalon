import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(fileURLToPath(new URL('./public/', import.meta.url)));
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
export const server = http.createServer(async (req,res) => {
  const route = new URL(req.url,'http://localhost').pathname;
  const requested = ['/','/painel','/estudante','/matricula'].includes(route) ? 'index.html' : route.slice(1);
  const file = path.resolve(root, requested);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  try { const data=await readFile(file); res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'application/octet-stream','X-Content-Type-Options':'nosniff'}); res.end(data); }
  catch { res.writeHead(404);res.end('Página não encontrada'); }
});
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) server.listen(Number(process.env.PORT || 3100),process.env.HOST || '127.0.0.1',()=>console.log('Vida Shalom: http://localhost:'+(process.env.PORT || 3100)));
