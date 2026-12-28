// Local preview: node tools/serve.js [port]
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'); process.chdir(root);
const api = Object.fromEntries(['search', 'guide', 'plan', 'book', 'voice', 'say', 'reviews', 'health', 'days', 'desk', 'look', 'hear', 'lead', 'remind', 'mcp'].map(n => [n, require(['health', 'voice', 'hear', 'days', 'lead', 'remind', 'reviews'].includes(n) ? '../api/small.js' : '../api/' + n + '.js')])), csps = JSON.parse(fs.readFileSync('vercel.json')).headers, csp = csps[0].headers.at(-1).value;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webmanifest: 'application/manifest+json', webp: 'image/webp', woff2: 'font/woff2', wav: 'audio/wav' };
http.createServer((q, s) => {
  const p = decodeURIComponent(q.url.split('?')[0]); const m = (p == '/mcp' ? '/api/mcp' : p).match(/^\/api\/(\w+)$/);
  if (m && api[m[1]]) { if (q.method != 'POST' || m[1] == 'hear') return api[m[1]](q, s); let b = ''; q.on('data', c => b += c); return q.on('end', () => { try { q.body = JSON.parse(b || '{}'); } catch { q.body = {}; } api[m[1]](q, s); }); }
  let f = path.join(root, 'public', path.normalize(p == '/remind' ? '/remind.html' : p)); if (p == '/' || /^\/(explore|find|do|country|plan|trip|flights|passport|photos|photo|share|people|about|guide|operators|numbers|bucket|reviews|terms|show|connect)(\/|$)/.test(p)) f = path.join(root, 'public/index.html'); else if (/^\/to(\/[a-z0-9-]+)?$/.test(p)) f = path.join(f, 'index.html');
  fs.readFile(f, (e, b) => { s.setHeader('Content-Security-Policy', p == '/count.html' ? csps[1].headers.at(-1).value : csp); if (e) { s.statusCode = 404; return s.end('Not found'); } s.setHeader('Content-Type', T[f.split('.').pop()] || 'application/octet-stream'); s.end(b); });
}).listen(+process.argv[2] || 4321, () => console.log('ready'));
