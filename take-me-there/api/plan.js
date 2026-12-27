// Trips without a conversation: the page calls this when someone changes the days, the month or the pace, or picks a country.
// GET gives one place's contact details, or the dots for the glowing map. POST builds a trip.
const P = require('../lib/plan.js');
const list = (v, n, m) => (Array.isArray(v) ? v : []).slice(0, n).map(s => String(s).slice(0, m));
module.exports = (req, res) => {
  const out = (code, o, keep) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', keep ? 'public, max-age=600, s-maxage=604800, stale-while-revalidate=86400' : 'no-store'); res.end(JSON.stringify(o)); };
  if (req.method == 'GET') {
    const u = new URL(req.url, 'http://x'), g = k => u.searchParams.get(k);
    if (g('id')) { const d = P.detail(g('c') || '', g('id').slice(0, 160)); return d ? out(200, d, true) : out(404, { error: 'No such place' }); }
    if (g('q') != null) { // a sentence, while it is still being typed: what was understood, and where on Earth it is
      const said = P.read(g('q').slice(0, 300)); return out(200, { said, ...(said.want?.length || said.part ? P.heat(said.want, said.part) : { n: 0, by: [], dots: [] }) }, true);
    }
    return out(200, P.heat((g('want') || '').split(',').map(s => s.trim().slice(0, 60)).filter(Boolean).slice(0, 4)), true);
  }
  if (req.method != 'POST') return out(405, { error: 'post' });
  const b = req.body && typeof req.body == 'object' ? req.body : {}, a = b.ask && typeof b.ask == 'object' ? b.ask : {};
  if (b.link) { const r = P.fill(typeof b.link == 'object' ? b.link : {}); return r ? out(200, r) : out(404, { error: 'This trip could not be opened.' }); }
  const r = P.make({ land: String(a.land || '').slice(0, 60), area: String(a.area || '').slice(0, 60), days: a.days, month: a.month, date: a.date, pace: a.pace, want: list(a.want, 5, 60), not: list(a.not, 6, 30), must: list(b.must, 40, 160), no: list(b.no, 60, 160) });
  return r ? out(200, r) : out(404, { error: 'There are not enough places there to build a trip.' });
};
