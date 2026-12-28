// What has to be done before a trip, and when. Written here and not taken from the page, so nobody can use the reminder emails to send their own words to someone else.
const { lands } = require('./plan.js');
const KINDS = ['', 'solo', 'family', 'group', 'uni', 'expedition', 'science'], DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10), plus = (d, n) => iso(Date.parse(d + 'T12:00Z') + n * DAY);
const known = l => lands().includes(l), many = ['group', 'uni', 'expedition', 'science'];
function todo(land, first, kind, today = iso(Date.now())) {
  const L = [
    ['expedition', 'science'].includes(kind) && [-270, 'Apply for permits', 'Ask the park, the alpine club or the research council what you need and how long it takes.'],
    [-180, 'Check every passport', 'Many countries want six months left on a passport after you arrive. Check everyone who is going, children too.'],
    kind == 'science' && [-120, 'Agree on samples, data and customs papers', 'Write down who may take samples, where they go and who owns the data. Ask your chamber of commerce about a carnet for the instruments.'],
    [-75, 'Look up the visa', "Read the rules for your own passport on your government's or the embassy's page, not on a shop's."],
    [-60, 'Ask a doctor about vaccines', 'Some need weeks to work, so go early and take your list of places.'],
    [-50, 'Buy travel insurance', 'Before you pay, ask whether it covers everything you plan to do, any illness you already have, and the trip home if you cannot fly as planned.'],
    [-30, 'Book what can fill up', 'Open your trip and press "Check and book" to see which stops take reservations.'],
    many.includes(kind) && [-14, 'Ask for tables and beds for the whole group', 'Write to each place with the number of people, the day and the time.'],
    ['expedition', 'science'].includes(kind) && [-14, 'Leave the plan with someone at home', 'Give them the route, the camps, your turn-back time, phone numbers, and the hour after which they should call for help.'],
    [-3, 'Get the phone ready', 'Save offline maps, the address of your first bed in the local script, and a photo of every passport.'],
    kind == 'solo' && [-2, 'Send someone your plan', 'Share the trip link with one person, and agree on when you will write.']
  ].filter(Boolean).map(([n, t, x]) => ({ on: plus(first, n), t, x }));
  // Whatever should already have been done goes into one email tomorrow, not five.
  const late = L.filter(x => x.on <= today), soon = plus(today, 1), out = [];
  if (late.length && soon < first) out.push({ on: soon, items: late }); for (const x of L) if (x.on > today && x.on < first) { const same = out.find(o => o.on == x.on); same ? same.items.push(x) : out.push({ on: x.on, items: [x] }); }
  return out.sort((a, b) => a.on < b.on ? -1 : 1);
}
module.exports = { todo, known, KINDS, iso };
