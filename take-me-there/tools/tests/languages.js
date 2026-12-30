// All 22 official Indian languages, against a stand-in for Sarvam and Deepgram. No network, no key, no cost.
// Run: node tools/tests/languages.js
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '../../'); let bad = 0, calls = [], down = false; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); };
Object.assign(process.env, { DEEPGRAM_API_KEY: 'made-up', SARVAM_API_KEY: 'made-up' }); const log = console.error; console.error = () => { };
const J = (o, status = 200) => new Response(JSON.stringify(o), { status });
global.fetch = async (u, o) => { u = String(u); if (u.includes('/functions/v1/guide')) return J({ ok: true }); if (u.includes('sarvam')) { if (down) return J({}, 500); const b = o.body instanceof FormData ? Object.fromEntries(o.body) : JSON.parse(o.body); calls.push(['sarvam', b.language_code]); return J({ transcript: 'said', audios: ['QUJD'] }); } if (u.includes('deepgram')) { calls.push(['deepgram', new URL(u).searchParams.get('language')]); return J({ results: { channels: [{ alternatives: [{ transcript: 'other' }] }] } }); } throw Error(u); };
const S = require(R + 'lib/sarvam.js'), hear = require(R + 'lib/small/hear.js'), voice = require(R + 'lib/small/voice.js'), page = fs.readFileSync(R + 'public/voice.js', 'utf8'), LANGS = eval(/LANGS = (\[\[[\s\S]*?\]\]);/.exec(page)[1]), QUIET = eval(/QUIET = (\[[^\]]*\])/.exec(page)[1]);
const hit = async (f, url, body) => { let t; const res = { setHeader() { }, end(x) { t = x; } }; await f({ method: 'POST', url, body, headers: { 'x-vercel-oidc-token': 'x', 'content-type': 'audio/webm' } }, res); return { code: res.statusCode || 200, ...JSON.parse(t) }; };
(async () => {
  const IN = LANGS.filter(l => l[0].endsWith('-IN')).map(l => l[0]); ok('the page offers 22 Indian languages, once each', IN.length == 22 && new Set(LANGS.map(l => l[0])).size == LANGS.length && IN.every(l => S.hears(l)), IN);
  ok('ten are spoken, and the page knows the other twelve', S.SPEAKS.length == 10 && QUIET.join() == S.HEARS.filter(l => !S.SPEAKS.includes(l)).join(), QUIET);
  for (const l of IN) { calls = []; const m = S.main(l), r = await hit(hear, '/api/hear?l=' + m, Buffer.alloc(2000)), v = await hit(voice, '/api/voice?l=' + m), want = (m == 'or' ? 'od' : m) + '-IN'; if (!(r.text == 'said' && calls.length == 1 && calls[0][1] == want && v.ears == 'record' && v.voice == (S.on(l) ? 'sarvam' : 'browser'))) ok(l, false, { r, calls, v }); } ok('each is sent to Sarvam under its own code', !bad);
  calls = []; await hit(hear, '/api/hear?l=ko', Buffer.alloc(2000)); ok('Korean is not Konkani', calls[0][0] == 'deepgram' && calls[0][1] == 'ko', calls);
  ok('a language nobody has heard of is refused', (await hit(hear, '/api/hear?l=toolong', Buffer.alloc(2000))).code == 415);
  down = true; calls = []; const r = await hit(hear, '/api/hear?l=ta', Buffer.alloc(2000)); ok('when Sarvam is down Deepgram is asked', r.text == 'other', r);
  process.env.SARVAM_API_KEY = 'sk_samvaad_x'; ok('a phone-agent key does not count', !S.hears('ta') && !S.on('ta')); console.error = log; console.log(bad ? bad + ' failed' : 'languages: all good'); process.exit(bad ? 1 : 0);
})();
