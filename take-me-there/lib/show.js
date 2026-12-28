// Turns a trip into a short show: a list of scenes, each with one photograph and one or two sentences that can be read aloud.
// Every sentence is put together from the trip and from the travel guides behind it. Nothing is written by an AI.
const P = require('./plan.js');
const bare = t => String(t || '').replace(/ \([^)]*\)$/, ''), cap = s => s.replace(/^./, c => c.toUpperCase()), WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], num = n => WORD[n] || String(n), nights = n => `${num(n)} ${n == 1 ? 'night' : 'nights'}`;
const and = L => L.length < 2 ? L[0] || '' : L.slice(0, -1).join(', ') + ' and ' + L.at(-1);
// The first whole sentence that is worth hearing. A sentence that is too long is left out rather than cut in the middle.
const heard = (s, max = 170) => { const t = String(s || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim(), S = t.match(/[^.!?]+(?:\.(?=\d)[^.!?]+)*[.!?]+(?=\s|$)/g) || (t ? [t + '.'] : []); for (const x of S.slice(0, 2)) { const y = x.trim(); if (y.length >= 18 && y.length <= max && !/https?:|www\.|@|\+?\d[\d -]{8,}/.test(y)) return cap(y); } return ''; };
const day = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const LEAD = [['First, ', 'Start with ', 'In the morning, '], ['Then ', 'After that, ', 'Next, '], ['And ', 'Later, ', 'To finish, ']];
module.exports = q => {
  const r = P.fill(q); if (!r) return null; const { ask, bases: B, days: D } = r, S = [], where = bare(ask.area) || ask.land, m = ask.month ? P.MONTHS[ask.month - 1].replace(/^./, c => c.toUpperCase()) : '';
  const put = (kind, at, o) => S.push({ kind, at, ...o, say: [o.lead ?? '', o.line].filter(Boolean).join(' ').slice(0, 480) });
  const slept = B.filter(b => b.n), cover = r.P[r.best]?.im || B[0].m[0]?.[0] || B[0].b;
  put('open', 'open', { base: 0, kicker: ask.land == where ? `${D.length} ${D.length == 1 ? 'day' : 'days'}` : `${D.length} ${D.length == 1 ? 'day' : 'days'}, ${ask.land}`, title: where, im: cover, line: `${cap(num(D.length))} ${D.length == 1 ? 'day' : 'days'} in ${where}${ask.date ? ', from ' + day(ask.date) : m ? ' in ' + m : ''}. ${slept.length ? cap(and(slept.map(b => `${nights(b.n)} in ${bare(b.t)}`))) + '.' : ''}`.trim() });
  D.forEach((d, i) => {
    const b = B[d.b], first = !i || D[i - 1].b != d.b;
    if (first && (B.length > 1 || b.why)) { const c = ask.month && b.cl ? b.cl[ask.month - 1] : null, w = heard(b.why && (/^(?:an?|the|one|home|where|known|famous|famed)\b/i.test(b.why) ? `${bare(b.t)} is ${b.why}` : b.why).replace(/([^.!?])$/, '$1.'), 200) || heard(b.i, 200); put('town', 'd' + i, { base: d.b, day: i, kicker: i ? `Day ${i + 1}, a new town` : 'Where you start', title: bare(b.t), im: b.m[0]?.[0] || b.b, wide: !b.m[0], line: [w, c ? `In ${m} it is usually ${c[0]} to ${c[1]} degrees.` : ''].filter(Boolean).join(' ') || `This is where you sleep for ${nights(b.n)}.`, lead: i ? `Day ${num(i + 1)}: on to ${bare(b.t)}.` : '' }); }
    // At most three scenes a day: the things to see first, then a meal if there is room for it.
    const all = d.slots.map((s, j) => ({ ...r.P[s.id], j })), see = all.filter(p => p.k != 'e'), eat = all.filter(p => p.k == 'e'), pick = [...see.slice(0, 3)]; if (pick.length < 3 && eat.some(p => heard(p.d))) pick.push(eat.find(p => heard(p.d))); pick.sort((a, b) => a.j - b.j);
    pick.forEach((p, k) => { const rest = all.filter(x => !pick.includes(x)).map(x => x.n); put('stop', 'd' + i, { base: d.b, day: i, id: p.id, la: p.la, lo: p.lo, k3: p.k, town: bare(p.p), w: p.w || '', kicker: `Day ${i + 1}${d.date ? ', ' + day(d.date) : ''}`, title: p.n, im: p.im, line: heard(p.d), lead: `${k || first && B.length > 1 ? '' : `Day ${num(i + 1)}. `}${p.k == 'e' ? (p.j < d.slots.length - 1 ? 'Lunch at ' : 'Dinner at ') : LEAD[Math.min(k, 2)][(i + k) % 3]}${p.n}.`, ...(k == pick.length - 1 && rest.length ? { also: 'Also that day: ' + and(rest.slice(0, 3)) + '.' } : {}) }); });
  });
  const see = (P.check(q)?.see || []).slice(0, 3).map(x => x.t.replace(/[.!?]*$/, '.'));
  put('care', 'end', { base: B.length - 1, kicker: 'Before you go', title: 'Good to know', im: B.at(-1).m[1]?.[0] || B.at(-1).b || cover, line: see.join(' ') || 'Check the opening days of each place before you book.', lead: 'Before you go.' });
  return { where, land: ask.land, days: D.length, bases: B.map(b => ({ t: bare(b.t), la: b.la, lo: b.lo })), scenes: S };
};
