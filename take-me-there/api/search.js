// Search over 174,179 open Wikivoyage listings. The looking is done in lib/places.js.
const { find } = require('../lib/places.js');
module.exports = (req, res) => {
  const u = new URL(req.url, 'http://x'), g = k => u.searchParams.get(k), [code, out] = find({ q: g('q'), e: g('e'), n: g('n'), k: g('k'), c: g('c') });
  res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (code == 200 && (out.total || g('c'))) res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=604800, stale-while-revalidate=86400');
  res.end(JSON.stringify(out));
};
