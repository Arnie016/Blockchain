// The 174,179 open Wikivoyage listings, held in memory, and the ways to look through them.
// The search page and the guide both read places from here, so they can never disagree.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
// Wikimedia Commons stores a file under the first letters of its name's MD5.
const pic = f => { if (!f) return ''; const h = crypto.createHash('md5').update(f).digest('hex'); return h[0] + '/' + h.slice(0, 2) + '/' + encodeURIComponent(f); };
let P;
// Places the guides miss, checked by hand against other sources. An entry here replaces the guide's own entry of the same name and town.
const EXTRA = require('../data/more.json'), GONE = new Set(['Muthappan Temple|Kannur', 'Parassinikkadavu|Taliparamba', 'Theyyam Temple|Kanhangad', 'Othens Restaurant|Kannur', ...EXTRA.map(e => e.n + '|' + e.p)]); // the first two are the riverside temple again
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function load() {
  if (P) return P;
  P = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../data/places.ndjson.gz'))).toString().split('\n').map(l => {
    const a = JSON.parse(l);
    return { k: a[0], n: a[1], la: a[2], lo: a[3], x: a[4], d: a[5], c: a[6], p: a[7], im: a[8], y: a[9], u: a[10], N: norm(a[1]), D: norm(a[5]), W: norm(a[7] + ' ' + a[6]) };
  });
  P = P.filter(p => p.c != 'India' || !GONE.has(p.n + '|' + p.p)).concat(EXTRA.map(e => ({ k: e.k, n: e.n, la: e.la, lo: e.lo, x: 1, d: e.d, c: e.c, p: e.p, im: '', y: e.y, u: '', N: norm(e.n), D: norm(e.d), W: norm(e.p + ' ' + e.c) })));
  // Towns with long guides are the ones many travellers go to.
  const n = {}; for (const p of P) n[p.p] = (n[p.p] || 0) + 1; for (const p of P) p.w = Math.min(3, Math.log2(n[p.p]) / 2.2);
  return P;
}
// What people mean when they type a word.
const MEAN = {
  fire: 'volcano(?:es)?|lava|bonfires?|fire (?:festival|show|ceremony|temple|walking)|fire[- ]?danc\\w+|fireworks|burning gas',
  glowworm: 'glow ?-?worms?', glowworms: 'glow ?-?worms?', 'glow worm': 'glow ?-?worms?', 'glow worms': 'glow ?-?worms?', fireflies: 'firefl(?:y|ies)',
  cruise: '(?:river|boat|harbou?r|lake|bay|canal|sunset|glacier|fjord|wildlife|day|dinner|scenic) cruises?|cruises? (?:on|along|down|around|through|to)|houseboats?', cruises: 'cruises?|houseboats?',
  aurora: 'aurora borealis|aurora australis|northern lights|southern lights', 'northern lights': 'aurora borealis|northern lights',
  ice: 'glaciers?|ice caves?|icebergs?|ice fishing|ice swimming|ice hotel', snow: 'ski\\w*|snowshoe\\w*|dog ?sled\\w*|snowboard\\w*',
  water: 'waterfalls?|swimming|lakes?|lagoons?|hot springs?', dance: 'danc(?:e|es|ing|ers?)', food: 'street food|night market|food market|cooking class\\w*',
  animals: 'wildlife|safari|sanctuary|national reserve|penguins?|whales?|gorillas?', stars: 'star ?gaz\\w*|observatory|dark sky|planetarium', flying: 'paraglid\\w*|skydiv\\w*|hang glid\\w*|balloon\\w*',
  quiet: 'peaceful|tranquil|secluded|serene|remote', lonely: 'secluded|remote|desolate|deserted', scary: 'bungee|bungy|skydiv\\w*|haunted|catacombs?|via ferrata',
  onsen: 'onsen|hot springs?', trains: 'scenic railway|heritage railway|steam trains?|funicular', train: 'scenic railway|heritage railway|steam trains?|train ride', diving: 'scuba|div(?:e|ing) (?:sites?|cent(?:re|er)s?|schools?|shops?|spots?)|wrecks?'
};
const NOT = { fire: /fire ?(?:station|fight\w*|department|brigade|tower|lookout)|destroyed by (?:a )?fire|campfires?|fireplaces?/g, cruise: /cruise ship (?:terminal|passenger)s?/g };
const FAMED = /unesco|world heritage|most (?:famous|popular|visited|beautiful)|best[- ]known|must[- ]see|iconic|renowned|legendary/, DULL = /very little|not (?:worth|much to see)|closed (?:for|until|perm)|under (?:re)?construction|tourist trap/;
const card = p => ({ k: p.k, n: p.n, la: p.la, lo: p.lo, x: p.x, d: p.d, c: p.c, p: p.p, im: pic(p.im), y: p.y, u: p.u });
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const stem = w => w.length > 4 ? w.replace(/(?:ies|es|s|ing)$/, '') : w;

