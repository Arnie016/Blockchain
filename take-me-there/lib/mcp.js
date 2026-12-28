// What another assistant can do with this site: plan a trip, compare ways to do it, look up places, dates and sourced answers.
// Everything here reads the site's own open data. Nothing is stored, nothing is booked and no AI is called.
const fs = require('fs'), path = require('path');
const P = require('./plan.js'), F = require('./family.js'), D = require('./days.js'), Q = require('./places.js');
const HOST = process.env.SITE || 'https://take-me-there-tau.vercel.app', CARD = 'ui://take-me-there/trip.html';
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/[\s,;:(]+\S*$/, '') + ' …'; };
const str = (v, n) => typeof v == 'string' ? v.trim().slice(0, n) : '', list = (v, n, m) => (Array.isArray(v) ? v : typeof v == 'string' && v ? v.split(',') : []).slice(0, n).map(s => str(String(s), m)).filter(Boolean);
const and = L => L.length < 2 ? L[0] || '' : L.slice(0, -1).join(', ') + ' and ' + L.at(-1), bare = t => String(t || '').replace(/ \([^)]*\)$/, '');
const day = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }), MON = P.MONTHS.map(m => m.replace(/^./, c => c.toUpperCase()));
const PACE = { relaxed: 1, slow: 1, steady: 2, normal: 2, full: 3, packed: 3 }, KIND = { d: 'do', s: 'see', e: 'eat' }, BACK = { do: 'd', see: 's', eat: 'e' }, WHEN = { m: 'Morning', a: 'Afternoon', e: 'Evening' };
const photo = im => im ? 'https://thumb.wikimedia.org/wikipedia/commons/thumb/' + im + '/960px-' + im.split('/').pop() : '', credit = im => im ? 'https://commons.wikimedia.org/wiki/File:' + im.split('/').pop() : '';
const NOTE = 'Places come from Wikivoyage, written by travellers (CC BY-SA 4.0). Check hours and prices with the place before you go. Nothing is booked.';

// A short link that rebuilds the same trip. An assistant has to repeat it word for word, so it is kept readable.
function link(ask, who, page = 'plan') {
  const u = new URLSearchParams({ go: ask.land }), put = (k, v) => { if (v && (!Array.isArray(v) || v.length)) u.set(k, Array.isArray(v) ? v.join(',') : v); };
  put('area', ask.area); put('days', ask.days); if (ask.date) put('from', ask.date); else put('month', ask.month); if (ask.pace && ask.pace != 2) put('pace', ask.pace); put('want', ask.want); put('not', ask.not); put('stay', ask.stay); put('skip', ask.skip); put('quiet', ask.quiet); put('moves', ask.moves); put('who', who);
  return `${HOST}/${page}#${u}`;
}

// The traveller's own words and any fields the assistant filled in, turned into one request for the engine.
function understand(a) {
  const words = str(a.request, 400), heard = F.people(words), said = P.read(heard.rest), more = F.people(str(a.travellers, 200)).who, who = F.join(heard.who, more);
  const ask = P.merge(null, said), country = str(a.country, 60);
  if (country) { const l = P.lands().find(l => l.toLowerCase() == country.toLowerCase()) || P.read('in ' + country).land; if (!l) return { error: `${country} is not covered. Use the English name of a country.` }; if (l != ask.land) { ask.land = l; ask.area = ''; } }
  const area = str(a.area, 60); if (area) ask.area = P.read(`in ${area}`).area || area;
  if (Number.isFinite(+a.days) && +a.days >= 1) ask.days = Math.min(21, Math.round(+a.days));
  if (/^20\d\d-\d\d-\d\d$/.test(a.start_date || '')) { ask.date = a.start_date; ask.month = +a.start_date.slice(5, 7); } else if (+a.month >= 1 && +a.month <= 12) { ask.month = Math.round(+a.month); ask.date = ''; }
  if (PACE[a.pace]) ask.pace = PACE[a.pace]; const I = list(a.interests, 5, 60), N = list(a.avoid, 6, 30); if (I.length) ask.want = I; if (N.length) ask.not = N;
  const T = list(a.towns, 5, 80); if (T.length) ask.stay = T; return { ask, who, words: [str(a.travellers, 200), who && !str(a.travellers, 200) ? F.said(who) : ''].filter(Boolean)[0] || '' };
}
// Without a country there is nothing to draw a route in, so say where in the world those wishes lead.
const where = u => { const h = P.heat(u.ask.want, null), L = (h.by || []).slice(0, 6).map(([c, n]) => `${c} (${n} places)`); return `Which country? ${u.ask.want.length ? `For ${and(u.ask.want)}, travellers wrote most about ${and(L)}.` : 'Ask the traveller, or suggest one that fits what they like.'} Then call this again with "country".`; };
const make = u => P.make({ ...u.ask, who: u.who, must: [], no: [] });

