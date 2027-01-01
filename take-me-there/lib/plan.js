// Turns "northern lights and saunas in Lapland, five days in February" into a day-by-day trip, with no AI and nothing to pay for.
// Everything in it comes from the open Wikivoyage guides in data/land. It never says whether a place has room or what it costs today.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { topic, known, heat: warmth, pic, EXTRA, GONE } = require('./places.js'), F = require('./family.js'), parts = require('./parts.js'), heat = (want, part) => warmth(want, part ? parts.inside(part) : null);
const DIR = path.join(__dirname, '../data/land'), SLUG = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json')));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), R = Math.PI / 180;
const km = (a, b) => 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin((b.la - a.la) * R / 2) ** 2 + Math.cos(a.la * R) * Math.cos(b.la * R) * Math.sin((b.lo - a.lo) * R / 2) ** 2)));
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/* ---------- one country at a time ---------- */
const kept = new Map();
const FAMED = /unesco|world heritage|most (?:famous|popular|visited|beautiful|important|impressive)|best[- ]known|must[- ]see|iconic|renowned|legendary|official icon|icon of|symbol of|landmark|breathtaking|stunning|spectacular/, DULL = /very little|not (?:worth|much to see|open to)|closed (?:for|until|perm)|under (?:re)?construction|refinery|tourist trap|nothing special|only from the outside/;
const PLAIN = /\b(?:cinemas?|multiplex|movie theat\w+|swimming pools?|swimming hall|gym|fitness|bowling|paintball|laser tag|stadium|arena|disc golf|frisbee\w*|golf|go-?kart\w*|race ?track|library|shopping (?:mall|cent\w+)|student theatre|football (?:club|team)|ice hockey|basketball|horse rac\w+|casino|escape room|arcade|tennis|billiards|language (?:school|course)|bridge club|airfield|cemetery|(?:engineering |arts )?college|office|residential area)\b/;
const CHAIN = /\bikea\b|mcdonald|burger king|\bkfc\b|subway|starbucks|pizza hut|domino'?s|hesburger|costa coffee|dunkin|wendy'?s|taco bell|hungry jack|nando'?s|7-eleven|food court|supermarket/;
const NIGHT = /aurora|northern lights|southern lights|night (?:market|safari|tour|walk|bazaar)|star ?gaz\w*|light (?:show|and sound)|fireworks|live music|jazz club|rooftop bar|(?:at|watch\w*|for|see) (?:the )?sunsets?|sunset (?:view|point|cruise)s?/;
const ROUTE = /\b(?:tours?|routes?|trails?|itinerar\w+|convict sites|highway|walk|railway|world heritage|by (?:train|car|rail|bike)|pilgrimage|circuit)\b/i;
// A sushi bar is not why most people go to Hanoi, so food from elsewhere ranks lower than food from there.
const FROM = [[/\b(?:italian|pizz\w+|pasta)\b/, 'Italy'], [/\b(?:japanese|sushi|ramen|izakaya|teppanyaki)\b/, 'Japan'], [/\b(?:indian|tandoori|curry house)\b/, 'India'], [/\bthai\b/, 'Thailand'], [/\b(?:chinese|dim sum|cantonese|sichuan)\b/, 'China,Hong Kong,Macao,Taiwan,Singapore,Malaysia'], [/\b(?:french|bistro|crepes?)\b/, 'France'], [/\b(?:mexican|tacos?|burritos?|tex-mex)\b/, 'Mexico,United States'], [/\b(?:korean|bibimbap)\b/, 'South Korea'], [/\b(?:burgers?|american|steakhouse|fried chicken)\b/, 'United States'], [/\b(?:turkish|kebabs?|doner)\b/, 'Turkey'], [/\bgreek\b/, 'Greece'], [/\b(?:lebanese|falafel)\b/, 'Lebanon'], [/\birish pub\b/, 'Ireland'], [/\b(?:western food|international (?:menu|cuisine|food)|fusion)\b/, '']];
const OUT = /\b(?:beach\w*|swim\w*|snorkel\w*|kayak\w*|canoe\w*|surf\w*|botanic\w*|boat (?:trip|tour|cruise)s?|rafting|outdoor pool|water ?park)\b/, COLD = /\b(?:ski(?:ing|s)?|snowmobil\w*|husk(?:y|ies)|snowshoe\w*|dog ?sled\w*|ice (?:skating|swimming|fishing|hotel|climbing)|sled(?:ding|ge)?|toboggan\w*|snowboard\w*|icebreaker|aurora|northern lights)\b/;
function land(c) {
  if (!Object.hasOwn(SLUG, c)) return null; if (kept.has(c)) { const v = kept.get(c); kept.delete(c); kept.set(c, v); return v; }
  const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, SLUG[c] + '.json.gz')))), seen = {};
  o.c = c;
  // Places checked by hand, in the same order of fields as the guide's own.
  if (c == 'India') o.p = o.p.filter(a => !GONE.has(a[1] + '|' + a[6])).concat(EXTRA.map(e => [e.k, e.n, e.la, e.lo, 1, e.d, e.p, '', e.y, e.w || '', e.h || '', '', e.f || '', '', e.ad || '', e.u || '', 0, 2, 1]));
  o.L = o.p.map(a => { const p = { k: a[0], n: a[1], la: a[2], lo: a[3], x: a[4], d: a[5], p: a[6], im: a[7], y: a[8], w: a[9], h: a[10], r: a[11], f: a[12], e: a[13], ad: a[14], u: a[15], say: a[19] }, D = norm(a[5]), N = norm(a[1]);
    p.id = p.n + '|' + p.p; p.N = N; p.D = /national park/i.test(a[6]) ? D + ' national park' : D; const T = N + ' ' + D;
    p.s = (p.w ? 1.1 : 0) + (p.im ? 2 : 0) + Math.min(1.6, D.length / 160) + (FAMED.test(D) ? 1.8 : 0) - (DULL.test(D) ? 4 : 0) + Math.max(0, 1.8 - a[16] * .2) + Math.min(3.2, Math.max(0, a[17] - 1) * .7) + (a[18] || 0) * .8 + (p.h ? .3 : 0) + (p.u ? .3 : 0);
    if (p.k == 'e') p.s += (/\b(?:local|traditional|speciali[st]\w*|homemade|authentic|regional|famous for|tasting|since 1[89]\d\d|street food|hawker|seafood)\b/.test(D) ? 1.6 : 0) - (CHAIN.test(T) ? 6 : 0);
    else p.s -= (PLAIN.test(T) ? 3.4 : 0) + (/\bcollege\b/.test(N) && !FAMED.test(D) ? 4 : 0);
    if (p.k == 'e' && FROM.some(([r, w]) => r.test(T) && !w.split(',').includes(c))) p.s -= 2.4;
    p.night = NIGHT.test(T); return p; }).filter(p => p.x && !seen[p.id] && (seen[p.id] = 1));
  // One sight listed twice, under two names or in two towns' guides, is one stop. The fuller entry stays and takes over what the other one knew.
  const kin = (a, b) => { const W = s => s.split(/[^a-z0-9]+/).filter(x => x.length > 3 && !/^(?:temple|museum|church|castle|national|park|tower|palace|the|saint|mountain|bridge|house|gallery|garden|gardens|beach|market)$/.test(x)), B = W(b.N); return a.N == b.N || W(a.N).some(x => B.some(y => x.slice(0, 5) == y.slice(0, 5))); }, twins = {}; o.dup = {}; for (const p of o.L) for (const key of [p.w && p.k + p.w, p.k + p.N]) if (key) (twins[key] ||= []).push(p);
  for (const G of Object.values(twins)) if (G.length > 1) { G.sort((a, b) => b.D.length + (b.h ? 60 : 0) - a.D.length - (a.h ? 60 : 0)); G.forEach((p, i) => { const q = i && !o.dup[p.id] && G.slice(0, i).find(q => !o.dup[q.id] && km(p, q) < (kin(p, q) ? p.k == 'e' ? .15 : .9 : .04)); if (!q) return; o.dup[p.id] = q; for (const f of ['im', 'y', 'w', 'h', 'r', 'f', 'e', 'ad', 'u', 'say']) if (!q[f] || !q[f].length) q[f] = p[f]; q.s = Math.max(q.s, p.s); }); }
  o.L = o.L.filter(p => !o.dup[p.id]);
  // Sights a region is known for that no town lists, such as the Kerala Backwaters, become places of their own.
  for (const v of Object.values(o.z || {})) for (const [n, la, lo, d] of v.b || []) { const N = norm(n), D = norm(d); if (la == null || D.length < 25 || seen['+' + N] || Object.hasOwn(o.t, n) || o.L.some(p => p.N == N && km(p, { la, lo }) < 60)) continue; seen['+' + N] = 1;
    const key = N.split(' ')[0], twin = key.length > 5 && o.L.find(p => p.k != 'e' && p.N.startsWith(key) && km(p, { la, lo }) < 25); if (twin) { twin.s += 2.5; twin.star = 1; continue; }
    const near = Object.entries(o.t).map(([x, t]) => [km(t, { la, lo }) - (D.includes(norm(x)) ? 60 : 0), x]).sort((a, b) => a[0] - b[0])[0]; if (!near || near[0] > 45) continue;
    const p = { k: 's', n, la, lo, x: 1, d: d.replace(/^./, c => c.toUpperCase()), p: near[1], im: '', y: '', w: '', h: '', r: '', f: '', e: '', ad: '', u: '', N, D: /national park/.test(N) ? D + ' national park' : D, s: 5.2, night: false }; p.id = n + '|' + p.p; if (!seen[p.id]) { seen[p.id] = 1; o.L.push(p); } }
  // The guides' own short lists: the towns and sights each region is known for, and the line that says why.
  const T = new Map(Object.keys(o.t).map(n => [norm(n), n])), big = Object.entries(o.t), star = o.star = new Map(); o.z ||= {};
  for (const p of o.L) if (p.k != 'e' && !(star.get(p.N)?.s > p.s)) star.set(p.N, p);
  const lift = (n, z, v, d, told) => { const t = o.t[n]; if (told) (t.told ||= {})[z] = Math.max(t.told?.[z] || 0, told); t.star ||= {}; t.why ||= {}; if (v > (t.star[z] || 0)) t.star[z] = v; if (d && !t.why[z]) t.why[z] = d; };
  for (const [z, v] of Object.entries(o.z)) for (const [n, la, lo, d, told] of v.b || []) {
    const k = T.get(norm(n)), p = star.get(norm(n)); if (p && !p.star) { p.star = 1; p.s += 2.5; }
    if (k) { lift(k, z, 1, d, told); continue; }
    const D = ' ' + norm(d) + ' ', in_ = big.filter(([x, t]) => (z == c || t.r?.includes(z)) && x.length > 3 && D.includes(' ' + norm(x) + ' ')).map(x => x[0]).slice(0, 2);
    if (in_.length) in_.forEach(x => lift(x, z, .6)); else if (la != null) { const b = big.map(([x, t]) => [km(t, { la, lo }), x]).filter(x => x[0] < 30).sort((a, b) => a[0] - b[0])[0]; if (b) lift(b[1], z, .5); }
  }
  delete o.p; o.by = {}; for (const p of o.L) (o.by[p.p] ||= []).push(p);
  if (kept.size > 7) kept.delete(kept.keys().next().value); kept.set(c, o); return o;
}

