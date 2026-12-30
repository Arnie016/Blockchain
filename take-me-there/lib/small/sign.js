// "I agree to this plan." The server puts its mark on a name, a day and one exact trip, so a name cannot be added to a link, or a
// trip changed under a name, without this showing. It proves that much and no more: anyone can type any name, and it is no contract.
// Nothing is kept here. The names travel inside the link.
const { createHash, createHmac, timingSafeEqual } = require('crypto');
const S = v => String(v ?? '').slice(0, 160), key = () => createHash('sha256').update('sign|' + (process.env.AGENTMAIL_API_KEY || '')).digest();
const plain = t => JSON.stringify([S(t.land), S(t.area), +t.month || 0, S(t.date), (Array.isArray(t.bases) ? t.bases : []).slice(0, 12).map(b => [S(b?.[0]), +b?.[1] || 0]), (Array.isArray(t.days) ? t.days : []).slice(0, 31).map(d => [+d?.[0] || 0, (Array.isArray(d?.[1]) ? d[1] : []).slice(0, 12).map(S)])]);
const mark = (t, n, at) => createHmac('sha256', key()).update(plain(t) + '|' + n + '|' + at).digest('base64url').slice(0, 22);
const same = (a, b) => { a = Buffer.from(S(a)); b = Buffer.from(b); return a.length == b.length && timingSafeEqual(a, b); };
module.exports = (req, res) => {
  const out = (c, o) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  if (req.method != 'POST') return out(405, { error: 'post' }); if (!process.env.AGENTMAIL_API_KEY) return out(503, { error: 'off' });
  const b = req.body && typeof req.body == 'object' ? req.body : {}, t = b.trip && typeof b.trip == 'object' ? b.trip : null; if (!t?.land || !Array.isArray(t.days) || !t.days.length) return out(400, { error: 'trip' });
  if (b.name != null) { const n = String(b.name).replace(/[\p{C}|<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40), at = new Date().toISOString().slice(0, 10); return n.length < 2 ? out(400, { error: 'name' }) : out(200, { mark: [n, at, mark(t, n, at)] }); }
  const L = (Array.isArray(b.marks) ? b.marks : []).slice(0, 30).filter(m => Array.isArray(m) && typeof m[0] == 'string' && m[0].length <= 40 && /^20\d\d-\d\d-\d\d$/.test(m[1]) && same(m[2], mark(t, m[0], m[1])));
  return out(200, { marks: [...new Map(L.map(m => [m[0].toLowerCase(), m])).values()] });
};
