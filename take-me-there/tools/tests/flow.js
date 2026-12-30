// From a wish to a trip: the rules, without a browser, a network or a key.
// Run: node tools/tests/flow.js
const path = require('path'), R = path.join(__dirname, '../../'), fs = require('fs'); let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); };
const P = require(R + 'lib/plan.js'), F = require(R + 'lib/family.js'), HOST = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/mangrove-host.json')));
(async () => {
  const S = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(R + 'public/steps.js', 'utf8')));
  const see = t => { const b = S.budget(t), { who, rest } = F.people(b ? t.replace(b.cut, ' ') : t), said = P.read(rest); return S.review(t, { said, who, ask: P.merge(null, said) }, b); }, plan = q => P.make({ ...S.share(q)[0], who: q.who, must: [], no: [] });
  const T0 = plan => S.todo({ plan }); let q = see('3 days in Langkawi, staying near Pantai Cenang, mangroves, good vegetarian food, relaxed pace, two people.');
  ok('the example is understood whole', q.area == 'Langkawi' && q.land == 'Malaysia' && q.days == 3 && q.pace == 1 && q.near == 'Pantai Cenang' && q.who.a == 2 && q.who.food[0] == 'veg' && q.want.includes('mangroves') && !q.want.some(w => /stay/.test(w)), q);
  ok('only the dates were not said', q.guess.join() == 'when', q.guess);
  const t = plan(q); ok('three days are drawn, with no stop twice', t.days.length == 3 && new Set(t.days.flatMap(d => d.slots.map(s => s.id))).size == t.days.flatMap(d => d.slots).length);
  ok('a stop says which wish it answers', t.days.some(d => d.slots.some(s => s.y?.includes('mangroves'))), t.days);
  q = see('A week in Kerala for two adults and two children, 6 and 10, under INR 80,000 total'); ok('family and budget', q.who.k.join() == '6,10' && q.budget.v == 80000 && q.budget.c == '₹' && q.days == 7 && !q.want.some(w => /inr|80/.test(w)), q);
  ok('a budget is compared only in the same money', /Within/.test(S.against(q.budget, { by: { '₹': [100, 200] } }, 4, 7)) && /Over/.test(S.against(q.budget, { by: { '₹': [100, 30000] } }, 4, 7)) && /not compared/.test(S.against(q.budget, { by: { 'US$': [1, 2] } }, 4, 7)));
  q = see('forts and food'); ok('no country: that is the one thing asked for', S.missing(q) == 'land' && q.guess.includes('days') && q.guess.includes('who'), q);
  q = see('5 days in Granada'); ok('two Granadas are both offered', q.land == 'Spain' && q.same.some(s => s.land == 'Nicaragua'), q.same); ok('a country that is named settles it', !see('5 days in Granada, Nicaragua').same.length && see('5 days in Granada, Nicaragua').land == 'Nicaragua', see('5 days in Granada, Nicaragua'));
  q = see('7 days in Malaysia and Thailand'); const L = S.share(q); ok('two countries share the days', L.length == 2 && L[0].days + L[1].days == 7 && L[1].land == 'Thailand', L);
  ok('questions and wishes', S.question('Is it safe?') && S.question('do I need a visa') && S.question('これは安全ですか？') && !S.question('Can you make it slower?') && !S.question('5 days in Japan') && !S.question('More local food'));
  const now = { land: 'Malaysia', area: 'Langkawi' }; ok('another country is a new trip, "add" is not', S.elsewhere('5 days in Japan', { land: 'Japan', days: 5 }, now) && !S.elsewhere('add 3 days in Thailand', { land: 'Thailand', days: 3 }, now) && !S.elsewhere('Is Japan better?', { land: 'Japan' }, now) && !S.elsewhere('more food', {}, now));
  // One answer about where things stand, and which answer may land.
  ok('stages', [{}, { req: 1 }, { plan: 1 }, { plan: 1, edited: 1 }, { plan: 1, held: 1 }, { req: 1, busy: 1 }, { req: 1, failed: 'x' }].map(S.stage).join() == 'empty,draft,ready,edited,held,busy,failed');
  ok('the newest request wins, and never over a change by hand', S.accept({ mine: 1, newest: 2, rev: 0, now: 0, wish: 1 }) == 'drop' && S.accept({ mine: 2, newest: 2, rev: 0, now: 1, wish: 1 }) == 'hold' && S.accept({ mine: 2, newest: 2, rev: 1, now: 1, wish: 1 }) == 'use' && S.accept({ mine: 2, newest: 2, rev: 1, now: 1, wish: false }) == 'hold');
  // What the trip is for.
  q = see('Finland for four days'); ok('Finland for four days is a place and a number of days', q.land == 'Finland' && q.days == 4 && !q.guess.includes('days') && !q.want.length, q);
  ok('every goal can be set and taken back', S.GOALS.every(([id]) => { const a = { ...q, ...S.aim(q, id) }, z = { ...a, ...S.aim(a, id) }; return !S.aimed(q, id) && S.aimed(a, id) && !S.aimed(z, id) && z.want.join() == q.want.join() && z.pace == q.pace && z.guess.includes('pace'); }));
  ok('a goal changes the days that are drawn', ['out', 'eat', 'past', 'late'].every(id => { const f = S.fit(plan({ ...q, ...S.aim(q, id) })); return f.n > 0 && f.n <= f.all; }) && S.fit(plan(q)) === null);
  ok('where they sleep is not counted as a goal', !S.fit(t, 'Pantai Cenang').w.some(x => /cenang/i.test(x)) && S.fit(t, 'Pantai Cenang').n > 0, S.fit(t, 'Pantai Cenang'));
  q = see('Finland for four days, we want to relax'); ok('relax is a pace and not a thing to look for', q.pace == 1 && !q.want.length && !q.guess.includes('pace'), q);
  q = see('Finland for four days with friends to see the northern lights'); ok('a number of friends nobody gave stays a guess', q.who.kind == 'friends' && q.guess.includes('who') && q.want.join() == 'northern lights' && !see('Finland, 4 days with 3 friends').guess.includes('who'), q);
  ok('northern lights need dark nights', S.dark(q.want, 0) && !S.dark(q.want, 2) && !S.dark(q.want, 9) && /too light/.test(S.dark(q.want, 6)) && !S.dark(['museums'], 6));
  const G4 = S.todo({ plan: t, group: 1 }); ok('friends are asked after the date and before the bed', G4.map(x => x.do).slice(0, 3).join() == 'date,send,bed' && !G4[1].ok && S.todo({ plan: t, group: 1, others: 1 })[1].ok && S.todo({ plan: t, answer: 'open' })[0].do == 'send' && !T0(t).some(x => x.do == 'send'));
  // What is said about a stop.
  const at = '2026-12-30T10:00:00Z', kinds = [S.status({}, null), S.status({ u: 'x' }, null), S.status({ u: 'x' }, { k: 'link', at }), S.status({ u: 'x' }, { k: 'checked', at, src: 'x.org', t: 'there was room' }), S.status({ u: 'x' }, { k: 'you', at })];
  ok('five states, five sentences', new Set(kinds.map(x => x.k)).size == 5 && kinds.slice(1, 4).every(x => /not (?:checked|booked)/i.test(x.t)) && /x\.org/.test(kinds[3].t) && /^You marked/.test(kinds[4].t) && !kinds.slice(0, 4).some(x => /confirmed|^booked/i.test(x.t)), kinds);
  ok('each kind of stop gets its own action', S.act({ k: 'd' }).do == 'map' && S.act({ k: 'e', f: '1' }).do == 'one' && S.act({ k: 's', u: 'x' }).do == 'view' && S.act({ k: 's', u: 'x', r: 'RM14' }).do == 'one');
  const T = S.todo({ plan: t, near: 'Pantai Cenang' }); ok('the list starts with the dates, then the bed', T[0].do == 'date' && T[1].do == 'bed' && /near Pantai Cenang/.test(T[1].t) && S.nextUp(T) == T[0] && S.nextUp(S.todo({ plan: { ...t, ask: { ...t.ask, date: '2027-03-01' } } })).do == 'bed', T);
  // A host's three choices.
  const pick = s => S.hostPick(HOST, S.hostWish(s)); let h = pick('Langkawi mangroves, hotel pickup, but no kayaking'); ok('pickup and no paddling is the boat', h.c.id == 'boat' && h.url == HOST.choices[2].url, h);
  ok('a price that is not known goes to the host', h.open.includes('The price') && h.open.some(x => /pickup/.test(x)) && h.open.some(x => /suits/.test(x)), h.open); ok('I do not want to paddle', ['I do not want to paddle but please pick us up', "we can't kayak, need a transfer", 'mangroves without paddling, picked up from the hotel'].every(s => pick(s).c?.id == 'boat'));
  ok('kayak with pickup is its own package', pick('kayaking with hotel pickup').c.id == 'kayak-pickup' && pick('kayaking in the mangroves').c.id == 'kayak'); ok('nothing said: all three, no guess', pick('mangroves').list.length == 3); ok('no package fits: their own page', S.hostPick({ ...HOST, choices: HOST.choices.slice(0, 1) }, { pickup: true, paddle: false }).ask == HOST.url);
  // The live site must never carry a host's sample.
  const pub = f => fs.readdirSync(f, { withFileTypes: true }).flatMap(e => e.isDirectory() ? pub(f + '/' + e.name) : [f + '/' + e.name]); ok('no sample host in public or data', !pub(R + 'public').some(f => /pilot|host\.json/.test(f)) && !fs.readdirSync(R + 'data').some(f => /pilot|host/.test(f)));
  console.log(bad ? bad + ' failed' : 'flow: all good'); process.exit(bad ? 1 : 0);
})();
