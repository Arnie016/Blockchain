// The planner. Left: the agent, with the steps it really took. Middle: the map. Right: the trip, which you can take apart with your hands.
import { did } from '/count.js';
import { command } from '/hands.js';
import { notice } from '/notice.js';
import { costs, wild, further, isClip, clip, clipCard } from '/more.js';
import { $, $$, esc, main, pic, onLeave, toast, go, km, place, plan as kept, calm, many, landPhoto, airports, airportField, nearAir, gflights, advice, toggleTrip, day as dayName, plus, pack, unpack, asked, bundle } from '/app.js';
import { LANGS, V, mem, uuid, who, say, hush, silent, mute, ear } from '/voice.js';
import { makeMap } from '/map.js';
import { findPhoto } from '/pics.js';
import { count, blankFam, lineup, edit, notes, quiz } from '/family.js';
import { show as calmly, check, copy as copyFound, cover, copyCover } from '/calm.js';

const M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PACE = ['', 'Relaxed', 'Steady', 'Packed'], KIND = { d: 'Do', s: 'See', e: 'Eat' };
const TRY = [['Kerala for two adults and two children, 6 and 10, a week in January', 'rivercruise'], ['Northern lights and saunas in Lapland, 5 days in February', 'aurora'], ['Street food and temples in Vietnam, 8 days in March', 'streetfood'], ['Forts, tigers and food in India, 10 days in January', 'f/f7/Jaipur_03-2016_02_Amber_Fort.jpg']];
const ICON = { d: '<path d="M4 20 10 8l4 6 2-3 4 9z"/>', s: '<path d="M3 20h18M5 20V9l7-5 7 5v11M10 20v-6h4v6"/>', e: '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 13v8M16 3c-2 2-2 8 0 9v9"/>' }, MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
const icon = k => `<span class="noph"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ICON.s}</svg></span>`;
const thumb = (p, w = 330) => p.im ? `<img src="${esc(pic(p.im, w))}" alt="" loading="lazy" decoding="async" draggable="false">` : icon(p.k);
const bare = t => String(t || '').replace(/ \([^)]*\)$/, ''), one = s => { const m = String(s).match(/^[\s\S]{16,170}?[.!?](?=\s|$)/); return m ? m[0] : String(s).slice(0, 150).replace(/[\s,;:(]+\S*$/, '') + (String(s).length > 150 ? ' …' : ''); };
const bold = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/* ---------- what the page remembers ---------- */
// Kept in this browser only. fam: who is coming. hush: questions and notes they have dealt with. keep: stops the traveller chose. no: stops they threw out. book: what the booking agent reported.
const blank = () => ({ plan: null, turns: [], keep: [], no: [], people: 2, fam: null, hush: [], diff: null, book: {}, sid: uuid(), legs: null, leg: 0 });
let X = blank(); try { X = { ...X, ...JSON.parse(mem('tmt-plan') || '{}') }; } catch { }
let past = [], day = null, open = null, busy = false, choose = null, map = null, tab = 'ask', pos = null, mode = 'plan', lens = null, draft = null, allNotes = false, sel = new Set(), selFor = '';
const save = () => mem('tmt-plan', JSON.stringify({ ...X, turns: X.turns.slice(-8) }));
const P = id => X.plan?.P[id], where = id => { for (const [d, x] of X.plan.days.entries()) { const i = x.slots.findIndex(s => s.id == id); if (i >= 0) return [d, i]; } return null; };
const snap = () => { past.push(JSON.stringify({ plan: X.plan, keep: X.keep, no: X.no, legs: X.legs, leg: X.leg })); if (past.length > (X.legs ? 12 : 30)) past.shift(); };
const keep = id => { X.keep = [...new Set([...X.keep, id])].slice(-40); X.no = X.no.filter(x => x != id); };

/* ---------- the trip as numbers ---------- */
const CUR = [[/€|\beur(?:os?)?\b/i, '€'], [/£|\bgbp\b/i, '£'], [/₹|\brs\.?|\binr\b|rupees?/i, '₹'], [/¥|\byen\b|\bjpy\b|\\(?=\d)/i, '¥'], [/฿|\bbaht\b|\bthb\b/i, '฿'], [/₫|\bdong\b|\bvnd\b/i, '₫'], [/\bus ?\$|\busd\b/i, 'US$'], [/\bs\$|\bsgd\b/i, 'S$'], [/\ba\$|\baud\b/i, 'A$'], [/\brm ?(?=\d)|\bmyr\b/i, 'RM'], [/\brp\.? ?(?=\d)|\bidr\b|rupiah/i, 'Rp'], [/\bkr\b|\b[sndk]kk?r?\b(?= ?\d)|\bsek\b|\bnok\b|\bdkk\b|\bisk\b/i, 'kr'], [/\bchf\b/i, 'CHF'], [/\$/, '$']];
const RS = new Set(['Nepal', 'Sri Lanka', 'Pakistan', 'Mauritius', 'Seychelles']);
const HOME$ = { Singapore: 'S$', Australia: 'A$', Canada: 'C$', 'New Zealand': 'NZ$', 'Hong Kong': 'HK$', 'United States': 'US$', Mexico: 'MX$' };
// "€12-20" is 12 to 20, "Adult ¥1600 (or ¥2200 with a pass)" is 1600. If a price cannot be read with confidence it is left out of the total.
export function cost(r, land) {
  const s = String(r || '').replace(/[–—]/g, '-').replace(/(\d)[\s\u00a0](?=\d{3}\b)/g, '$1'); if (!s) return null;
  if (/^\W*(?:adults?:? )?(?:entry |admission |entrance )?(?:is )?(?:free|gratis|no (?:charge|fee|entry fee)|none)\b/i.test(s)) return { lo: 0, hi: 0, c: '' };
  const num = t => { let n = +(/,\d{3}\b|\.\d{3}\b(?!\d)/.test(t) && !/[.,]\d{1,2}$/.test(t) ? t.replace(/[.,]/g, '') : t.replace(/,(\d{1,2})$/, '.$1').replace(/,/g, '')); return n; };
  const m = s.match(/(\D{0,8}?)(\d[\d.,]*\d|\d)(k?)(?:\s?-\s?(?:us|usd|eur|rs\.?|[^\d\s-]{1,3})?\s?(\d[\d.,]*\d|\d)(k?))?(\s?[^\d\s,;:()/]{1,6})?/i); if (!m) return null;
  const near = m[1] + ' ' + (m[6] || ''); let c = CUR.find(([re]) => re.test(near) || re.test(m[0]))?.[1]; if (!c) return null; if (c == '$') c = HOME$[land] || '$'; if (c == '₹' && RS.has(land)) c = 'Rs'; if (c == '£' && land == 'Egypt') c = 'E£';
  let lo = num(m[2]) * (m[3] ? 1e3 : 1), hi = m[4] ? num(m[4]) * (m[5] ? 1e3 : 1) : lo; if (!m[3] && m[5]) lo *= 1e3; if (!(lo >= 0) || !(hi >= 0)) return null; if (hi < lo) lo < hi * 100 && hi < lo / 10 ? hi = lo : [lo, hi] = [hi, lo]; if (hi > lo * 12 && lo) return null; return { lo, hi, c };
}
const money = (v, c) => (/^[A-Z][A-Za-z]|^kr/.test(c) && !/\$$/.test(c) ? c + ' ' : c) + v.toLocaleString('en', { maximumFractionDigits: v % 1 && v < 100 ? 2 : 0 });
function sums(t = X.plan) {
  const by = {}; let n = 0, all = 0; for (const d of t.days) for (const s of d.slots) { all++; const v = cost(t.P[s.id]?.r, t.ask.land); if (!v) continue; n++; if (!v.c) continue; const b = by[v.c] ||= [0, 0]; b[0] += v.lo; b[1] += v.hi; }
  return { n, all, by, text: Object.entries(by).map(([c, [a, b]]) => money(a * X.people, c) + (b > a ? ' to ' + money(b * X.people, c) : '')).join(' and ') };
}
const weekday = d => new Date(d + 'T12:00Z').getUTCDay(), shut = (p, d) => !!d && !!p?.z?.includes(weekday(d));
// Straight-line distance, stretched a little for real streets. Under 2.5 km people walk.
const hop = (a, b) => { const d = km(a, b) * 1.3; return d < .12 ? 'Next door' : d < 2.5 ? `${d < 1 ? Math.round(d * 20) * 50 + ' m' : d.toFixed(1) + ' km'}, about ${Math.max(2, Math.round(d * 13))} min on foot` : `About ${d < 10 ? d.toFixed(1) : Math.round(d)} km`; };
function name(d, first, i) { // Morning, lunch, afternoon: worked out again whenever the order changes
  const late = d.go || first; let e = 0; d.slots.forEach(s => { const p = P(s.id); if (p.k == 'e') { e++; s.w = late || e > 1 ? 'Dinner' : 'Lunch'; if (late && e > 1) s.w = 'Supper'; } else s.w = e > 1 || (late && e) ? 'Evening' : e || late ? 'Afternoon' : 'Morning'; });
}
const relabel = () => X.plan.days.forEach((d, i) => name(d, i == 0, i));
const dated = () => { const { date } = X.plan.ask; X.plan.days.forEach((d, i) => { date ? d.date = plus(date, i) : delete d.date; }); };

/* ---------- changes made by hand ---------- */
const change = (f, msg) => { snap(); f(); relabel(); X.diff = null; save(); open = null; drawTrip(); drawMap(false); recheck(); if (msg) toast(msg); };
// Nothing about the people goes into a shared trip, so this holds the places only.
const post = o => fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }).then(r => { if (!r.ok) throw 0; return r.json(); });
// After a change by hand the guide looks the trip over again.
let ckt, cks = 0; const recheck = () => { clearTimeout(ckt); const me = ++cks; ckt = setTimeout(async () => { const t = X.plan; if (!t) return; try { const o = await post({ check: bundle(t), family: X.fam, must: X.keep, no: X.no }); if (me != cks || X.plan != t) return; Object.assign(t, { see: o.see, each: o.each, asks: o.asks }); for (const k in o.P) t.P[k] ||= o.P[k]; save(); aside(); } catch { } }, 450); };
const move = (id, d, i) => { const at = where(id); if (!at) return; if (at[0] == d && (at[1] == i || at[1] == i - 1)) return; change(() => { const [s] = X.plan.days[at[0]].slots.splice(at[1], 1); if (at[0] == d && at[1] < i) i--; X.plan.days[d].slots.splice(i, 0, s); keep(id); }); };
const drop = id => { const at = where(id); if (at) change(() => { X.plan.days[at[0]].slots.splice(at[1], 1); X.keep = X.keep.filter(x => x != id); X.no = [...X.no, id].slice(-60); }, 'Taken off. Undo is at the top of the trip.'); };
const swap = (id, to) => { const at = where(id); if (at) change(() => { const s = X.plan.days[at[0]].slots[at[1]]; s.alt = [id, ...s.alt.filter(x => x != to)].slice(0, 6); s.id = to; X.no = [...X.no.filter(x => x != to), id].slice(-60); keep(to); }); };
// The day that already goes nearest to it.
const best = p => { let b = [1e9, 0]; X.plan.days.forEach((d, i) => { const c = d.slots.length ? Math.min(...d.slots.map(s => km(P(s.id), p))) : km(X.plan.bases[d.b], p); const s = c + d.slots.length * 1.5; if (s < b[0]) b = [s, i]; }); return b[1]; };
function add(p, d, i) {
  const id = p.id || p.n + '|' + p.p;
  if (!X.plan || (p.c && p.c != X.plan.ask.land)) { if (!kept().trip.some(x => x.n == p.n && x.p == p.p)) toggleTrip(p); if (X.plan) toast(`Saved. It is in ${p.c}, so it waits on your bucket list.`); drawAsk(); return drawTrip(); }
  if (where(id)) return d == null ? toast('That is already on your trip') : move(id, d, i);
  const fresh = !P(id); d ??= best(p); change(() => { if (fresh) { const { u, x, km: _, ...r } = p; X.plan.P[id] = { ...r, id }; } const L = X.plan.days[d].slots; L.splice(i ?? L.length, 0, { w: '', id, alt: [] }); keep(id); }, `Added to day ${d + 1}`);
  if (fresh) fetch(`/api/plan?c=${encodeURIComponent(X.plan.ask.land)}&id=${encodeURIComponent(id)}`).then(r => r.ok ? r.json() : null).then(o => { if (o && P(id)) { for (const k in o) if (o[k]) P(id)[k] = o[k]; save(); drawTrip(); } }).catch(() => { });
}
function undo() { const s = past.pop(); if (!s) return; Object.assign(X, JSON.parse(s)); day = open = null; save(); draw(); }
// A trip through several countries is one plan for each. The open one is X.plan and the others wait in X.legs.
const route = () => X.legs ? X.legs.map(l => l?.plan || X.plan) : [X.plan], stash = () => { X.legs[X.leg] = { plan: X.plan, keep: X.keep, no: X.no }; };
const open_ = k => { stash(); const l = X.legs[k]; X.legs[k] = null; X.leg = k; X.plan = l.plan; X.keep = l.keep; X.no = l.no; X.diff = null; clearTimeout(ckt); cks++; day = open = lens = null; allNotes = false; };
function chain() { // one country starts the day the one before it ends
  if (!X.legs) return; const L = route(), { date, month } = X.plan.ask; let at = date && plus(date, -L.slice(0, X.leg).reduce((s, p) => s + p.days.length, 0));
  for (const p of L) { p.ask.date = at || ''; p.ask.month = at ? +at.slice(5, 7) : month; p.days.forEach((d, i) => { at ? d.date = plus(at, i) : delete d.date; }); if (at) at = plus(at, p.days.length); }
}
const tabs = () => { if (!X.legs) return ''; const L = route(), n = L[X.leg + 1], a = X.plan.bases.at(-1), b = n?.bases[0], q = encodeURIComponent; return `<div class="ctab" role="group" aria-label="Countries on this trip">${L.map((p, i) => `<button data-leg="${i}" aria-pressed="${i == X.leg}"><b>${esc(p.ask.land)}</b><small>${many(p.days.length, 'day', 'days')}${p.ask.date ? ', from ' + dayName(p.ask.date) : ''}</small></button>`).join('')}</div>${n ? `<p class="lgo">Next: ${esc(bare(a.t))} to ${esc(bare(b.t))}, ${esc(n.ask.land)}. <a href="https://www.google.com/travel/flights?q=${q(`flights from ${bare(a.t)} to ${bare(b.t)}${n.ask.date ? ' on ' + n.ask.date : ''}`)}" target="_blank" rel="noopener">Flights</a> <a href="https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${q(bare(a.t) + ', ' + X.plan.ask.land)}&destination=${q(bare(b.t) + ', ' + n.ask.land)}" target="_blank" rel="noopener">Bus or train</a> Check the entry rules for ${esc(n.ask.land)} before you book.</p>` : ''}`; };
function set(p, quiet, more) { const was = X.plan?.ask.land == p.ask.land && X.plan; if (was && (was.marks?.length || was.old)) p.old = was.marks?.length || was.old; if (X.plan) snap(); const ids = t => t.days.flatMap(d => d.slots.map(s => s.id)); if (was) { const a = new Set(ids(was)), b = new Set(ids(p)), n = [...b].filter(x => !a.has(x)); X.diff = n.length && n.length < b.size ? { n, out: [...a].filter(x => !b.has(x)).length } : null; } else X.diff = null; if (X.legs && !was) { const k = X.legs.findIndex(l => l?.plan.ask.land == p.ask.land); k < 0 ? X.legs = null : open_(k); } X.plan = p; if (more?.length) { X.legs = [null, ...more.map(plan => ({ plan, keep: [], no: [] }))]; X.leg = 0; } clearTimeout(ckt); cks++; lens = null; allNotes = false; day = open = choose = null; X.keep = X.keep.filter(id => p.P[id]); relabel(); save(); if (!quiet) { draw(true); if (innerWidth <= 960 && tab == 'ask') $('[data-tab=trip]')?.classList.add('new'); } }
async function rebuild(o) { // the buttons above the trip: same trip, one thing different
  const ask = { ...X.plan.ask, ...o }; $('.ptrip')?.classList.add('wait');
  try { set(await post({ ask, must: X.keep, no: X.no, family: X.fam })); }
  catch { toast('The trip could not be redrawn. Check your connection and try again.'); } $('.ptrip')?.classList.remove('wait');
}

