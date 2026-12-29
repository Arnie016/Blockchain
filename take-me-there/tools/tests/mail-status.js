// What /api/mail says about AgentMail, checked against a stand-in on this computer. Nothing leaves it and no real key is used.
// Run: node tools/tests/mail-status.js
const http = require('http'), path = require('path'), LIB = path.join(__dirname, '../../lib/');
const NAMES = ['invoice', 'payment', 'meeting', 'booking', 'partner', 'bug', 'news', 'urgent', 'traveller', 'complaint'], L = a => a.map(name => ({ name, description: 'mine: ' + name }));
process.env.AGENTMAIL_API_KEY = 'made-up'; process.env.REMIND_TEST = '1'; delete process.env.AGENTMAIL_INBOX;
const real = fetch, log = console.log, away = []; let c, writes, patched, bad = 0;
global.fetch = (u, o) => { const x = new URL(u); if (x.hostname.endsWith('agentmail.eu')) return real(process.env.HERE + x.pathname.replace('/v0', '') + x.search, o); if (x.hostname != '127.0.0.1') { away.push(x.hostname); throw Error('blocked'); } return real(u, o); };
const ok = (n, v, x) => { if (!v) bad++; log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); };
const s = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  const J = (o, k = 200) => { r.statusCode = k; r.end(JSON.stringify(o)); }, p = q.url, body = b ? JSON.parse(b) : {};
  if (p == '/auth/me') return J({ scope_type: 'inbox', inbox_id: 'desk@example.com' });
  if (p.includes('/smart-labels')) { if (q.method == 'GET') return c.get ? J(c.get, 403) : J({ smart_labels: c.own || [], inherited: c.above || [] }); writes.push(body); return c.put ? J(c.put, 403) : J({ smart_labels: c.keeps ? body.smart_labels.slice(0, c.keeps) : body.smart_labels }); }
  if (p.includes('/webhooks')) { if (c.hook == 'down') return J({}, 500); if (q.method == 'POST') return J({ ...body, enabled: true }); return J({ webhooks: c.hook == 'none' ? [] : [{ client_id: 'take-me-there-desk', enabled: c.hook }] }); }
  if (p.includes('/messages/')) { if (q.method == 'PATCH') { if (c.patch) return J({}, 500); patched++; } return J({ subject: 'Invoice', text: 'Amount due', labels: [] }); }
  J({}); }); });
s.listen(0, '127.0.0.1', async () => {
  process.env.HERE = `http://127.0.0.1:${s.address().port}`;
  const fresh = x => { c = { hook: true, ...x }; writes = []; patched = 0; process.env.AGENTMAIL_BASE = c.eu ? 'https://api.agentmail.eu/v0' : process.env.HERE; for (const k in require.cache) if (k.startsWith(LIB)) delete require.cache[k]; return require(LIB + 'small/mail.js'); };
  const hit = async (page, method = 'GET', headers = {}, body) => { let t; const res = { setHeader() { }, end(x) { t = x; } }; console.log = console.error = () => { }; await page({ method, headers, body }, res); console.log = log; return { code: res.statusCode, ...JSON.parse(t) }; };
  const see = x => hit(fresh(x)); let o;

  o = await see({ own: L(['urgent', 'mine']) });
  ok('partial set: AgentMail answers, but not all ten are there', o.smart_labels_api === true && o.smart_labels === false && o.smart_labels_need == 'own_set', o);
  ok('partial set: names the nine that are missing', o.smart_labels_missing.join() == NAMES.filter(n => n != 'urgent').join(), o);
  ok('partial set: nothing is written over it', !writes.length, writes);
  o = await see({ own: L(['mine']), above: L(['news']) }); ok('labels from the account count too', o.smart_labels_missing.length == 9 && !o.smart_labels_missing.includes('news') && !writes.length, o);
  o = await see({ own: L([...NAMES, 'mine']) }); ok('all ten and one more: complete, untouched', o.smart_labels && !o.smart_labels_missing.length && !o.smart_labels_need && !writes.length, o);
  o = await see({ above: L(NAMES) }); ok('all ten from the account: complete, untouched', o.smart_labels && !writes.length, o);
  o = await see({}); ok('empty inbox: sets ten, complete', o.smart_labels && writes[0].smart_labels.length == 10, o);
  o = await see({ keeps: 4 }); ok('AgentMail keeps only four: not called complete', !o.smart_labels && o.smart_labels_missing.length == 6 && o.smart_labels_need == 'try_later', o);

  const no = (message, code = 'forbidden', fix) => ({ code, message, fix });
  for (const [n, get, x] of [['says region', no('Not available in this region')], ['says Labs and EU', no('AgentMail Labs is not available in the EU')], ['EU address, plain "forbidden"', no('Forbidden'), { eu: true }], ['EU address, "need Labs"', no('Smart labels need AgentMail Labs'), { eu: true }]]) {
    o = await see({ get, ...x }); ok(`EU 403 (${n}): not in this region, coverage unknown`, o.smart_labels_need == 'not_in_region' && !o.smart_labels_api && !o.smart_labels && o.smart_labels_missing === null && !writes.length, o); }
  for (const [n, put, w] of [['Labs', no('Smart labels need AgentMail Labs'), 'join_labs'], ['permission', no('Missing permission inbox_update', 'missing_permission'), 'key_permission'], ['verify', no('Verify your organization first'), 'verify_account'], ['unexplained', no('Forbidden'), 'refused']]) {
    o = await see({ put }); ok(`${n} 403 when setting: list was readable, none of the ten set`, o.smart_labels_api && !o.smart_labels && o.smart_labels_missing.length == 10 && o.smart_labels_need == w, o); }

  for (const [hook, w, l] of [[true, 'on', 'not_proven'], [false, 'off', 'off'], [undefined, 'unknown', 'not_proven'], ['down', 'unknown', 'not_proven'], ['none', 'on', 'not_proven']]) { o = await see({ hook }); ok(`webhook ${hook}: ${w}, site labels ${l}`, o.webhook == w && o.site_labels == l, o); }
  const post = (p, word) => hit(p, 'POST', { 'x-desk': word }, { event_type: 'message.received', message: { message_id: '<1@x>' } });
  let p = fresh({}); await post(p, 'wrong'); o = await hit(p); ok('a call without the secret word proves nothing', o.site_labels == 'not_proven' && !patched, o);
  p = fresh({ patch: true }); o = await post(p, require(LIB + 'mail.js').word()); ok('a label that could not be saved proves nothing', o.code == 502 && (await hit(p)).site_labels == 'not_proven', o);
  p = fresh({}); await hit(p); await post(p, require(LIB + 'mail.js').word()); o = await hit(p); ok('after one email is labelled: seen, even though the status was asked for before', o.site_labels == 'seen' && patched == 1, o);
  ok('nothing left this computer', !away.length, away);
  log(bad ? bad + ' failed' : 'mail status: all good'); process.exit(bad ? 1 : 0);
});
