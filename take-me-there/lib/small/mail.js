// The desk for email that arrives. AgentMail says "a message came", and this reads that message from AgentMail itself, so nothing
// in the call is believed except its number. It adds labels and stops there: no reply is sent and no link in an email is opened.
const M = require('../mail.js'), T = require('../tag.js');
module.exports = async (req, res) => {
  const out = (c, o) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  if (!process.env.AGENTMAIL_API_KEY || !(req.headers['x-vercel-oidc-token'] || process.env.REMIND_TEST)) return out(req.method == 'POST' ? 503 : 200, { on: false });
  if (req.method != 'POST') return M.ready().then(o => out(200, { on: true, ...o })).catch(() => out(200, { on: true, inbox: false }));
  if (!M.knows(req.headers['x-desk'])) return out(401, { error: 'who' });
  const id = req.body?.message?.message_id; if (req.body?.event_type != 'message.received' || typeof id != 'string' || !id || id.length > 998) return out(200, { ok: true, skipped: true });
  try {
    const path = `/inboxes/${encodeURIComponent(await M.inbox())}/messages/${encodeURIComponent(id)}`, m = await M.call('GET', path);
    if ((m.labels || []).includes('sorted')) return out(200, { ok: true, again: true });
    const add_labels = T.mail(m); await M.call('PATCH', path, { add_labels }); M.seen(); console.log('mail: sorted', add_labels.join(' ')); return out(200, { ok: true });
  } catch (e) { console.error('mail:', M.hide(e.message)); return out(e.status == 404 ? 200 : 502, { error: 'later' }); } // AgentMail tries again after a 502
};