/* ---------- the agent ---------- */
let shownOnce = new Set(); // a picture beside a name the first time only
const linked = text => { // names on the trip become things you can press
  const N = new Map(); if (X.plan) { for (const [i, b] of X.plan.bases.entries()) N.set(bare(b.t), `data-base="${i}"`); for (const d of X.plan.days) for (const s of d.slots) N.set(P(s.id).n, `data-id="${esc(s.id)}"`); } for (const t of X.turns) for (const [i, p] of (t.places || []).entries()) if (!N.has(p.n)) N.set(p.n, `data-hit="${X.turns.indexOf(t)},${i}"`);
  const L = [...N.keys()].filter(n => n.length > 3).sort((a, b) => b.length - a.length); if (!L.length) return esc(text);
  return String(text).split(new RegExp('(?<![\\p{L}])(' + L.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}])', 'u')).map((s, i) => { if (!(i % 2)) return esc(s); const a = N.get(s), p = /data-id/.test(a) && !shownOnce.has(s) && shownOnce.add(s) ? [...X.plan.days.flatMap(d => d.slots)].map(x => P(x.id)).find(p => p.n == s) : null; return `<button class="nm" ${a}>${p?.im ? `<img src="${esc(pic(p.im, 330))}" alt="">` : ''}${esc(s)}</button>`; }).join('');
};
const card = (p, attr, note) => `<article class="pk" data-drag ${attr}><button class="pko">${thumb(p)}<b>${esc(p.n)}</b><small>${esc(note ?? (p.p + (p.c && p.c != p.p && p.c != X.plan?.ask.land ? ', ' + p.c : '')))}</small></button><button class="pka" aria-label="Add ${esc(p.n)} to the trip">+</button></article>`;
// Places close to the trip that did not make the draft, the ones with a photograph first.
const spare = () => { if (!X.plan) return []; const on = new Set(X.plan.days.flatMap(d => d.slots.map(s => s.id))), S = new Set(); for (const d of X.plan.days) for (const s of d.slots) for (const a of s.alt) if (!on.has(a) && !X.no.includes(a) && P(a)) S.add(a); return [...S].sort((a, b) => !!P(b).im - !!P(a).im).slice(0, 8); };
const picks = () => { const L = spare(); return L.length ? `<div class="pks"><h3>Nearby, not on your trip yet</h3><p class="soft">Drag one onto a day, or press +.</p><div class="pkr">${L.map(id => card(P(id), `data-id="${esc(id)}"`)).join('')}</div></div>` : ''; };
// What to ask next. Each one is a sentence the agent understands, chosen from what this trip is like right now.
function next() {
  const t = X.plan; if (!t) return []; const S = t.days.flatMap(d => d.slots.map(s => P(s.id))), n = re => S.filter(p => p.k != 'e' && re.test(p.n + ' ' + p.d)).length, L = [];
  if (n(/\bmuseum/i) >= 3) L.push('Fewer museums'); if (n(/\b(temple|shrine|church|cathedral|mosque)/i) >= 4) L.push('Fewer temples'.replace('temples', n(/temple|shrine/i) >= 2 ? 'temples' : 'churches'));
  if (t.ask.pace != 1) L.push('Make it slower'); if (!t.ask.want.some(w => /food|eat/.test(w))) L.push('More local food'); if (!t.ask.want.some(w => /nature|hik|beach/.test(w))) L.push('Add some nature'); if (t.ask.days < 14) L.push('Add two more days'); return [...L.slice(0, 2), `Find a local guide in ${t.ask.land}`];
}
const steps = (t, now) => t.steps?.length ? `<details class="stp"${now || t.open !== false ? ' open' : ''}><summary>${now ? 'Working' : `What it did, ${many(t.steps.length, 'step', 'steps')}`}</summary><ol>${t.steps.map(s => `<li${s.think ? ' class="th"' : ''}>${s.think ? esc(s.v) : bold(s.v)}</li>`).join('')}</ol></details>` : '';
const opcard = (p, a) => `<article class="gop"><h3>${esc(p.name)}</h3><p class="soft">${esc(p.town ? p.town + ', ' : '')}${esc(p.country)}${p.langs ? '. Answers in ' + esc(p.langs) : ''}</p><p>${esc(one(p.about))}</p><div class="acts"><button class="btn" data-w="${a}">Write to them</button><a class="link" href="/with/${esc(p.slug)}">Ask about them</a></div><div class="gwrite form"></div></article>`;
// After a trip is drawn: the show, a few of its best stops, and the other ways to do it.
const HL = ['#FF7A1A', '#12B5A0', '#FF4F92', '#3D5BD9'], PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l12-7z"/></svg>';
const strip = () => { const t = X.plan, S = t.days.flatMap(d => d.slots.map(s => P(s.id))).filter(p => p.k != 'e' && p.im).sort((a, b) => (b.id == t.best) - (a.id == t.best)).slice(0, 4), im = t.bases[0].m?.[0]?.[0] || '';
  return `<div class="hls"><button class="full dk" style="--c:#7A52FF" data-play>${PLAY}<span><b>Play the trip</b><small>Day by day, with photographs, read aloud.</small></span></button>${S.map((p, i) => `<button class="${HL[i] == '#3D5BD9' ? 'dk' : ''}" style="--c:${HL[i]}" data-play="${esc(p.id)}"><img src="${esc(pic(p.im, 330))}" alt="" loading="lazy" decoding="async"><span><b>${esc(p.n)}</b><small>${esc(p.d ? one(p.d) : p.p)}</small></span></button>`).join('')}<button class="full" style="--c:#FFC629" data-ways><span><b>Other ways to do it</b><small>Slower, fuller, or off the usual path.</small></span></button></div>`; };
