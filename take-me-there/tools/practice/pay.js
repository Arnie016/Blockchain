// Practice Pay: a pretend payment company, on its own web address, so the booking side never holds a card.
// There is nowhere to type a card number, here or anywhere else: people choose between two pretend cards.
// It works the way real ones do. The app gets a reference to a saved card, which cannot pay for anything by itself. For each payment the
// person reads the business, the amount and the terms on this site and agrees here, and only then is there a pass. The pass works once,
// for that business and that exact amount.
const http = require('http'), { randomBytes, timingSafeEqual } = require('crypto');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), id = p => p + '_' + randomBytes(12).toString('hex');
const KINDS = { good: 'Practice card', refused: 'Practice card that the bank refuses' }, CAP = 200;

module.exports = ({ port, back, keep }) => {
  const HOST = `127.0.0.1:${port}`, BASE = `http://${HOST}`, APP = randomBytes(16).toString('hex'), SHOP = randomBytes(16).toString('hex'); // the two keys stay in the server
  const asks = new Map(), cards = new Map(), pays = new Map(), taken = [], given = [], put = (m, k, v) => { if (m.size >= CAP) m.delete(m.keys().next().value); m.set(k, v); return v; };
  const live = p => { if (p && ['waiting', 'approved'].includes(p.state) && Date.now() > p.until) { p.state = 'expired'; delete p.pass; } return p; };

  /* ---------- for the booking server and the business, with their keys ---------- */
  const api = {
    'cards/new': () => { const k = id('ask'); put(asks, k, { state: 'waiting', until: Date.now() + keep }); return { id: k, url: `${BASE}/save/${k}` }; },
    'cards/get': b => { const a = asks.get(b.id); return a ? { state: a.state == 'waiting' && Date.now() > a.until ? 'expired' : a.state, card: a.card, label: a.card && cards.get(a.card)?.label } : { state: 'gone' }; },
    'cards/has': b => ({ saved: cards.has(b.card) }),
    'cards/forget': b => { for (const p of pays.values()) if (p.card == b.card && ['waiting', 'approved'].includes(p.state)) { p.state = 'void'; delete p.pass; } return { gone: cards.delete(b.card) }; },
    'payments/new': b => { if (!cards.has(b.card)) return { error: 'no card' }; const k = id('pay'); put(pays, k, { state: 'waiting', card: b.card, business: String(b.business), amount: String(b.amount), what: String(b.what), terms: Array.isArray(b.terms) ? b.terms.slice(0, 5).map(r => [String(r[0]), String(r[1])]) : [['If you cancel', String(b.terms)]], until: Date.now() + keep }); return { id: k, url: `${BASE}/pay/${k}` }; },
    'payments/get': b => { const p = live(pays.get(b.id)); return p ? { state: p.state, pass: p.pass } : { state: 'gone' }; },
    'payments/void': b => { const p = live(pays.get(b.id)); if (p && ['waiting', 'approved'].includes(p.state)) { p.state = 'void'; delete p.pass; } return { state: p?.state }; }
  };
  function charge(b) { // the business sends the pass
    const p = live([...pays.values()].find(p => p.pass && p.pass === b.pass)); if (!p || p.state != 'approved') return { ok: false, why: 'pass' };
    if (p.business !== b.business || p.amount !== b.amount) return { ok: false, why: 'different' };
    delete p.pass; if (cards.get(p.card)?.kind != 'good') { p.state = 'refused'; return { ok: false, why: 'bank' }; }
    p.state = 'paid'; taken.push({ business: p.business, amount: p.amount }); return { ok: true, id: [...pays].find(x => x[1] == p)[0] };
  }
  const num = a => Number(String(a).replace('€', ''));
  function refund(b) { const p = pays.get(b.id); if (p?.state != 'paid' || !(num(b.amount) > 0 && num(b.amount) <= num(p.amount))) return { ok: false }; p.state = 'refunded'; given.push({ business: p.business, amount: b.amount }); return { ok: true }; } // once
  const shop = { charge, refund };

  /* ---------- for the person ---------- */
  const page = (t, b) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Practice Pay</title><style>body{font:17px/1.5 system-ui;margin:0;color:#14201c;background:#eaf3ee}main{max-width:440px;margin:40px auto;background:#fff;padding:28px;border-radius:6px;box-sizing:border-box}h1{font-size:27px;line-height:1.2;margin:18px 0 8px}p{margin:0 0 14px}.who{font-weight:700;color:#0b6b4a}.note{font-size:15px;color:#46564f}dl div{display:grid;grid-template-columns:7em 1fr;gap:12px;padding:8px 0;border-top:1px solid #d5e0da}dd{margin:0;font-weight:600}form:last-of-type{margin-bottom:18px}label{display:flex;gap:10px;margin:0 0 12px;align-items:flex-start}input{width:20px;height:20px;margin:3px 0 0;flex:none}button{font:inherit;font-weight:600;width:100%;padding:12px;margin:6px 0;border:1px solid #0b6b4a;border-radius:6px;background:#0b6b4a;color:#fff;cursor:pointer}.alt{background:#fff;color:#0b6b4a}@media(max-width:480px){main{margin:0;min-height:100vh;border-radius:0}}</style><main><p class="who">Practice Pay</p><h1>${t}</h1>${b}</main></html>`;
  const form = (at, inner) => `<form method="post" action="${at}">${inner}</form>`, NOTE = '<p class="note">A pretend payment company for practice. No real money or cards.</p>', dead = page('This page has run out', `<p>Go back to Take me there and start again.</p>${NOTE}`);
  const wallet = q => /(?:^|; )wallet=(\w+)/.exec(q.headers.cookie || '')?.[1];
  const saver = a => page('Save a card', `<p>Take me there wants to pay for bookings with a card you keep here.</p>${form(a, `<label><input type="radio" name="kind" value="good" required checked>${KINDS.good}</label><label><input type="radio" name="kind" value="refused">${KINDS.refused}</label><label><input type="checkbox" name="agree" value="yes" required><span>Take me there may ask me to pay with this card. I agree to each payment here first.</span></label><button name="do" value="save">Save this card</button>`)}${form(a, '<button class="alt" name="do" value="no">Don’t save</button>')}<p>Take me there and your assistant never get the card details. You can remove the card whenever you like.</p>${NOTE}`);
  const payer = (a, p) => page(`Pay ${esc(p.amount)}?`, `<dl><div><dt>To</dt><dd>${esc(p.business)}</dd></div><div><dt>For</dt><dd>${esc(p.what)}</dd></div>${p.terms.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}<div><dt>Card</dt><dd>${esc(cards.get(p.card)?.label)}</dd></div></dl>${form(a, `<button name="do" value="yes">Pay ${esc(p.amount)}</button><button class="alt" name="do" value="no">Don’t pay</button>`)}<p>This works once, for this business and this amount. A real payment company would ask for your fingerprint, face or a code from your bank here.</p>${NOTE}`);

  const server = http.createServer(async (q, s) => {
    const send = (c, b, t = 'text/html; charset=utf-8') => { s.statusCode = c; s.setHeader('Content-Type', t); s.end(b); }, go = () => { s.statusCode = 303; s.setHeader('Location', back); s.end(); };
    s.setHeader('Cache-Control', 'no-store'); s.setHeader('Referrer-Policy', 'same-origin'); s.setHeader('X-Frame-Options', 'DENY'); s.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
    if (q.headers.host != HOST) return send(403, 'No'); let body = ''; if (q.method == 'POST') for await (const c of q) if ((body += c).length > 5000) return send(413, 'Too long');
    const at = q.url.split('?')[0], call = /^\/api\/([a-z/]+)$/.exec(at)?.[1];
    if (call) { // never from a browser: a page cannot know the keys
      const k = Buffer.from(String(q.headers['x-key'] || '')), is = w => k.length == w.length && timingSafeEqual(k, Buffer.from(w)); let b; try { b = JSON.parse(body); } catch { } if (!b || typeof b != 'object') return send(400, '{}', 'application/json');
      const f = Object.hasOwn(shop, call) ? is(SHOP) && shop[call] : is(APP) && Object.hasOwn(api, call) && api[call]; return f ? send(200, JSON.stringify(f(b)), 'application/json') : send(401, '{}', 'application/json');
    }
    const m = /^\/(save|pay)\/(\w+)$/.exec(at); if (!m) return send(404, dead); const mine = wallet(q), f = new URLSearchParams(body), act = f.get('do');
    if (q.method == 'POST' && q.headers.origin != BASE) return send(403, dead); // only from this page, not from another site
    if (m[1] == 'save') {
      const a = asks.get(m[2]); if (!a || a.state != 'waiting' || Date.now() > a.until) return send(410, dead); if (q.method != 'POST') return send(200, saver(at));
      if (act == 'no') { a.state = 'declined'; return go(); } const kind = f.get('kind'); if (act != 'save' || f.get('agree') != 'yes' || !Object.hasOwn(KINDS, kind)) return send(400, saver(at));
      const w = mine || randomBytes(16).toString('hex'), c = id('card'); put(cards, c, { kind, label: KINDS[kind], wallet: w }); Object.assign(a, { state: 'saved', card: c }); s.setHeader('Set-Cookie', `wallet=${w}; HttpOnly; SameSite=Lax; Path=/`); return go();
    }
    const p = live(pays.get(m[2])); if (!p || p.state != 'waiting' || !cards.has(p.card)) return send(410, dead);
    if (cards.get(p.card).wallet !== mine) return send(403, page('Not your card', `<p>Open this in the browser where you saved the card.</p>${NOTE}`)); // the link alone cannot pay
    if (q.method != 'POST') return send(200, payer(at, p)); if (act == 'no') p.state = 'declined'; else if (act == 'yes') { p.state = 'approved'; p.pass = id('pass'); } else return send(400, payer(at, p)); go();
  });
  const ask = key => async (path, b = {}) => { const r = await fetch(`${BASE}/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Key': key }, body: JSON.stringify(b), signal: AbortSignal.timeout(5000) }); if (!r.ok) throw Error('Practice Pay said ' + r.status); return r.json(); };
  return { app: ask(APP), charge: b => ask(SHOP)('charge', b), refund: b => ask(SHOP)('refund', b), taken, given, server, listen: () => new Promise(r => server.listen(port, '127.0.0.1', r)) };
};
