// Public holidays and festivals on real dates, from Google's own public holiday calendars. No key, no account, nothing to pay.
// It covers the days a whole country marks. A village temple feast is not in here, and the page says so.
const OLD = { AU: 'australian', AT: 'austrian', BR: 'brazilian', BG: 'bulgarian', CA: 'canadian', CN: 'china', HR: 'croatian', CZ: 'czech', DK: 'danish', NL: 'dutch', FI: 'finnish', FR: 'french', DE: 'german', GR: 'greek', HK: 'hong_kong', HU: 'hungarian', IN: 'indian', ID: 'indonesian', IE: 'irish', IL: 'jewish', IT: 'italian', JP: 'japanese', LV: 'latvian', LT: 'lithuanian', MY: 'malaysia', MX: 'mexican', NZ: 'new_zealand', NO: 'norwegian', PH: 'philippines', PL: 'polish', PT: 'portuguese', RO: 'romanian', RU: 'russian', SA: 'saudiarabian', SG: 'singapore', SK: 'slovak', SI: 'slovenian', ZA: 'sa', KR: 'south_korea', ES: 'spain', SE: 'swedish', TW: 'taiwan', TR: 'turkish', GB: 'uk', UA: 'ukrainian', US: 'usa', VN: 'vietnamese' };
const ALSO = { 'united states of america': 'US', 'czech republic': 'CZ', 'turkey': 'TR', 'türkiye': 'TR', 'myanmar': 'MM', 'burma': 'MM', 'east timor': 'TL', 'ivory coast': 'CI', "côte d'ivoire": 'CI', 'cape verde': 'CV', 'swaziland': 'SZ', 'hong kong': 'HK', 'macau': 'MO', 'republic of the congo': 'CG', 'democratic republic of the congo': 'CD', 'bosnia and herzegovina': 'BA', 'saint lucia': 'LC', 'saint kitts and nevis': 'KN', 'saint vincent and the grenadines': 'VC', 'federated states of micronesia': 'FM', 'england': 'GB', 'scotland': 'GB', 'wales': 'GB', 'northern ireland': 'GB', 'palestinian territories': 'PS', 'north macedonia': 'MK', 'são tomé and principe': 'ST', 'são tomé and príncipe': 'ST', 'palestine': 'PS', 'dr congo': 'CD', 'congo': 'CG', 'cabo verde': 'CV', 'åland': 'FI', 'us virgin islands': 'VI', 'northern cyprus': 'CY', 'macao': 'MO', 'saint helena': 'SH', 'st-barthélemy': 'BL', 'st-martin': 'MF' };
// Codes that have been retired (DD for East Germany, VD for North Vietnam) share a name with a living country and are skipped.
const CODE = (() => { const d = new Intl.DisplayNames(['en'], { type: 'region' }), m = {}; for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b); try { const n = d.of(c); if (n && n != c && Intl.getCanonicalLocales('und-' + c)[0] == 'und-' + c) m[n.toLowerCase().replace(/&/g, 'and').replace(/^st\. /, 'saint ')] ??= c; } catch { } } return { ...m, ...ALSO }; })();
const code = land => CODE[String(land || '').trim().toLowerCase()] || '';
const kept = new Map(), iso = s => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`, plus = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);

const read = t => [...t.replace(/\r?\n[ \t]/g, '').matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)].map(([, e]) => {
  const g = k => (e.match(new RegExp(`^${k}[^:\\n]*:(.*)$`, 'm')) || [])[1]?.trim().replace(/\\([,;\\])/g, '$1') || '', s = g('DTSTART'), about = g('DESCRIPTION');
  return /^\d{8}/.test(s) ? { d: iso(s), n: g('SUMMARY').replace(/\s*\(tentative\)$/i, '').slice(0, 80), off: /^public holiday/i.test(about), maybe: /tentative/i.test(g('SUMMARY') + about) } : null;
}).filter(x => x?.n);

async function year(land) { // every listed day for one country, kept for a day
  const c = code(land); if (!c) return null; const k = kept.get(c); if (k && Date.now() - k.t < 864e5) return k.L;
  const url = `${process.env.HOLIDAY_BASE || 'https://calendar.google.com/calendar/ical/'}${encodeURIComponent(`en.${OLD[c] || c.toLowerCase()}#holiday@group.v.calendar.google.com`)}/public/basic.ics`;
  try { const r = await fetch(url, { signal: AbortSignal.timeout(3500) }); if (!r.ok) throw Error(r.status); const L = read(await r.text()); if (!L.length) throw Error('empty'); L.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : b.off - a.off); if (kept.size > 80) kept.clear(); kept.set(c, { t: Date.now(), L }); return L; } catch (e) { console.error('days:', c, String(e.message).slice(0, 80)); return k?.L || null; }
}

// One festival can be listed twice under two names. A long weekend of eves and substitutes adds nothing either.
const SAME = n => n.toLowerCase().replace(/\s*\(.*?\)/g, '').replace(/\b(?:day|the|first|of|start|holiday|observed|substitute|in lieu)\b/g, '').replace(/[^\p{L}]+/gu, ' ').trim();
const tidy = L => { const seen = new Set(); return L.filter(x => { if (/\b(?:observed|substitute|in lieu|day off for|bridge)\b/i.test(x.n)) return false; const k = SAME(x.n) + x.d.slice(0, 7); return !seen.has(k) && seen.add(k); }); };
// What falls on the trip, and what it only just misses. Without a first day it is the whole month, the next time that month comes round.
async function on({ land, date, days, month }) {
  const L = await year(land); if (!L) return null;
  let from = /^20\d\d-\d\d-\d\d$/.test(date || '') ? date : '', to, whole = false;
  if (from) to = plus(from, Math.max(0, (+days || 1) - 1)); else if (+month >= 1 && +month <= 12) { const now = new Date(), y = now.getUTCFullYear() + (+month - 1 < now.getUTCMonth() ? 1 : 0); from = `${y}-${String(+month).padStart(2, '0')}-01`; to = plus(new Date(Date.UTC(y, +month, 1)).toISOString().slice(0, 10), -1); whole = true; } else return null;
  const pick = (a, b) => tidy(L.filter(x => x.d >= a && x.d <= b)), first = (l, n) => l.length <= n ? l : l.filter(x => x.off).concat(l.filter(x => !x.off)).slice(0, n).sort((a, b) => a.d < b.d ? -1 : 1);
  return { from, to, whole, on: first(pick(from, to), 8), near: first([...pick(plus(from, -14), plus(from, -1)), ...pick(plus(to, 1), plus(to, 16))], 5) };
}
const say = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }), list = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L.at(-1);
// The same in one or two sentences, for the planner without AI and for the voice. asked: they wanted to know, so nothing found is said too.
function tell(r, land, asked) {
  if (!r) return asked ? [`I do not have a calendar of festivals for ${land}. Press “Check this trip” and I will look on the web.`] : []; const out = [], n = x => `${x.n} on ${say(x.d)}${x.maybe ? ' (the date can still move)' : ''}`, y = r.from.slice(0, 4);
  if (r.on.length) out.push(`${r.whole ? `In ${new Date(r.from + 'T12:00Z').toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })} ${y}` : 'While you are there'}, ${land} marks ${list(r.on.slice(0, 3).map(n))}.${r.on.some(x => x.off) ? ' Expect some closed offices and fuller trains and hotels around a public holiday.' : ''}`);
  else if (asked) out.push(`The national calendar shows nothing for ${land} ${r.whole ? 'that month' : 'on those dates'}.`);
  if (r.near.length && (asked || !r.on.length)) { const x = r.near.find(x => x.d > r.to) || r.near.at(-1); out.push(`${x.d > r.to ? 'Just after' : 'Just before'} that comes ${n(x)}, in case you can move your days.`); }
  return out;
}
module.exports = { on, code, read, year, tell };