const turn = (t, i, now) => (shownOnce = new Set(), 0) || `<article class="tn" data-t="${i}"><p class="you" dir="auto">${esc(t.q)}</p><div class="ts">${steps(t, now)}</div>${t.clip && !t.clip.error ? clipCard(t.clip, i) : ''}<div class="ntc">${(t.notes || []).map(notice).join('')}</div><p class="say" dir="auto">${(t.says || []).map(linked).join(' ')}</p><div class="tp">${t.made && X.plan && !now && i == X.turns.findLastIndex(x => x.made) ? strip() : ''}${(t.places || []).length ? `<div class="pkr">${t.places.map((p, j) => card(p, `data-hit="${i},${j}"`, p.km != null ? `${p.p}, ${p.km} km away` : undefined)).join('')}</div>` : ''}${(t.ops || []).map((o, j) => opcard(o, `${i},${j}`)).join('')}</div></article>`;
const saved = () => { const S = kept().trip.filter(p => !p.done && !(X.plan && where(p.n + '|' + p.p))); if (!S.length) return ''; const by = {}; S.forEach(p => by[p.c] = (by[p.c] || 0) + 1); const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0][0];
  return `<div class="pks sv"><h3>From your bucket list</h3><p class="soft">${X.plan ? 'Drag one onto a day, or press +.' : 'Things you marked while exploring.'}</p><div class="pkr">${S.slice(0, 12).map(p => card(p, `data-saved="${esc(p.n + '|' + p.p)}"`)).join('')}</div>${X.plan ? '' : `<button class="link" data-from="${esc(top)}">Plan ${esc(top)} around ${by[top] == 1 ? 'it' : 'these ' + by[top]}</button>`}${Object.keys(by).length > 1 ? '<a class="link" href="/trip">See the route between countries</a>' : ''}</div>`; };
const bar = hint => `<form class="pbar"><button type="button" class="mic" data-mic aria-pressed="false" aria-label="Speak">${MIC}</button><textarea id="pq" rows="1" maxlength="600" enterkeyhint="send" aria-label="Your trip in a sentence" placeholder="${esc(hint)}"></textarea><button class="btn">${X.plan || X.turns.length ? 'Ask' : 'Plan it'}</button></form>`;
const setts = () => `<div class="pset"><label>Language <select data-lang>${LANGS.map(l => `<option value="${l[0]}"${l[0] == V.lang ? ' selected' : ''}>${esc(l[1])}</option>`).join('')}</select></label><label class="gtick"><input type="checkbox" data-aloud${V.aloud ? ' checked' : ''}> Read answers aloud</label><label class="gtick"><input type="checkbox" data-oddly${X.odd ? ' checked' : ''}> Esoteric mode</label>${X.plan || X.turns.length ? '<button type="button" class="link" data-new>Start over</button>' : ''}</div>`;

// The guide's side of the conversation: what it noticed, then one question. Only what is still open.
const asking = () => (X.plan?.asks || []).find(q => !X.hush.includes(q.id));
const mind = () => { const q = asking(); if (q && selFor != q.id) { sel = new Set(); selFor = q.id; } return X.plan ? notes(X.plan.see, P, X.hush, allNotes) + quiz(q, sel) : ''; };
const figs = () => lineup(X.fam, X.plan?.each, lens, draft, X.people);
const aside = () => { const m = $('.mind'), f = $('.fam'); if (m) m.innerHTML = mind(); if (f && !draft) f.innerHTML = figs(); dim(); };
const dim = () => { const e = lens != null && lens >= 0 && X.plan?.each?.[lens], S = new Set(e?.ids || []); $('.rt')?.classList.toggle('lens', !!(e && e.n)); $$('.rt .sp').forEach(n => n.classList.toggle('lit1', S.has(n.dataset.id))); };
function drawAsk(live) {
  const el = $('.pask'); if (!el) return; const start = !X.turns.length && !X.plan, last = X.turns.at(-1), old = $('#pq')?.value || '';
  el.classList.toggle('hello', start);
  if (start) el.innerHTML = `<div class="pin"><h1>What do you want to do?</h1><p class="lead2">Say it in one sentence. Add when, how long and who is coming, if you know. The map lights up where on Earth you can.</p>${bar('Northern lights, 5 days in February')}<div id="lit" class="lit" aria-live="polite"></div>
    <div class="tries"><h2>Or start from one of these</h2>${TRY.map(([s, id]) => `<button data-say="${esc(s)}"><img src="${id.includes('/') ? esc(pic(id, 330)) : `/img/${id}-960.webp`}" alt="" decoding="async"><span>${esc(s)}</span></button>`).join('')}</div>${saved()}${setts()}<button class="link near" data-near>I am already there. What is near me?</button></div>`;
  else {
    const at = $('.log', el)?.scrollTop;
    el.innerHTML = `<div class="log" tabindex="-1">${X.turns.map((t, i) => turn(t, i, live && busy && i == X.turns.length - 1)).join('')}${busy ? '' : `${choose ? lands(choose) : `<div class="mind">${mind()}</div>`}${next().length ? `<div class="chips">${next().map(s => `<button data-say="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}${picks()}${saved()}${setts()}`}<p class="pnote soft">${last?.via == 'rules' ? 'Simple mode: the AI is not switched on yet, so this is drawn by the site’s own planner and answers in English.' : last?.via ? 'Answered by AI from this site’s places. It can be wrong, so check before you rely on it.' : ''}</p></div>${bar(X.plan ? 'Slower, more food, two more days' : 'Tell me more')}`;
    const g = $('.log', el); if (live) g.scrollTop = 1e6; else if (at != null) g.scrollTop = at;
  }
  const q = $('#pq'); if (old && !live) q.value = old; grow(q);
}
const grow = q => { if (!q) return; q.style.height = 'auto'; q.style.height = Math.min(132, q.scrollHeight) + 'px'; };
// Countries that answer a wish, most first, each with a real photograph from there.
const lands = h => `<div class="lands"><h3>${esc(many(h.n, 'place', 'places'))} in ${esc(many(h.by.length, 'country', 'countries'))}${h.by.length == 24 ? ' and more' : ''}</h3><div>${h.by.slice(0, 9).map(([c, n]) => { const u = landPhoto(c, h.want?.[0]); return `<button data-land="${esc(c)}">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : '<i></i>'}<b>${esc(c)}</b><small>${many(n, 'place', 'places')}</small></button>`; }).join('')}</div></div>`;

