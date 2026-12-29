// The clocks, the money and the refusals of a practice booking. Made-up businesses, no browser, no network beyond this computer.
// Run: node tools/tests/booking-terms.js
const http = require('http'), { starts, policy, agrees } = require('../practice/terms.js');
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); };
if (!process.env.TZ_CHILD) { // the same checks on computers set to four different clocks
  const { spawnSync } = require('child_process'), R = ['UTC', 'Asia/Singapore', 'America/New_York', 'Pacific/Auckland'].map(TZ => [TZ, spawnSync(process.execPath, [__filename], { env: { ...process.env, TZ, TZ_CHILD: '1' }, encoding: 'utf8', timeout: 20000 })]);
  for (const [z, r] of R) console.log(z, r.status === 0 ? 'all good' : '\n' + r.stdout + r.stderr); if (R[0][1].status === 0) console.log(R[0][1].stdout); process.exit(R.some(([, r]) => r.status !== 0) ? 1 : 0);
}
const iso = (...a) => { const t = starts(...a); return t === null ? null : new Date(t).toISOString().slice(0, 16); }, H = 36e5;
for (const [n, a, w] of [['Kyoto', ['2027-04-10', '14:00', 'Asia/Tokyo'], '2027-04-10T05:00'], ['Kochi, half an hour off', ['2027-04-10', '14:00', 'Asia/Kolkata'], '2027-04-10T08:30'], ['Auckland, the day before in London', ['2027-01-01', '09:00', 'Pacific/Auckland'], '2026-12-31T20:00'], ['Paris in winter', ['2027-01-10', '14:00', 'Europe/Paris'], '2027-01-10T13:00'], ['Paris in summer', ['2027-07-10', '14:00', 'Europe/Paris'], '2027-07-10T12:00'],
  ['a time the clocks skip', ['2027-03-28', '02:30', 'Europe/Paris'], null], ['a time that comes twice: the earlier', ['2027-10-31', '02:30', 'Europe/Paris'], '2027-10-31T00:30'], ['nonsense', ['2027-13-40', '99:99', 'Europe/Paris'], null]]) ok('starts: ' + n, iso(...a) === w, iso(...a));

const tea = { town: 'Kyoto', zone: 'Asia/Tokyo', back: 1 }, walk = { town: 'Paris', zone: 'Europe/Paris', back: .5, pays: true }, T = starts('2027-04-10', '14:00', 'Asia/Tokyo');
let y = policy(tea, false, '2027-04-10', '14:00', 36, T - 24 * H); ok('exactly 24 hours before: still free', y.fee == '€0.00' && /by 14:00 on 9 April 2027, Kyoto time/.test(y.text), y);
y = policy(tea, false, '2027-04-10', '14:00', 36, T - 24 * H + 1); ok('a moment later: full fee, and no deadline is shown', y.fee == '€36.00' && !y.free && /whenever/.test(y.text), y);
y = policy(tea, false, '2027-04-10', '14:00', 36, T); ok('once it starts it has begun', y.begun);
y = policy(walk, false, '2027-03-28', '14:00', 60, 0); ok('24 real hours when summer time starts: 13:00, not 14:00', /by 13:00 on 27 March 2027, Paris time/.test(y.text) && y.free == '2027-03-27T12:00:00.000Z', y);
y = policy(walk, false, '2027-10-31', '14:00', 60, 0); ok('24 real hours when it ends: 15:00', /by 15:00 on 30 October 2027/.test(y.text) && y.refund == '€30.00', y);
y = policy(tea, false, '2027-04-10', '14:00', 36, 0); ok('words and machine time agree', agrees(y.text, y.free, tea));
ok('they do not: an hour out, missing, broken, or only in one', ![[y.text, '2027-04-09T06:00:00.000Z'], [y.text, ''], [y.text, 'soon'], ['None.', y.free]].some(([a, b]) => agrees(a, b, tea)));

(async () => {
  const srv = http.createServer((q, s) => P.serve(q, s, q.url.split('?')[0])); await new Promise(r => srv.listen(0, 'localhost', r));
  const port = srv.address().port, P = require('../practice')({ port, launch: () => { throw Error('no browser in this test'); } }), O = `http://localhost:${port}`;
  const ask = o => P.TOOLS[0].run({ business: 'tea', date: '2027-04-10', time: '14:00', people: 2, ...o }), post = (k, step, b) => fetch(`${O}/practice/shop/${k}/${step}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(b) }).then(r => r.text());
  const real = Date.now, at = t => { Date.now = () => Date.parse(t); };
  at('2027-04-10T03:00Z'); ok('Kyoto 14:00 today, asked at noon there: accepted', !ask().isError); at('2027-04-10T06:00Z'); let r = ask(); ok('asked at 15:00 there, though it is still morning in Europe: refused, with their time', r.isError && /passed.*15:00 on 10 April 2027, Kyoto time/.test(r.content[0].text), r);
  at('2027-04-09T23:30Z'); ok('already the 10th in Kyoto: the 9th is refused', ask({ date: '2027-04-09' }).isError); at('2027-03-01T00:00Z'); r = ask({ business: 'walk', date: '2027-03-28', time: '02:30' }); ok('a time the clocks skip: refused, and why', r.isError && /clocks go forward/.test(r.content[0].text), r);
  r = ask({ business: 'walk' }).structuredContent; ok('the status names the time zone', P.TOOLS[1].run({ request: r.request }).structuredContent.time_zone == 'Europe/Paris');
  const f = { date: '2027-04-10', time: '14:00', people: 2, name: 'Practice Guest', email: 'guest@example.com', total: 36 }, words = policy(tea, false, f.date, f.time, 36).text;
  at('2027-04-09T05:00:01Z'); ok('their site refuses yesterday’s free terms after the deadline', /id="moved"/.test(await post('tea', 'confirm', { ...f, terms: words })));
  at('2027-04-10T05:00Z'); ok('and any booking once it has started', /id="late"/.test(await post('tea', 'confirm', { ...f, terms: policy(tea, false, f.date, f.time, 36).text })));
  ok('nothing was booked by any of it', (await (await fetch(O + '/practice/ledger')).json()).length == 0); Date.now = real;
  console.log(bad ? bad + ' failed' : 'booking terms: all good'); process.exit(bad ? 1 : 0);
})();
