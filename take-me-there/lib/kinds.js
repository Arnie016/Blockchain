// Who is going, when it is not a family: someone alone, friends, a uni group, an expedition, a field team of scientists.
// What each of them needs is different, so the words they use, the places that suit them and the cautions all live here.
const fs = require('fs'), path = require('path');
const NUMS = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty)', PRE = "(?:,? ?\\b(?:for|with|and|we are|we're|i'm|i am|i|as|on|a|an|our|my|the|small|large|big|of|in|some|me))*";
const SCI = "(?:marine |field |research )?(?:scientists?|researchers?|(?:micro)?biologists?|ecologists?|zoologists?|geologists?|botanists?|archa?eologists?|anthropologists?|glaciologists?|ornithologists?|entomologists?|herpetologists?|volcanologists?|astronomers?|climatologists?|ph\\.?d\\.? students?)";
// How many we assume until they say, and what to call them.
const KINDS = { solo: { n: 1 }, friends: { n: 4 }, uni: { n: 12 }, expedition: { n: 6 }, science: { n: 5 } };
const LONG = { twenty: 20, thirty: 30, forty: 40 };

// Takes the kind of group out of a sentence. "cut" removes what matched, "num" reads a number word, "total" is told how many there are.
function hear(cut, w, num, total) {
  const N = s => LONG[String(s || '').toLowerCase()] || num(s), is = (k, n) => { if (!w.kind || (w.kind == 'expedition' && k == 'science')) w.kind = k; if (N(n)) total(N(n)); };
  cut(`${PRE} (?:uni(?:versity)?|college|student|class|undergrad(?:uate)?) field ?(?:trips?|courses?|work)\\b(?: of ${NUMS})?`, (x, a) => { is('uni', a); });
  cut(`${PRE} (?:(?:group|party|class) of )?${NUMS} ((?!uni\\b|college|exchange|phd|ph\\.d)[a-z]+) students\\b`, (x, a, b) => { is('uni', a); return b; });
  cut(`${PRE} (?:${NUMS}[- ](?:person|people|strong|member) )?(?:scientific|research|field|fieldwork|geological|botanical|marine|archa?eological|conservation)[- ]?(?:research )?(?:expeditions?|teams?|trips?|groups?|seasons?|crews?|campaigns?|work|courses?|surveys?|stays?)\\b(?: (?:team|trip|group|season))?(?: of ${NUMS})?(?: ${SCI})?`, (x, a, b) => { is(/\bfield (?:trip|course)/i.test(x) && w.kind == 'uni' ? 'uni' : 'science', a || b); });
  cut(`${PRE} (?:(?:team|group|party) of )?(?:${NUMS} )?${SCI}\\b`, (x, a) => { is('science', a); });
  if (w.kind == 'science') cut("(?:,? ?\\b(?:to|we|will|who|that|are|is))* (?:study(?:ing)?|research(?:ing)?|sampl(?:e|ing)|survey(?:ing)?|collect(?:ing)?|monitor(?:ing)?|count(?:ing)?|looking for|working on)\\b(?: (?:samples? of|data on|wild|the))?", () => { });
  cut(`${PRE} (?:${NUMS}[- ](?:person|people|strong|member) )?(?:(?:mountain|polar|jungle|desert|climbing|caving|diving) )?(?:expeditions?|summit (?:attempt|push|bid|trip)|mountaineering(?: (?:trip|team|group))?|climbing (?:team|group))\\b(?: (?:team|group|trip|party))?(?: (?:of|with) ${NUMS})?(?: (?:climbers|people|members|friends|of us))?`, (x, a, b) => { is('expedition', a || b); });
  cut(`${PRE} (?:(?:team|group|party) of )?${NUMS} (?:climbers|mountaineers|alpinists|explorers)\\b`, (x, a) => { is('expedition', a); });
  cut(`${PRE} (?:(?:group|party) of )?(?:${NUMS} )?(?:uni(?:versity)?|college|campus|student|exchange|faculty|dorm)(?:'s)?(?: (?:society|club|class))? (?:friends|students|mates|trip|group|society|club|people|classmates|team|tour|getaway|break|weekend)\\b(?: of ${NUMS})?(?: (?:people|students|friends))?`, (x, a, b) => { is('uni', a || b); });
  cut(`${PRE} (?:(?:group|party|class) of )?${NUMS} (?:students|classmates|coursemates|undergrad(?:uate)?s)\\b`, (x, a) => { is('uni', a); });
  cut(`${PRE} (?:class|society|club|hall|dorm) (?:trip|weekend|of ${NUMS}(?: students)?)\\b`, (x, a) => { is('uni', a); });
  cut(`${PRE} (?:group|party) of ${NUMS} (?:friends|mates|buddies|pals)\\b`, (x, a) => { is('friends', a); });
  cut(`${PRE} (?:girls'?|boys'?|lads'?|guys'?|hen|stag|bachelor(?:ette)?) (?:trip|weekend|holiday|do|party|getaway)\\b`, () => { is('friends'); });
  cut(`(?:,? ?\\b(?:for|we are|we're|my|the|our|good|some|with|and|plus|me))* ${NUMS} (?:good |old |close )?(?:friends|mates|buddies|pals)\\b`, (x, a) => { is('friends', N(a) + (/\b(?:with|and|plus|my)\b/i.test(x) ? 1 : 0)); });
  cut("(?:,? ?\\b(?:and|with|me and))* (?:a|my|one|my best) (?:friend|mate|buddy)\\b", () => { w.a = Math.max(w.a, 2); });
  cut("(?:,? ?\\b(?:with|and|me|for|my|some|a few|a group of|a bunch of|group of|good|old))* (?:friends|mates|buddies|pals)\\b(?: (?:trip|weekend|holiday|getaway))?", () => { is('friends'); });
  cut("(?:,? ?\\b(?:i'm|i am|as|a|an|the|for|my first|first|first time))* (?:solo (?:female|woman|girl)|(?:female|woman|girl|lady)(?:,? (?:travell?ing|going|who travels))?,? (?:solo|alone|on my own|by myself))\\b(?: (?:travell?ers?|trip|backpackers?|travel))?", () => { w.a = 1; w.kind = 'solo'; w.her = 1; });
  cut("(?:,? ?\\b(?:i'm|i am|as|a|an|the|for|someone|travell?ing|going|my first|first time|first))* (?:solo|alone|by myself|on my own|just me|only me)\\b(?: (?:travell?ers?|trip|backpackers?|backpacking|travel|holiday|adventure))?", () => { w.a = 1; w.kind = 'solo'; });
}
const settle = w => { if (!w.kind || w.a) return; w.a = KINDS[w.kind].n; w.about = 1; }; // a number we assumed, not one they gave
const said = w => { const n = w.about ? 0 : w.a; return { solo: w.her ? 'a woman travelling alone' : 'someone travelling alone', friends: n ? `a group of ${n} friends` : 'a group of friends', uni: n ? `a uni group of ${n}` : 'a uni group', expedition: n ? `an expedition of ${n}` : 'an expedition', science: n ? `a field team of ${n}` : 'a field team' }[w.kind]; };