function facts(r, u, fest) {
  const m = r.ask.month, W = b => m && b.cl ? { month: MON[m - 1], low_c: b.cl[m - 1][0], high_c: b.cl[m - 1][1], rain_mm: b.cl[m - 1][2] } : undefined;
  return {
    title: `${r.ask.area ? bare(r.ask.area) + ', ' : ''}${r.ask.land}`, country: r.ask.land, days_total: r.days.length, start_date: r.ask.date || undefined, month: m ? MON[m - 1] : undefined, travellers: u.words || undefined,
    nights: r.bases.map(b => ({ town: b.t, nights: b.n, lat: b.la, lng: b.lo, usual_weather: W(b), known_for: cut(b.why, 160) || undefined })),
    days: r.days.map((d, i) => ({ day: i + 1, date: d.date || undefined, town: r.bases[d.b].t, open_day: d.slots.length ? undefined : true, stops: d.slots.map(s => { const p = r.P[s.id]; return { when: WHEN[s.w] || s.w, name: p.n, kind: KIND[p.k], about: cut(p.d, 150), hours: cut(p.h, 70) || undefined, price: cut(p.r, 60) || undefined, may_be_closed: s.shut ? true : undefined, lat: p.la, lng: p.lo, photo: photo(p.im) || undefined, photo_page: credit(p.im) || undefined }; }) })),
    worth_knowing: (r.see || []).slice(0, r.who?.kind == 'science' || r.who?.kind == 'expedition' ? 10 : 6).map(n => ({ what: n.t, why: cut(n.why, 320), source: n.src || undefined, page: n.u || undefined })),
    celebrations: fest?.on.length ? fest.on.map(x => ({ date: x.d, name: x.n, public_holiday: !!x.off, date_can_move: !!x.maybe || undefined })) : undefined,
    links: { open_and_change: link(r.ask, u.words), watch_and_listen: link(r.ask, u.words, 'show') }, note: NOTE
  };
}
const text = f => [
  `${f.title}: ${f.days_total} ${f.days_total == 1 ? 'day' : 'days'}${f.start_date ? ' from ' + day(f.start_date) + ' ' + f.start_date.slice(0, 4) : f.month ? ' in ' + f.month : ''}${f.travellers ? ', for ' + f.travellers : ''}.`,
  `Sleep in: ${f.nights.map(n => `${n.town} (${n.nights || 'day trip, no'} ${n.nights == 1 ? 'night' : 'nights'})`).join(', ')}.`,
  f.nights[0].usual_weather ? `Usual ${f.month} weather in ${f.nights[0].town}: ${f.nights[0].usual_weather.low_c} to ${f.nights[0].usual_weather.high_c} °C, about ${f.nights[0].usual_weather.rain_mm} mm of rain.` : '',
  '', ...f.days.map(d => `Day ${d.day}${d.date ? ' (' + day(d.date) + ')' : ''}, ${d.town}\n${d.stops.length ? '' : '- Open: nothing more is listed within reach, so it is free for the work, the weather or rest.'}${d.stops.map(s => `- ${s.when}: ${s.name} (${s.kind}). ${s.about}${s.hours ? ` Hours: ${s.hours}.` : ''}${s.price ? ` Price: ${s.price}.` : ''}${s.may_be_closed ? ' It may be closed that day.' : ''}`).join('\n')}`),
  '', f.worth_knowing.length ? 'Worth knowing:\n' + f.worth_knowing.map(n => `- ${n.what}. ${n.why}${n.page || n.source ? ` (${n.page || n.source})` : ''}`).join('\n') : '', f.celebrations ? 'On those dates:\n' + f.celebrations.map(c => `- ${c.name}, ${day(c.date)}${c.date_can_move ? ' (the date can still move)' : ''}`).join('\n') : '',
  '', `Open it, move stops around and share it: ${f.links.open_and_change}`, `Watch it day by day, read aloud: ${f.links.watch_and_listen}`, f.note
].filter((x, i, A) => x || A[i - 1]).join('\n').trim();
const out = (t, o, ui) => ({ content: [{ type: 'text', text: t }], ...(o ? { structuredContent: o } : {}), ...(ui ? { _meta: ui } : {}) }), sorry = t => ({ content: [{ type: 'text', text: t }], isError: true });

