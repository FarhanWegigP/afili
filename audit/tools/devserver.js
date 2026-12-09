// Antrian perintah dev untuk app (lib/devJalan.ts). GET /push?<cmd> ; app GET /cmd -> pop
const http = require('http');
const q = [];
http.createServer((req, res) => {
  if (req.url === '/cmd') {
    const c = q.shift();
    if (c) { res.writeHead(200); res.end(c); } else { res.writeHead(204); res.end(); }
    return;
  }
  if (req.url.startsWith('/push?')) { q.push(decodeURIComponent(req.url.slice(6))); res.end('ok'); return; }
  res.writeHead(404); res.end();
}).listen(8099, '127.0.0.1', () => console.log('dev server 127.0.0.1:8099'));
