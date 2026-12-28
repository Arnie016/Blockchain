// "Check their site for me." The page asks for one stop on the trip; this opens the business's own website and streams back
// what the browser sees, step by step, and then what the site says about that day, with the exact words it found.
// It only opens addresses that are already in the guides, and it only looks. See lib/look.js for what it can never do.
const Anthropic = require('@anthropic-ai/sdk').default;
const { detail } = require('../lib/plan.js'), F = require('../lib/family.js'), { look } = require('../lib/look.js');
const GATE = 'https://uotidixfqtxldmhtmfzg.supabase.co/functions/v1/guide', MODEL = process.env.LOOK_MODEL || 'claude-opus-5-6', UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PRICE = { 'claude-opus-5-6': [4, 20, .2, 5], 'claude-sonnet-5-6': [2, 10, .1, 2.5], 'claude-haiku-5-5': [.1, .5, .01, .125] };
const WHY = { site: 'This address is not one the agent may open.', robots: 'This site asks robots to stay out, so the agent did not go in.', wall: 'This site wants proof that a person is visiting, so the agent stopped there.', down: 'Their website did not open.', lost: 'The agent could not find it in time.', refused: 'The agent could not help with this one.' };
module.exports = async (req, res) => {
  const json = (code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  const key = process.env.ANTHROPIC_API_KEY, oidc = req.headers['x-vercel-oidc-token'], b = req.body && typeof req.body == 'object' ? req.body : {};
  if (req.method != 'POST') return json(200, { on: !!(key && oidc) }); if (!key || !oidc) return json(503, { error: 'off' });
  const post = o => fetch(GATE, { method: 'POST', headers: { Authorization: 'Bearer ' + oidc, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...o, ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() }), signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (b.do == 'verdict') return json(200, { ok: !!(await post({ do: 'verdict', id: b.id, v: b.v }))?.ok });
  const land = String(b.c || '').slice(0, 60), id = String(b.id || '').slice(0, 160), p = detail(land, id), date = /^20\d\d-\d\d-\d\d$/.test(b.date || '') ? b.date : '', n = Math.min(20, Math.max(1, Math.round(+b.people || 1))), fam = F.clean(b.family);
  if (!p?.u || !/^https?:\/\//.test(p.u)) return json(400, { error: 'site' }); if (!UUID.test(b.sid || '') || !date || date < new Date(Date.now() - 864e5).toISOString().slice(0, 10)) return json(400, { error: 'form' });
  const g = await post({ do: 'look' }); if (!g?.ok) return json(g ? 429 : 503, { error: g ? 'slow' : 'later' }); // no record keeper, no spending
  res.statusCode = 200; res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8'); res.setHeader('Cache-Control', 'no-store, no-transform'); res.setHeader('X-Accel-Buffering', 'no');
  const t0 = Date.now(), emit = o => res.write(JSON.stringify(o) + '\n'), c = new Anthropic({ apiKey: key, ...(process.env.AI_BASE ? { baseURL: process.env.AI_BASE } : {}), timeout: 60000, maxRetries: 1 });
  const [name, town] = id.split('|'), who = fam?.k.length || fam?.o ? F.said(fam) : `${n} ${n == 1 ? 'adult' : 'adults'}`;
  let r; try { r = await look({ url: p.u, name, town: `${town || ''}, ${land}`, date, people: who, model: MODEL, effort: process.env.LOOK_EFFORT || 'low', emit, ai: q => c.beta.messages.stream({ ...q, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }).finalMessage() }); }
  catch (e) { console.error('look:', e.status || '', String(e.message).slice(0, 300)); r = { ok: false, why: 'lost', err: `${e.status || ''} ${String(e.message).split('\n')[0]}`.trim().slice(0, 200), log: [], usage: {} }; }
  const u = r.usage || {}, P = PRICE[MODEL] || PRICE['claude-opus-5-6'], usd = ((u.in || 0) * P[0] + (u.out || 0) * P[1] + (u.read || 0) * P[2] + (u.write || 0) * P[3]) / 1e6;
  // The record: the task, every step and the outcome, with the number of people and never who they are.
  const run = await post({ do: 'ran', kind: 'look', sid: b.sid, model: MODEL, about: { land, id, site: p.u, date, people: n }, result: { ok: r.ok, why: r.why, err: r.err, answer: r.answer, url: r.url, steps: r.log }, usage: u, usd, ms: Date.now() - t0 });
  // The spoken answer is signed so the paid voice will read it, and nothing else.
  const say = String(r.answer?.say || '').trim(), lang = /^[a-z]{2}(-[A-Z]{2})?$/.test(b.lang || '') ? b.lang : 'en-US', k = process.env.DEEPGRAM_API_KEY && say && say.length <= 500 ? require('crypto').createHmac('sha256', process.env.DEEPGRAM_API_KEY).update('say|' + lang + '|' + say).digest('hex').slice(0, 32) : undefined;
  if (r.answer) r.answer.say = say; emit(r.ok ? { t: 'answer', v: r.answer, k, u: r.url, id: run?.id } : { t: 'none', why: r.why, v: WHY[r.why] || WHY.lost }); emit({ t: 'end', ms: Date.now() - t0 }); res.end();
};
