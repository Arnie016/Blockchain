// A traveller's request from an answer page. It is checked here, kept in the site's own database, and nothing about it is logged.
const KEEP = 'https://uotidixfqtxldmhtmfzg.supabase.co/functions/v1/leads', line = (v, n) => String(v ?? '').trim().slice(0, n);
module.exports = async (req, res) => {
  const out = (code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  if (req.method != 'POST') return out(405, { error: 'post' }); if (!['same-origin', undefined].includes(req.headers['sec-fetch-site'])) return out(403, { error: 'elsewhere' });
  const oidc = req.headers['x-vercel-oidc-token'], b = req.body && typeof req.body == 'object' ? req.body : {}, ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ask = b.drop ? { do: 'drop', id: line(b.drop, 36) } : { do: 'add', ip, page: line(b.page, 60), name: line(b.name, 80), email: line(b.email, 120), when: line(b.when, 80), people: +b.people || null, note: line(b.note, 600), agreed: b.agreed === true };
  if (ask.do == 'add') { // a hidden field that only a machine fills in, and the few things a host needs to answer
    if (line(b.site, 9)) return out(200, { id: null }); if (!/^[a-z0-9-]{3,60}$/.test(ask.page) || ask.name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ask.email) || !ask.agreed) return out(400, { error: 'form' });
  }
  if (!oidc) return out(503, { error: 'later' });
  try { const r = await fetch(KEEP, { method: 'POST', headers: { Authorization: 'Bearer ' + oidc, 'Content-Type': 'application/json' }, body: JSON.stringify(ask), signal: AbortSignal.timeout(9000) }), o = await r.json(); out(r.ok ? 200 : [400, 429].includes(r.status) ? r.status : 503, r.ok ? o : { error: r.status == 429 ? 'slow' : r.status == 400 ? 'form' : 'later' }); }
  catch (e) { console.error('lead', e.name); out(503, { error: 'later' }); }
};