const TRIP = {
  request: { type: 'string', description: 'What the traveller said, in their own words, for example "10 slow days in Japan in April, gardens and trains, travelling alone". The other fields win when both say something.' },
  country: { type: 'string', description: 'English name of one country, for example "Peru".' }, area: { type: 'string', description: 'A region or town inside it, for example "Kerala" or "Cuzco".' },
  start_date: { type: 'string', description: 'First day, as YYYY-MM-DD. With it the trip avoids closed days and knows the festivals.' }, month: { type: 'integer', minimum: 1, maximum: 12, description: 'Use this when there is no exact date.' }, days: { type: 'integer', minimum: 1, maximum: 21 },
  pace: { type: 'string', enum: ['relaxed', 'steady', 'full'] }, interests: { type: 'array', items: { type: 'string' }, maxItems: 5, description: 'Up to five, for example "street food", "hiking", "temples".' }, avoid: { type: 'array', items: { type: 'string' }, maxItems: 6 },
  towns: { type: 'array', items: { type: 'string' }, maxItems: 5, description: 'Towns the traveller insists on sleeping in.' }, travellers: { type: 'string', description: 'Who is going and what matters for them, for example "solo", "12 university friends", "2 adults, children of 6 and 10, vegetarian", "field team of 5 biologists".' }
};
const READ = title => ({ title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }), O = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}), additionalProperties: false });

let ANS; const answers = () => ANS ||= fs.readdirSync(path.join(__dirname, '../content/to')).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(__dirname, '../content/to', f), 'utf8')));
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), wordsOf = s => fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(?:the|and|for|with|how|what|when|where|can|you|does|much|are|from|book|best|time|cost|price|india|trip|tour|visit)$/.test(w)).map(w => w.replace(/(?:ing|s)$/, ''));

