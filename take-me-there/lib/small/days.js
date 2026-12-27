// What a country celebrates on the traveller's dates. Same answer for everyone who asks, so it is kept at the edge for a day.
// ?next=12 is for people with no plan yet: what the world celebrates next, soonest first.
const { on } = require('../days.js'), { next } = require('../next.js');
module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x'), g = k => u.searchParams.get(k) || '';
  if (g('next')) { const v = await next(Math.min(24, Math.max(1, +g('next') || 12))).catch(() => []); res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', v.length ? 'public, max-age=3600, s-maxage=43200, stale-while-revalidate=604800' : 'no-store'); return res.end(JSON.stringify(v)); }
  const r = await on({ land: g('c').slice(0, 60), date: g('date'), days: Math.min(21, Math.max(1, +g('days') || 1)), month: +g('month') }).catch(() => null);
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', r ? 'public, max-age=3600, s-maxage=86400' : 'no-store'); res.end(JSON.stringify(r || { on: [], near: [] }));
};
