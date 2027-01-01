// The rules behind the travel agent's desk, with no page and no network: what a request means, what would change, and what the client is told.
import { which } from '/hands.js';
const flat = s => String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").trim(), NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
const bare = s => String(s || '').replace(/ \([^)]*\)$/, ''), MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], PACE = ['', 'relaxed', 'steady', 'packed'];
export const stops = plan => plan.days.flatMap((d, i) => d.slots.map((s, j) => ({ d: i, j, id: s.id, s, p: plan.P[s.id] }))).filter(x => x.p);

// One request, read against the trip it is about. Nothing is guessed: what is not understood comes back as "none".
export function read(text, plan, r = {}) {
  const t = flat(text).replace(/[.!?]+$/, '').replace(/^(?:please|can you|could you|now|then|ok|and)\s+/g, ''), said = r.said || {}, S = plan ? stops(plan) : [], names = S.map(x => x.p.n); let m;
  if (!plan) return said.land ? { k: 'new' } : { k: 'none', why: 'Which country or region is this trip for? Start with something like “Kerala, 5 days in January, 2 adults”.' };
  const find = w => { const i = which(w, names); return i < 0 ? null : S[i]; }, lost = w => ({ k: 'none', why: `I could not tell which stop you mean by “${w}”. Use its name from the itinerary.` });
  if (m = t.match(/^(?:swap|replace|change|switch)\s+(.+?)\s+(?:for|with|to|by)\s+(.+)$/)) { const x = find(m[1]); return x ? { k: 'swap', at: x, want: m[2].replace(/^(?:an?|the|some|something|another)\s+/, '') } : lost(m[1]); }
  if (m = t.match(/^(?:move|put|shift)\s+(.+?)\s+(?:to|on|onto)\s+day\s+(\d+)$/)) { const x = find(m[1]), to = +m[2] - 1; return !x ? lost(m[1]) : to < 0 || to >= plan.days.length ? { k: 'none', why: `This trip has ${plan.days.length} days.` } : to == x.d ? { k: 'none', why: `${x.p.n} is already on day ${to + 1}.` } : { k: 'move', at: x, to }; }
  if (m = t.match(/^(?:remove|drop|delete|cut|skip|lose|take (?:off|out))\s+(.+)$/)) { const x = find(m[1]); if (x) return { k: 'off', at: x }; if (!said.not?.length) return lost(m[1]); }
  const a = { ...plan.ask }, did = [], big = t.match(/\b(an?|one|two|three|four|five|\d+) (?:(more|extra|additional|fewer|less) days?|days? (more|longer|extra|fewer|less|shorter))\b/), n = big && (NUM[big[1]] || +big[1]);
  if (big) { a.days = Math.min(21, Math.max(1, plan.ask.days + (/few|less|short/.test(big[2] || big[3]) ? -n : n))); did.push(`${a.days} days`); } else if (said.days) { a.days = said.days; did.push(`${a.days} days`); } else if (said.more) { a.days = Math.min(21, Math.max(1, a.days + said.more)); did.push(`${a.days} days`); }
  if (said.land && (said.land != a.land || (said.area && bare(said.area) != bare(a.area)))) return { k: 'none', why: `That is a trip to ${said.area ? said.area + ', ' : ''}${said.land}, and this one is for ${a.area || a.land}. Press “New trip” so this one stays as it is.` };
  if (said.pace && said.pace != a.pace) { a.pace = said.pace; did.push(`${PACE[a.pace]} pace`); } else if (/\b(?:slow(?:er)?|calmer|easier)\b/.test(t)) { if (a.pace > 1) { a.pace--; did.push(`${PACE[a.pace]} pace`); } else return { k: 'none', why: 'It is already at the relaxed pace. Remove a stop, or add a day.' }; } else if (/\b(?:faster|busier|fuller)\b/.test(t)) { if (a.pace < 3) { a.pace++; did.push(`${PACE[a.pace]} pace`); } else return { k: 'none', why: 'It is already at the packed pace. Add a stop by hand.' }; }
  if (said.date) { a.date = said.date; a.month = +said.date.slice(5, 7); did.push(`start ${said.date}`); } else if (said.month && said.month != a.month) { a.month = said.month; a.date = ''; did.push(MON[a.month - 1]); }
  if (said.not?.length) { a.not = [...new Set([...(a.not || []), ...said.not])].slice(-6); a.want = (a.want || []).filter(w => !said.not.some(x => flat(w).includes(flat(x).replace(/s$/, '')))); did.push('without ' + said.not.join(' or ')); }
  const want = big ? [] : (said.want || []).map(w => w.replace(/^(?:more|some|extra|add|include|much|lots of)\s+/, '').replace(/\s+(?:too|please|trip|itinerary)$/, '')).filter(w => w && !/^(?:more|less|slower|faster|busier|calmer|cheaper|it|make|trip)$/.test(w) && !(a.want || []).includes(w));
  if (want.length && (/\b(?:add|more|include|some|with|wants?|likes?|loves?|into|prefers?)\b/.test(t) || (!did.length && t.split(/\s+/).length < 4))) { a.want = [...(a.want || []), ...want].slice(-5); did.push('more ' + want.join(' and ')); }
  if (r.who) did.push('for these people');
  return did.length ? { k: 'ask', ask: a, did, want: a.want.filter(w => !(plan.ask.want || []).includes(w)), who: r.who || null } : { k: 'none', why: /cheap|budget|price|cost/.test(t) ? 'I do not know live prices, so I cannot make a trip cheaper by myself. Name the stop to remove or swap.' : 'I did not understand that as a change to the trip.' };
}

