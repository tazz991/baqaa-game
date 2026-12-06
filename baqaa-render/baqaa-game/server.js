// خادم «البقاء للأذكى»: يقدّم index.html ويحفظ الرومات في الذاكرة لتتزامن الأجهزة. بدون مكتبات خارجية.
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')
  .replace("const SYNC_URL='';", 'const SYNC_URL=location.origin;');
const rooms = new Map();                 // الكود ← {data, v, t}
const MAX_ROOMS = 2000, MAX_BODY = 300 * 1024, TTL = 24 * 3600 * 1000;
setInterval(() => { const now = Date.now(); for (const [k, r] of rooms) if (now - r.t > TTL) rooms.delete(k) }, 600000).unref();

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
};
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/bqa\/([A-Z0-9]{4})(\/v)?\.json$/);
  if (m) {
    const r = rooms.get(m[1]);
    if (req.method === 'GET') return send(res, 200, m[2] ? JSON.stringify(r ? r.v : null) : JSON.stringify(r ? r.data : null));
    if (req.method === 'PUT' && !m[2]) {
      let body = '', big = false;
      req.on('data', c => { body += c; if (body.length > MAX_BODY) { big = true; req.destroy() } });
      req.on('end', () => {
        if (big) return;
        try {
          const d = JSON.parse(body);
          if (!d || typeof d !== 'object' || !Number.isFinite(d.v)) throw 0;
          if (!rooms.has(m[1]) && rooms.size >= MAX_ROOMS) return send(res, 503, '{"error":"full"}');
          rooms.set(m[1], { data: d, v: d.v, t: Date.now() });
          send(res, 200, body);
        } catch (e) { send(res, 400, '{"error":"bad"}') }
      });
      return;
    }
    return send(res, 405, '{"error":"method"}');
  }
  if (url.pathname === '/' || url.pathname === '/index.html') return send(res, 200, page, 'text/html; charset=utf-8');
  send(res, 404, 'غير موجود', 'text/plain; charset=utf-8');
}).listen(PORT, () => console.log('يعمل على المنفذ ' + PORT));
