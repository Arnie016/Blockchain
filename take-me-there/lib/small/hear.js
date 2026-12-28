// Turns one spoken sentence into words with Deepgram, on the server, so the key never leaves it.
// The page records the sentence itself and sends it when the person stops talking. The sound is passed on and not kept.
const GATE = 'https://uotidixfqtxldmhtmfzg.supabase.co/functions/v1/guide', MULTI = ['en', 'es', 'fr', 'de', 'hi', 'ru', 'pt', 'ja', 'it', 'nl'];
const sarvam = require('../sarvam.js'); // Indian languages go to Sarvam first; Deepgram is the second try
module.exports = async (req, res) => {
  const json = (code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  const key = process.env.DEEPGRAM_API_KEY, oidc = req.headers['x-vercel-oidc-token'], type = String(req.headers['content-type'] || '').split(';')[0], l = (new URL(req.url, 'http://x').searchParams.get('l') || 'en').slice(0, 2).toLowerCase();
  if (req.method != 'POST') return json(405, { error: 'post' }); if (!key || !oidc) return json(503, { error: 'off' }); if (!/^audio\/(?:webm|mp4|ogg|mpeg|wav|x-m4a|aac)$/.test(type) || !/^[a-z]{2}$/.test(l)) return json(415, { error: 'sound' });
  let body = Buffer.isBuffer(req.body) ? req.body : null; if (!body) { const L = []; let n = 0; for await (const c of req) { n += c.length; if (n > 2e6) return json(413, { error: 'long' }); L.push(c); } body = Buffer.concat(L); }
  if (body.length < 800 || body.length > 2e6) return json(400, { error: 'short' });
  try {
    const g = await fetch(GATE, { method: 'POST', headers: { Authorization: 'Bearer ' + oidc, 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'pass', ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() }), signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : null); if (!g?.ok) return json(429, { error: 'slow' });
    if (sarvam.on(l)) { const t = await sarvam.hear(body, type, l).catch(e => (console.error('sarvam ears:', String(e.message).slice(0, 120)), null)); if (t !== null) return json(200, { text: t.trim().slice(0, 600), by: 'sarvam' }); }
    const r = await fetch(`${process.env.DEEPGRAM_BASE || 'https://api.deepgram.com'}/v1/listen?model=nova-3&smart_format=true&language=${MULTI.includes(l) ? 'multi' : l}`, { method: 'POST', headers: { Authorization: 'Token ' + key, 'Content-Type': type }, body, signal: AbortSignal.timeout(15000) });
    if (!r.ok) { console.error('hear:', r.status, (await r.text()).slice(0, 200)); return json(502, { error: 'ears' }); }
    const a = (await r.json()).results?.channels?.[0]?.alternatives?.[0]; return json(200, { text: String(a?.transcript || '').trim().slice(0, 600) });
  } catch (e) { console.error('hear:', String(e.message).slice(0, 160)); return json(502, { error: 'ears' }); }
};
module.exports.config = { api: { bodyParser: false } };