// What a proposal would do, day by day, the way a person would say it.
export function diff(a, b) {
  const at = p => new Map(stops(p).map(x => [x.id, x.d])), A = at(a), B = at(b), town = (p, d) => p.days[d] ? bare(p.bases[p.days[d].b]?.t) : '', out = [];
  for (let d = 0; d < Math.max(a.days.length, b.days.length); d++) { const L = [];
    if (!b.days[d]) { out.push({ d, gone: 1, L: a.days[d].slots.filter(s => !B.has(s.id)).map(s => ({ k: 'out', n: a.P[s.id].n })) }); continue; }
    if (a.days[d] && town(a, d) != town(b, d)) L.push({ k: 'town', n: `Sleep area: ${town(b, d)} instead of ${town(a, d)}` });
    for (const s of a.days[d]?.slots || []) if (!B.has(s.id)) L.push({ k: 'out', n: a.P[s.id].n });
    for (const s of b.days[d].slots) if (!A.has(s.id)) L.push({ k: 'in', n: b.P[s.id].n, d: b.P[s.id].d }); else if (A.get(s.id) != d) L.push({ k: 'move', n: b.P[s.id].n, from: A.get(s.id) });
    if (L.length || !a.days[d]) out.push({ d, fresh: a.days[d] ? 0 : 1, L }); }
  return out;
}
const copy = plan => ({ ...plan, P: { ...plan.P }, days: plan.days.map(d => ({ ...d, slots: d.slots.map(s => ({ ...s })) })) });
export const off = (plan, id) => { const n = copy(plan); for (const d of n.days) d.slots = d.slots.filter(s => s.id != id); return n; };
export const swap = (plan, id, p, alt = []) => { const n = copy(plan); n.P[p.id] = p; for (const d of n.days) d.slots = d.slots.map(s => s.id == id ? { w: s.w, id: p.id, alt: [id, ...alt.filter(x => x != p.id && x != id)].slice(0, 6) } : s); return n; };
export const move = (plan, id, to) => { const n = copy(plan); let it; for (const d of n.days) { const i = d.slots.findIndex(s => s.id == id); if (i >= 0) [it] = d.slots.splice(i, 1); } if (it) { const w = /Lunch|Dinner/.test(it.w) ? it.w : 'Extra stop'; n.days[to].slots.push({ ...it, w }); } return n; };

// The agent's own sums. Their cost and their markup never leave this function with the total.
export const quote = q => { const L = (q?.lines || []).map(x => +x.v || 0), net = L.reduce((a, b) => a + b, 0), up = Math.max(0, +q?.up || 0), total = Math.round(net * (1 + up / 100) * 100) / 100; return { net, up, total, text: total ? `${(q.cur || '').trim().slice(0, 4).toUpperCase() || 'SGD'} ${total.toLocaleString('en', { maximumFractionDigits: 2 })}` : '' }; };
const nice = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), line = s => { s = String(s || ''); const m = s.match(/^[\s\S]{12,120}?(?<!\b(?:Mt|St|Dr|Mr|No))[.!?](?=\s|$)/); return m ? m[0] : s.length > 110 ? s.slice(0, 106).replace(/[\s,;:(]+\S*$/, '') + ' …' : s; };
// What the client reads: short points, and nothing that was only meant for the agent.
export function message(T) {
  const p = T.plan, a = p.ask, q = quote(T.quote), by = (T.by || '').trim();
  return [`${bare(a.area || a.land)}, ${p.days.length} ${p.days.length == 1 ? 'day' : 'days'}${a.date ? `, from ${nice(a.date)}` : a.month ? ` in ${MON[a.month - 1]}` : ''}`, '',
    ...p.days.flatMap((d, i) => [`Day ${i + 1}, ${bare(p.bases[d.b].t)}${d.date ? ` (${nice(d.date)})` : ''}`, ...(d.slots.length ? d.slots.map(s => `• ${/Extra/.test(s.w) || !s.w ? '' : s.w + ': '}${p.P[s.id].n}. ${line(p.P[s.id].d)}`) : ['• A free day']), '']),
    ...(p.see?.length ? ['Good to know', ...p.see.slice(0, 3).map(n => `• ${n.t}`), ''] : []), ...(q.text ? [`Price for the trip: ${q.text}`, ''] : []),
    'This is a draft. Nothing is booked yet. Tell me what you would like to change.', ...(by ? ['', by] : [])].join('\n');
}
export const enquiry = (T, p, d) => { const a = T.plan.ask, D = T.plan.days[d]; return `Hello,\n\nI am a travel agent planning a trip to ${bare(a.area || a.land)}, and I would like to include ${p.n}.\n\n• Date: ${D?.date ? nice(D.date) : a.month ? MON[a.month - 1] + ', exact day to be agreed' : 'to be agreed'}\n• Group: ${T.group || 'to be agreed'}\n\nCould you tell me:\n• Are you open and is there space?\n• What is the price, and do you have a rate for agents?\n• What are your cancellation terms?\n\nThis is a question, not a booking.\n\n${(T.by || '').trim() || 'Thank you'}`; };
