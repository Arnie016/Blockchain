// Tells the page which ears and which voice the guide has right now. When a Deepgram key is set it also hands out
// a pass that lasts one minute, so the page can stream the microphone straight to Deepgram and the key never leaves the server.
// Passes are counted per visitor, so nobody can run up the bill.
const { voices } = require('../voice.js'), sarvam = require('../sarvam.js');
const SB = 'https://uotidixfqtxldmhtmfzg.supabase.co';
module.exports = async (req, res) => {
  const key = process.env.DEEPGRAM_API_KEY, oidc = req.headers['x-vercel-oidc-token'], out = { ears: 'browser', voice: 'browser' };
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const l = new URL(req.url, 'http://x').searchParams.get('l');
  if (key && sarvam.hears(l)) { out.ears = 'record'; if (sarvam.on(l)) out.voice = 'sarvam'; } // recorded on the page, understood in /api/hear, which counts the use
  else if (key) {
    out.voice = 'deepgram'; out.speaks = Object.keys(voices());
    if (req.method == 'POST' && oidc) try {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const ok = await fetch(SB + '/functions/v1/guide', { method: 'POST', headers: { Authorization: 'Bearer ' + oidc, 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'pass', ip }), signal: AbortSignal.timeout(4000) }).then(r => r.ok ? r.json() : null);
      if (ok?.ok) {
        const r = await fetch('https://api.deepgram.com/v1/auth/grant', { method: 'POST', headers: { Authorization: 'Token ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl_seconds: 60 }), signal: AbortSignal.timeout(4000) });
        if (r.ok) { out.pass = (await r.json()).access_token; if (out.pass) out.ears = 'deepgram'; }
        else { console.error('voice: no short pass,', r.status, (await r.text()).slice(0, 200)); out.ears = 'record'; } // this key may not hand out passes: the page records the sentence and /api/hear does the listening
      }
    } catch (e) { console.error('voice:', String(e.message).slice(0, 120)); }
  }
  res.end(JSON.stringify(out));
};
