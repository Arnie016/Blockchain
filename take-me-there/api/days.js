// What a country celebrates on the traveller's dates. Same answer for everyone who asks, so it is kept at the edge for a day.
const { on } = require('../lib/days.js');
module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x'), g = k => u.searchParams.get(k) || '', r = await on({ land: g('c').slice(0, 60), date: g('date'), days: Math.min(21, Math.max(1, +g('days') || 1)), month: +g('month') }).catch(() => null);
  res.statusCode = 200; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', r ? 'public, max-age=3600, s-maxage=86400' : 'no-store'); res.end(JSON.stringify(r || { on: [], near: [] }));
};