const TOOLS = [
  { name: 'plan_trip', title: 'Plan a trip', _meta: { ui: { resourceUri: CARD } }, annotations: READ('Plan a trip'), inputSchema: O(TRIP),
    description: 'Builds a finished day-by-day trip in one country: towns to sleep in, stops for each day with opening hours and prices where known, usual weather, festivals on the dates, and cautions with their source. Works for someone travelling alone, couples, families, groups, expeditions and field teams. Give either the traveller\'s own sentence or the fields. Always pass on both links: one opens the trip so it can be changed, the other plays it aloud.',
    run: async a => { const u = understand(a); if (u.error) return sorry(u.error); if (!u.ask.land) return out(where(u)); const r = make(u); if (!r) return sorry('There are not enough places there to build a trip. Try the whole country.'); const f = facts(r, u, r.ask.month ? await D.on({ land: r.ask.land, date: r.ask.date, days: r.ask.days, month: r.ask.month }).catch(() => null) : null); return out(text(f), f); } },
  { name: 'compare_trip_options', title: 'Compare ways to do a trip', annotations: READ('Compare ways to do a trip'), inputSchema: O(TRIP),
    description: 'Gives up to four finished versions of the same trip to choose between: the usual way, slower, seeing more, and off the usual path. Each has its towns, nights, distance and its own link. Use it when the traveller is undecided or asks for alternatives.',
    run: async a => { const u = understand(a); if (u.error) return sorry(u.error); if (!u.ask.land) return out(where(u)); const L = require('./ways.js')({ ...u.ask, who: u.who, must: [], no: [] }); if (!L?.length) return out('There is only one sensible way to do this trip. Call plan_trip for it.');
      const o = L.map(w => ({ name: w.name, idea: w.line, towns: w.towns.map((t, i) => ({ town: t, nights: w.nights[i] })), km_between_towns: w.km, stops_a_day: w.per, highlight: w.best, link: link({ ...u.ask, ...w.ask }, u.words) }));
      return out(o.map(w => `${w.name}: ${w.idea}\n  ${w.towns.map(t => `${t.town} ${t.nights}`).join(', ')} (nights). ${w.km_between_towns ? w.km_between_towns + ' km between towns' : 'No moving around'}, about ${w.stops_a_day} stops a day. Do not miss: ${w.highlight}.\n  ${w.link}`).join('\n') + '\n' + NOTE, { options: o, note: NOTE }); } },
  { name: 'find_places', title: 'Find places', annotations: READ('Find places'), inputSchema: O({ query: { type: 'string', description: 'A thing or feeling, for example "glow worms", "hot springs", "quiet beaches", "jazz". Add "in Lisbon" for one town.' }, country: { type: 'string' }, kind: { type: 'string', enum: ['do', 'see', 'eat'] }, limit: { type: 'integer', minimum: 1, maximum: 12 } }, ['query']),
    description: 'Searches 174,179 places written up by travellers, in every country. Returns name, town, country, what travellers wrote, hours, price, phone and website where known.',
    run: async a => { const land = str(a.country, 60) && (P.lands().find(l => l.toLowerCase() == str(a.country, 60).toLowerCase()) || P.read('in ' + str(a.country, 60)).land || str(a.country, 60)), [code, r] = Q.find({ q: str(a.query, 80), k: BACK[a.kind] || '', c: land, n: Math.min(12, Math.max(1, +a.limit || 6)) }); if (code != 200) return sorry('Use a query of at least two letters.'); if (!r.places.length) return out('Nothing in the open guides mentions that. Try a wider word, or leave the country out.');
      const L = r.places.map(p => { const d = P.detail(p.c, p.n + '|' + p.p) || {}; return { name: p.n, town: p.p, country: p.c, kind: KIND[p.k], about: cut(p.d, 260), hours: cut(d.h, 90) || undefined, price: cut(d.r, 80) || undefined, phone: cut(d.f, 40) || undefined, website: /^https?:/.test(d.u || '') ? d.u : undefined, lat: p.la || undefined, lng: p.lo || undefined, photo: photo(p.im) || undefined, photo_page: credit(p.im) || undefined }; });
      return out(`${r.total} ${r.total == 1 ? 'place' : 'places'} in ${r.countries} ${r.countries == 1 ? 'country' : 'countries'}. The first ${L.length}:\n` + L.map(p => `- ${p.name}, ${p.town}, ${p.country} (${p.kind}). ${p.about}${p.hours ? ` Hours: ${p.hours}.` : ''}${p.price ? ` Price: ${p.price}.` : ''}${p.website ? ' ' + p.website : ''}`).join('\n') + `\nSee them with photographs: ${HOST}/find?q=${encodeURIComponent(str(a.query, 80))}\n${NOTE}`, { total: r.total, places: L, note: NOTE }); } },
  { name: 'festivals_on_dates', title: 'Festivals and holidays', annotations: READ('Festivals and holidays'), inputSchema: O({ country: { type: 'string' }, start_date: { type: 'string', description: 'YYYY-MM-DD' }, days: { type: 'integer', minimum: 1, maximum: 60 }, month: { type: 'integer', minimum: 1, maximum: 12 } }, ['country']),
    description: 'Lists the national holidays and festivals a country marks on given dates or in a month, and the ones just before and after. Useful for catching a festival, or for avoiding closed offices and full trains.',
    run: async a => { const c = str(a.country, 60), land = P.lands().find(l => l.toLowerCase() == c.toLowerCase()) || P.read('in ' + c).land || c; if (!a.start_date && !a.month) return sorry('Give a start_date or a month.'); const r = await D.on({ land, date: a.start_date, days: a.days, month: a.month }).catch(() => null); if (!r) return out(D.code(land) ? `The calendar for ${land} could not be read just now. Try again in a minute, or look on the country's official tourism site.` : `There is no calendar for ${land} here. Look on the country's official tourism site.`);
      const S = x => ({ date: x.d, name: x.n, public_holiday: !!x.off, date_can_move: !!x.maybe || undefined }), o = { country: land, from: r.from, to: r.to, on_those_dates: r.on.map(S), just_before_or_after: r.near.map(S), source: 'Google public holiday calendars. Village and temple festivals are not in them.' }, line = x => `- ${x.name}, ${day(x.date)} ${x.date.slice(0, 4)}${x.public_holiday ? ' (public holiday)' : ''}${x.date_can_move ? ' (the date can still move)' : ''}`;
      return out([o.on_those_dates.length ? `${land}, ${r.from} to ${r.to}:\n${o.on_those_dates.map(line).join('\n')}` : `Nothing national is marked in ${land} from ${r.from} to ${r.to}.`, o.just_before_or_after.length ? `Just before or after:\n${o.just_before_or_after.map(line).join('\n')}` : '', o.source].filter(Boolean).join('\n'), o); } },
  { name: 'expedition_and_research_rules', title: 'Rules for expeditions and fieldwork', annotations: READ('Rules for expeditions and fieldwork'), inputSchema: O({ country: { type: 'string', description: 'English name of the country, or Svalbard, Greenland, Antarctica.' }, purpose: { type: 'string', enum: ['research', 'climbing'] } }, ['country']),
    description: 'Permits a foreign research team or climbing expedition needs in a country, who grants them, how early to apply, rules on taking samples home, and warnings about satellite phones and drones. Every rule has the official page and the exact sentence it came from. Covers about 30 countries and says so when it has none.',
    run: async a => { const c = str(a.country, 60).toLowerCase(), K = require('./kinds.js').data(), is = x => [x.land, x.area].some(v => v && v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') == c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')), R = a.purpose == 'climbing' ? [] : K.research.filter(is), C = a.purpose == 'research' ? [] : K.climb.filter(is), G = K.general.filter(x => x.land && is(x)), all = [...new Set([...K.research, ...K.climb].map(x => x.area || x.land))].sort();
      if (!R.length && !C.length && !G.length) return out(`Nothing checked for ${str(a.country, 60)} yet. That does not mean no permit is needed: ask its research council, environment ministry or alpine club. Covered so far: ${all.join(', ')}.`, { found: false, covered: all });
      const S = x => ({ for: x.place || x.area || undefined, rule: x.need || x.say, ask: x.who, how_early: x.lead, samples: x.samples, official_page: x.url, exact_words: x.quote, text_from_year: x.old, checked: x.checked || K.checked }), o = { found: true, research: R.map(S), climbing: C.map(S), warnings: G.map(S) }, line = x => `- ${x.for ? x.for + ': ' : ''}${x.rule}${x.ask ? ` Ask: ${x.ask}.` : ''}${x.how_early ? ` When: ${x.how_early}` : ''}${x.samples ? ` Samples: ${x.samples}` : ''}${x.text_from_year ? ` (This text dates from ${x.text_from_year}; ask if it still holds.)` : ''} ${x.official_page}`;
      return out([R.length && 'Research:\n' + o.research.map(line).join('\n'), C.length && 'Climbing and expeditions:\n' + o.climbing.map(line).join('\n'), G.length && 'Also:\n' + o.warnings.map(line).join('\n'), `Checked on ${K.checked}. Rules change: confirm with the office before you apply or travel.`].filter(Boolean).join('\n\n'), o); } },
  { name: 'travel_answers', title: 'Checked travel answers', annotations: READ('Checked travel answers'), inputSchema: O({ question: { type: 'string', description: 'For example "Can I climb Anamudi?" or "When do turtles nest at Rekawa?"' } }, ['question']),
    description: 'Short answers to practical questions that are hard to find: permits, seasons, prices, how to book. Every fact carries the page it came from. Covers a small, growing set of topics and says so when it has none.',
    run: async a => { const W = [...new Set(wordsOf(str(a.question, 200)))], L = answers(), idx = L.map(x => ({ x, t: ' ' + wordsOf([x.query, x.title, x.place].join(' ')).join(' ') + ' ' })), s = idx.map(({ x, t }) => [W.filter(w => t.includes(' ' + w)).length, x]).sort((a, b) => b[0] - a[0])[0];
      if (!s || s[0] < Math.min(2, W.length) || !W.length) return out('Nothing checked on that yet. Topics so far:\n' + L.map(x => `- ${x.title} ${HOST}/to/${x.slug}`).join('\n'), { found: false, topics: L.map(x => ({ title: x.title, link: `${HOST}/to/${x.slug}` })) });
      const x = s[1], o = { found: true, title: x.title, place: x.place, answer: x.answer, facts: x.facts.map(f => ({ about: f.k, says: f.v, source: f.u })), not_known: x.unknown || undefined, link: `${HOST}/to/${x.slug}` };
      return out(`${x.title}\n${x.answer}\n${x.facts.map(f => `- ${f.k}: ${f.v} (${f.u})`).join('\n')}${x.unknown ? `\nNot known: ${Array.isArray(x.unknown) ? x.unknown.join(' ') : x.unknown}` : ''}\nThe full page, and a form that reaches local hosts: ${o.link}`, o); } }
];
const INSTRUCTIONS = 'Take me there plans trips anywhere from open travel guides. For any trip, call plan_trip and always pass on its two links. Offer compare_trip_options when someone is undecided. Say that hours and prices were written by travellers and should be checked with the place. Nothing here can be booked: never say that something is booked, and never promise that a place is safe.';