/* ---------- reading a sentence ---------- */
let W; const names = () => W ||= (() => { const m = new Map(); const put = (k, v) => { k = norm(k); if (k.length > 2 && !m.has(k)) m.set(k, v); };
  for (const [n, c, t, w] of JSON.parse(fs.readFileSync(path.join(__dirname, '../public/where.json')))) put(n, { n, c, t, w });
  for (const [k, n, c] of [['usa', 'United States', 'United States'], ['us', 'United States', 'United States'], ['america', 'United States', 'United States'], ['uk', 'United Kingdom', 'United Kingdom'], ['britain', 'United Kingdom', 'United Kingdom'], ['england', 'England', 'United Kingdom'], ['holland', 'Netherlands', 'Netherlands'], ['lapland', 'Finnish Lapland', 'Finland'], ['uae', 'United Arab Emirates', 'United Arab Emirates'], ['czechia', 'Czech Republic', 'Czech Republic'], ['turkiye', 'Turkey', 'Turkey'], ['new york', 'New York City', 'United States'], ['saigon', 'Ho Chi Minh City', 'Vietnam'], ['north kerala', 'Malabar', 'India'], ['lake district', 'Keswick', 'United Kingdom'], ['the lakes', 'Keswick', 'United Kingdom'], ['cusco', 'Cuzco', 'Peru'], ['kiev', 'Kyiv', 'Ukraine'], ['krakow', 'Kraków', 'Poland'], ['bruges', 'Bruges', 'Belgium'], ['northern kerala', 'Malabar', 'India'], ['bombay', 'Mumbai', 'India'], ['bengaluru', 'Bangalore', 'India'], ['madras', 'Chennai', 'India'], ['calcutta', 'Kolkata', 'India']]) { const v = [...m.values()].find(v => v.n == n && v.c == c); if (v) m.set(k, { ...v, w: Math.max(v.w, 200) }); }
  return m; })();