// q: words to look for, e: a named experience, k: d/s/e for do/see/eat, c: a country, n: how many. Gives back [status, answer].
function find(o) {
  const q = norm(String(o.q || '').trim()).slice(0, 80), rxIn = o.e || null;
  const lim = Math.min(200, Math.max(1, +o.n || 60)), kind = o.k || '', land = String(o.c || '').slice(0, 60), browse = land && !q && !rxIn;
  let phrase = q, topic = null, words = [];
  if (rxIn) { // a named experience, resolved here and never taken as a pattern from the caller
    const e = EXPS()[rxIn]; if (!e) return [404, { error: 'Unknown experience' }];
    topic = new RegExp('\\b(?:' + e + ')\\b', 'g');
  } else if (!browse) {
    if (q.length < 2) return [400, { error: 'Type at least two letters' }];
    const m = q.match(/^(.*?)\s+(?:in|near|at)\s+(.+)$/); let where = '';
    if (m) { phrase = m[1]; where = m[2]; }
    if (Object.hasOwn(MEAN, phrase)) topic = new RegExp('\\b(?:' + MEAN[phrase] + ')\\b', 'g');
    else words = phrase.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !/^(?:the|and|for|with|to|of|a|an|go|see|do|best|places?|in)$/.test(w)).slice(0, 6);
    if (where) words.push(...where.split(/\s+/).slice(0, 3).map(w => '@' + w));
    if (!topic && !words.length) return [200, { total: 0, countries: 0, by: {}, places: [] }];
  }
  const T = words.map(w => w[0] == '@' ? { w: w.slice(1), at: 1 } : { r: new RegExp('(?<![\\p{L}\\p{N}])' + esc(stem(w)), 'u'), w });
  const not = NOT[phrase], by = {};
  let hits = [];
  for (const p of load()) {
    if (kind && p.k != kind) continue;
    let s = 0;
    if (topic) {
      topic.lastIndex = 0; const N = topic.test(p.N); topic.lastIndex = 0;
      const D = not ? p.D.replace(not, '') : p.D, c = (D.match(topic) || []).length;
      if (!N && !c) continue; s += (N ? 7 : 0) + Math.min(3, c) * 2;
      topic.lastIndex = 0; if (c && D.slice(0, 90).search(topic) >= 0) s += 1.5;
    }
    let ok = true;
    for (const t of T) {
      if (t.at) { if (!p.W.includes(t.w)) { ok = false; break; } s += 2; continue; }
      const a = t.r.test(p.N), b = t.r.test(p.W), c = t.r.test(p.D);
      if (!a && !b && !c) { ok = false; break; } s += (a ? 6 : 0) + (b ? 3 : 0) + (c ? 2 : 0);
    }
    if (!ok) continue;
    if (p.c) by[p.c] = (by[p.c] || 0) + 1;
    if (land && p.c != land) continue;
    if (p.k == 'd') s += 2; else if (p.k == 'e') s -= 1; if (p.im) s += 2.5; if (p.x) s += .5; s += Math.min(1.5, p.d.length / 200);
    if (browse) s += p.w + (FAMED.test(p.D) ? 3 : 0) - (DULL.test(p.D) ? 4 : 0);
    hits.push([s, p]);
  }
  hits.sort((a, b) => b[0] - a[0]);
  // Spread the first results around the world instead of filling the page with one country.
  // Inside one country, spread them across its towns instead.
  const per = {}, first = [], rest = [], wide = land || Object.keys(by).length < 4;
  for (const h of hits) { const c = wide ? h[1].p : h[1].c; per[c] = (per[c] || 0) + 1; (per[c] <= 3 ? first : rest).push(h); if (first.length >= lim) break; }
  const out = first.concat(rest).slice(0, lim).map(([, p]) => card(p));
  return [200, { total: hits.length, countries: Object.keys(by).length, by: browse ? {} : by, places: out }];
}
let X; const EXPS = () => X || (X = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/experiences.json'))));
// Places with a known spot within some kilometres of a point, nearest first, for a traveller who is already there.
function near(o) {
  const la = +o.la, lo = +o.lo, far = Math.min(200, Math.max(1, +o.km || 25)), lim = Math.min(40, Math.max(1, +o.n || 12)), kind = o.k || '', R = Math.PI / 180;
  if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return [];
  const dLa = far / 111, dLo = far / (111 * Math.max(.1, Math.cos(la * R))), hits = [];
  for (const p of load()) {
    if (!p.x || Math.abs(p.la - la) > dLa || Math.abs(p.lo - lo) > dLo || (kind && p.k != kind)) continue;
    const a = Math.sin((p.la - la) * R / 2) ** 2 + Math.cos(la * R) * Math.cos(p.la * R) * Math.sin((p.lo - lo) * R / 2) ** 2, km = 12742 * Math.asin(Math.sqrt(a));
    if (km <= far) hits.push([km - (p.im ? Math.min(2, far / 10) : 0) - (p.k == 'e' ? 0 : .5), km, p]);
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, lim).map(([, km, p]) => ({ ...card(p), km: Math.round(km * 10) / 10 }));
}
// The words the search understands as an idea, such as fire or quiet, and the named experiences.
const ideas = () => [...Object.keys(MEAN)];
// One place by its name and town, the way the trip page names it.
let IDX; const get = id => { if (!IDX) { IDX = new Map(); for (const p of load()) IDX.set(p.n + '|' + p.p, p); } const p = IDX.get(id); return p ? card(p) : null; };
// Wider meanings, used only when planning, where a loose word should still find something.
const OLD = 'old (?:town|city|quarter)|historic\\w*|medieval|ancient|ruins?|citadels?|fortress(?:es)?|medinas?|madrasa\\w*|madrassa\\w*|medress\\w*|mausoleums?|minarets?|unesco|silk road|caravanserais?|bazaars?';
const MALABAR = 'malabar food|mappila food|thalassery biryani|kozhikode halwa', MORE = {
  theyyam: 'theyyams?|teyyam|kaliyattam', theyyams: 'theyyams?|teyyam|kaliyattam', teyyam: 'theyyams?|teyyam|kaliyattam', theyam: 'theyyams?|teyyam|kaliyattam', biryani: 'bir[iy]+ani', biriyani: 'bir[iy]+ani',
  ...Object.fromEntries(['old city', 'old town', 'historic city', 'historic town', 'ancient city', 'old quarter', 'silk road'].map(k => [k, OLD])),
  craft: 'crafts?|handicrafts?|artisans?|weav(?:ing|ers?)|pottery|ceramics?|workshops?|carpets?|silk', handicraft: 'crafts?|handicrafts?|artisans?|weav(?:ing|ers?)|pottery|ceramics?|carpets?', market: 'markets?|bazaars?|souks?', mountain: 'mountains?|peaks?|summits?|passes|alpine|cable ?cars?', monastery: 'monaster(?:y|ies)|convents?|abbeys?',
  ...Object.fromEntries(['malabar food', 'malabar cuisine', 'malabari food', 'mappila food', 'moplah food', 'north kerala food', 'kozhikode food', 'thalassery food'].map(k => [k, MALABAR])),
  'hawker food': 'hawker\\w*|food cent(?:re|er)s?|kopitiams?|street food|night markets?', hawker: 'hawker\\w*|food cent(?:re|er)s?|kopitiams?', tiger: 'tiger (?:reserve|safari|sanctuary)s?|tigers?(?= (?:in the wild|sightings?|spotting))|(?:see|spot|sighting|home to|population of)[^.]{0,30} tigers?|(?:national park|sanctuary|jungle)[^.]{0,80}tigers?', elephant: 'elephants?', fort: 'forts?|fortress(?:es)?|citadels?',
  food: 'street food|hawker\\w*|night markets?|food (?:stalls?|courts?|markets?|tours?)|cooking class\\w*|local (?:food|dishes|cuisine)', kids: 'kids|children|famil(?:y|ies)|playground|zoo|aquarium|theme park|amusement park', temple: 'temples?|wats?|shrines?|pagodas?|monaster(?:y|ies)', beach: 'beach(?:es)?', sea: 'beach(?:es)?|seaside|coast(?:al|line)?|seafront|islands?',
  museum: 'museums?', history: 'historic\\w*|ruins?|castles?|fort(?:ress)?|ancient|palaces?|medieval', nature: 'national parks?|forests?|waterfalls?|hik(?:e|es|ing)|nature reserve|gorge|wildlife|lakes?', view: 'view ?points?|panoram\\w*|lookouts?|observation deck|rooftop|(?:great|best|good|beautiful|stunning) views?', shopping: 'markets?|bazaars?|souvenirs?|handicrafts?', art: 'art (?:museum|galler(?:y|ies)|centre|center)|street art|murals?|galler(?:y|ies)', sauna: 'saunas?|hammams?|turkish baths?|spa', nightlife: 'nightlife|live music|night ?clubs?|jazz|rooftop bar', hiking: 'hik(?:e|es|ing)|trek(?:s|king)?|trails?', architecture: 'architect\\w*', music: 'live music|concerts?|jazz|opera|orchestra', church: 'church(?:es)?|cathedrals?|basilicas?', garden: 'gardens?|arboretum|parks?', 'national park': 'national parks?', skiing: 'ski(?:ing|s)?|snowboard\\w*|slopes?', reindeer: 'reindeer', husky: 'husk(?:y|ies)|dog ?sled\\w*', surfing: 'surf\\w*', vegetarian: 'vegetarian|vegan', island: 'islands?', wildlife: 'wildlife|safari|national park|bird ?watching|sanctuary', wine: 'win(?:e|ery|eries)|vineyards?', coffee: 'coffee|roaster\\w*'
};
const wide = q => [q, q.replace(/s$/, ''), q.replace(/es$/, ''), q.replace(/ies$/, 'y')].map(x => Object.hasOwn(MORE, x) ? MORE[x] : Object.hasOwn(MEAN, x) ? MEAN[x] : null).find(Boolean) || null;
// A way to ask whether a place is about something, shared with the planner: an idea, a named experience, or plain words.
function topic(w) {
  const q = norm(String(w || '').trim()).slice(0, 60); if (q.length < 3) return null; const E = EXPS(), body = Object.hasOwn(E, q) ? E[q] : wide(q), no = Object.hasOwn(NOT, q) ? NOT[q] : null;
  if (body) { const r = new RegExp('\\b(?:' + body + ')\\b'); return { test: p => r.test(p.N) || r.test(no ? p.D.replace(no, '') : p.D) }; }
  const L = q.split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 1 && !/^(?:the|and|for|with|to|of|a|an|in)$/.test(x)).slice(0, 5).map(x => new RegExp('(?<![\\p{L}\\p{N}])' + esc(stem(x)), 'u')); if (!L.length) return null;
  return { test: p => { const t = p.N + ' ' + p.D; return L.every(r => r.test(t)); } };
}
// Where in the world something is: how many places per country, and rough dots for a glowing map.
let ALL; function heat(wants, only) { // only: a set of countries, for "in Southeast Asia"
  const T = (wants || []).map(topic).filter(Boolean); if (!T.length && !only && ALL) return ALL;
  const by = {}, cell = {}; let n = 0;
  for (const p of load()) { if (only && !only.has(p.c)) continue; if (T.length ? !T.some(t => t.test(p)) : !p.im) continue; n++; if (p.c) by[p.c] = (by[p.c] || 0) + 1; const k = Math.round(p.la * 2) / 2 + ',' + Math.round(p.lo * 2) / 2; cell[k] = (cell[k] || 0) + 1; }
  const o = { n, by: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 24), dots: Object.entries(cell).sort((a, b) => b[1] - a[1]).slice(0, 1400).map(([k, v]) => [...k.split(',').map(Number), v]) };
  if (!T.length && !only) ALL = o; return o;
}
module.exports = { find, near, get, ideas, EXTRA, GONE, topic, heat, pic, known: w => !!wide(norm(w)), warm: load };
