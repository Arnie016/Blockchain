// Reminders by email, sent by AgentMail on the day each thing should be done. Nobody gets them without pressing a button in a first
// email, so an address typed by someone else receives that one message and nothing more. This site keeps no list: the address lives
// in the sealed link and in the emails waiting at AgentMail, and "stop" deletes those.
const { createHash, createCipheriv, createDecipheriv, randomBytes } = require('crypto');
const { todo, known, KINDS, iso } = require('../remind.js');
const API = process.env.AGENTMAIL_BASE || 'https://api.agentmail.to/v0', KEEP = 'https://uotidixfqtxldmhtmfzg.supabase.co/functions/v1/leads', SITE = 'https://take-me-there-tau.vercel.app';
const MAIL = /^[^\s@<>"',;:()\\[\]]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i, hash = s => createHash('sha256').update(s).digest(), lock = () => hash('remind|' + process.env.AGENTMAIL_API_KEY);
const seal = o => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lock(), iv), d = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64url'); };
const unseal = t => { try { const b = Buffer.from(String(t || '').slice(0, 900), 'base64url'), c = createDecipheriv('aes-256-gcm', lock(), b.subarray(0, 12), { authTagLength: 16 }); c.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([c.update(b.subarray(28)), c.final()])); } catch { return null; } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), long = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const call = async (method, path, body) => { const r = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + process.env.AGENTMAIL_API_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000) }); if (!r.ok) { const e = Error(`mail ${method} ${r.status} ${(await r.text()).slice(0, 220)}`); e.status = r.status; throw e; } const t = await r.text(); return t ? JSON.parse(t) : {}; };
let box = null; // the address reminders come from: made once, and the same one every time after
// A plan that is out of inboxes can lend one it already has: put its address in AGENTMAIL_INBOX. None is ever picked by itself.
const make = username => call('POST', '/inboxes', { username, client_id: 'reminders-' + username, display_name: 'Take me there' });
const inbox = () => box ||= process.env.AGENTMAIL_INBOX ? Promise.resolve(process.env.AGENTMAIL_INBOX.trim()) : make('takemethere').catch(e => { if (/limit_exceeded/.test(e.message) || ![400, 403, 409, 422].includes(e.status)) throw e; return make('takemethere-trips'); }).then(r => r.inbox_id).catch(async e => { box = null; if (/limit_exceeded/.test(e.message)) try { const r = await call('GET', '/inboxes?limit=10'); console.error('remind: no free inbox. Set AGENTMAIL_INBOX to one of:', (r.inboxes || []).map(x => `${x.display_name || 'no name'} [${x.inbox_id}]`).join(', ')); } catch { } throw e; });
const button = (u, t) => `<p style="margin:24px 0"><a href="${esc(u)}" style="background:#FFC629;color:#141B4D;padding:13px 20px;text-decoration:none;font-weight:600;display:inline-block">${esc(t)}</a></p>`;
const page = h => `<div style="font:17px/1.5 Arial,sans-serif;color:#141B4D;max-width:560px">${h}</div>`;
function first(o) { const u = `${SITE}/remind#${seal({ ...o, x: Date.now() + 3 * 864e5 })}`, n = todo(o.l, o.d, o.k).length; return { subject: `Turn on reminders for your trip to ${o.l}`, text: `Someone asked for reminders at this address for a trip to ${o.l} starting ${long(o.d)}.\n\nIf that was you, open this link and press the button. You will get ${n} short emails before you leave.\n${u}\n\nIf it was not you, do nothing. You will not hear from us again.\n\nTake me there`, html: page(`<p>Someone asked for reminders at this address for a trip to <b>${esc(o.l)}</b> starting ${long(o.d)}.</p><p>If that was you, open this page and press the button. You will get ${n} short emails before you leave.</p>${button(u, 'Turn on reminders')}<p>If it was not you, do nothing. You will not hear from us again.</p>`) }; }
function note(o, m) { const stop = `${SITE}/remind#${seal({ e: o.e, l: o.l, d: o.d, s: 1 })}`, one = m.items.length == 1; return { subject: one ? `${o.l}: ${m.items[0].t.toLowerCase()}` : `${o.l}: ${m.items.length} things to do now`, text: `Your trip to ${o.l} starts on ${long(o.d)}.\n\n${m.items.map(i => `${i.t}\n${i.x}`).join('\n\n')}\n\nYour trip: ${SITE}/plan\nStop these emails: ${stop}`, html: page(`<p>Your trip to <b>${esc(o.l)}</b> starts on ${long(o.d)}.</p>${m.items.map(i => `<h2 style="font-size:21px;margin:22px 0 4px">${esc(i.t)}</h2><p style="margin:0">${esc(i.x)}</p>`).join('')}${button(SITE + '/plan', 'Open your trip')}<p style="font-size:14px;color:#545E8A"><a href="${esc(stop)}" style="color:#545E8A">Stop these emails</a></p>`) }; }
const tag = o => 'trip-' + hash(`${o.e.toLowerCase()}|${o.l}|${o.d}`).toString('hex').slice(0, 24);
module.exports = async (req, res) => {
  const out = (code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  const oidc = req.headers['x-vercel-oidc-token'], on = !!(process.env.AGENTMAIL_API_KEY && (oidc || process.env.REMIND_TEST)); if (req.method != 'POST') return out(200, { on }); if (!on) return out(503, { error: 'off' });
  if (!['same-origin', undefined].includes(req.headers['sec-fetch-site'])) return out(403, { error: 'elsewhere' });
  const b = req.body && typeof req.body == 'object' ? req.body : {};
  try {
    if (b.do == 'ask') {
      const o = { e: String(b.email || '').trim(), l: String(b.land || ''), d: String(b.date || ''), k: KINDS.includes(b.kind) ? b.kind : '' };
      if (o.e.length > 120 || !MAIL.test(o.e) || !known(o.l) || !/^20\d\d-\d\d-\d\d$/.test(o.d) || isNaN(Date.parse(o.d)) || b.agreed !== true) return out(400, { error: 'form' }); if (o.d > iso(Date.now() + 730 * 864e5) || !todo(o.l, o.d, o.k).length) return out(400, { error: 'soon' });
      const g = process.env.REMIND_TEST ? { ok: true } : await fetch(KEEP, { method: 'POST', headers: { Authorization: 'Bearer ' + oidc, 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'mail', ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(), to: o.e.toLowerCase() }), signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!g?.ok) return out(g ? 429 : 503, { error: g ? 'slow' : 'later' }); // no counter, no email
      const from = await inbox(); await call('POST', `/inboxes/${encodeURIComponent(from)}/messages/send`, { to: [o.e], ...first(o) }); return out(200, { ok: true, from });
    }
    const o = unseal(b.t); if (!o?.e) return out(400, { error: 'link' });
    if (b.do == 'read') return out(200, { land: o.l, date: o.d, stop: !!o.s, old: !!(o.x && o.x < Date.now()), n: todo(o.l, o.d, o.k).length });
    const from = encodeURIComponent(await inbox()), id = tag(o), list = async () => { const L = []; let p = ''; do { const r = await call('GET', `/inboxes/${from}/drafts?limit=50&labels=${id}${p}`); L.push(...(r.drafts || []).filter(x => (x.labels || []).includes(id))); p = r.next_page_token ? '&page_token=' + encodeURIComponent(r.next_page_token) : ''; } while (p && L.length < 100); return L; };
    if (b.do == 'on' && !o.s) {
      if (o.x < Date.now()) return out(400, { error: 'old' }); const have = await list(); if (have.length) return out(200, { ok: true, n: have.length, first: have.map(x => x.send_at).sort()[0] });
      const M = todo(o.l, o.d, o.k), r = await Promise.allSettled(M.map(m => call('POST', `/inboxes/${from}/drafts`, { to: [o.e], labels: [id], send_at: m.on + 'T07:00:00Z', ...note(o, m) }))), bad = r.filter(x => x.status == 'rejected');
      if (bad.length) { console.error('remind:', bad[0].reason.message.replace(/\S+@\S+/g, '(address)')); await Promise.allSettled((await list()).map(x => call('DELETE', `/inboxes/${from}/drafts/${encodeURIComponent(x.draft_id)}`))); return out(502, { error: 'later' }); } // all of them or none
      return out(200, { ok: true, n: M.length, first: M[0]?.on });
    }
    if (b.do == 'off') { const L = await list(); const r = await Promise.allSettled(L.map(x => call('DELETE', `/inboxes/${from}/drafts/${encodeURIComponent(x.draft_id)}`))); return r.some(x => x.status == 'rejected') ? out(502, { error: 'later' }) : out(200, { ok: true, n: L.length }); }
    return out(400, { error: 'do' });
  } catch (e) { console.error('remind:', String(e.message).replace(/\S+@\S+/g, '(address)').slice(0, 300)); return out(502, { error: 'later' }); }
};
Object.assign(module.exports, { seal, unseal });
