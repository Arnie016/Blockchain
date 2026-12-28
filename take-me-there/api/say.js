// Reads one sentence aloud with Deepgram, or with Sarvam in Indian languages. It only reads sentences the guide itself wrote and signed,
// so it cannot be used as a free voice for anything else. Anything wrong here and the page uses the browser's own voice.
const { createHmac, timingSafeEqual } = require('crypto');
const { voices } = require('../lib/voice.js'), sarvam = require('../lib/sarvam.js');
module.exports = async (req, res) => {
  const key = process.env.DEEPGRAM_API_KEY, u = new URL(req.url, 'http://x'), t = u.searchParams.get('t') || '', l = u.searchParams.get('l') || 'en', k = u.searchParams.get('k') || '';
  const no = (code, why) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify({ error: why })); };
  const voice = voices()[l.slice(0, 2).toLowerCase()];
  if (!key || !(voice || sarvam.on(l))) return no(404, 'off');
  const want = createHmac('sha256', key).update('say|' + l + '|' + t).digest('hex').slice(0, 32);
  if (!t || t.length > 500 || k.length != 32 || !timingSafeEqual(Buffer.from(k), Buffer.from(want))) return no(403, 'unsigned');
  try {
    if (sarvam.on(l)) { const a = await sarvam.speak(t, l).catch(() => null); if (a) { res.statusCode = 200; res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000'); return res.end(a); } if (!voice) return no(502, 'voice'); }
    const r = await fetch('https://api.deepgram.com/v1/speak?model=' + voice, { method: 'POST', headers: { Authorization: 'Token ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t }), signal: AbortSignal.timeout(12000) });
    if (!r.ok || !r.body) return no(502, 'voice');
    res.statusCode = 200; res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000');
    for await (const c of r.body) res.write(c);
    res.end();
  } catch { if (res.headersSent) res.end(); else no(502, 'voice'); }
};
