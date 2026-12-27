// What people wrote on Google Maps about one place, asked for at the moment somebody opens the page and passed straight on.
// Nothing is stored or cached here, which Google's rules require. Only works when GOOGLE_PLACES_KEY is set.
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const km = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.la - a.la) * r / 2) ** 2 + Math.cos(a.la * r) * Math.cos(b.la * r) * Math.sin((b.lo - a.lo) * r / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };
const PLAIN = new Set(['the', 'and', 'of', 'hotel', 'museum', 'temple', 'park', 'beach', 'church', 'restaurant', 'national', 'cafe', 'market', 'fort', 'old', 'city', 'house', 'garden', 'gardens', 'palace', 'lake', 'castle']);
const words = s => norm(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
// The place Google found has to be the one that was asked about: close by, and sharing a telling word of its name.
const same = (q, g) => { const a = words(q.n), b = new Set(words(g.name)), tell = a.filter(w => !PLAIN.has(w)); return (tell.length ? tell : a).some(w => b.has(w)) && (g.la == null || km(q, g) < (q.x ? 12 : 60)); };
const seen = new Map(); // a light brake on one address; the real limit is the daily quota set on the key itself
const slow = ip => { const now = Date.now(), L = (seen.get(ip) || []).filter(t => now - t < 6e5); L.push(now); seen.set(ip, L); if (seen.size > 5000) seen.clear(); return L.length > 25; };
const web = u => /^https:\/\/[\w.-]+\.(?:google\.com|googleusercontent\.com|ggpht\.com)\//.test((u || '').replace(/^\/\//, 'https://')) ? u.replace(/^\/\//, 'https://') : '';

module.exports = async (req, res) => {
  const out = (code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  const key = process.env.GOOGLE_PLACES_KEY, u = new URL(req.url, 'http://x'), g = k => u.searchParams.get(k);
  if (g('n') == null) return out(200, { on: !!key }); if (!key) return out(200, { on: false });
  const q = { n: line(g('n'), 90), p: line(g('p'), 60), c: line(g('c'), 60), la: +g('la'), lo: +g('lo'), x: g('x') == '1' }; if (q.n.length < 2 || !(Math.abs(q.la) <= 90 && Math.abs(q.lo) <= 180)) return out(400, { error: 'place' });
  if (!['same-origin', undefined].includes(req.headers['sec-fetch-site'])) return out(403, { error: 'elsewhere' }); if (slow(String(req.headers['x-forwarded-for'] || '').split(',')[0])) return out(429, { error: 'later' });
  try {
    const r = await fetch((process.env.GOOGLE_PLACES_BASE_URL || 'https://places.googleapis.com') + '/v1/places:searchText', { method: 'POST', signal: AbortSignal.timeout(9000), headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': ['id', 'displayName', 'location', 'rating', 'userRatingCount', 'googleMapsUri', 'reviews', 'attributions'].map(f => 'places.' + f).join() },
      body: JSON.stringify({ textQuery: [q.n, q.p, q.c].filter(Boolean).join(', '), pageSize: 1, languageCode: /^[a-z]{2}$/.test(g('l') || '') ? g('l') : 'en', locationBias: { circle: { center: { latitude: q.la, longitude: q.lo }, radius: q.x ? 5000 : 40000 } } }) });
    if (!r.ok) { console.error('google', r.status); return out(502, { error: 'google' }); }
    const p = (await r.json()).places?.[0], G = p && { name: p.displayName?.text || '', la: p.location?.latitude, lo: p.location?.longitude }; if (!p || !same(q, G)) return out(200, { on: true, found: false });
    out(200, { on: true, found: true, name: G.name, rating: p.rating || 0, count: p.userRatingCount || 0, url: web(p.googleMapsUri), by: (p.attributions || []).map(a => line(a.provider, 80)),
      L: (p.reviews || []).slice(0, 5).map(v => ({ who: line(v.authorAttribution?.displayName, 80), link: web(v.authorAttribution?.uri), face: web(v.authorAttribution?.photoUri), stars: v.rating || 0, when: line(v.relativePublishTimeDescription, 40), text: line(v.text?.text || v.originalText?.text, 4000), url: web(v.googleMapsUri), flag: web(v.flagContentUri) })) });
  } catch (e) { console.error('google', e.name); out(502, { error: 'google' }); }
};
module.exports.same = same;
