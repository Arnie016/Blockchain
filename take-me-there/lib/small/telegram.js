// The planner on Telegram. Someone writes "5 days in Kerala, theyyam and food" and gets the days back, with a button that opens the trip.
// It uses the planner without AI, so a message costs nothing. Nothing is kept: the trip lives in the button under the message.
const { createHmac, timingSafeEqual } = require('crypto'), P = require('../plan.js'), F = require('../family.js'), G = require('../guard.js');
const SITE = 'https://take-me-there-tau.vercel.app', T = () => process.env.TELEGRAM_BOT_TOKEN, word = () => createHmac('sha256', String(T())).update('telegram desk').digest('hex');
const knows = w => { const a = Buffer.from(String(w || '')), b = Buffer.from(word()); return a.length == b.length && timingSafeEqual(a, b); };
const call = async (m, body) => { const r = await fetch(`${process.env.TELEGRAM_BASE || 'https://api.telegram.org'}/bot${T()}/${m}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(8000) }), o = await r.json().catch(() => ({})); if (!o.ok) throw Error(`${m} ${r.status} ${String(o.description || '').slice(0, 120)}`); return o.result; }; // the address holds the token, so only the method is ever named
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]), bare = s => String(s).replace(/ \(.*\)$/, '');
const pack = o => Buffer.from(JSON.stringify(o)).toString('base64url'), bundle = r => ({ land: r.ask.land, area: r.ask.area, month: r.ask.month, date: r.ask.date, pace: r.ask.pace, want: r.ask.want, bases: r.bases.map(b => [b.t, b.n]), days: r.days.map(d => [d.b, d.slots.map(s => s.id)]) });
// The wishes, short enough for a button, so the next press can change them.
const wish = r => pack([r.ask.land, r.ask.area || '', r.ask.days, r.ask.month || 0, r.ask.date || '', r.ask.pace, r.ask.want]);
const HELLO = 'Tell me where and what you want to do, in one sentence. For example:\n\n<b>5 days in Kerala, theyyam and Malabar food</b>\n\nI plan the days with real places from open travel guides. I do not book anything, and you travel at your own risk.\n\nThis chat uses no AI and I keep nothing you write. Telegram keeps the chat itself. For a guide that talks, open the site.';
const open = (t = 'Open the site', u = SITE + '/plan') => ({ inline_keyboard: [[{ text: t, url: u }]] });
function answer(r) {
  const lines = P.tell(r).slice(0, 1).concat(r.see?.[0] ? [`${r.see[0].t}. ${r.see[0].why}`] : []), days = r.days.map((d, i) => `<b>Day ${i + 1}, ${esc(bare(r.bases[d.b].t))}</b>\n` + (d.slots.map(s => `${esc(s.w)}: ${esc(r.P[s.id].n)}`).join('\n') || 'Free'));
  let text = lines.map(esc).join('\n\n') + '\n'; for (const d of days) { if (text.length + d.length > 3700) { text += '\nThe rest is on the site.'; break; } text += '\n' + d + '\n'; }
  const link = `${SITE}/plan?w=${wish(r)}#t=${pack(bundle(r))}`, url = link.length < 2000 ? link : `${SITE}/plan?w=${wish(r)}`;
  return { text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: 'Open the trip and map', url }], [{ text: 'One day less', callback_data: 'd-1' }, { text: 'One day more', callback_data: 'd1' }], [{ text: 'Slower', callback_data: 'p-1' }, { text: 'Fuller', callback_data: 'p1' }]] } };
}
function reply(text) {
  if (/^\/(?:start|help)\b/.test(text)) return { text: HELLO, parse_mode: 'HTML', reply_markup: open() };
  if (/^\/privacy\b/.test(text)) return { text: 'What you write here is used to plan that trip and is not kept by this site. Telegram keeps the chat, and deleting it there removes it.', reply_markup: open('Terms and privacy', SITE + '/terms') };
  const spotted = G.spot(text); if (spotted && G.stops(spotted)) return { text: G.say(spotted) };
  const { who, rest } = F.people(text), s = P.read(rest);
  if (s.land && !s.q) { const r = P.make({ ...P.merge(null, s), who }); return r ? answer(r) : { text: 'There are not enough places there to build a trip. Try the whole country.' }; }
  if (s.want && !s.q) { const h = P.heat(s.want, s.part); if (h.n) return { text: `${h.n.toLocaleString('en')} places fit that. Most are in ${h.by.slice(0, 5).map(x => x[0]).join(', ')}.\n\nWrite it again with a country and how long, like: ${s.want.join(' and ')} in ${h.by[0]?.[0] || 'Japan'}, 5 days` }; }
  return { text: 'I can plan trips here, and the guide on the site can answer questions. To plan, write a country and what you want to do.', reply_markup: open('Ask the guide', `${SITE}/plan`) };
}
// Tells Telegram where to send messages, once for each running copy of the site.
let set = null, at = 0; const ready = () => { if (set && Date.now() - at < 6e5) return set; at = Date.now(); return set = (async () => { const me = await call('getMe'); const w = await call('getWebhookInfo'); if (w.url != SITE + '/api/telegram' || w.last_error_message?.includes('401')) await call('setWebhook', { url: SITE + '/api/telegram', secret_token: word(), allowed_updates: ['message', 'callback_query'], max_connections: 10 }); return me.username; })().catch(e => { set = null; throw e; }); };
module.exports = async (req, res) => {
  const out = (c, o) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  if (!T()) return out(200, { on: false }); if (req.method != 'POST') return ready().then(name => out(200, { on: true, name })).catch(e => { console.error('telegram:', e.message); out(200, { on: false }); });
  if (!knows(req.headers['x-telegram-bot-api-secret-token'])) return out(401, { error: 'who' });
  const u = req.body || {}, m = u.message, c = u.callback_query;
  try {
    if (c) { const row = c.message?.reply_markup?.inline_keyboard?.[0]?.[0]?.url, k = /^([dp])(-?1)$/.exec(c.data || ''); let a = null; try { a = JSON.parse(Buffer.from(new URL(row).searchParams.get('w'), 'base64url')); } catch { }
      await call('answerCallbackQuery', { callback_query_id: c.id }).catch(() => { });
      if (k && Array.isArray(a) && c.message.chat.type == 'private') { const n = +k[2], r = P.make({ land: String(a[0]), area: String(a[1]), days: Math.min(21, Math.max(1, +a[2] + (k[1] == 'd' ? n : 0))), month: +a[3] || 0, date: String(a[4]), pace: Math.min(3, Math.max(1, +a[5] + (k[1] == 'p' ? n : 0))), want: (Array.isArray(a[6]) ? a[6] : []).slice(0, 5).map(String) }); if (r) await call('editMessageText', { chat_id: c.message.chat.id, message_id: c.message.message_id, ...answer(r) }).catch(e => { if (!/not modified/.test(e.message)) throw e; }); } }
    else if (m?.chat?.type == 'private') await call('sendMessage', { chat_id: m.chat.id, ...(typeof m.text == 'string' ? reply(m.text.slice(0, 400)) : { text: 'I can only read text here. The guide on the site can listen to you.', reply_markup: open('Talk to the guide') }) });
  } catch (e) { console.error('telegram:', e.message); } // a second try by Telegram would only repeat the answer
  return out(200, { ok: true });
};
