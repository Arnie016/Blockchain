// What a trip costs, the strange ideas of esoteric mode, and the places in a TikTok or YouTube video. All free: no AI is called.
const P = require('../plan.js');
module.exports = async (req, res, f) => {
  const u = new URL(req.url, 'http://x'), g = (k, n = 60) => (u.searchParams.get(k) || '').slice(0, n), out = (code, o, keep) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', keep ? `public, max-age=3600, s-maxage=${keep}` : 'no-store'); res.end(JSON.stringify(o)); };
  if (f == 'clip') { if (!['same-origin', undefined].includes(req.headers['sec-fetch-site'])) return out(403, { error: 'elsewhere' }); const r = await require('../clip.js')(g('u', 600)).catch(() => ({ error: 'later' })); return out(200, r, r.error ? 0 : 86400); }
  const land = g('c'); if (!P.lands().includes(land)) return out(404, { error: 'land' });
  if (f == 'cost') { const towns = g('towns', 600).split('|').filter(Boolean).slice(0, 6).map(x => { const i = x.lastIndexOf(':'); return { t: x.slice(0, i), n: +x.slice(i + 1) || 1 }; }); const r = require('../cost.js')({ land, area: g('area'), towns, days: +g('days') || 7, people: +g('people') || 1 }); return r ? out(200, r, 86400) : out(200, { none: true }, 86400); }
  const r = require('../odd.js')({ land, area: g('area'), n: 8, gentle: g('gentle') == '1' }); return out(200, r || { total: 0, ideas: [] }, 86400);
};
