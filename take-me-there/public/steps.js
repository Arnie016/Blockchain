// The steps from a wish to a trip someone can act on: what was understood, why a stop is there, what to do about it, and what is still open.
// No page and no network in here, so every rule can be tested alone: node tools/tests/flow.js
const bare = t => String(t || '').replace(/ \([^)]*\)$/, ''), many = (n, a, b) => `${n} ${n == 1 ? a : b}`;
const flat = s => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/* ---------- a wish or a question ---------- */
// A question never replaces a trip. Question marks of other scripts count too, and "can you make it slower?" is a wish.
export const question = t => { const s = flat(t).trim(); if (/^(?:(?:can|could|would|will) you |please |let'?s )?(?:make|plan|add|move|remove|take|swap|change|give|build|redraw|shorten|extend|organi[sz]e|drop|skip)\b/.test(s)) return false; return /[?？؟]\s*$/.test(s) || /^(?:what|how|when|where|which|who|why|is|are|do|does|did|should|can i|can we|could i|could we|will it|tell me about|explain)\b/.test(s); };
// "Add three days in Thailand" grows the trip there is. "5 days in Japan" starts another one.
export const elsewhere = (t, said, now) => !!said?.land && !!now?.land && !question(t) && !/^(?:and|also|then|plus|add)\b|\b(?:add|also|then|after that|as well|extend)\b/.test(flat(t)) && (said.land != now.land || (!!said.area && !!said.days && said.area != now.area));

/* ---------- money someone named ---------- */
const SIGN = { '€': '€', eur: '€', euro: '€', euros: '€', '£': '£', gbp: '£', pounds: '£', '₹': '₹', inr: '₹', rs: '₹', rupees: '₹', rm: 'RM', myr: 'RM', ringgit: 'RM', 's$': 'S$', sgd: 'S$', 'us$': 'US$', usd: 'US$', dollars: '$', dollar: '$', '$': '$', 'a$': 'A$', aud: 'A$', '¥': '¥', yen: '¥', jpy: '¥', '฿': '฿', baht: '฿', thb: '฿', rp: 'Rp', idr: 'Rp' };
const CUR = Object.keys(SIGN).sort((a, b) => b.length - a.length).map(x => x.replace(/[$]/g, '\\$')).join('|');
export function budget(text) {
  const s = String(text), N = '(\\d[\\d,. ]*\\d|\\d)\\s?(k\\b)?', A = new RegExp(`(?:\\b(?:with )?(?:a )?(?:total )?budget(?: is| of|:)?\\s*|\\b(?:under|below|up to|max(?:imum)?|less than|around|about|for)\\s+)?(?<![\\w])(${CUR})\\s?${N}(?:\\s*(?:budget|total|in total|each|per person|pp|a day|per day))?`, 'i'), B = new RegExp(`(?:\\b(?:with )?(?:a )?(?:total )?budget(?: is| of|:)?\\s*|\\b(?:under|below|up to|max(?:imum)?|less than|around|about|for)\\s+)?\\b${N}\\s?(${CUR})(?![\\w])(?:\\s*(?:budget|total|in total|each|per person|pp|a day|per day))?`, 'i');
  let m = s.match(A), c = m?.[1], n = m?.[2], k = m?.[3]; if (!m) { m = s.match(B); if (!m) return null; n = m[1]; k = m[2]; c = m[3]; }
  const v = +n.replace(/[ ,](?=\d{3}\b)/g, '').replace(/,/g, '.') * (k ? 1000 : 1); if (!(v > 0)) return null; const each = /\b(?:each|per person|pp)\b/i.test(m[0]), day = /\b(?:a day|per day)\b/i.test(m[0]);
  return { v, c: SIGN[c.toLowerCase()], ...(each ? { each: 1 } : {}), ...(day ? { day: 1 } : {}), cut: m[0] };
}
const show = b => `${/^[A-Z][a-zA-Z]$/.test(b.c) ? b.c + ' ' : b.c}${b.v.toLocaleString('en')}${b.each ? ' each' : ''}${b.day ? ' a day' : ''}`;
export const budgetSaid = b => b ? show(b) : '';
// The listed prices against the budget, only when both are in the same money. Beds and travel are never in it, and it says so.
export function against(b, sums, people, days) {
  if (!b) return ''; const all = b.v * (b.each ? people : 1) * (b.day ? days : 1), E = Object.entries(sums.by), same = E.length == 1 && (E[0][0] == b.c || (b.c == '$' && /\$$/.test(E[0][0]))); if (!same) return `Your budget is ${show(b)}. It is not compared, because beds and travel have no price here.`;
  const v = E[0][1][1] * people; return v > all ? `Over your budget of ${show(b)} before beds and travel.` : `Within your budget of ${show(b)} so far. Beds and travel come on top.`;
}

/* ---------- what was understood ---------- */
const DULL = /^(?:hotel |free |with )*(?:pick ?-?up|transfers?|drop ?-?off|budget|kid friendly|family friendly|total|max(?:imum)?|cheap|each|per person)(?: (?:pick ?-?up|transfers?|included|from .*))*$/;
// What a trip can be for. Each one is only words the planner already matches, or a pace, so choosing it really changes the days.
export const GOALS = [['out', 'Be outdoors', ['nature', 'hiking']], ['eat', 'Eat well', ['local food', 'market']], ['past', 'Learn its history', ['history', 'museums']], ['late', 'Go out at night', ['nightlife', 'live music']], ['slow', 'Take it slow', []]];
export const aimed = (q, id) => { const w = GOALS.find(g => g[0] == id)[2]; return w.length ? w.every(x => q.want.includes(x)) : q.pace == 1; };
export function aim(q, id) {
  const w = GOALS.find(g => g[0] == id)[2], on = aimed(q, id); if (!w.length) return { pace: on ? 2 : 1, guess: on ? [...new Set([...q.guess, 'pace'])] : q.guess.filter(x => x != 'pace') };
  const rest = q.want.filter(x => !w.includes(x)); return { want: on ? rest : [...rest, ...w].slice(-5) };
}
// Northern lights need dark nights. Visit Finland gives late August to early April: visitfinland.com/en/articles/the-best-times-to-see-northern-lights
const LIGHTS = /northern lights|aurora(?! australis)/;
export const dark = (want, month) => !(want || []).some(w => LIGHTS.test(flat(w))) ? '' : !month ? 'Northern lights need dark nights, so go between late August and early April.' : month > 4 && month < 8 ? 'The nights are too light for northern lights then. Go between late August and early April.' : '';
// How much of the trip answers what they came for, counted from the planner's own matches.
// An answer as points to scan: one sentence each, with the closing question on its own. One or two words of warning in a crisis are never cut up, so the page decides when to ask.
export function points(says) {
  const L = []; for (const s of says.join(' ').trim().split(/(?<=[.!?…]["'”’)]*)\s+|(?<=[。！？।॥])\s*/u)) { if (!s) continue; const b = L.at(-1); if (b && (/(?:^|[\s(])(?:St|Mt|Ft|Dr|Mr|Mrs|Ms|No|approx|vs|\p{Lu})\.$/u.test(b) || /^\p{Ll}/u.test(s))) L[L.length - 1] = b + ' ' + s; else L.push(s); }
  const ask = L.length > 1 && /[?？؟]["'”’)]*$/.test(L.at(-1)) ? L.pop() : ''; return { L, ask };
}
export const pointed = (says, notes = [], f = x => x) => { const { L, ask } = points(says); return L.length < 2 || notes.some(n => /^(?:crisis|emergency|child)$/.test(n.k)) ? `<p>${says.map(f).join(' ')}</p>` : `<ul>${L.map(s => `<li>${f(s)}</li>`).join('')}</ul>${ask ? `<p>${f(ask)}</p>` : ''}`; };
export const fit = (plan, near = '') => { const w = (plan.ask.want || []).filter(x => flat(x) != flat(near)), S = plan.days.flatMap(d => d.slots); return w.length ? { w, n: S.filter(s => s.y?.some(y => w.some(x => flat(x) == flat(y)))).length, all: S.length, none: w.filter(x => !S.some(s => s.y?.some(y => flat(y) == flat(x)))) } : null; };
// Everything the page shows before a trip is drawn. `guess` holds what nobody said, so the page can mark it.
export function review(text, r, b = budget(text)) {
  const s = r.said || {}, a = r.ask || {}, near = s.near && (String(text).match(new RegExp(s.near.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'))?.[0] || s.near), guess = [];
  const rest = (a.want || []).filter(w => /^(?:relax|chill|unwind|rest|slow down)(?:ing|ed)?$/.test(w)), slow = rest.length && !s.pace;
  if (!s.days) guess.push('days'); if (!r.who || r.who.about) guess.push('who'); if (!s.month && !s.date && !s.season) guess.push('when'); if (!s.pace && !slow) guess.push('pace');
  return { text: String(text), land: a.land || '', area: a.area || '', part: s.part || '', days: a.days || 5, month: a.month || 0, date: a.date || '', pace: slow ? 1 : a.pace || 2, want: (a.want || []).filter(w => !DULL.test(w) && !rest.includes(w)), not: a.not || [], near: near || '', who: r.who || null, budget: b, same: s.same || [], then: (s.also || []).filter(l => l != a.land).slice(0, 3), by: a.land ? [] : (r.by || []).slice(0, 9), n: r.n || 0, guess };
}
// The least that has to be known. Dates can wait.
export const missing = q => !q ? 'text' : !q.land ? 'land' : '';
// The same wish twice is the same trip, so it is shown and not drawn again.
export const keyOf = q => JSON.stringify([q.land, q.area, q.days, q.month, q.date, q.pace, [...q.want].sort(), [...q.not].sort(), q.near, q.who, q.then]);
// Several countries share the days, the way the guide shares them.
export const share = q => { const L = [q.land, ...q.then], n = L.length, d = Math.max(q.days, n); return L.map((land, i) => ({ land, area: i ? '' : q.area, days: Math.floor(d / n) + (i < d % n ? 1 : 0), month: q.month, date: i ? '' : q.date, pace: q.pace, want: q.want, not: q.not })); };

/* ---------- where the trip stands ---------- */
// One answer to "what is happening", worked out from the one trip the page keeps.
export const stage = ({ plan, req, busy, failed, edited, held }) => busy ? 'busy' : failed ? 'failed' : held ? 'held' : req ? 'draft' : !plan ? 'empty' : edited ? 'edited' : 'ready';
// May a finished answer take the place of the trip on screen? Only the newest request may, and never over a change made meanwhile.
export const accept = ({ mine, newest, rev, now, wish }) => mine != newest ? 'drop' : rev != now ? 'hold' : wish ? 'use' : 'hold';

/* ---------- one stop ---------- */
export const reach = p => !!(p?.u || p?.e || p?.f);
// Why this stop is here, from the planner's own match and never from a guess.
export function why(p, s, { keep = [], P = () => null } = {}) {
  const said = s.y?.length ? s.y : [], own = said.find(w => flat(p.n) == flat(w));
  if (own) return 'You asked for it by name.'; if (keep.includes(s.id)) return 'You chose this one.';
  if (said.length) return `Fits ${said.slice(0, 2).join(' and ')}.`; return '';
}
// The one thing worth doing about a stop. What needs a booking comes first; a beach needs directions.
export function act(p, m) {
  if (m?.k == 'you') return { do: 'one', l: 'View booking' };
  if (reach(p)) return p.k == 'd' || p.k == 'e' || /\d/.test(p.r || '') ? { do: 'one', l: m?.k == 'checked' ? 'Book or ask' : 'Check availability' } : { do: 'view', l: 'View details' };
  return { do: 'map', l: 'Open directions' };
}
const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
// Five different things that must never look alike. "Booked" is only ever what the traveller wrote down.
export function status(p, m) {
  if (m?.k == 'you') return { k: 'you', t: `You marked this booked, ${when(m.at)}` };
  if (m?.k == 'checked') return { k: 'checked', t: `Checked ${when(m.at)}${m.src ? ' on ' + m.src : ''}: ${m.t}. Not booked` };
  if (m?.k == 'link') return { k: 'link', t: `${m.t || 'Their page was opened'}, ${when(m.at)}. Not booked` };
  if (reach(p)) return { k: 'open', t: 'Price and times not checked' }; return { k: 'idea', t: '' };
}
export const directions = (b, a) => `https://www.google.com/maps/dir/?api=1${a ? `&origin=${a.la},${a.lo}` : ''}&destination=${b.la},${b.lo}`;

/* ---------- what is still open ---------- */
// Warnings about health, water, roads and worship are never folded away. Those that name a stop also stand beside it.
const TRIP = { bugs: 1, water: 1, swim: 1, rain: 1, heat: 1, cold: 1, strike: 1, food: 1, left: 1, permit: 1, sick: 1, hard: 1, boat: 1, door: 1, theyyam: 1 };
export const safety = (see, hush = []) => (see || []).filter(n => (TRIP[n.id] || /^road|^climb|^alt|^cold|^safe/.test(n.id)) && !hush.includes(n.id + n.t));
export const beside = (see, id, hush = []) => safety(see, hush).filter(n => /^(?:boat|door|hard|theyyam)$/.test(n.id) && n.fix?.some(f => (f.do.t == 'show' && f.do.ids?.length == 1 && f.do.ids[0] == id) || (f.do.t == 'swap' && f.do.id == id)));
// The short list, in the order the things have to happen. Each one is done when the trip says so, or when it is ticked.
export function todo({ plan, done = {}, marks = {}, near = '', shut = 0, group = 0, others = 0, answer = '' }) {
  const a = plan.ask, L = [], at = 'c:' + a.land + ':', S = plan.days.flatMap(d => d.slots.map(s => ({ s, p: plan.P[s.id] }))).filter(x => x.p);
  // Someone who was sent this trip answers first. Someone going with friends asks them before any bed is paid for.
  if (answer) L.push({ id: at + 'answer', do: 'send', t: answer == 'yes' ? 'You agreed to this plan' : 'Say if you agree, or change something first', l: 'Answer', ok: answer == 'yes', auto: answer == 'yes' });
  // A start date is a date on the calendar. It never says "first day", which reads like Day 1 of the plan.
  L.push({ id: at + 'date', do: 'date', t: a.date ? 'Start date set' : dark(a.want, 0) ? 'Set a start date between late August and early April' : 'Set your start date', l: 'Pick a date', ok: !!a.date, auto: 1 });
  if (group) L.push({ id: at + 'send', do: 'send', t: others ? `${many(others, 'friend has', 'friends have')} agreed to this plan` : 'Send the plan to your friends, so they can change it or agree', l: 'Send it', ok: others > 0, auto: others > 0 });
  plan.bases.forEach((b, i) => { if (b.n) L.push({ id: at + 'bed:' + b.t, do: 'bed', b: i, t: `Find a place to stay ${near && plan.bases.length == 1 ? 'near ' + near : 'in ' + bare(b.t)}, ${many(b.n, 'night', 'nights')}`, l: 'Find accommodation' }); });
  if (shut) L.push({ id: at + 'shut', do: 'shut', t: `${many(shut, 'stop is', 'stops are')} closed on the day you go`, l: 'Show', auto: 1 });
  const C = S.filter(x => act(x.p, marks[x.s.id]).do == 'one'), left = C.filter(x => !marks[x.s.id] || marks[x.s.id].k == 'link').length;
  if (C.length) L.push({ id: at + 'check', do: 'check', t: left ? `Check prices and times for ${many(left, 'stop', 'stops')}` : 'Every stop with contact details is checked', l: 'Check stops', ok: !left, auto: !left });
  L.push({ id: at + 'entry', do: 'entry', t: `Read the entry rules and safety advice for ${a.land}`, l: 'Read advice' });
  return L.map(x => ({ ...x, ok: x.ok || !!done[x.id] }));
}
export const nextUp = L => L.find(x => !x.ok) || null;

/* ---------- a local host's own choices ---------- */
// What a visitor said about pickup and paddling, matched to what a host wrote on their own page. Anything the page does not say goes to the host.
export function hostWish(text) {
  const s = flat(text).replace(/[’]/g, "'"), P = '(?:kayak\\w*|paddl\\w*|canoe\\w*)', no = new RegExp(`\\b(?:no|not|without|skip|avoid|never|don'?t|do not|doesn'?t|can'?t|cannot|rather not|hate)\\b(?:\\s+(?!but\\b|and\\b|with\\b)\\w+){0,3}?\\s+${P}|\\b${P}[- ]free\\b`).test(s);
  return { pickup: /\bpick(?:ed)?[- ]?(?:us |me )?up\b|\btransfers?\b|\bcollect(?:ed)? (?:us|me|from)\b/.test(s) && !/\b(?:no|without|don'?t need(?: a)?) (?:hotel )?(?:pick[- ]?up|transfers?)\b/.test(s), paddle: no ? false : new RegExp(P).test(s) ? true : null };
}
export function hostPick(host, w) {
  const fits = c => (w.paddle === null || c.paddle === w.paddle) && (!w.pickup || c.pickup === true), L = host.choices.filter(fits); if (!L.length) return { none: 1, ask: host.url, open: ['Which trip suits you'] };
  const c = w.paddle === null && !w.pickup ? null : L.length == 1 ? L[0] : L.sort((a, b) => (a.pickup === true) - (b.pickup === true))[0]; if (!c) return { list: L, ask: host.url, open: [] };
  return { c, url: c.url, why: [w.paddle === false && !c.paddle && 'No paddling', w.paddle && c.paddle && 'You paddle', w.pickup && c.pickup && 'Pickup included', c.lunch && 'Lunch included'].filter(Boolean), open: ['Free places on your day', c.price ? 'What the listed price covers' : 'The price', c.pickup ? 'Your exact pickup place and time' : 'How to get to the jetty', 'Whether it suits everyone in your group'] };
}