/* ---------- what suits them ---------- */
const MEET = /\b(?:walking tours?|free tours?|cooking (?:class(?:es)?|courses?|school)|workshops?|classes|lessons|language exchange|group tours?|day tours?|small groups?|food tours?|bike tours?|surf (?:school|camp)|volunteer\w*|pub crawls?|open mic|jam sessions?)\b/;
const YES = {
  solo: /\b(?:walking tours?|free tours?|cooking (?:class|course|school)\w*|workshops?|markets?|hawker\w*|street food|food (?:courts?|halls?|stalls?|cent(?:re|er)s?)|caf(?:e|es)|coffee|galler(?:y|ies)|museums?|gardens?|view ?points?|promenade|old town|bookshops?|boat (?:trips?|tours?)|day tours?|hot springs?|onsen|live music|ferry|tram|temples?)\b/,
  friends: /\b(?:beach(?:es)?|night markets?|live music|brewer(?:y|ies)|barbecue|bbq|karaoke|raft\w*|kayak\w*|surf\w*|zip ?-?lin\w+|hik\w+|cycling|bikes?|theme park|water ?park|rooftop|hot springs?|boat (?:trips?|tours?)|snorkel\w*|go-?karts?|festival|street food|view ?points?|waterfalls?|caves?)\b/,
  uni: /\b(?:free|museums?|campus|night markets?|street food|hawker\w*|food (?:courts?|halls?|stalls?)|view ?points?|hik\w+|markets?|beach(?:es)?|live music|street art|murals?|graffiti|parks?|waterfalls?|temples?|old town|cheap|inexpensive|budget|student\w*)\b/,
  expedition: /\b(?:summit|trek\w*|glaciers?|ice ?caps?|volcano(?:es)?|caves?|canyons?|gorges?|national parks?|wilderness|deserts?|dunes?|climb\w*|base camp|ridges?|craters?|raft\w*|kayak\w*|mountain\w*|rainforest|jungle|fjords?|passes|backcountry|expeditions?|mountaineer\w*|exploration)\b/,
  science: /\b(?:national parks?|(?:nature|forest|biosphere|marine|wildlife|game) (?:reserves?|parks?|sanctuar(?:y|ies))|research (?:stations?|cent(?:re|er)s?|institutes?)|field station|observator(?:y|ies)|natural history|botanic\w*|herbarium|wetlands?|mangroves?|rainforest|cloud forest|reefs?|corals?|endemic|endangered|species|fossils?|geolog\w*|volcano(?:es)?|craters?|glaciers?|caves?|karst|archa?eolog\w*|excavat\w*|conservation|turtles?|bird ?(?:watching|life)|lemurs?|orang-?utans?|geysers?|meteorite)\b/
};
const NO = { solo: /\b(?:romantic|couples|honeymoon\w*|fine dining|very expensive|strip club|casinos?|for two)\b/, friends: /\b(?:romantic|honeymoon\w*|silen(?:t|ce))\b/, uni: /\b(?:very expensive|expensive|fine dining|upscale|high-end|luxur\w+|michelin|splurge|romantic|casinos?)\b/, expedition: /\b(?:shopping (?:mall|cent(?:re|er))|wax museum|casinos?|theme park|amusement)\b/, science: /\b(?:shopping (?:mall|cent(?:re|er))|wax museum|casinos?|theme park|amusement|nightclubs?|circus)\b/ };
const ALONE = /\b(?:counter|hawker\w*|food (?:courts?|halls?|cent(?:re|er)s?|stalls?)|street food|caf(?:e|es)|noodles?|stalls?|canteen|cafeteria|bakery|ramen|sushi bar|tapas|communal table)\b/;
function score(p, w, T) { // how much better or worse a place is for them
  if (!w.kind) return 0; let s = 0; const k = w.kind, about = T.slice(0, 260);
  if (p.k == 'e') { if (k == 'solo') s += ALONE.test(T) ? 2.4 : 0; if (k == 'uni' && /\b(?:cheap|inexpensive|budget|hawker\w*|food (?:courts?|halls?|stalls?)|street food|student\w*|canteen)\b/.test(T)) s += 2.6; if (NO[k].test(T)) s -= 4; return s; }
  if (YES[k].test(about)) s += k == 'science' || k == 'expedition' ? 3.4 : 2.2; if (k == 'solo' && MEET.test(T)) s += 1.6; if (NO[k].test(T)) s -= k == 'science' || k == 'expedition' ? 6 : 3; return s;
}
// An expedition or a field team goes where the ground is, not where the museums are.
const wild = w => w?.kind == 'expedition' || w?.kind == 'science';
const PARK = /\b(?:national park|nature reserve|reserve|sanctuary|base camp|glacier|island|lake|mountain|valley|crater)\b/i;
const ground = (w, t, near) => { if (!near.length) return 0; const n = near.filter(T => YES[w.kind].test(T.slice(0, 260)) && !NO[w.kind].test(T)).length; return (.06 + Math.min(1.7, n / 3)) * (.06 + (n / near.length) ** 1.5) * (t.w >= 20 || t.kinds.includes('city') ? .4 : 1) * (PARK.test(t.n) ? 2.2 : t.kinds.some(k => k == 'wild' || k == 'hill') ? 1.5 : 1); };
// Moving a dozen people, or crates of equipment, costs a day each time. So they sleep in fewer places.
const most = (w, days) => !w?.kind || w.kind == 'solo' ? 9 : w.kind == 'science' ? (days > 14 ? 3 : 2) : w.kind == 'expedition' ? (days > 12 ? 4 : 3) : w.a >= 8 ? (days > 10 ? 4 : days > 4 ? 2 : 1) : 9;

