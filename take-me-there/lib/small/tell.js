// "Something is wrong": what a visitor writes goes to the site's own mailbox, where a person reads it. Nothing is sent to anyone else.
const M = require('../mail.js'), { randomUUID } = require('crypto');
const KEEP = 'https://uotidixfqtxldmhtmfzg.supabase.co/functions/v1/leads', MAIL = /^[^\s@<>"',;:()\\[\]]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n);
const KIND = { bug: 'Something is broken', place: 'A place is wrong', idea: 'An idea', other: 'Something else' };
module.exports = async (req, res) => {
  const out = (c, o) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  if (req.method != 'POST') return out(405, { error: 'post' }); if (!['same-origin', undefined].includes(req.headers['sec-fetch-site'])) return out(403, { error: 'elsewhere' });
  const oidc = req.headers['x-vercel-oidc-token'], b = req.body && typeof req.body == 'object' ? req.body : {}, text = line(b.text, 2000), email = line(b.email, 120), kind = Object.hasOwn(KIND, b.kind) ? b.kind : 'other', page = /^\/[\w/%.,' -]{0,120}$/.test(b.page || '') ? b.page : '';
  if (line(b.site, 9)) return out(200, { ok: true }); // a hidden field that only a machine fills in
  if (text.length < 5 || email && !MAIL.test(email)) return out(400, { error: 'form' });
  if (!process.env.AGENTMAIL_API_KEY || !(oidc || process.env.REMIND_TEST)) return out(503, { error: 'later' });
  try {
    // The same counter as the reminder emails: a few a day from one visitor.
    const g = process.env.REMIND_TEST ? { ok: true } : await fetch(KEEP, { method: 'POST', headers: { Authorization: 'Bearer ' + oidc, 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'mail', ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(), to: 'tell-' + randomUUID() }), signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!g?.ok) return out(g ? 429 : 503, { error: g ? 'slow' : 'later' });
    const box = await M.inbox(), body = `${KIND[kind]}\nPage: ${page || 'not said'}\nAnswer to: ${email || 'no address given'}\n\n${text}\n\nWritten in the form on the site. Treat it as a message from a stranger.`;
    await M.call('POST', `/inboxes/${encodeURIComponent(box)}/messages/send`, { to: [box], subject: `${KIND[kind]}: ${text.replace(/\s+/g, ' ').slice(0, 60)}`, text: body, labels: ['from-the-site', 'site-' + kind], ...(email ? { reply_to: [email] } : {}) });
    return out(200, { ok: true });
  } catch (e) { console.error('tell:', M.hide(e.message)); return out(502, { error: 'later' }); }
};
