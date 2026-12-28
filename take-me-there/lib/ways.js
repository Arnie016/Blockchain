// Other ways to do the same trip: the usual one, a slow one, a full one, and one that leaves the best-known towns out.
// Each is a real trip from the same engine, so the towns, distances and stops shown are the ones someone would get by pressing it.
const P = require('./plan.js'), F = require('./family.js');
const R = Math.PI / 180, km = (a, b) => 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin((b.la - a.la) * R / 2) ** 2 + Math.cos(a.la * R) * Math.cos(b.la * R) * Math.sin((b.lo - a.lo) * R / 2) ** 2)));
const bare = t => String(t || '').replace(/ \([^)]*\)$/, ''), and = L => L.length < 2 ? L[0] || '' : L.slice(0, -1).join(', ') + ' and ' + L.at(-1), n = (c, a, b) => c + ' ' + (c == 1 ? a : b);
const same = r => r.ask.pace + '|' + r.bases.map(b => b.t + b.n).join(',');
function brief(r, led) {
  const S = r.days.flatMap(d => d.slots), see = S.filter(s => r.P[s.id].k != 'e'), far = r.bases.slice(1).reduce((s, b, i) => s + km(r.bases[i], b) * 1.3, 0), pics = [], top = [...see].sort((a, b) => (b.id == r.best) - (a.id == r.best));
  for (const x of [...top.map(s => r.P[s.id].im), ...r.bases.map(b => b.m[0]?.[0])]) if (x && !pics.includes(x)) pics.push(x);
  // Two trips can share their best stop. Each card still opens with a picture of its own when it has one.
  const i = pics.findIndex(x => !led.has(x)); if (i > 0) pics.unshift(...pics.splice(i, 1)); if (pics[0]) led.add(pics[0]); pics.length = Math.min(3, pics.length);
  const per = Math.round(S.length / r.days.length); return { towns: r.bases.map(b => bare(b.t)), nights: r.bases.map(b => b.n), km: Math.round(far / 10) * 10, per, best: r.P[r.best]?.n || '', pics, facts: [n(per, 'stop', 'stops') + ' a day', far > 9 ? Math.round(far / 10) * 10 + ' km between towns' : 'no moving around'].join(', ') };
}
module.exports = q => {
  const who = F.clean(q.who), gentle = !!(who && (who.k.length || who.o || who.walk)), ask = { ...q, moves: 0, stay: [], skip: [], quiet: 0 }, now = P.make(q), usual = P.make({ ...ask, pace: 2 }); if (!now || !usual) return null;
  const k = usual.bases.length, town = usual.bases.some(b => b.t == q.area) ? q.area : '', L = [['usual', 'The usual way', 'The towns most people come for, at a steady pace.', usual, { pace: 2 }]];
  const put = (id, name, line, o) => { const r = P.make({ ...ask, ...o }); if (!r || r.bases.length < 1 || r.days.flatMap(d => d.slots).length < r.days.length) return; if (L.some(x => same(x[3]) == same(r))) return; L.push([id, name, typeof line == 'function' ? line(r) : line, r, o]); };
  put('slow', 'Slower', r => (r.bases.length < k ? 'Fewer moves, one' : 'One') + ' big thing a day, and time to sit down.', { pace: 1, moves: Math.max(1, k - 1) });
  put('full', 'See more', r => r.bases.length > k ? gentle ? 'One more town, without filling the days.' : 'One more town, early starts and most evenings out.' : gentle ? 'A little more in each day.' : 'Early starts and most evenings out.', { pace: gentle ? 2 : 3, moves: Math.min(5, k + 1) });
  const out = usual.bases.map(b => b.t).filter(t => t != town);
  if (out.length) put('quiet', 'Off the usual path', r => { const a = r.bases.map(b => bare(b.t)).filter(t => t != bare(town)).slice(0, 2), b = out.map(bare).filter(t => !a.includes(t)).slice(0, 2); return a.length && b.length ? `${and(a)} instead of ${and(b)}.` : 'Towns fewer people get to.'; }, { pace: gentle ? 1 : 2, skip: out, quiet: 1 });
  if (L.length < 2) return [];
  const led = new Set(); return L.map(([id, name, line, r, o]) => ({ id, name, line, ...brief(r, led), on: same(r) == same(now), ask: { pace: 2, moves: 0, stay: [], skip: [], quiet: 0, ...o } }));
};