/* ---------- the itinerary ---------- */
const stop = (s, d, i) => {
  const p = P(s.id), D = X.plan.days[d], v = cost(p.r, X.plan.ask.land), far = km(p, X.plan.bases[D.b]), bk = X.book[s.id], bad = shut(p, D.date) ? `Its listed hours leave out ${new Date(D.date + 'T12:00Z').toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' })}s` : far > 70 ? `${Math.round(far)} km from ${bare(X.plan.bases[D.b].t)}, where you sleep` : '';
  const before = i ? P(D.slots[i - 1].id) : null;
  return `${before ? `<li class="wk" aria-hidden="true">${hop(before, p)}</li>` : ''}<li class="sp${s.id == X.plan.best ? ' star' : ''}" data-id="${esc(s.id)}" data-drag data-i="${i}"><button class="grip" aria-hidden="true" tabindex="-1"><svg viewBox="0 0 12 20"><path d="M3 3h.01M9 3h.01M3 10h.01M9 10h.01M3 17h.01M9 17h.01"/></svg></button><button class="so">${thumb(p)}<span><b>${esc(p.n)}</b>${X.diff?.n.includes(s.id) ? '<em class="nw">New</em>' : ''}<small>${esc(s.w)}${v ? ', ' + (v.hi ? money(v.lo, v.c) + (v.hi > v.lo ? ' to ' + money(v.hi, v.c) : '') : 'free') : ''}</small>${bad ? `<small class="bad">${esc(bad)}</small>` : ''}${bk ? `<small class="got">${esc(bk)}</small>` : ''}</span></button><button class="ch" aria-expanded="${open == s.id}" aria-label="Change ${esc(p.n)}">Change</button></li>${open == s.id ? panel(s, d) : ''}`;
};
const panel = (s, d) => { const p = P(s.id), A = s.alt.filter(a => P(a) && !where(a)).slice(0, 5); return `<li class="alt"><p>${esc(one(p.d))}</p>${A.length ? `<h4>Swap it for</h4><div class="pkr">${A.map(a => `<button class="sw" data-swap="${esc(a)}">${thumb(P(a))}<b>${esc(P(a).n)}</b><small>${esc(KIND[P(a).k])}, ${hop(p, P(a)).toLowerCase()}</small></button>`).join('')}</div>` : ''}<div class="acts"><label>Move to <select data-mv>${X.plan.days.map((x, i) => `<option value="${i}"${i == d ? ' selected' : ''}>Day ${i + 1}, ${esc(bare(X.plan.bases[x.b].t))}</option>`).join('')}</select></label><button class="link" data-info>Details and contact</button><button class="link" data-off>Take it off</button></div></li>`; };
const cl = b => { const m = X.plan.ask.month, c = b.cl; return m && c ? `${c[m - 1][0]} to ${c[m - 1][1]} °C, ${b.sun} h of daylight` : ''; };
const stay = (b, i) => { const D = X.plan.days, a = D.findIndex(d => d.b == i), from = D[a]?.date; return `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(bare(b.t) + ', ' + X.plan.ask.land)}&group_adults=${X.fam ? Math.max(1, X.fam.a + X.fam.o) : X.people}${X.fam?.k.length ? `&group_children=${X.fam.k.length}${X.fam.k.map(a => '&age=' + (a ?? 8)).join('')}` : ''}&no_rooms=1${from && b.n ? `&checkin=${from}&checkout=${plus(from, b.n)}` : ''}`; };
function drawTrip(fresh) {
  const el = $('.ptrip'); if (!el) return; const t = X.plan; el.hidden = !t; $('.pl').dataset.v = t ? 'trip' : 'start'; document.body.classList.toggle('night', !t); if (!t) return el.innerHTML = '';
  chain(); const { ask, bases: B, days: D } = t, m = ask.month, c0 = B[day == null ? 0 : D[day].b], c = c0.cl, $s = sums(), top = $('.troll', el)?.scrollTop, hi = c && Math.max(...c.map(x => x[1])), lo = c && Math.min(...c.map(x => x[1]));
  const bad = D.flatMap(d => d.slots.filter(s => shut(P(s.id), d.date))).length;
  el.innerHTML = `<div class="troll"><header class="th"><div class="thh"><h2>${esc(ask.area ? bare(ask.area) : ask.land)}</h2><div><button class="link" data-undo${past.length ? '' : ' disabled'}>Undo</button><button class="link" data-share>Share</button><button class="link" data-cal${ask.date ? '' : ' disabled'} title="${ask.date ? '' : 'Pick a first day, and passport, visa, insurance and booking reminders go into your calendar'}">Remind me</button></div></div>
    ${tabs()}<div class="go2"><button data-play>${PLAY}Play the trip</button><button data-ways>Other ways to do it</button><button data-odd aria-pressed="${!!X.odd}">Esoteric mode</button></div>
    ${X.diff ? `<p class="dif"><b>${many(X.diff.n.length, 'new stop', 'new stops')}</b>${X.diff.out ? `, ${X.diff.out} taken out` : ''}. They are marked below. <button class="link" data-undo>Undo</button></p>` : ''}
    <div class="fam">${figs()}</div>
    <div class="sets"><div class="stpr" role="group" aria-label="Days"><button data-days="-1" aria-label="One day less"${ask.days < 2 ? ' disabled' : ''}>−</button><span><b>${ask.days}</b> ${ask.days == 1 ? 'day' : 'days'}</span><button data-days="1" aria-label="One day more"${ask.days > 20 ? ' disabled' : ''}>+</button></div><label>First day<input type="date" data-date value="${esc(ask.date)}"></label><label>Pace<select data-pace>${[1, 2, 3].map(i => `<option value="${i}"${i == ask.pace ? ' selected' : ''}>${PACE[i]}</option>`).join('')}</select></label></div>
    ${c ? `<div class="mo" role="group" aria-label="Month of travel, with the usual daytime high in ${esc(bare(c0.t))}">${c.map((x, i) => `<button data-mon="${i + 1}" aria-pressed="${m == i + 1}" aria-label="${MON[i]}, usual high ${x[1]} degrees"><i style="height:${Math.round(8 + 26 * (hi > lo ? (x[1] - lo) / (hi - lo) : .5))}px"></i><b>${x[1]}°</b><span>${M3[i]}</span></button>`).join('')}</div><p class="soft moc">Usual daytime high in ${esc(bare(c0.t))}. Press a month to redraw the trip for it.</p>` : `<label class="mos">Month <select data-monsel><option value="0">Any</option>${MON.map((x, i) => `<option value="${i + 1}"${m == i + 1 ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`}
    ${bad ? `<p class="badline">${many(bad, 'stop has', 'stops have')} listed hours that leave out the day you go. ${bad == 1 ? 'It is' : 'They are'} marked below.</p>` : ''}</header>
  <section class="cst"></section><section class="src"></section><section class="odd"></section>
  <section class="ck"></section>
  <ol class="rt">${B.map((b, bi) => { const w = cl(b); return `${bi ? `<li class="hopb"><a href="https://www.google.com/maps/dir/?api=1&origin=${B[bi - 1].la},${B[bi - 1].lo}&destination=${b.la},${b.lo}&travelmode=transit" target="_blank" rel="noopener">${esc(bare(B[bi - 1].t))} to ${esc(bare(b.t))}, ${Math.round(km(B[bi - 1], b)).toLocaleString('en')} km</a></li>` : ''}<li class="bs" data-b="${bi}">${b.b ? `<img class="ban" src="${esc(pic(b.b, 960))}" alt="" loading="lazy" decoding="async">` : ''}<div class="bh"><h3>${esc(bare(b.t))}</h3><p>${b.n ? many(b.n, 'night', 'nights') : 'A day trip'}${w ? ', ' + w : ''}</p>${b.why || b.i ? `<p class="soft">${esc(one(b.why || b.i).replace(/^./, c => c.toUpperCase()).replace(/([^.!?…])$/, '$1.'))}</p>` : ''}${b.n ? `<a class="link" href="${esc(stay(b, bi))}" target="_blank" rel="noopener">Find a bed${D.find(d => d.b == bi)?.date ? ' for these nights' : ''}</a>` : ''}</div>
    ${D.map((d, i) => d.b == bi ? `<section class="dy" data-d="${i}" aria-label="Day ${i + 1}"><button class="dh" aria-expanded="${day == i}"><b>Day ${i + 1}</b>${d.date ? ' ' + dayName(d.date) : ''}<span>${day == i ? 'On the map' : 'Show on map'}</span></button><ul class="st" data-d="${i}">${d.slots.map((s, j) => stop(s, i, j)).join('') || '<li class="mt">' + (d.open ? X.fam?.kind == 'science' ? 'Open for fieldwork, or for bad weather.' : X.fam?.kind == 'expedition' ? 'Open for the route, for rest or for bad weather.' : 'Nothing planned.' : 'Nothing planned.') + ' Drag something here, or keep it free.</li>'}</ul></section>` : '').join('')}</li>`; }).join('')}</ol>
  ${also()}${facts()}</div>
  <div class="tf"><p><b>${$s.text || ($s.n ? 'Free so far' : 'No prices listed')}</b><span class="cv"></span><small>${$s.n ? `Listed prices for ${many(X.people, 'person', 'people')}, from ${$s.n} of ${$s.all} stops. Written down by travellers, not today’s prices. Beds and travel are extra.` : 'None of these stops lists a price.'}</small></p><button class="btn" data-book>Check and book</button></div>`;
  const g = $('.troll', el); if (fresh) { g.scrollTop = 0; if (!calm) { el.classList.add('fresh'); $$('.bh,.sp', el).slice(0, 24).forEach((n, i) => n.style.animationDelay = i * 45 + 'ms'); setTimeout(() => el.classList.remove('fresh'), 1700); } } else if (top != null) g.scrollTop = top;
  dim(); air(); hunt(); calmly(X); costs(X, route(), $s); wild(X, where, route()); further(X);
}
// Towns the region is known for that this trip leaves out.
const also = () => { const L = X.plan.more || [], on = X.plan.bases.map(b => b.t); return L.length ? `<section class="also"><h3>${esc(X.plan.ask.area ? bare(X.plan.ask.area) : X.plan.ask.land)} is also known for</h3><p class="soft">Press one and the trip is redrawn to sleep there too.</p><div class="pkr">${L.map(m => `<button class="tw" data-stay="${esc(m.t)}">${m.b ? `<img src="${esc(pic(m.b, 330))}" alt="" loading="lazy" decoding="async">` : icon('s')}<b>${esc(bare(m.t))}</b><small>${esc(one(m.why).replace(/^./, c => c.toUpperCase()))}</small></button>`).join('')}</div></section>` : ''; };
function facts() {
  const t = X.plan, k = t.know, A = [...new Map([...t.bases.flatMap(b => b.a.map(a => [a[0], [...a, bare(b.t)]])), ...t.apps.map(a => [a[0], [...a, t.ask.land]])]).values()].slice(0, 8), row = (h, L) => { L = [].concat(L || []).filter(Boolean); return L.length ? `<div><h4>${h}</h4><p>${L.map(esc).join(' ')}</p></div>` : ''; };
  return `<p class="tellp"><button class="link" data-tell>Something wrong or missing? Tell us</button></p><section class="kn"><h3>Before you go</h3><div class="flyb"><label>Fly from<span class="ac"><input id="pair" role="combobox" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="City or airport code"></span></label><p id="fly" class="soft"></p></div>
  ${A.length ? `<h4>Apps people use there</h4><ul class="apps">${A.map(a => `<li>${/^https:\/\//.test(a[1] || '') ? `<a href="${esc(a[1])}" target="_blank" rel="noopener">${esc(a[0])}</a>` : `<b>${esc(a[0])}</b>`}<small>${esc(a[3])}. ${esc(one(a[2]))}</small></li>`).join('')}</ul>` : ''}
  ${t.bases.filter(b => b.g?.length).slice(0, 3).map(b => row('Getting around ' + esc(bare(b.t)), b.g)).join('')}${row('Tipping', k.tip)}${row('Money', k.money)}${row('Manners', k.manners)}${row('Phone and internet', k.sim)}${row('Plugs', k.power)}${row('Language', k.talk)}
  <details class="ins"><summary>What to ask an insurer before this trip</summary><ol>${cover(t, P, X.fam).map(q => `<li>${esc(q)}</li>`).join('')}</ol><button class="btn alt" data-inscopy>Copy the questions</button><p class="soft">Worked out from your stops and who is going. This site does not sell insurance and earns nothing from it.</p></details>
  <p class="soft">From <a href="https://en.wikivoyage.org/wiki/${encodeURIComponent(t.ask.land)}" target="_blank" rel="noopener">Wikivoyage’s guide to ${esc(t.ask.land)}</a>, written by travellers, so it can be out of date.</p>
  <p class="adv">Entry rules, health and safety change. Read official advice for ${esc(t.ask.land)} from the <a href="${advice(t.ask.land)}" target="_blank" rel="noopener">UK</a>, <a href="https://travel.state.gov/" target="_blank" rel="noopener">US</a>, <a href="https://www.smartraveller.gov.au/" target="_blank" rel="noopener">Australia</a> or <a href="https://travel.gc.ca/" target="_blank" rel="noopener">Canada</a>, or from your own foreign ministry. You travel at your own risk.</p></section>`;
}
async function air() {
  const i = $('#pair'), f = $('#fly'); if (!i) return; const A = await airports(), S = kept(), t = X.plan; if (!i.isConnected || !t) return; const H = A.find(a => a.i == S.home), a = nearAir(A, t.bases[0]), z = nearAir(A, t.bases.at(-1)), D = t.ask.date;
  if (H) i.value = `${H.city} (${H.i})`; airportField(i, x => { S.home = x.i; toggleTrip.save(); air(); });
  f.innerHTML = `Nearest airport to ${esc(bare(t.bases[0].t))} is ${esc(a.city)} (${a.i}).${H ? ` <a href="${gflights(H.i, a.i, D)}" target="_blank" rel="noopener">Flights there</a>, <a href="${gflights(z.i, H.i, D && plus(D, t.ask.days - 1))}" target="_blank" rel="noopener">flights home from ${esc(z.city)}</a>. Prices open live on Google Flights.` : ' Say where you start and the flight searches appear here.'}`;
}
const pinned = p => ({ ...p, pic: p.im ? pic(p.im, 330) : '' });
const drawMap = (mv = true) => { if (!map || !X.plan) return; const T = { ...X.plan, P: Object.fromEntries(X.plan.days.flatMap(d => d.slots.map(s => [s.id, pinned(P(s.id))]))) }; map.size(); map.plan(T, day, mv); };
const draw = fresh => { drawAsk(); drawTrip(fresh); if (X.plan) drawMap(); else glow(); };
let lit = ''; async function glow(h) { if (!map) return; if (h) return map.glow(h); try { map.glow(await (await fetch('/api/plan')).json(), false); if (!lit) map.turn(); } catch { } }

/* ---------- real photographs for stops that have none ---------- */
let hunting = false; async function hunt() {
  if (hunting || !X.plan) return; hunting = true; const t = X.plan;
  try {
    for (const s of [...t.days.flatMap(d => d.slots), ...spare().map(id => ({ id }))]) {
      const p = t.P[s.id]; if (X.plan != t || !$('.ptrip')) break; if (p.im) continue; const f = await findPhoto(p);
      if (f && X.plan == t) { p.im = f; save(); $$(`:is(.sp, .pk)[data-id="${CSS.escape(p.id)}"] .noph`).forEach(n => n.outerHTML = thumb(p)); if (day != null && t.days[day].slots.includes(s)) drawMap(false); }
    }
  } catch { } hunting = false; // Commons asks busy visitors to wait: stop quietly and try again another time
}

/* ---------- dragging ---------- */
function dragging(root) {
  let d = null; const line = document.createElement('li'); line.className = 'dl';
  const what = el => { const h = el.dataset; if (h.saved) return kept().trip.find(p => p.n + '|' + p.p == h.saved); if (h.hit) { const [t, i] = h.hit.split(','); return X.turns[t]?.places[i]; } return P(h.id); };
  const over = (x, y) => { const box = document.elementFromPoint(x, y)?.closest('.dy, .bs'), ul = box?.classList.contains('dy') ? $('.st', box) : box && $('.st', box); if (!ul) { line.remove(); return null; } const L = $$('.sp', ul).filter(n => n != d.el); let i = L.findIndex(n => { const r = n.getBoundingClientRect(); return y < r.top + r.height / 2; }); if (i < 0) i = L.length; i < L.length ? L[i].before(line) : ul.append(line); const real = L[i] ? $$('.sp', ul).indexOf(L[i]) : $$('.sp', ul).length; return [+ul.dataset.d, real]; };
  const end = ok => { const g = d; d = null; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', no); removeEventListener('keydown', key, true); clearInterval(g?.scroll); line.remove(); g?.ghost?.remove(); g?.el.classList.remove('drag'); root.classList.remove('dragging'); if (g?.ghost) { const eat = e => { e.stopPropagation(); e.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 30); // only the click that belongs to this drop
      setTimeout(() => dispatchEvent(new Event('tmt-dragend')), 0); } if (ok && g?.ghost && g.at) { const p = what(g.el); if (!p) return; const id = p.id || p.n + '|' + p.p; where(id) ? move(id, ...g.at) : add(p, ...g.at); } };
  const mv = e => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.ghost) { if (Math.hypot(dx, dy) < 7) return; const p = what(d.el); if (!p || !X.plan) return end(false); d.ghost = document.createElement('div'); d.ghost.className = 'gh'; d.ghost.innerHTML = thumb(p) + `<b>${esc(p.n)}</b>`; document.body.append(d.ghost); d.el.classList.add('drag'); root.classList.add('dragging'); d.scroll = setInterval(() => { const s = $('.troll'), r = s?.getBoundingClientRect(); if (!r || !d?.now) return; const { x, y } = d.now; if (x > r.left && y < r.top + 70) s.scrollTop -= 14; else if (x > r.left && y > r.bottom - 70) s.scrollTop += 14; }, 16); }
    e.preventDefault(); d.now = { x: e.clientX, y: e.clientY }; d.ghost.style.transform = `translate(${e.clientX + 10}px,${e.clientY - 24}px)`; d.at = over(e.clientX, e.clientY); };
  const up = () => end(true), no = () => end(false), key = e => { if (e.key == 'Escape') { e.preventDefault(); end(false); } };
  root.addEventListener('pointerdown', e => { const el = e.target.closest('[data-drag]'); if (!el || d || e.button || e.target.closest('.ch, .pka, select')) return; if (e.pointerType != 'mouse' && !e.target.closest('.grip')) return; d = { el, x: e.clientX, y: e.clientY }; if (e.target.closest('.grip')) e.preventDefault(); addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', no); addEventListener('keydown', key, true); });
  root.addEventListener('dragstart', e => e.preventDefault()); onLeave(() => d && end(false));
}

/* ---------- a trip in a link, a trip in a calendar ---------- */
async function share() { const t = X.plan, S = await import('/share.js'); return S.share(t, bundle(t), save); }
function calendar() {
  const t = X.plan, e = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), f = d => d.replace(/-/g, ''), fold = l => l.replace(/(.{70})(?=.)/gu, '$1\r\n '), now = new Date().toISOString(), today = now.slice(0, 10), tomorrow = plus(today, 1), first = t.ask.date, there = bare(t.ask.area) || t.ask.land;
  const ev = (id, date, title, text, alarm) => ['BEGIN:VEVENT', `UID:${X.sid}-${id}@take-me-there`, `DTSTAMP:${now.replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${f(date)}`, `DTEND;VALUE=DATE:${f(plus(date, 1))}`, `SUMMARY:${e(title)}`, `DESCRIPTION:${e(text)}`, ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${alarm}`, `DESCRIPTION:${e(title)}`, 'END:VALARM'] : []), 'END:VEVENT'];
  // What has to happen before the trip, on the day it should happen. A day that has already gone moves to tomorrow, and nothing is asked for after leaving.
  const ask = X.desk?.D?.cover?.found?.map(q => '- ' + q.act.replace(/^Ask the insurer:\s*/i, '')) || cover(t, P, X.fam).map(q => '- ' + q);
  const k = X.fam?.kind, gang = X.fam?.a >= 8, meals = t.days.flatMap(d => d.slots.map(s => P(s.id))).filter(p => p.k == 'e').map(p => p.n + (p.f ? ', ' + p.f : '')).join('\n'), rule = t.see?.find(n => n.id == 'permit' || n.id == 'climb0');
  const own = [(k == 'science' || k == 'expedition') && [-270, `Apply for permits for ${t.ask.land}`, rule ? `${rule.why} ${rule.u || ''}` : 'Ask the research council, the park or the alpine club what you need, and how long it takes.'], k == 'science' && [-120, 'Agree on samples, data and customs papers', 'Write down who may take samples, where they go and who owns the data. Ask your chamber of commerce about a carnet for the instruments.'], (k == 'expedition' || k == 'science') && [-14, 'Leave the plan with someone at home', 'Route, camps, turn-back time, phone numbers, and the hour after which they should call for help.'], gang && meals && [-14, `Ask for tables for ${X.fam.a}`, meals], k == 'solo' && [-2, 'Send someone your plan', 'Share the trip link with one person, and agree on when you will write.']].filter(Boolean);
  const todo = [...own, [-180, 'Check the passports for ' + t.ask.land, 'Many countries want six months left on a passport after you arrive. Check everyone who is going, children too.'], [-75, 'Look up the visa for ' + t.ask.land, `Read the rules for your own passport on an official page, not a shop: ${advice(t.ask.land)}`], [-60, 'Ask a doctor about vaccines for ' + t.ask.land, 'Some need weeks to work, so go early. Take the list of places: ' + t.bases.map(b => bare(b.t)).join(', ')], [-50, 'Buy travel insurance for ' + there, 'Ask these before you pay:\n' + ask.join('\n')], [-30, 'Book what can fill up in ' + there, t.days.flatMap(d => d.slots.map(s => P(s.id))).filter(p => p.u || p.f).slice(0, 8).map(p => `${p.n}${p.f ? ', ' + p.f : ''}${p.u ? ' ' + p.u : ''}`).join('\n')], [-3, 'Get the phone ready for ' + there, `Save offline maps, the address of the first bed in the local script, and a photo of every passport.${t.apps?.length ? '\nApps people use there: ' + t.apps.map(a => a[0]).slice(0, 6).join(', ') : ''}`]]
    .map(([d, a, b], i) => [i, plus(first, d) < tomorrow ? tomorrow : plus(first, d), a, b]).filter(x => x[1] < first && x[3]);
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Take me there//Trip//EN', ...todo.flatMap(([i, d, a, b]) => ev('do' + i, d, a, b, 'PT9H')), ...t.days.flatMap((d, i) => ev(i, d.date, `Day ${i + 1}, ${bare(t.bases[d.b].t)}`, d.slots.map(s => { const p = P(s.id); return `${s.w}: ${p.n}${p.ad ? ', ' + p.ad : ''}${p.f ? ', ' + p.f : ''}${p.u ? ' ' + p.u : ''}${X.book[s.id] ? ` (${X.book[s.id]})` : ''}`; }).join('\n'), 'PT7H30M')), 'END:VCALENDAR'].map(fold).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L], { type: 'text/calendar' })); a.download = `${t.ask.land.toLowerCase().replace(/[^a-z]+/g, '-')}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(`${many(todo.length, 'reminder', 'reminders')} and ${many(t.days.length, 'day', 'days')} saved. Open the file to add them to your calendar.`);
}
const sheet = id => { const p = P(id); place({ ...p, c: X.plan.ask.land, x: 1, u: encodeURIComponent(p.p.replace(/ /g, '_')), site: p.u, full: true }, { on: () => !!where(id), flip: () => where(id) ? drop(id) : add(p), add: 'Add to this trip', off: 'Take it off this trip' }); };

/* ---------- the page ---------- */
export async function planner(live) {
  const u = new URL(location), first = u.searchParams.get('q') || '', from = u.searchParams.get('from') || ''; mode = 'plan'; tab = 'ask'; day = open = choose = lens = draft = null; lit = '';
  main.innerHTML = `<section class="pl" data-v="${X.plan ? 'trip' : 'start'}" data-tab="ask"><div class="pmap" id="pmap"></div><div class="ptabs" role="group" aria-label="What to show"><button data-tab="ask" aria-pressed="true">Ask</button><button data-tab="trip" aria-pressed="false">Trip</button><button data-tab="map" aria-pressed="false">Map</button></div><div class="pask"></div><aside class="ptrip" aria-label="Your trip"></aside></section>`;
  document.body.classList.toggle('night', !X.plan); onLeave(() => document.body.classList.remove('night'));
  const root = $('.pl'); drawAsk(); drawTrip(); dragging(root);
  onLeave(() => { hush(); V.idle = null; E.stop(); map?.gone(); map = null; });
  const E = ear({ el: () => $('[data-mic]'), box: () => $('#pq'), live, toast, done: t => ask(t, true) });
  const show = k => { tab = k; root.dataset.tab = k; $$('.ptabs button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.tab == k)); if (b.dataset.tab == k) b.classList.remove('new'); }); map?.size(); if (X.plan) drawMap(); };
  const look = d => { day = day == d ? null : d; open = null; drawTrip(); drawMap(); };

  const hands = async (asked = '') => (await import('/book.js')).book({ X, P, save, asked, done: () => { save(); drawTrip(); }, setDate: v => { X.plan.ask.date = v; dated(); save(); drawTrip(); } });
  async function ask(text, voice) {
    text = String(text).trim().slice(0, 600); if (!text || busy) return;
    if (X.plan && !$('dialog[open]') && command(text, X.plan.days.flatMap(d => d.slots.map(s => P(s.id))).filter(p => p?.u).map(p => p.n))) { E.stop(); hush(); $('#pq').value = ''; return hands(text); } // "check the Louvre for me" goes to the agent that opens websites
    hush(); E.stop(); busy = true; choose = null; if (voice) V.aloud = true;
    const film = isClip(text); const t = { q: text, steps: [], says: [], places: [], ops: [], via: '' }; X.turns.forEach(x => x.open = false); X.turns.push(t); const i = X.turns.length - 1; if (innerWidth <= 960) show('ask'); drawAsk(true); $('#pq').value = '';
    // A TikTok or YouTube link: its caption goes to the guide in place of the link.
    let q0 = text; if (film) { t.clip = await clip(film); if (!live()) return; const c = t.clip, rest = text.replace(film, '').trim(); if (c.error || (c.bare && !rest)) { t.says.push(c.say || `${c.site} does not pass on the caption. Paste it here, or tell me which place it is about, and I will plan from that.`); busy = false; save(); return drawAsk(true); } q0 = c.bare ? rest : `${rest || (c.land ? `Plan a trip in ${c.area ? c.area + ', ' : ''}${c.land}.` : 'Where could I do this?')} A ${c.site} ${c.site == 'Reddit' ? 'post' : 'video'} by ${c.by || 'someone'} with the caption: "${c.title}"`.slice(0, 900); t.sent = q0; drawAsk(true); }
    // Steps are shown one after another so they can be read. Nothing is invented and nothing waits for them.
    let last = 0, line = Promise.resolve(); const later = (f, slow) => { line = line.then(async () => { const w = slow && !calm ? 150 - (performance.now() - last) : 0; if (w > 0) await new Promise(r => setTimeout(r, w)); last = performance.now(); if (live()) f(); }).catch(e => console.error(e)); };
    const redo = () => { const el = $(`[data-t="${i}"]`); if (!el) return; el.outerHTML = turn(t, i, busy); const g = $('.log'); g.scrollTop = 1e6; };
    const got = m => {
      if (m.t == 'step') later(() => { t.steps.push({ v: m.v }); redo(); }, true);
      else if (m.t == 'think') later(() => { t.steps.push({ v: m.v, think: 1 }); redo(); });
      else if (m.t == 'say') { if (V.aloud) say(m); later(() => { t.says.push(m.v); redo(); }); }
      else if (m.t == 'notice') later(() => { (t.notes ||= []).push(m); const n = $(`[data-t="${i}"] .ntc`); if (n) n.innerHTML = t.notes.map(notice).join(''); }, true);
      else if (m.t == 'who') { X.fam = m.v; X.people = count(m.v); X.hush = X.hush.filter(k => !['who', 'ages'].includes(k)); save(); }
      else if (m.t == 'plan') later(() => { t.made = 1; did('trip_planned', m.v?.ask?.land); set(m.v, true, m.legs); drawTrip(true); drawMap(); redo(); if (innerWidth <= 960) $('.ptabs [data-tab=trip]').classList.add('new'); });
      else if (m.t == 'choose') later(() => { choose = m.v; map?.glow(m.v); });
      else if (m.t == 'places') later(() => { t.places.push(...m.v); redo(); map?.show(t.places.filter(p => p.la).map(p => pinned({ ...p, id: p.n + '|' + p.p }))); });
      else if (m.t == 'ops') later(() => { t.ops.push(...m.v); redo(); });
      else if (m.t == 'trip') later(() => m.v.forEach(p => add(p)));
      else if (m.t == 'end') t.via = m.via;
    };
    const messages = X.turns.slice(-6).flatMap(x => [{ role: 'user', text: x.sent || x.q }, ...(x.says.length ? [{ role: 'assistant', text: x.says.join(' ') }] : [])]), asked = X.plan && !/\bin \p{Lu}/u.test(text) && /aware|careful|visa|safe/i.test(text) ? text.replace(/[?.]*$/, ` in ${X.plan.ask.land}?`) : null; if (asked) messages.at(-1).text = asked;
    try {
      const r = await fetch('/api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: X.sid, who, lang: V.lang, mode, voice: !!voice, messages, pos: mode == 'here' ? pos : null, ask: X.plan?.ask || null, family: X.fam, must: X.keep, no: X.no, trip: X.plan ? X.plan.days.flatMap(d => d.slots.map(s => s.id)).slice(0, 14) : kept().trip.map(p => p.n + '|' + p.p), odd: !!X.odd, legs: X.legs ? X.legs.flatMap(l => l ? [{ land: l.plan.ask.land, days: l.plan.days.length }] : []) : [], seen: [...new Set(X.turns.flatMap(x => x.places.map(p => p.n + '|' + p.p)))].slice(-14) }) });
      if (!r.ok || !r.body) throw 0; const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (; ;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); if (l) try { got(JSON.parse(l)); } catch { } } }
    } catch { }
    await line; if (!t.says.length) t.says.push('No answer came back. Check your connection and ask again.');
    busy = false; mode = 'plan'; save(); if (!live()) return; drawAsk(true); const g = $('.log'), el = $(`[data-t="${i}"]`); if (g && el) g.scrollTop = el.offsetTop - 12; if (silent()) V.idle?.();
  }
  V.idle = () => { if (V.aloud && X.turns.length && live() && !E.on && !busy && document.visibilityState == 'visible' && root.dataset.talk) { delete root.dataset.talk; E.start(); } }; // after a spoken answer, listen for the reply

  // While someone types, the map already answers. The words travel inside the message, never in an address that a server would write down.
  let tw, seq = 0; const typed = () => { clearTimeout(tw); tw = setTimeout(async () => { const q = $('#pq')?.value.trim() || '', box = $('#lit'); if (!box || q == lit) return; lit = q; const me = ++seq; if (q.length < 4) { box.innerHTML = ''; return; } let h; try { h = await post({ read: q.slice(0, 300) }); } catch { return; } if (me != seq || !live() || !box.isConnected) return; const s = h.said || {};
    const bits = [h.people, s.want?.join(' and '), s.area || s.land || s.part, s.days && many(s.days, 'day', 'days'), s.month && MON[s.month - 1], s.season].filter(Boolean); box.innerHTML = bits.length ? `<p>I read: <b>${esc(bits.join(', '))}</b></p>${!s.land && h.n ? lands({ ...h, want: s.want }) : ''}` : ''; if (h.n) map?.glow(h); }, 320); };

  root.addEventListener('input', e => { if (e.target.id == 'pq') { grow(e.target); map?.stopSpin(); if (!X.plan) typed(); } });
  root.addEventListener('keydown', e => { if (e.target.id == 'pq' && e.key == 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } });
  const around = c => { snap(); const S = kept().trip.filter(p => p.c == c && !p.done); X.keep = S.map(p => p.n + '|' + p.p); return ask(`A trip to ${c}, ${Math.max(3, Math.min(10, S.length * 2))} days`, false); };
  root.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.fed != null) { X.fam = draft; X.people = count(draft); draft = null; X.hush = [...new Set([...X.hush, 'who', ...(X.fam.k.some(a => a == null) ? [] : ['ages'])])].filter(k => k != 'ages' || !X.fam.k.some(a => a == null)); save(); return rebuild({}); } const q = $('#pq'); ask(q.value || (X.turns.length || X.plan ? '' : q.placeholder), false); });
  root.addEventListener('change', e => { const h = e.target.dataset; if ('age' in h && draft) { draft = edit(draft, { age: h.age, v: e.target.value }); } else if ('lang' in h) { V.lang = e.target.value; mem('tmt-lang', V.lang); if (mute()) toast('You can speak it and read the answers. This device has no voice to read them aloud.'); } else if ('oddly' in h) { X.odd = e.target.checked; save(); if (X.plan) drawTrip(); toast(X.odd ? 'Esoteric mode is on: strange and daring ideas, each with how to stay safe' : 'Esoteric mode is off'); } else if ('aloud' in h) { V.aloud = e.target.checked; if (!V.aloud) hush(); } else if ('date' in h) { const v = e.target.value; if (v && +v.slice(5, 7) != X.plan.ask.month) rebuild({ date: v, month: +v.slice(5, 7) }); else change(() => { X.plan.ask.date = v; dated(); }); } else if ('pace' in h) rebuild({ pace: +e.target.value }); else if ('monsel' in h) rebuild({ month: +e.target.value, date: '' }); else if ('mv' in h) { const id = open; move(id, +e.target.value, X.plan.days[+e.target.value].slots.length); } });
  const locate = then => { if (!navigator.geolocation) return toast('This browser cannot share a position.'); navigator.geolocation.getCurrentPosition(g => { pos = { la: +g.coords.latitude.toFixed(3), lo: +g.coords.longitude.toFixed(3) }; then(); }, () => toast('Your position was not shared. You can still ask about a town by name.'), { maximumAge: 300000, timeout: 10000 }); };
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'), h = b?.dataset; if (!b) return; const up = b.closest('[data-id],[data-hit],[data-saved]');
    if (h.tab) return show(h.tab); if ('mic' in h) { root.dataset.talk = 1; return E.toggle(); } if (h.say) return ask(h.say, false); if ('near' in h) return locate(() => { mode = 'here'; ask('What is near me?', false); });
    if (h.land) { const q = $('#pq')?.value.trim(), w = choose?.want; return ask(w ? `${w.length ? w.join(' and ') : 'A trip'} in ${h.land}, ${choose.days || 5} days${choose.month ? ' in ' + MON[choose.month - 1] : ''}` : `${q.replace(/[.!?]+$/, '')} in ${h.land}`, false); }
    if (h.from) return around(h.from);
    if ('new' in h) { if (X.plan) snap(); const old = X; X = { ...blank(), people: old.people, fam: old.fam, hush: old.hush.filter(k => k == 'food'), book: old.book }; draft = null; day = null; hush(); save(); draw(); show('ask'); $('#pq').focus(); return; }
    if (b.classList.contains('nm') && h.id) { const [d] = where(h.id) || []; if (d != null) { day = d; drawTrip(); drawMap(); $(`.sp[data-id="${CSS.escape(h.id)}"]`)?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); } return; }
    if (h.base) { $(`.bs[data-b="${h.base}"]`)?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); const T = X.plan.days.map((d, i) => d.b == h.base ? d.slots.map(s => P(s.id)) : []).flat(); return map?.fit(T, 13); }
    if (b.classList.contains('nm') && h.hit || b.classList.contains('pko')) { const x = b.closest('[data-hit]'), y = b.closest('[data-saved]'); if (x) { const [t, i] = x.dataset.hit.split(','); return hit(X.turns[t].places[i]); } if (y) return hit(kept().trip.find(p => p.n + '|' + p.p == y.dataset.saved)); return sheet(up.dataset.id); }
    if (b.classList.contains('pka')) { const d = up.dataset; return add(d.hit ? X.turns[d.hit.split(',')[0]].places[d.hit.split(',')[1]] : d.saved ? kept().trip.find(p => p.n + '|' + p.p == d.saved) : P(d.id)), drawAsk(); }
    if (h.w) { const [t, i] = h.w.split(','), p = X.turns[t].ops[i]; b.hidden = true; return (await import('/guide.js')).compose(p, $('.gwrite', b.closest('.gop')), { names: X.plan?.ask.land == p.country ? X.plan.days.flatMap(d => d.slots.map(s => P(s.id).n)).slice(0, 6) : [], date: X.plan?.ask.date, nights: X.plan ? X.plan.ask.days - 1 : 0, people: X.people, sid: X.sid }); }
    if (!X.plan) return;
    // Who is coming.
    if ('fam' in h) { draft = draft ? null : X.fam || blankFam(X.people); return $('.fam').innerHTML = figs(), $('.fed button')?.focus({ preventScroll: true }); }
    if (h.lens) { lens = lens == +h.lens ? null : +h.lens; $('.fam').innerHTML = figs(); return dim(); }
    if (h.fe || h.ft || 'fk' in h) { draft = edit(draft, h); const k = h.fe || h.ft || h.fk; $('.fam').innerHTML = figs(); return $(`.fed [data-${h.fe ? 'fe' : h.ft ? 'ft' : 'fk'}="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
    if ('forget' in h) { X.fam = draft = null; X.people = 2; X.hush = X.hush.filter(k => k != 'who' && k != 'ages'); save(); return rebuild({}); }
    // What it noticed, and what it asked.
    if ('allnotes' in h) { allNotes = true; return aside(); } if (h.ok) { const n = X.plan.see[h.ok]; X.hush = [...X.hush, n.id + n.t].slice(-60); save(); return aside(); }
    if (h.fix) { const [i, j] = h.fix.split(','), n = X.plan.see[i], o = n.fix[j].do; if (o.t == 'show') { if (innerWidth <= 960) show('trip'); const L = o.ids.map(id => $(`.sp[data-id="${CSS.escape(id)}"]`)).filter(Boolean); L[0]?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); return L.forEach(el => { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2600); }); }
      if (o.t == 'ask') return rebuild(o.o); if (o.t == 'share') return share(); if (o.t == 'swap') return where(o.id) && P(o.to) && swap(o.id, o.to); if (o.t == 'add') return P(o.id) && add(P(o.id), o.d); if (o.t == 'light') return change(() => { const D = X.plan.days[o.d]; let k = 0; D.slots = D.slots.filter(s => P(s.id).k == 'e' || !k++); }, `Day ${o.d + 1} is lighter now`); }
    const q = asking(), over = id => { X.hush = [...new Set([...X.hush, id])]; }; if (q && b.closest('.qz')) {
      if ('qskip' in h) { over(q.id); save(); return aside(); }
      if (h.qo) { const o = q.opts[h.qo]; if (o.none) { over(q.id); save(); if (q.id == 'food') toast('Good. I will not leave anything out.'); return aside(); } if (q.many) { sel.has(+h.qo) ? sel.delete(+h.qo) : sel.add(+h.qo); return aside(), $(`[data-qo="${h.qo}"]`)?.focus({ preventScroll: true }); } over(q.id); if (o.w) { X.fam = { ...blankFam(2), ...(X.fam || {}), ...o.w }; X.people = count(X.fam); save(); return rebuild({}); } if (o.ask) return rebuild(o.ask); if (o.v) return rebuild({ want: [...new Set([...X.plan.ask.want, ...o.v.split(', ')])].slice(0, 5) }); return rebuild({ month: o.m, date: '' }); }
      if ('qgo' in h) { if (q.ages) { const A = $$('.qz [data-age]').map(s => s.value === '' ? null : +s.value); if (A.every(a => a == null)) return toast('Pick at least one age, or skip this.'); X.fam = { ...X.fam, k: A }; over('ages'); save(); return rebuild({}); } const L = [...sel].map(i => q.opts[i]); over(q.id); if (q.id == 'food') { X.fam = { ...(X.fam || blankFam(X.people)), food: L.map(o => o.f) }; save(); return rebuild({}); } return rebuild({ want: [...new Set([...X.plan.ask.want, ...L.map(o => o.v)])].slice(0, 5) }); } }
    if (h.stay) return rebuild({ stay: [...X.plan.bases.map(x => x.t), h.stay].slice(-5), moves: 0 });
    if (b.classList.contains('so')) return sheet(up.dataset.id); if (b.classList.contains('ch')) { open = open == up.dataset.id ? null : up.dataset.id; drawTrip(); $('.alt button, .alt select')?.focus({ preventScroll: true }); return; }
    if (b.classList.contains('dh')) return look(+b.closest('.dy').dataset.d);
    if (h.swap) return swap(open, h.swap); if ('off' in h) return drop(open); if ('info' in h) return sheet(open); if ('undo' in h) return undo(); if ('share' in h) return share(); if ('cal' in h) return (await import('/remind.js')).remind({ land: X.plan.ask.land, date: X.plan.ask.date, kind: X.fam?.kind || '', file: calendar });
    if (h.days) return rebuild({ days: X.plan.ask.days + +h.days }); if (h.mon) return rebuild({ month: X.plan.ask.month == +h.mon ? 0 : +h.mon, date: '' });
    if ('play' in h) { hush(); E.stop(); const { play } = await import('/play.js'); return play(bundle(X.plan), { at: h.play || null, have: P, who: X.fam }); }
    if ('odd' in h) { X.odd = !X.odd; save(); drawTrip(); drawAsk(); return X.odd && $('.odd')?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); } if (h.oddadd || h.clipadd) { const p = (await import('/more.js')).found(h.oddadd || h.clipadd); if (p && X.legs && p.c != X.plan.ask.land) { const k = X.legs.findIndex(l => l?.plan.ask.land == p.c); if (k >= 0) { snap(); open_(k); save(); draw(); } } return p && add(p); }
    if (h.leg) { if (+h.leg == X.leg) return; snap(); open_(+h.leg); save(); drawTrip(true); drawMap(); return $(`[data-leg="${X.leg}"]`)?.focus({ preventScroll: true }); }
    if ('ways' in h) return (await import('/ways.js')).ways({ ask: X.plan.ask, must: X.keep, no: X.no, family: X.fam, pick: w => { X.keep = X.keep.filter(id => where(id) == null || w.id != 'quiet'); rebuild(w.ask).then(() => toast(`${w.name}: ${w.towns.join(', ')}. Undo brings the old one back.`)); } });
    if ('ck' in h) return check(X, P, save); if ('ckcopy' in h) return copyFound(X); if ('inscopy' in h) return copyCover(X.plan, P, X.fam);
    if ('book' in h) return hands();
  });
  const hit = p => place(p, X.plan && p.c == X.plan.ask.land ? { on: () => !!where(p.n + '|' + p.p), flip: () => where(p.n + '|' + p.p) ? drop(p.n + '|' + p.p) : add(p), add: 'Add to this trip', off: 'Take it off this trip' } : null);
  root.addEventListener('pointerover', e => { if (e.pointerType != 'mouse') return; const el = e.target.closest('.sp, .nm[data-id]'); map?.hot(el ? pinned(P(el.dataset.id) || {}) : null); });
  const back = () => { if (!X.plan) drawAsk(); }; $('#place').addEventListener('close', back); onLeave(() => $('#place').removeEventListener('close', back));

  // A short link from an assistant: the wishes themselves, so the trip is worked out again here.
  const go = asked(location.hash); if (go) { history.replaceState(0, '', '/plan'); try { const p = await post(go); if (!live()) return; X.keep = []; X.no = []; X.turns = []; X.hush = []; X.fam = p.who || null; X.people = count(X.fam); set(p); show('trip'); toast('Here is the trip. Change anything.'); } catch { toast('That trip could not be worked out. Tell me where you want to go.'); } }
  // A trip someone sent as a link opens as a copy. The one you had is one Undo away.
  const w = new URLSearchParams(location.search).get('w'); if (w && !location.hash.startsWith('#t=')) { try { const [land, area, days, month, date, pace, want] = unpack(w); history.replaceState(0, '', '/plan'); const p = await post({ ask: { land, area, days, month, date, pace, want } }); if (!live()) return; set(p); show('trip'); } catch { toast('That trip link did not open.'); } }
  const link = location.hash.startsWith('#t=') && location.hash.slice(3); if (link) { history.replaceState(0, '', '/plan'); try { const S = await import('/share.js'), { s: marks, ...trip } = await S.open(link), r = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ link: trip }) }); if (!r.ok) throw 0; const p = await r.json(); if (!live()) return; X.keep = []; X.no = []; X.turns = []; set(p); recheck(); show('trip'); const ok = await S.agreed(trip, marks).catch(() => []); if (ok.length && live()) { X.plan.marks = ok; X.plan.key = JSON.stringify(bundle(X.plan)); save(); } toast(ok.length ? `${ok.map(m => m[0]).join(', ')} agreed to this plan. Press Share to add your name.` : 'This is your own copy. Change anything, or press Share to agree to it.'); } catch { toast('That trip link did not open. It may have been cut short.'); } }
  try { const m = await makeMap($('#pmap'), { land: c => { const q = $('#pq')?.value.trim().replace(/[.!?]+$/, ''); ask(choose?.want ? `${choose.want.length ? choose.want.join(' and ') : 'A trip'} in ${c}, ${choose.days || 5} days${choose.month ? ' in ' + MON[choose.month - 1] : ''}` : q ? `${q} in ${c}` : `A trip to ${c}, 7 days`, false); }, stop: id => X.plan && P(id) ? sheet(id) : hit(X.turns.flatMap(t => t.places).find(p => p.n + '|' + p.p == id)), base: i => { $(`.bs[data-b="${i}"]`)?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); } }); if (!live()) return m.gone(); map = m; const ro = new ResizeObserver(() => map?.size()); ro.observe($('#pmap')); onLeave(() => ro.disconnect()); X.plan ? drawMap() : choose ? map.glow(choose) : glow(); }
  catch (e) { console.error(e); if (live()) $('#pmap').innerHTML = '<p class="nomap">The map needs WebGL, which this browser has switched off. Everything else works.</p>'; }
  if (first) { history.replaceState(0, '', '/plan'); ask(first, false); }
  else if (from && kept().trip.some(p => p.c == from)) { history.replaceState(0, '', '/plan'); around(from); }
}
