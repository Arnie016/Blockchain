// Local preview: node tools/serve.js [port]
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'); process.chdir(root);
const search = require('../api/search.js'), csp = JSON.parse(fs.readFileSync('vercel.json')).headers[0].headers.at(-1).value;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' };
http.createServer((q, s) => {
  const p = decodeURIComponent(q.url.split('?')[0]); if (p == '/api/search') return search(q, s);
  let f = path.join(root, 'public', path.normalize(p)); if (p == '/' || /^\/(find|do|country|trip|flights|passport|photos|photo|share|people|about)(\/|$)/.test(p)) f = path.join(root, 'public/index.html');
  fs.readFile(f, (e, b) => { s.setHeader('Content-Security-Policy', csp); if (e) { s.statusCode = 404; return s.end('Not found'); } s.setHeader('Content-Type', T[f.split('.').pop()] || 'application/octet-stream'); s.end(b); });
}).listen(+process.argv[2] || 4321, () => console.log('ready'));
