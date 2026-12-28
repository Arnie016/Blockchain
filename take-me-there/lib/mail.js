// The site's one mailbox, at AgentMail. Reminders go out of it and every reply comes back to it.
const { createHmac, timingSafeEqual } = require('crypto');
const API = () => process.env.AGENTMAIL_BASE || 'https://api.agentmail.to/v0';
const hide = s => String(s).replace(/\S+@\S+/g, '(address)').slice(0, 300);
const call = async (method, path, body) => { const r = await fetch(API() + path, { method, headers: { Authorization: 'Bearer ' + process.env.AGENTMAIL_API_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000) }); if (!r.ok) { const x = await r.text(), e = Error(`mail ${method} ${r.status} ${x.slice(0, 220)}`); e.status = r.status; try { const { code, message, fix } = JSON.parse(x); Object.assign(e, { code, says: message, fix }); } catch { } throw e; } const t = await r.text(); return t ? JSON.parse(t) : {}; };
let who = null, box = null;
const me = () => who ||= call('GET', '/auth/me').catch(e => { who = null; throw e; });
// A key made for one inbox can only use that one, so ask the key which it is. A key for the whole account makes an inbox, once.
// A plan that is out of inboxes can lend one it already has: put its address in AGENTMAIL_INBOX. None is ever picked by itself.
const make = username => call('POST', '/inboxes', { username, client_id: 'reminders-' + username, display_name: 'Take me there' });
const inbox = () => box ||= (async () => {
  if (process.env.AGENTMAIL_INBOX) return process.env.AGENTMAIL_INBOX.trim();
  const m = await me().catch(() => null); if (m?.scope_type == 'inbox') return m.inbox_id || m.scope_id;
  return (await make('takemethere').catch(e => { if (/limit_exceeded/.test(e.message) || ![400, 403, 409, 422].includes(e.status)) throw e; return make('takemethere-trips'); })).inbox_id;
})().catch(e => { box = null; throw e; });

// AgentMail tells this address when an email arrives. Only AgentMail holds the word it must bring, and the word is made from the key.
const HOOK = 'https://take-me-there-tau.vercel.app/api/mail', NAME = 'take-me-there-desk', word = () => createHmac('sha256', String(process.env.AGENTMAIL_API_KEY)).update('mail desk').digest('hex');
const knows = w => { const a = Buffer.from(String(w || '')), b = Buffer.from(word()); return a.length == b.length && timingSafeEqual(a, b); };
const SMART = [
  ['invoice', 'Is this an invoice, a bill or a receipt?'], ['payment', 'Is this about a payment, a deposit, a refund or a payout?'], ['meeting', 'Is this person proposing, moving or confirming a meeting or a call?'],
  ['booking', 'Is this about availability, a booking or an enquiry for a tour, a guide or a place to stay?'], ['partner', 'Is a travel agency, guide or company asking to work with a travel site?'], ['bug', 'Is this person reporting that something on a website does not work?'],
  ['news', 'Is this a newsletter or a product announcement?'], ['urgent', 'Does this need a person to act within a day?'], ['traveller', 'Was this written by someone planning or taking a trip?'], ['complaint', 'Is this person unhappy with a service?']
].map(([name, description]) => ({ name, description }));
// Two sets of labels end up on an email. Ours come from the written rules in tag.js, need nothing but the webhook, and always work.
// AgentMail's "smart labels" are its own AI answering the questions above. They are part of AgentMail Labs, which only an admin of
// the account can join, on AgentMail's website. This says in one word what stands in the way, from AgentMail's documented answers.
const blocked = e => e.code == 'missing_permission' ? 'key_permission' : e.status == 403 && /\blabs\b/i.test(e.says || e.message) ? 'join_labs' : e.status == 403 && /verif/i.test(`${e.says} ${e.fix}`) ? 'verify_account' : e.status == 403 ? 'refused' : 'try_later';
// Switches the desk on, once. What is already there is left alone, and labels someone else wrote are never replaced.
let set = null, at = 0;
const ready = () => { if (set && Date.now() - at < 6e5) return set; at = Date.now(); return set = (async () => {
  const name = await inbox(), id = encodeURIComponent(name), o = { inbox: true, webhook: false, site_labels: false, smart_labels: false, metrics: false, calendar: false }, why = (k, e) => console.error('mail:', k, hide(e.message));
  console.log('mail: the desk is', name); // for the owner, in the server's own log
  await Promise.all([
    (async () => { const L = (await call('GET', `/inboxes/${id}/webhooks?limit=50`)).webhooks || [], have = L.find(w => w.url == HOOK || w.client_id == NAME); if (!have) await call('POST', `/inboxes/${id}/webhooks`, { url: HOOK, event_types: ['message.received'], client_id: NAME, description: 'Sorts new email into labels', headers: { 'X-Desk': word() } }); o.site_labels = o.webhook = have ? have.enabled !== false : true; })().catch(e => why('webhook', e)),
    (async () => { const s = await call('GET', `/inboxes/${id}/smart-labels`); const above = new Set((s.inherited || []).map(l => l.name)), mine = SMART.filter(l => !above.has(l.name)); // the account's own questions win
      if (!s.smart_labels?.length && mine.length) await call('PUT', `/inboxes/${id}/smart-labels`, { smart_labels: mine }); o.smart_labels = true; })().catch(e => { o.smart_labels_need = blocked(e); console.log("mail: AgentMail's smart labels are off, the site's own labels are not affected:", o.smart_labels_need, hide(e.fix || e.message)); }),
    call('GET', `/inboxes/${id}/metrics/events?period=86400`).then(() => { o.metrics = true; }).catch(e => why('metrics', e)),
    call('GET', `/inboxes/${id}/calendar`).then(() => { o.calendar = true; }).catch(e => why('calendar', e))
  ]); return o;
})().catch(e => { set = null; console.error('mail:', hide(e.message)); throw e; }); };
module.exports = { call, inbox, ready, knows, word, hide };
