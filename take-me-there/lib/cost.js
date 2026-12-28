// What a trip costs on the ground, as an honest range and never as a price.
// The base is public: the most the US government pays its own staff per night and per day of meals, for about a thousand towns
// (data/rates.json). Travellers spend a share of that. The shares below were set against published 2026 budgets for Bali, Tokyo,
// Paris and Vietnam. Flights, visas, insurance and long train rides are not in it.
const RATES = require('../data/rates.json');
const WAYS = { simple: { bed: [.06, .13], day: [.15, .35], say: 'Hostels or simple rooms, street food, buses' }, middle: { bed: [.18, .38], day: [.4, .75], say: 'A private room, restaurants, a few taxis and tickets' }, treat: { bed: [.5, 1], day: [.8, 1.3], say: 'Good hotels, any restaurant, drivers and guides' } };
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ \([^)]*\)$/, '').trim(), five = n => n < 100 ? Math.max(5, Math.round(n / 5) * 5) : n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 50) * 50;
const mean = L => [0, 1].map(i => L.reduce((s, x) => s + x[i], 0) / L.length);
function rate(land, ...names) {
  const T = RATES[land]; if (!T) return null; const K = Object.keys(T);
  for (const n of names) { const w = norm(n); if (w.length < 3) continue; const k = K.find(k => norm(k) == w) || K.find(k => k != '*' && norm(k).split(/[^a-z]+/).includes(w)); if (k) return { v: T[k], town: k }; }
  return T['*'] ? { v: T['*'], town: '' } : { v: [...mean(Object.values(T)), Math.max(...Object.values(T).map(x => x[2]))], town: '' };
}
module.exports = ({ land, area = '', towns = [], days = 7, people = 1 }) => {
  days = Math.min(90, Math.max(1, Math.round(+days || 7))); people = Math.min(60, Math.max(1, Math.round(+people || 1)));
  const L = (towns.length ? towns : [{ t: area, n: days }]).map(x => ({ r: rate(land, x.t, area), n: Math.max(1, +x.n || 1) })).filter(x => x.r); if (!L.length) return null;
  const all = L.reduce((s, x) => s + x.n, 0), bed = L.reduce((s, x) => s + x.r.v[0] * x.n, 0) / all, day = L.reduce((s, x) => s + x.r.v[1] * x.n, 0) / all, ways = {};
  for (const [k, w] of Object.entries(WAYS)) { const d = [0, 1].map(i => bed * w.bed[i] + day * w.day[i]); ways[k] = { what: w.say, a_day_each: d.map(five), a_week_each: d.map(x => five(x * 7)), trip_each: d.map(x => five(x * days)), trip_all: d.map(x => five(x * days * people)) }; }
  return { land, area, days, people, currency: 'USD', ways, from: [...new Set(L.map(x => x.r.town).filter(Boolean))], oldest: Math.min(...L.map(x => x.r.v[2])), without: 'flights, visas, insurance and long journeys between towns', how: 'Estimated from the US government’s daily hotel and meal rates, scaled to what travellers report spending. Not a quote.' };
};