/* ---------- what to raise with them ---------- */
let DATA; const data = () => DATA ||= (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '../data/kinds.json'), 'utf8')); } catch { return {}; } })();
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }, here = (L, land) => (L || []).filter(x => x.land == land), REMOTE = /\b(?:remote|secluded|deserted|isolated|unmarked|no (?:phone|mobile|cell) (?:signal|coverage|reception)|wilderness|backcountry)\b/;
// c: the trip as the family notes see it. say(id, rank, title, why, fixes, source) puts one note down.
function notice(c) {
  const { O, r, w, B, D, stops, near, put, say, word, bare, hard } = c, k = w.kind, land = r.ask.land, n = w.a, cite = x => ({ src: host(x.url), u: x.url }), G = id => (data().general || []).find(x => x.id == id && (x.for == 'both' || x.for == k)), group = !k || k == 'friends' || k == 'uni';
  const low = t => t[0].toLowerCase() + t.slice(1), first = B[0], sun = first.sun;
  if (k == 'solo') {
    const j = B.findIndex(b => b.n > 1), b = B[Math.max(0, j)], m = near(b, p => p.k != 'e' && MEET.test(word(p)) && !/\bbar\b|pub crawl/.test(word(p)), 12)[0], on = stops.filter(x => MEET.test(word(x.p)));
    if (m && !on.length) say('meet', 10, `Want company? ${m.n}, in ${bare(b.t)}`, `${String(m.d).match(/^[\s\S]{20,170}?[.!?](?=\s|$)/)?.[0] || String(m.d).slice(0, 150)} An easy way to meet people in your first days, and just as easy to skip.`, [{ l: 'Add it', do: { t: 'add', id: put(m), d: Math.min(D.length - 1, Math.max(0, D.findIndex(d => d.b == Math.max(0, j)) + 1)) } }], 'From the place description');
    say('dark', 9, `Try to reach ${bare(first.t)} before dark`, `${sun ? `There are about ${sun} hours of daylight${r.ask.month ? ' that month' : ''}. ` : ''}Choose a first bed you can get to without changing trains or haggling for a taxi, and move on from there the next morning.`);
    const x = stops.find(x => x.p.k != 'e' && (hard.test(word(x.p)) || REMOTE.test(word(x.p)))); if (x) say('tell', 9, `Tell someone before ${x.p.n}`, `Its description mentions “${(word(x.p).match(hard) || word(x.p).match(REMOTE))[0]}”. Send one person your plan and the time you will be back, or go with others that day.`, [{ l: 'Send my plan', do: { t: 'share' } }], 'From the place description');
    const h = here(data().help, land)[0]; if (h) say('help', 7, 'A number worth saving', h.what, [], host(h.url), h.url);
  }
  if (group && n >= 6) {
    const eats = stops.filter(x => x.p.k == 'e'), g = here(data().group, land).filter(x => !x.min || n >= x.min).slice(0, 2);
    g.forEach((x, i) => say('grp' + i, 10 - i, `With ${n} of you, this rule applies`, x.what, [], host(x.url), x.url));
    if (eats.length) say('table', 8, `A table for ${n} needs a message first`, `There are ${eats.length} meals on this plan. Ask a day ahead, or split into tables of four and meet afterwards.`, [{ l: 'Show the meals', do: { t: 'show', ids: eats.map(x => x.p.id) } }]);
    if (B.length > 1) say('van', 6, `Price a minibus for the ${B.length - 1 == 1 ? 'move' : 'moves'} between towns`, `Seats for ${n} on one bus or train sell out early. One vehicle with a driver can cost less for each person than ${n} tickets, so ask for both prices.`);
    if (k == 'uni') say('split', 6, 'Agree on the money before anyone books', 'Set one budget for each person that everyone can afford, name who pays what first, and decide what happens when someone drops out.');
  }
  if (k == 'expedition' || k == 'science') {
    const P1 = k == 'science' ? here(data().research, land) : here(data().climb, land);
    if (k == 'science') { if (P1[0]) { const x = P1[0]; say('permit', 14, `Research here needs permission first`, `${x.need}${x.who && !x.need.includes(x.who) ? ` It comes from ${x.who}.` : ''}${x.lead ? ` ${x.lead}` : ''}`, [], host(x.url), x.url); if (x.samples) say('samples', 13, 'Taking samples home', x.samples, [], host(x.url), x.url); } else say('permit', 13, 'Ask about a research permit before you book', `Many countries ask foreign researchers for a permit, and often for a local partner. I have no checked source for ${land} yet, so ask its research council or environment ministry.`); }
    else P1.slice(0, 3).forEach((x, i) => say('climb' + i, 13 - i, x.place ? `Rules for ${x.place}` : 'A permit comes first', x.need, [], host(x.url), x.url));
    const high = B.find(b => (b.al || 0) >= 2400), alt = G('altitude'); if (high) say('high', 12, `${bare(high.t)} is at ${Math.round(high.al)} metres`, alt ? alt.say : 'Sleep there before you go higher, and turn back if someone feels ill.', [], alt ? host(alt.url) : '', alt?.url);
    const free = D.map((d, i) => d.open ? i + 1 : 0).filter(Boolean); if (free.length) say('open', 10, free.length == 1 ? `Day ${free[0]} is open` : `${free.length} days are open`, `The guides list nothing more within reach on ${free.length == 1 ? 'that day' : 'those days'}, so ${free.length == 1 ? 'it is' : 'they are'} yours for ${k == 'science' ? 'the fieldwork itself, and for bad weather' : 'the route itself, rest and bad weather'}.`);
    else if (D.length >= 5) say('spare', 10, 'Keep one day for bad weather', `Every day of this plan is spoken for. ${k == 'science' ? 'Rain, a broken instrument or a late crate' : 'A storm, a closed road or a tired team'} should cost you a rest day, not the ${k == 'science' ? 'season' : 'summit'}.`, D.length < 21 ? [{ l: 'Add a day', do: { t: 'ask', o: { days: D.length + 1 } } }] : []);
    for (const id of k == 'science' ? ['nagoya', 'cites', 'carnet', 'ethics', 'drone', 'biosecurity', 'risk'] : ['evac', 'satphone', 'drone', 'risk']) { const x = G(id); if (x) say('g-' + id, id == 'risk' ? 5 : 7, TITLE[id], x.say, [], host(x.url), x.url); }
  }
}
const TITLE = { nagoya: 'Samples can carry legal duties', cites: 'Listed species need papers', carnet: 'Getting your equipment through customs', ethics: 'Ethics approval', drone: 'Flying a drone', biosecurity: 'Clean your boots and gear', risk: 'Write the risk assessment now', evac: 'Who comes to get you', satphone: 'Satellite phones' };
// The one question worth asking each of them, instead of the usual one about taste.
const ASK = {
  solo: { id: 'mood', q: 'Do you want company on this trip, or quiet?', why: 'Both are good reasons to go alone. It changes what I put in the evenings.', opts: [{ l: 'Meet people', v: 'walking tours, cooking classes' }, { l: 'Peace and quiet', ask: { quiet: 1, pace: 1 } }, { l: 'Some of each', none: 1 }] },
  expedition: { id: 'taste', q: 'What sort of ground is it?', why: 'It decides where you base yourselves.', many: true, opts: [['High mountains', 'mountains'], ['Ice and snow', 'glacier'], ['Jungle and rivers', 'jungle'], ['Desert', 'desert'], ['Caves', 'caves'], ['Volcanoes', 'volcano']].map(([l, v]) => ({ l, v })) },
  science: { id: 'taste', q: 'What will you be studying?', why: 'I look for reserves, stations and museums that match.', many: true, opts: [['Forests and wildlife', 'rainforest'], ['Reefs and the sea', 'marine'], ['Birds', 'birds'], ['Rocks and volcanoes', 'volcano'], ['Ice', 'glacier'], ['People and the past', 'archaeology'], ['The night sky', 'observatory']].map(([l, v]) => ({ l, v })) }
};
const size = w => w.about && w.kind != 'solo' ? { id: 'size', q: 'How many of you are there?', why: `I assumed ${w.a}. More than eight changes the tables, the beds and the tickets.`, opts: [4, 8, 12, 20, 40].map(a => ({ l: a == 40 ? 'About 40' : `${a}`, w: { a, about: 0 } })) } : null;
module.exports = { wild, ground, KINDS, hear, settle, said, score, most, notice, ASK, size, data, MEET };