// One name, several places: Granada is in Spain and in Nicaragua. The biggest first.
let TW; const twins = () => TW ||= (() => { const m = new Map(); for (const [n, c, t, w] of JSON.parse(fs.readFileSync(path.join(__dirname, '../public/where.json')))) { const k = norm(n.replace(/ \([^)]*\)$/, '')); (m.get(k) || m.set(k, []).get(k)).push({ n, c, t, w }); } for (const L of m.values()) L.sort((a, b) => b.w - a.w); return m; })();
const NUM = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14, couple: 2 };
const COMMON = new Set('nice best most reading bath split orange mobile hope sale buffalo eden cork male love paradise surprise see nature food local real same normal enterprise independence view sun lake river beach mountain north south east west center centre old new the and for with want like some more less good great day days week night nights hot cold warm winter summer spring autumn temples museums trip travel holiday family kids history'.split(' '));
// "9 August", "from Aug 9th 2027", "9 to 15 August", "30 June to 4 July". Without a year it is the next time that day comes round.
const MN = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)', DN = '(\\d{1,2})(?:st|nd|rd|th)?', TO = ' ?(?:-|to|until|till|through|and) ?', YR = '(?:,? (20\\d\\d))?', LEAD = '(?: (?:on|from|starting(?: on)?|leaving(?: on)?|between|around|about))?(?: the)? ';
function dayIn(t) {
  const no = '(?! ?(?:days?|weeks?|nights?|months?|people|adults|kids|children|of us|years?))'; let m, d1, m1, d2, m2, y;
  if (m = t.match(new RegExp(LEAD + DN + '(?: of)? ' + MN + YR + TO + '(?:the )?' + DN + '(?: of)? ' + MN + YR + '\\b'))) [, d1, m1, y, d2, m2] = [m[0], m[1], m[2], m[3] || m[6], m[4], m[5]];
  else if (m = t.match(new RegExp(LEAD + MN + ' ' + DN + YR + TO + MN + ' ' + DN + no + YR + '\\b'))) [, m1, d1, y, m2, d2] = [m[0], m[1], m[2], m[3] || m[6], m[4], m[5]];
  else if (m = t.match(new RegExp(LEAD + DN + TO + '(?:the )?' + DN + '(?: of)? ' + MN + YR + '\\b'))) [, d1, d2, m1, y] = m;
  else if (m = t.match(new RegExp(LEAD + MN + ' ' + DN + TO + '(?:the )?' + DN + '\\b' + no + YR))) [, m1, d1, d2, y] = m;
  else if (m = t.match(new RegExp(LEAD + DN + '(?: of)? ' + MN + YR + '\\b'))) [, d1, m1, y] = m;
  else if (m = t.match(new RegExp(LEAD + MN + ' (?:the )?' + DN + '\\b' + no + YR))) [, m1, d1, y] = m; else return null;
  const mon = x => MONTHS.findIndex(n => n.startsWith(x.slice(0, 3))), at = (Y, x, d) => { const z = new Date(Date.UTC(Y, mon(x), +d, 12)); return z.getUTCDate() == +d ? z : null; }, now = Date.now() - 864e5;
  let Y = +y || new Date().getUTCFullYear(), a = at(Y, m1, d1); if (!y && a && +a < now) a = at(++Y, m1, d1); if (!a || +a < now) return null;
  let b = d2 ? at(Y, m2 || m1, d2) : null; if (b && b < a) b = m2 ? at(Y + 1, m2, d2) : null; const n = b ? Math.round((b - a) / 864e5) + 1 : 0;
  return { date: a.toISOString().slice(0, 10), days: n > 0 && n <= 31 ? Math.min(21, n) : 0, cut: m[0] };
}
// Takes "somewhere quiet, 5 days in Kerala in January, slow" apart. Only fills in what was said.
function read(text) {
  let t = ' ' + norm(text).replace(/[“”"!?;]/g, ' ').replace(/\s+/g, ' ') + ' '; const o = {}, cut = m => { t = t.replace(m, ' '); };
  let m = t.match(/ (\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|couple of|a couple of)[ -](?:more )?(?:(relaxed|slow|easy|lazy|calm|packed|full|busy|quiet|short|long|whole|cheap|sunny|warm|cold|winter|summer|spring|autumn)(?: and \w+)?,? )?(days?|nights?|weeks?)\b/);
  if (m) { const n = +m[1] || NUM[m[1].replace(/^a couple of$|^couple of$/, 'couple')]; const more = /more/.test(m[0]); const v = /week/.test(m[3]) ? n * 7 : /night/.test(m[3]) ? n + 1 : n; more ? o.more = v : o.days = v; const adj = m[2]; cut(new RegExp('(?: for| about| around| over| make it| add)?(?: the)?' + m[0].replace(/[-]/g, '.'))); if (adj) t = ' ' + adj + ' ' + t; }
  else if (m = t.match(/ (?:a |the )?(long )?weekend\b/)) { o.days = m[1] ? 4 : 3; cut(/(?: for| over)? (?:a |the )?(?:long )?weekend/); }
  if (m = t.match(/ (20\d\d-\d\d-\d\d)\b/)) { o.date = m[1]; o.month = +m[1].slice(5, 7); cut(m[1]); }
  else if (m = dayIn(t)) { o.date = m.date; o.month = +m.date.slice(5, 7); if (m.days && !o.days) o.days = m.days; cut(m.cut); }
  else if (m = t.match(new RegExp(' (?:(\\d{1,2})(?:st|nd|rd|th)? )?(' + MONTHS.map(x => x == 'may' ? '(?:in|during|this|next|early|late|mid|of) may|may(?! (?:go|be|visit|travel|want|need|also|have|like|come|take|not|do)\\b)' : x).join('|') + '|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\b'))) { const w = m[2].replace(/^\w+ /, ''); o.month = MONTHS.findIndex(x => x.startsWith(w.slice(0, 3))) + 1; cut(new RegExp('(?: in| during| around| from| on)?(?: early| late| mid)?' + m[0])); }
  else if (m = t.match(/ (winter|spring|summer|autumn|fall)\b/)) { o.season = m[1]; cut(/(?: in| during)?(?: the)? (?:winter|spring|summer|autumn|fall)\b/); }
  if (m = t.match(/ (?:at a |more |very |take it |nice and )?(relaxed|slow(?:er|ly)?|easy|chill(?:ed)?|lazy|calm|less walking|less packed|not too much)( pace)?\b/)) { o.pace = 1; cut(m[0]); } else if (m = t.match(/ (?:at a |as |more )?(packed|full|busy|busier|everything|as much as possible|fast(?:er)?)( pace)?\b/)) { o.pace = 3; cut(m[0]); }
  cut(/ for (?:just )?(?:the )?(?:one|two|three|four|five|six|seven|eight|\d{1,2})(?: of us| people| persons| adults| friends)?(?= |,|\.)/);
  const part = parts.spot(t); if (part) { o.part = part.n; cut(part.cut); }
  // The longest name wins, and a name after "in" or "to" beats one that is only mentioned.
  const w = t.trim().split(/[ ,.]+/), N = names(); let best = null;
  for (let i = 0; i < w.length; i++) for (let j = Math.min(w.length, i + 5); j > i; j--) { const s = w.slice(i, j).join(' '), v = N.get(s); if (!v || (j == i + 1 && COMMON.has(s))) continue; if (s == 'us' && !/\bU\.?S\b/.test(text) && !/^(?:in|the)$/.test(w[i - 1] || '') && !/\b(?:trip|travel|fly|go|going) to us\b/i.test(text)) continue; const said = /^(?:in|to|around|near|visit|visiting|across|of|through|at)$/.test(w[i - 1] || ''), pts = (said ? 3 : 0) + (v.t == 'c' ? 3 : 0) + (j - i) + Math.min(2, v.w / 100); if ((said || v.w > 25 || v.t == 'c') && (!best || pts > best.pts)) best = { pts, v, s }; break; }
  if (best && !(part && best.v.t != 'c' && !/^(?:in|to)$/.test(w[w.indexOf(best.s.split(' ')[0]) - 1] || ''))) { delete o.part; o.land = best.v.c; if (best.v.t != 'c') o.area = best.v.n; cut(new RegExp('(?: in| to| around| near| visit| visiting| across| of| through| at)?(?: the)? ' + best.s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?= |,|\\.)')); for (const x of [best.v.c]) cut(new RegExp('[ ,]+(?:in )?' + norm(x) + '\\b')); }
  // "Staying near Pantai Cenang" says where to sleep. It is not a wish called "staying", but the place still counts as one.
  if (m = t.match(/ (?:staying|stay|sleeping|sleep|based|hotel|beds?|room) (?:near|in|at|by|around|close to|next to) (?:the )?([a-z0-9' -]+?)(?= *[,.]| and | with | for | *$)/)) { if (m[1].trim().length > 2) o.near = m[1].trim(); cut(m[0]); t = ' ,' + m[1] + ',' + t; } else cut(/ (?:staying|sleeping|based)(?= |,|\.)/);
  // "Are there any festivals?" asks about dates. "Music festivals" is still something to look for.
  t = t.replace(/(?: (?:(?:are|is|will|would|do|does|if|and|also|there|be|they|we|have|any|some|a|an|the|what|which|local|big|public|national|bank|happen to|catch|see|it|or) )+|(?<=^|[,.]) )(?:festivals?|celebrations?|public holidays?|national holidays?|bank holidays?|holidays there|holy days?|what'?s on|going on)(?= |,|\.)(?: (?:then|there|on|happening|around|during|at that time|in that time|that week|those days|while we are there|while i am there|going on|i should know(?: about)?|we should know(?: about)?))*/g, x => { o.fest = true; return ' '; });
  cut(/(?: in| of)? 20[2-4]\d\b/);
  const not = []; t = t.replace(/ (?:no|without|less|fewer|skip(?: the)?|not) ([a-z]+)/g, (_, x) => { not.push(x); return ' '; }); if (not.length) o.not = not;
  t = t.replace(/ (?:add(?: some)?|more|include|plus|also) /g, () => { o.add = true; return ' '; });
  t = t.replace(/\b(?:please|hi|hello|hey|i|we|my|our|me|us|wife|husband|partner|friends?|want|wants|wanna|would|like|love|need|planning|plan|to|go|going|see|do|visit|travel(?:ling|ing)?|trip|holiday|vacation|somewhere|something|some|place|places|with|a|an|the|for|in|on|at|of|and then|can|could|you|make|it|is|be|get|that|from|good|nice|great|best|really|very|lots?|few|tourists?|where|there|is|are|there's|around|about|time|days?|weeks?|nights?|make it|just|only|should|let's|lets|show|find|give|am|i'm|im|have|having|will|may|might|this|next|month|year|early|late|mid|pace)\b/g, ' ');
  const wants = t.split(/,|\band\b|&|\+|\.|\bor\b|\bby\b|\bnear\b/).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 2)
    .flatMap(s => { const w = s.split(' '); return w.length > 1 && !known(s) && w.every(known) ? w : [s]; }).filter(s => { const v = N.get(s); if (o.land && v?.t == 'c') { (o.also ||= []).push(v.n); return false; } return true; }).slice(0, 4); if (wants.length) o.want = [...new Set(wants)];
  if (/^\s*(?:what|how|when|where|which|who|why|is|are|do|does|can|could|should|will)\b/i.test(text) && !o.days && !o.month && !o.season && !o.pace) o.q = true;
  if (best && o.land) { const T = twins().get(best.s.replace(/ \([^)]*\)$/, '')) || [], L = T.filter(v => v.c != o.land && !(o.also || []).includes(v.c) && v.w >= Math.max(8, best.v.w * .2) && !norm(text).includes(norm(v.c))); if (L.length && !norm(text).replace(best.s, '').includes(norm(o.land))) o.same = L.slice(0, 3).map(v => ({ land: v.c, area: v.t == 'c' ? '' : v.n })); }
  return o;
}

/* ---------- choosing ---------- */
let AIR; const airports = () => AIR ||= JSON.parse(fs.readFileSync(path.join(__dirname, '../public/airports.json'))).filter(a => a[5]).map(a => ({ la: a[3], lo: a[4] }));
const DAY = ['su', 'm', 'tu', 'w', 'th', 'f', 'sa'], DAYRX = '(?:su(?:n(?:day)?)?|mo?n?(?:day)?|tue?s?(?:day)?|we?d?(?:nesday)?|thu?r?s?(?:day)?|fr?i?(?:day)?|sat?(?:urday)?)', wd = s => DAY.findIndex(d => s.toLowerCase().startsWith(d));
// Only says a place is shut on a weekday when its opening hours clearly leave that day out.
function shut(h, day) {
  const s = ' ' + String(h || '').replace(/[–—]/g, '-') + ' '; if (!h || /daily|24 ?h|every ?day|always|24\/7/i.test(s)) return false;
  let m = s.match(new RegExp('closed (?:on )?(' + DAYRX + ')s?\\b', 'i')) || s.match(new RegExp('\\b(' + DAYRX + ')s?:? closed', 'i')); if (m && wd(m[1]) >= 0) return wd(m[1]) == day;
  const on = new Set(); let any = false;
  for (const x of s.matchAll(new RegExp('\\b(' + DAYRX + ')(?: ?- ?(' + DAYRX + '))?\\b(?=[^.;]*\\d)', 'gi'))) { const a = wd(x[1]), b = x[2] ? wd(x[2]) : a; if (a < 0 || b < 0) continue; any = true; for (let i = a, g = 0; g < 7; g++, i = (i + 1) % 7) { on.add(i); if (i == b) break; } }
  return any && !on.has(day);
}
// How low the sun gets at local midnight, and how long the day is, in the middle of a month.
function sun(la, month) {
  const dec = 23.44 * Math.sin(2 * Math.PI * (284 + 30.4 * month - 15) / 365) * R, c = (Math.sin(-.833 * R) - Math.sin(la * R) * Math.sin(dec)) / (Math.cos(la * R) * Math.cos(dec));
  return { day: Math.round((c <= -1 ? 24 : c >= 1 ? 0 : 2 * Math.acos(c) / R / 15) * 2) / 2, low: Math.asin(-Math.cos(la * R + dec)) / R };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// The earliest hour a place opens, read from its opening hours, or null when they do not say.
const opens = p => { if (p.op !== undefined) return p.op; let b = null; for (const m of String(p.h || '').matchAll(/(\d{1,2})(?:[:.](\d\d))?\s*(am|pm|a\.m\.|p\.m\.|noon)?\s*(?:-|–|to|until)\s*(\d{1,2})?(?:[:.]\d\d)?\s*(am|pm)?/gi)) { let h = +m[1]; if (h > 24) continue; const a = (m[3] || '').toLowerCase()[0], z = (m[5] || '').toLowerCase()[0]; if (a == 'p' && h < 12) h += 12; else if (!a && z == 'p' && h < 12 && h < +m[4] && +m[4] != 12) h += 12; else if (a == 'a' && h == 12) h = 0; h += (+m[2] || 0) / 60; if (b === null || h < b) b = h; } return p.op = b; };
// The latest hour it closes. After midnight counts as 24 and more.
const closes = p => { if (p.cz !== undefined) return p.cz; let b = null; for (const m of String(p.h || '').matchAll(/(\d{1,2})(?:[:.]\d\d)?\s*(am|pm|a\.m\.|p\.m\.)?\s*(?:-|–|to|until)\s*(midnight|late|(\d{1,2})(?:[:.](\d\d))?\s*(am|pm|a\.m\.|p\.m\.)?)/gi)) { if (!m[4]) { b = 24; continue; } let h = +m[4]; if (h > 30) continue; const z = (m[6] || '').toLowerCase()[0], s = +m[1] + ((m[2] || '').toLowerCase()[0] == 'p' && +m[1] < 12 ? 12 : 0); if (z == 'p' && h < 12) h += 12; else if (z == 'a' && h == 12) h = 24; if (h <= s && h < 12) h += z || h <= 6 ? 24 : 12; h += (+m[5] || 0) / 60; if (b === null || h > b) b = h; } return p.cz = b; };
// Open for only part of the year, going by its name, its hours and what was written about it.
const FEST = /\b(?:races?|festivals?|fests?|carnivals?|parades?|marathon|melas?|pooram|utsavam?|fairs?|regattas?|celebrations?|christmas markets?)\b/, INMON = MONTHS.map(m => m == 'may' ? '(?:in|of|every|each|late|early|mid|to|and|through) may|may (?:to|and|through|\\d)' : m).join('|');
// The months an event is held in, or null when it is not an event or the guide does not say.
const held = p => { if (p.hd !== undefined) return p.hd; let L = null; if (FEST.test(p.N)) { const X = p.D + ' ' + norm(p.h || ''), M = [...X.matchAll(new RegExp('\\b(?:' + INMON + ')\\b', 'g'))].map(m => MONTHS.findIndex(x => m[0].includes(x)) + 1); if (M.length) { L = [...M]; if (M.length == 2 && /(?:-|–| to | through | until )/.test(X)) for (let i = M[0], g = 0; i != M[1] && g < 12; g++, i = i % 12 + 1) L.push(i); } } return p.hd = L; };
const outOf = (p, month, la) => { const ev = held(p); if (ev) return !ev.includes(month); if (!month) return false; const X = p.N + ' ' + norm(p.h || '') + ' ' + p.D, hot = la < 0 ? month >= 11 || month <= 3 : month >= 5 && month <= 9; return !hot && /\bsummer (?:restaurant|caf\w*|only|season|theatre|terrace|house)|\b(?:only|open)\b[^.]{0,30}\bsummer|closed (?:in|during|for) (?:the )?winter/.test(X) || hot && /\b(?:only|open)\b[^.]{0,30}\bwinter|closed (?:in|during|for) (?:the )?summer|\bwinter only/.test(X); };
// Everything listed within 40 km of a town. Towns are kept in order of latitude, so only the close ones are looked at.
const around = (O, t) => { const L = O.lat ||= Object.keys(O.t).filter(u => O.by[u]).map((u, i) => ({ u, i, z: O.t[u] })).sort((a, b) => a.z.la - b.z.la), M = O.nbr ||= new Map(), key = t.la + ',' + t.lo; if (M.has(key)) return M.get(key); let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].z.la > t.la - .45) hi = m; else lo = m + 1; } const near = []; for (; lo < L.length && L[lo].z.la < t.la + .45; lo++) if (km(t, L[lo].z) < 40) near.push(L[lo]); const out = near.sort((a, b) => a.i - b.i).flatMap(x => O.by[x.u]); M.set(key, out); return out; };
// Weather for a town, or for the nearest town that has a record.
const climate = (O, t) => { if (t.cl) return t.cl; const M = O.clm ||= new Map(), key = t.la + ',' + t.lo; if (M.has(key)) return M.get(key); let b = null; for (const z of O.clt ||= Object.values(O.t).filter(z => z.cl)) { const d = Math.abs(z.la - t.la) < 1.2 ? km(t, z) : 999; if (d < 45 && (!b || d < b[0])) b = [d, z.cl]; } M.set(key, b?.[1] || null); return b?.[1] || null; };
const why = (O, t, reg) => t.why?.[reg] || t.why?.[O.c] || Object.values(t.why || {})[0] || '';
const based = (O, n, t, nights, month, reg) => ({ t: n, why: why(O, t, reg), la: t.la, lo: t.lo, n: nights, b: t.b ? pic(t.b) : '', m: (t.m || []).filter(x => /\S/.test(x[0])).slice(0, 5).map(x => [pic(x[0]), x[1]]), i: (t.i || [])[0] || '', cl: climate(O, t), a: t.a || [], g: (t.g || []).slice(0, 2), u: t.u || '', y: t.y || '', ...(month ? { sun: sun(t.la, month).day } : {}) });
// A few apps the guides leave out, each one checked by hand. Anything not confirmed stays off this list.
const APPS = { Finland: [['HSL', 'https://www.hsl.fi/en', 'Tickets and routes for buses, trams, metro, trains and ferries around Helsinki.'], ['Matkat by Matkahuolto', 'https://www.matkahuolto.fi/en', 'Long-distance bus times and tickets across the country.']], Australia: [['Emergency+', '', 'Shows your exact position, so you can read it out when you call 000.']] };
const facts = O => { const k = O.k || {}; return { know: { tip: k.tip, money: k.money, manners: k.manners, sim: k.sim, power: k.power, talk: k.talk, g: k.g, u: k.u, y: k.y }, apps: [...(APPS[O.c] || []), ...(k.a || [])] }; };
// What the page gets to know about a place. z lists the weekdays (0 is Sunday) its opening hours leave out.
const shown = p => { const { N, D, s, x, night, op, cz, hd, star, ...r } = p, z = p.h ? [0, 1, 2, 3, 4, 5, 6].filter(d => shut(p.h, d)) : []; return { ...r, im: pic(p.im), ...(z.length ? { z } : {}) }; };
function make(q) {
  const O = land(q.land); if (!O) return null;
  const days = clamp(Math.round(+q.days || 5), 1, 21), pace = clamp(Math.round(+q.pace || 2), 1, 3), month = clamp(Math.round(+q.month || 0), 0, 12), date = /^20\d\d-\d\d-\d\d$/.test(q.date || '') ? q.date : '';
  const who = F.clean(q.who), bands = F.bands(who), young = bands.includes('tot') || bands.includes('kid'), gentle = young || !!who?.o || !!who?.walk;
  const wants = (Array.isArray(q.want) ? q.want : []).map(s => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 5).map(w => { const t = topic(w), wild = t && /tiger|elephant|lion|wildlife|safari|whale|dolphin|panda|orang|gorilla|rhino/.test(norm(w)); return { w, m: wild ? { test: p => !/\b(?:zoo|zoological|aquarium|circus)\b/.test(p.N) && t.test(p) } : t, hits: 0 }; }).filter(x => x.m); // an animal in a zoo is not what they meant
  const nope = new Set((q.no || []).map(String).slice(0, 60)), must = new Set((q.must || []).map(String).slice(0, 40)), not = (q.not || []).slice(0, 6).map(w => topic(String(w).slice(0, 30))).filter(Boolean), notes = [];
  const reg = q.area && Object.values(O.t).some(t => t.r?.includes(q.area)) ? q.area : '', town = q.area && O.t[q.area] ? q.area : '';
  // Score every place for this person.
  const V = new Map(); for (const p of O.L) { if (nope.has(p.id)) continue; let s = p.s - (outOf(p, month, p.la) ? 12 : 0), h = 0; for (const x of wants) if (x.m.test(p)) { h++; s += x.m.test({ N: p.N, D: '' }) ? 9 : x.m.test({ N: '', D: p.D.slice(0, 110) }) ? 6 : 3; } // is the thing, is mostly about it, only mentions it
    if (p.k == 'e' && /\b(?:whale|dog|dolphin) meat\b|shark'?s? fin/.test(p.D)) s -= 9; for (const m of not) if (m.test(p)) s -= 12; if (must.has(p.id)) { s += 30; h++; } else if (who) s += F.fit(p, who, bands); V.set(p, { s, h }); }
  const rooted = Object.values(O.t).some(t => t.r?.length);
  const inside = t => !reg || t.r?.includes(reg) || t === O.t[reg];
  // Towns worth sleeping in: what is within reach of each one.
  const cl = t => climate(O, t); const wild = F.wild(who), least = wild ? 2 : 3;
  const season = (p, warm) => { if (warm === null) return 0; const X = p.N + ' ' + p.D, c = COLD.test(X); return warm < 3 && c ? 2.2 : warm > 12 && c && !/indoor/.test(X) ? -6 : warm < 9 && OUT.test(X) ? -4 : 0; };
  const T = Object.entries(O.t).filter(([n, t]) => O.by[n] && inside(t) && (n == town || (!ROUTE.test(n) && (t.r?.length || n == q.land || !rooted)))).map(([n, t]) => ({ n, ...t }));
  for (const t of T) { const near = around(O, t);
    t.pool = near.filter(p => V.has(p) && km(t, p) < 45); t.C = month ? cl(t) : t.cl; t.warm = month && t.C ? t.C[month - 1][1] : null;
    const a = t.pool.filter(p => p.k != 'e').map(p => { const v = V.get(p); return { h: v.h, s: (v.s + season(p, t.warm)) * Math.exp(-km(t, p) / 28) }; }).sort((x, y) => y.s - x.s), eats = t.pool.filter(p => p.k == 'e' && km(t, p) < 12).length;
    t.hits = a.filter(x => x.h && x.s > 2).length; t.cov = wants.filter(x => t.pool.some(p => x.m.test({ N: p.N, D: p.D.slice(0, 160) }) && V.get(p).s + season(p, t.warm) > 4)); t.top = (a.slice(0, 14).reduce((s, x, i) => s + Math.max(0, x.s) * .9 ** i, 0) + Math.min(5, eats)) * (.25 + Math.log2(1 + t.w * .15 + (t.f || 0) * 6) / 9);
    // Listed by the guide among the best of this region or this country.
    const st = t.star || {}; t.known = reg ? st[reg] || 0 : Math.max(st[O.c] || 0, .3 * Math.max(0, ...Object.values(st))); t.top *= 1 + 1.1 * t.known; t.kinds = F.kinds(why(O, t, reg) || (t.i || [])[0] || ''); if (t.w >= 60) t.kinds.push('city');
    // What draws people there, so that a small town everyone talks about can beat a big one nobody does.
    t.pull = Math.max(0, t.top) ** .55 * (1 + 1.1 * t.known + .16 * (t.told?.[reg || O.c] || 0));
    if (wild) { const m = F.ground(who, t, t.pool.filter(p => p.k != 'e').map(p => (p.N || '') + ' ' + (p.D || ''))); t.top *= m; t.pull *= m; } }
  const nights = Math.max(1, days - 1), stay = (Array.isArray(q.stay) ? q.stay : []).map(String).filter(n => O.t[n]).slice(0, 5), moves = clamp(Math.round(+q.moves || 0), 0, 5),
    usual = Math.min(F.most(who, days), town ? 1 + Math.floor(Math.max(0, days - 3) / 3) : days <= 3 ? 1 : days <= 6 ? 2 : days <= 9 ? 3 : days <= 13 ? 4 : 5), cap = Math.max(stay.length, moves || (gentle ? Math.min(usual, Math.max(1, Math.floor(nights / 2))) : usual)), reach = days <= 4 ? 200 : days <= 7 ? 480 : days <= 10 ? 700 : 1100;
  const skip = new Set((Array.isArray(q.skip) ? q.skip : []).map(String).slice(0, 12)); const calmer = q.quiet && T.filter(t => !t.kinds.includes('city') && !skip.has(t.n) && t.pool.filter(p => p.k != 'e').length >= 3).length > 3; const good = T.filter(t => stay.includes(t.n) || t.n == town || !skip.has(t.n) && !(calmer && t.kinds.includes('city'))).filter(t => t.pool.filter(p => p.k != 'e').length >= least || t.n == town || stay.includes(t.n)).sort((a, b) => b.top - a.top); if (!good.length) return null;
  const wanted = wants.length || must.size, first = town ? good.find(t => t.n == town) || good[0] : (good.some(t => t.cov.length) ? good.filter(t => t.cov.length) : good).reduce((b, t) => { const s = !wanted ? t.pull : t.top + (wanted ? Math.min(6, t.hits) * 5 + t.cov.length * 22 : 0); return !b || s > b[0] ? [s, t] : b; }, null)[1];
  // Regions differ in size: Kerala's best towns are 150 km apart, Rajasthan's 300.
  const listed = good.filter(t => t.known == 1 && t != first), wide = listed.length ? listed.reduce((n, t) => n + km(first, t), 0) / listed.length : 160, span = wanted ? reach : reg ? clamp(wide * (gentle ? 1 : 1.5), 120, 500) : reach * 1.35;
  // A wish that few towns can meet keeps the trip where it can be met. A common one leaves room for the places nobody should miss.
  const few = x => { const n = good.filter(t => t.cov.includes(x)).length; return n && good.length >= 20 && n <= good.length * .2; }, rare = wants.some(few), star = wants.length && !rare ? .55 : 0;
  const picked = stay.map(n => good.find(t => t.n == n)).filter(Boolean), bases = picked.length ? picked : [first]; while (bases.length < cap) { let b = null; for (const t of good) { const d = Math.min(...bases.map(x => km(x, t))); if (d < 45 || town && d > 85 && (t.top > 1.3 * first.top || first.r?.length && t.r?.length && !t.r.some(x => first.r.includes(x)))) continue; const far = Math.max(0, d - 60), fresh = t.cov.filter(x => !bases.some(y => y.cov.includes(x))).length; const near2 = reg && !wanted, off = wants.length && !t.cov.length && first.cov.length ? rare ? .5 : .9 : 1, other = t.kinds.filter(k => !bases.some(b => b.kinds.includes(k))).length, mix = 1 + (wants.length ? .12 : .3) * Math.min(2, other); const s = off * mix * (1 + star * t.known) * (wanted ? ((t.top + Math.min(5, t.hits) * 3) / first.top) ** 1.7 : (t.pull / first.pull) * (t.kinds.includes('city') && bases.some(b => b.kinds.includes('city')) ? reg ? .6 : .85 : 1)) * first.top * Math.exp(-far / span) * (town && d > 150 ? .5 : 1) * (d < 85 && !near2 ? .6 : 1) + fresh * first.top * Math.min(1, 1.2 * t.top / first.top) * Math.exp(-far / 1600) * (town ? .3 : 1); if (!b || s > b[0]) b = [s, t]; } if (!b || b[0] < first.top * (town ? .2 : .09)) break; bases.push(b[1]); }
  // Shortest way through them, trying every order, counting the way in from a large airport and back out to one.
  const fly = t => t.fly ??= Math.min(...airports().map(a => km(t, a)));
  let route = bases, len = 1e9; const go = (left, r, l) => { if (l >= len) return; if (!left.length) { l += .8 * fly(r.at(-1)); if (l < len) { len = l; route = r; } return; } for (const t of left) go(left.filter(x => x != t), [...r, t], l + (r.length ? km(r.at(-1), t) : .8 * fly(t))); }; go(bases, [], 0);
  if (route.at(-1).top > route[0].top) route = [...route].reverse(); // the way back costs the same, so start where there is most to do
  // Nights: at least one each, the rest where there is most to do.
  const worth = t => (t.n == town ? 1.8 : 1) * (wanted ? t.top * (1 + (wants.length ? t.cov.length / wants.length : 0)) : t.pull), N = route.map(() => (gentle || wild) && nights >= route.length * 2 ? 2 : 1); for (let left = nights - N.reduce((a, b) => a + b, 0); left > 0; left--) { let b = 0; const w = i => worth(route[i]) / (N[i] + .6) * (N[i] > route[i].pool.filter(p => p.k != 'e').length ? .2 : 1); route.forEach((t, i) => { if (w(i) > w(b)) b = i; }); N[b]++; }
  if (days == 1) N[0] = 0;

  let turned = 0, checked = 0; const need = new Set(wants), P = {}, out = [], used = new Set(), put = p => { P[p.id] ||= shown(p); return p.id; };
  let when = date ? new Date(date + 'T12:00Z') : null, count = 0;
  route.forEach((t, bi) => {
    const full = N[bi] + (bi == route.length - 1 ? 1 : 0);
    const val = (p, wday) => { let s = V.get(p).s + season(p, t.warm) - Math.max(0, km(t, p) - 4) * .09; if (V.get(p).h) for (const x of need) if (x.m.test(p)) s += 5; if (wday !== null && shut(p.h, wday)) { s -= 9; turned++; } return s; };
    for (let d = 0; d < full && count < days; d++, count++) {
      const wday = when ? (when.getUTCDay()) : null, sees = t.pool.filter(p => p.k != 'e' && !used.has(p.id)).map(p => [val(p, wday), p]).sort((a, b) => b[0] - a[0]), eats = t.pool.filter(p => p.k == 'e' && !used.has(p.id) && !(who?.food.length && !must.has(p.id) && F.fit(p, who, bands) < -4));
      const start = count == 0, moved = d == 0 && bi > 0, last = count == days - 1 && days > 1, slots = [], alts = (list, p) => list.filter(x => x != p).slice(0, 5).map(put);
      const add = (w, p, list) => { if (!p) return null; used.add(p.id); if (p.h && wday !== null) checked++; for (const x of [...need]) if (x.m.test(p)) need.delete(x); const s = { w, id: put(p), alt: [] }; s._ = list; slots.push(s); return p; };
      // The day is built around its best place, and everything else stays close to it.
      const anchor = sees.find(([, p]) => !(p.night && V.get(p).h == 0 && /\b(?:bars?|nightlife|theatre|opera|concert)\b/.test(p.N)))?.[1]; if (!anchor) { out.push({ b: bi, slots, open: 1, ...(moved ? { go: 1 } : {}), ...(when ? { date: when.toISOString().slice(0, 10) } : {}) }); if (when) when = new Date(+when + 864e5); continue; }
      const same = p => slots.some(s => wants.some(x => x.m.test(p) && x.m.test({ N: norm(P[s.id].n), D: norm(P[s.id].d) }))) ? wants.length > 1 ? 3 : 1 : 0;
      const by = (from, pool, lim, w = .55) => pool.filter(([, p]) => !used.has(p.id)).map(([s, p]) => [s - Math.min(12, km(from, p) * w) - same(p), p]).filter(([, p]) => km(from, p) < lim).sort((a, b) => b[0] - a[0]);
      const meal = from => eats.filter(p => !used.has(p.id)).map(p => [val(p, wday) - km(from, p) * 1.6, p]).filter(([, p]) => km(from, p) < 25).sort((a, b) => b[0] - a[0]);
      const eve = anchor.night && V.get(anchor).h > 0 && /aurora|northern lights|night|star ?gaz/.test(anchor.N + ' ' + anchor.D), plan = [];
      const slotsN = last || start ? 1 : pace == 1 ? 1 : 2, base = eve ? { la: t.la, lo: t.lo } : anchor; let at = base;
      const late = !eve && opens(anchor) >= 12 && !start && !moved && !last, see = (w, from, lim) => { const L = by(from, sees.filter(([, p]) => !((eve || late) && p == anchor) && !(/orning/.test(w) ? opens(p) >= 12 : closes(p) !== null && closes(p) < 15)), lim), p = L[0]?.[1]; if (p) { add(w, p, L.map(x => x[1])); at = p; } return p; }, dine = w => { const L = meal(at).filter(([, p]) => w == 'Lunch' ? !(opens(p) >= 14) && !(closes(p) !== null && closes(p) < 13) : !(closes(p) !== null && closes(p) < 19)), p = L[0]?.[1]; if (p) add(w, p, L.map(x => x[1])); };
      const morning = !(start || moved) || days == 1, after = !last || days == 1;
      if (morning) { if (!eve && !late) { add(opens(anchor) >= 12 ? 'Afternoon' : 'Morning', anchor, by(anchor, sees, 40).map(x => x[1])); at = anchor; } else see('Morning', at, 30); if (pace == 3) see('Late morning', at, 12); dine('Lunch'); }
      if (after) { if ((!morning || late) && !eve) { add('Afternoon', anchor, by(anchor, sees, 40).map(x => x[1])); at = anchor; } else if (slotsN > 1 || !morning) see('Afternoon', at, 22); if (pace == 3 && !start) see('Late afternoon', at, 12); dine('Dinner'); }
      if (after) { if (eve) add('Evening', anchor, by(anchor, sees.filter(([, p]) => p.night), 45).map(x => x[1])); else if (pace > 1 && !young) { const L = by(at, sees.filter(([, p]) => p.night), 20).filter(([s]) => s > (pace == 3 ? 2 : 3.6)); if (L[0]) add('Evening', L[0][1], L.map(x => x[1])); } }
      out.push({ b: bi, slots, ...(moved ? { go: 1 } : {}), ...(when ? { date: when.toISOString().slice(0, 10) } : {}) }); if (when) when = new Date(+when + 864e5);
    }
  });
  // Other choices for each stop: close to it, the same sort of thing, and not already on the trip.
  for (const d of out) for (const s of d.slots) { const L = s._ || []; s.alt = L.filter(p => !used.has(p.id)).slice(0, 5).map(put); delete s._; const p = P[s.id]; if (d.date && shut(p.h, new Date(d.date + 'T12:00Z').getUTCDay())) s.shut = 1; }
  // Which wish a stop answers, so the page can say why it is there without guessing from prose.
  const diet = who?.food.length ? who.food.map(f => F.DIET[f]).join(' and ') : ''; for (const d of out) for (const s of d.slots) { const p = P[s.id], y = wants.filter(x => x.m.test({ N: norm(p.n), D: norm(p.d) }) || (p.k == 'e' && /^(?:good |local |great )?(?:food|eating|restaurants?)$/.test(x.w))).map(x => x.w); /* somewhere to eat answers a plain wish for food */ if (diet && p.k == 'e' && F.fit({ ...p, N: norm(p.n), D: norm(p.d) }, who, bands) > 4) y.push(diet); if (y.length) s.y = y; }
  for (const x of wants) { x.hits = O.L.filter(p => V.has(p) && x.m.test(p)).length; const on = out.some(d => d.slots.some(s => { const p = P[s.id]; return x.m.test({ N: norm(p.n), D: norm(p.d) }); })); x.on = on;
    if (!x.hits) notes.push({ t: 'none', w: x.w }); else if (!on) notes.push({ t: 'far', w: x.w }); }
  let far = 0; route.slice(1).forEach((t, i) => far += km(route[i], t));
  const mon = month ? MONTHS[month - 1].replace(/^./, c => c.toUpperCase()) : '', num = n => Math.round(n).toLocaleString('en'), t0 = route[0], steps = [`Looked through **${num(V.size)} places** in ${q.land}`];
  for (const x of wants) steps.push(x.hits ? `Found **${num(x.hits)}** that fit **${x.w}**` : `Found nothing listed for **${x.w}**`);
  steps.push(`Compared **${num(good.length)} ${good.length == 1 ? 'town' : 'towns'}** and chose ${route.map(t => `**${t.n}**`).join(', ')}`);
  if (route.length > 1) steps.push(`Tried every order and took the shortest, **${num(far)} km**`);
  if (month) { const s = sun(t0.la, month).day; steps.push((t0.C ? `Checked ${mon} in ${t0.n}: **${t0.C[month - 1][0]} to ${t0.C[month - 1][1]} °C**, ` : `Checked ${mon} in ${t0.n}: `) + `about **${s} hours** of daylight`); }
  if (date) steps.push(`Checked opening days for **${checked}** ${checked == 1 ? 'stop' : 'stops'}`);
  const B = route.map((t, i) => based(O, t.n, t, N[i], month, reg));
  // Listed by the guide too, but not on this trip: someone may want one of these instead.
  const more = good.filter(t => t.known >= .5 && !route.includes(t) && !route.some(r => km(r, t) < 20)).slice(0, 8).map(t => ({ t: t.n, why: why(O, t, reg), b: t.b ? pic(t.b) : t.m?.[0] ? pic(t.m[0][0]) : '' })).filter(x => x.why);
  if (month && wants.some(x => /aurora|northern light|southern light/.test(norm(x.w)))) { const s = Math.min(...route.map(t => sun(t.la, month).low)); if (s > -12) notes.push({ t: 'light', m: month }); }
  let best = null; out.forEach(d => d.slots.forEach(s => { const p = O.L.find(x => x.id == s.id), h = V.get(p).h, v = V.get(p).s + p.s + (h ? 20 : 0) - (p.k == 'e' ? h ? 14 : 99 : 0); // what they asked for comes first
    if (!best || v > best[0]) best = [v, s.id]; }));
  const r = { ask: { want: wants.map(x => x.w), land: q.land, area: q.area && (reg || town) ? q.area : '', days, month, date, pace, not: (q.not || []).slice(0, 6), ...(stay.length ? { stay } : {}), ...(moves ? { moves } : {}), ...(skip.size ? { skip: [...skip] } : {}), ...(q.quiet ? { quiet: 1 } : {}) }, bases: B, days: out, P, more, ...facts(O), best: best?.[1] || '', notes, steps, found: wants.map(x => [x.w, x.hits]) };
  if (who && (who.k.length || who.o || who.kind)) steps.push(`Weighed every stop for **${F.said(who)}**`);
  if (who?.food.length) steps.push(`Put places to eat that suit **${who.food.map(f => F.DIET[f]).join(' and ')}** first`);
  return Object.assign(r, aware(O, r, who, q.no, q.must));
}
// What the guide notices about this trip for these people, and what it would still like to know.
function aware(O, r, who, no, must) {
  const o = { shown, months: MONTHS, pic, no, must: (must || []).map(String).slice(0, 40) }, { notes: see, each, P } = F.notice(O, r, who, o); Object.assign(r.P, P);
  return { see, each, asks: F.questions(O, r, who, o), who };
}
// The same check for a trip someone has moved around by hand.
const check = q => { const who = F.clean(q.who), r = fill(q); if (!r) return null; const a = aware(land(r.ask.land), r, who, q.no, q.must); return { ...a, P: Object.fromEntries(Object.entries(r.P).filter(([id]) => a.see.some(n => n.fix.some(f => f.do.id == id || f.do.to == id)))) }; };
// A trip someone shared: the same towns and stops in the same order, filled in again from the guides.
function fill(q) {
  const O = land(q.land); if (!O || !Array.isArray(q.bases) || !Array.isArray(q.days)) return null;
  const month = clamp(Math.round(+q.month || 0), 0, 12), date = /^20\d\d-\d\d-\d\d$/.test(q.date || '') ? q.date : '', at = new Map(O.L.map(p => [p.id, p])), P = {};
  const bases = q.bases.slice(0, 6).filter(b => O.t[b?.[0]]).map(([t, n]) => based(O, t, O.t[t], clamp(Math.round(+n || 0), 0, 21), month, String(q.area || ''))); if (!bases.length) return null;
  const days = q.days.slice(0, 21).map((d, i) => { const b = clamp(Math.round(+d?.[0] || 0), 0, bases.length - 1), slots = (Array.isArray(d?.[1]) ? d[1] : []).slice(0, 12).map(id => O.dup[id]?.id || String(id)).filter((id, i, L) => at.has(id) && L.indexOf(id) == i).map(id => { P[id] ||= shown(at.get(id)); return { w: '', id, alt: [] }; });
    return { b, slots, ...(date ? { date: new Date(Date.parse(date + 'T12:00Z') + i * 864e5).toISOString().slice(0, 10) } : {}) }; });
  days.forEach((d, i) => { if (i && d.b != days[i - 1].b) d.go = 1; });
  const best = days.flatMap(d => d.slots).map(s => at.get(s.id)).filter(p => p.k != 'e').sort((a, b) => b.s - a.s)[0]?.id || '';
  return { ask: { want: (q.want || []).map(w => String(w).slice(0, 60)).slice(0, 5), land: q.land, area: String(q.area || '').slice(0, 60), days: days.length, month, date, pace: clamp(Math.round(+q.pace || 2), 1, 3), not: [] }, bases, days, P, ...facts(O), best, notes: [], steps: [], found: [] };
}
// One place with its contact details, for the card people open from a search.
const SEASON = { winter: 1, spring: 4, summer: 7, autumn: 10, fall: 10 };
// Puts what someone just said on top of the trip they already have.
function merge(ask, said) {
  const a = { want: [], land: '', area: '', days: 0, month: 0, date: '', pace: 2, not: [], ...ask }, moved = said.land && (said.land != a.land || (said.area || '') != a.area);
  if (said.land) { a.land = said.land; a.area = said.area || ''; } if (moved) { delete a.stay; delete a.moves; delete a.skip; delete a.quiet; }
  if (said.want) a.want = said.add || (ask?.land && !moved && !said.days && !said.month) ? [...new Set([...a.want, ...said.want])].slice(-5) : said.want;
  if (said.not) { a.not = [...new Set([...a.not, ...said.not])].slice(-6); a.want = a.want.filter(w => !said.not.some(n => norm(w).includes(n.replace(/s$/, '')))); }
  if (said.days) a.days = said.days; if (said.more) a.days = (a.days || 5) + said.more; a.days = clamp(a.days || 5, 1, 21);
  if (said.date) a.date = said.date; if (said.month) { a.month = said.month; if (!said.date && a.date && +a.date.slice(5, 7) != said.month) a.date = ''; } if (said.pace) a.pace = said.pace;
  if (said.season) { const o = land(a.land), la = o ? Object.values(o.t)[0]?.la : 1, m = SEASON[said.season]; a.month = la < 0 ? (m + 5) % 12 + 1 : m; if (a.date && +a.date.slice(5, 7) != a.month) a.date = ''; }
  if (a.date && !a.month) a.month = +a.date.slice(5, 7); return a;
}
// Did the sentence say anything a trip can be built from?
const useful = s => !!(s.land || s.part || s.days || s.more || s.month || s.season || s.pace || s.date || s.not || s.fest || (s.want && !s.q));
// The draft in two or three sentences, for the page to show and the voice to read.
function tell(r, old) {
  const nights = n => n + (n == 1 ? ' night' : ' nights'), B = r.bases, m = r.ask.month ? MONTHS[r.ask.month - 1].replace(/^./, c => c.toUpperCase()) : '', out = [];
  out.push(`${old ? 'Redrawn' : 'Here is a first draft'}: ${B[0].n ? B.map((b, i) => (i ? (i == B.length - 1 ? 'then ' : '') : '') + nights(b.n) + ' in ' + b.t).join(', ') : 'one day in ' + B[0].t}.`);
  const c = B[0].cl; if (m && c && !r.see?.length) out.push(`In ${m}, ${B[0].t} usually runs from ${c[r.ask.month - 1][0]} to ${c[r.ask.month - 1][1]} degrees, with about ${B[0].sun} hours of daylight.`);
  const p = r.P[r.best], d = r.days.findIndex(x => x.slots.some(s => s.id == r.best)); if (p) out.push(`The stop I would protect is ${p.n} on day ${d + 1}. A traveller wrote: “${(String(p.d).match(/^[\s\S]{20,170}?[.!?](?=\s|$)/) || [String(p.d).slice(0, 150).replace(/[\s,;:(]+\S*$/, '') + ' …'])[0]}”`);
  if (r.see?.length && !old) { const n = r.see[0]; out.push(`${r.who?.k.length || r.who?.o ? `I checked it for ${F.said(r.who)}, and one thing stands out` : 'One thing stands out'}: ${/^(?:Day|Ask|Drink|Know|Check|Most|One|No|It|Not|Strikes|Afternoons)\b/.test(n.t) ? n.t[0].toLowerCase() + n.t.slice(1) : n.t}.`); }
  for (const n of r.notes) out.push(n.t == 'none' ? `Nothing in these guides mentions ${n.w}, so I built the trip around the best of the rest.` : n.t == 'light' ? 'The sky there does not get fully dark in that month, so northern lights are very unlikely. Late September to March is dark enough.' : `I could not fit ${n.w} in without long detours. Ask for it alone and I will move the route.`);
  return out;
}
const detail = (c, id) => { const o = land(c), p = o?.L.find(p => p.id == id); if (!p) return null; const { h, r, f, e, ad, u, w, x, la, lo } = p, t = o.t[p.p], say = [...(p.say || [])], Z = o.t[p.n]?.why || {}; for (const z in Z) if (!say.some(s => s[0] == Z[z])) say.unshift([Z[z], z]);
  // What other pages of the guide say about the sight, and the regional guide's line about the town around it.
  const W = t?.why || {}, z = Object.keys(W).sort((a, b) => W[b].length - W[a].length)[0]; return { h, r, f, e, ad, u, w, x, la, lo, say: say.slice(0, 5), town: z && p.n != p.p ? [W[z], z] : null }; };
// A country's page: the sights its own guide keeps coming back to, from many towns, before the long tail.
const top = (c, kind) => { const o = land(c); if (!o) return []; const n = {}, first = o.t && Object.fromEntries(Object.entries(o.t).map(([t, v]) => [t, (v.star?.[c] || 0) * 2.2 + Math.max(0, ...Object.values(v.star || {})) + Math.min(1.6, (v.told?.[c] || 0) * .16) + Math.log2(1 + (v.w || 0)) * .28]));
  return o.L.filter(p => p.k == kind).map(p => [p.s + (first[p.p] || 0) + (p.star ? 1.5 : 0), p]).sort((a, b) => b[0] - a[0]).map(([v, p]) => [v - 1.7 * (n[p.p] = (n[p.p] || 0) + 1), p]).sort((a, b) => b[0] - a[0]).map(x => x[1].id); };
// Every place of a country, or of one region or town in it.
const within = (c, area) => { const O = land(c); if (!O) return null; if (!area) return O.L; const L = O.L.filter(p => p.p == area || O.t[p.p]?.r?.includes(area)); return L.length > 5 ? L : O.L; };
module.exports = { within, plain: norm, top, make, fill, check, read, merge, useful, tell, heat, detail, shut, sun, MONTHS, lands: () => Object.keys(SLUG) };
