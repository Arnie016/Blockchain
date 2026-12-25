// Sends each turn of the guide to Langfuse, so every answer can be opened there and read step by step:
// which model answered, what it searched for, how long each part took. It only runs when both Langfuse keys
// are set, and it never gets in the way: any failure here is swallowed.
const { randomUUID } = require('crypto');
module.exports = async t => {
  const pk = process.env.LANGFUSE_PUBLIC_KEY, sk = process.env.LANGFUSE_SECRET_KEY; if (!pk || !sk) return false;
  const host = (process.env.LANGFUSE_BASE_URL || process.env.LANGFUSE_HOST || 'https://cloud.langfuse.com').replace(/\/+$/, ''), iso = n => new Date(n).toISOString(), now = iso(Date.now());
  const ev = (type, body) => ({ id: randomUUID(), type, timestamp: now, body });
  const batch = [ev('trace-create', { id: t.id, timestamp: iso(t.t0), name: 'guide turn', sessionId: t.sid, userId: t.who, input: t.q, output: t.a, tags: ['mode:' + t.mode, 'via:' + t.via, 'lang:' + t.lang, ...(t.voice ? ['voice'] : [])], metadata: { ms: t.ms, ms_to_first_words: t.first, error: t.err || undefined } })];
  for (const s of t.steps || []) {
    const base = { id: randomUUID(), traceId: t.id, name: s.name, startTime: iso(s.t0), endTime: iso(s.t1) };
    if (s.k == 'model') batch.push(ev('generation-create', { ...base, model: s.model, usage: { input: s.in, output: s.out, unit: 'TOKENS' }, metadata: { stop_reason: s.stop } }));
    else batch.push(ev('span-create', { ...base, input: s.in, output: s.k == 'tool' ? JSON.stringify(s.out).slice(0, 4000) : s.out, level: s.k == 'fail' ? 'ERROR' : 'DEFAULT' }));
  }
  try { const r = await fetch(host + '/api/public/ingestion', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(pk + ':' + sk).toString('base64'), 'Content-Type': 'application/json' }, body: JSON.stringify({ batch }), signal: AbortSignal.timeout(2500) }); return r.ok; } catch { return false; }
};