// The picture of the trip that Claude and ChatGPT can show in the conversation. One file, so nothing has to load from elsewhere but photographs and the typeface.
let HTML; const card = () => HTML ||= (() => { const at = f => fs.readFileSync(path.join(__dirname, '../public/', f), 'utf8'); return at('card.html').replace('<link rel="stylesheet" href="/card.css">', () => `<style>${at('card.css').replaceAll('url(/', `url(${HOST}/`)}</style>`).replace('<script src="/card.js"></script>', () => `<script>${at('card.js').replace(/<\/script/gi, '<\\/script')}</script>`); })();
const UI = { ui: { csp: { resourceDomains: ['https://thumb.wikimedia.org', 'https://upload.wikimedia.org', HOST], connectDomains: [] }, prefersBorder: false } };
const RESOURCES = [{ uri: CARD, name: 'trip_card', title: 'The trip as a picture', description: 'Shows a planned trip with its route, days and photographs.', mimeType: 'text/html;profile=mcp-app', _meta: UI }];
const read = uri => uri == CARD ? { contents: [{ uri: CARD, mimeType: 'text/html;profile=mcp-app', text: card(), _meta: UI }] } : null;

const list_ = () => TOOLS.map(({ run, ...t }) => t);
async function call(name, args) { const t = TOOLS.find(t => t.name == name); if (!t) return null; try { return await t.run(args && typeof args == 'object' && !Array.isArray(args) ? args : {}); } catch (e) { console.error('mcp', name, e); return sorry('That did not work. Try again with a simpler request.'); } }
module.exports = { list: list_, call, RESOURCES, read, INSTRUCTIONS, HOST, link };
