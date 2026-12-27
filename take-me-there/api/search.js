// Search over 174,179 open Wikivoyage listings. The looking is done in lib/places.js.
const { find, get } = require('../lib/places.js'), { top } = require('../lib/plan.js');
module.exports = (req, res) => {
  const u = new URL(req.url, 'http://x'), g = k => u.searchParams.get(k), [code, out] = find({ q: g('q'), e: g('e'), n: g('n'), k: g('k'), c: g('c') });
  // A country page opens with what its guide keeps coming back to, not with whatever has the longest entry.
  if (code == 200 && g('c') && g('k') && !g('q') && !g('e')) try { const n = Math.min(200, Math.max(1, +g('n') || 40)), L = top(g('c'), g('k')).slice(0, n * 2 + 20).map(get).filter(Boolean).slice(0, n); if (L.length >= Math.min(n, out.places.length)) out.places = L; } catch { }
  res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (code == 200 && (out.total || g('c'))) res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=604800, stale-while-revalidate=86400');
  res.end(JSON.stringify(out));
};
