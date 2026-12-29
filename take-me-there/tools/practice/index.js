// Practice bookings: an assistant asks over MCP, a robot browser fills in the form, and a person decides twice.
// It runs only on this machine (PRACTICE=1 node tools/serve.js). The businesses are made up, the traveller is made up, no AI is
// called, nothing leaves the machine, and nothing here is part of the published site.
//   1. The assistant calls practice_booking. Nothing opens yet. It gets a link for the person.
//   2. The person reads the request and lets the robot start. The robot fills in the form and stops before the last button.
//   3. The person sees the page, the price and the terms, and books or not. If either has changed by then, they are asked again.
//   4. If the business wants paying now, the person agrees to that one payment at the payment company (pay.js). Cards are kept there.
const fs = require('fs'), path = require('path'), { randomBytes, timingSafeEqual } = require('crypto');
const SHOPS = {
  tea: { name: 'Practice Tea House', what: 'A tea tasting', each: 18, terms: 'Free to cancel until 24 hours before.' },
  cooking: { name: 'Practice Cooking Class', what: 'A half-day class', each: 40, terms: 'No refund after booking.', rises: 6 }, // its price goes up while the person is thinking
  boat: { name: 'Practice Boat Trip', what: 'A morning on the water', each: 25, terms: 'Free to cancel until the day before.', full: true },
  walk: { name: 'Practice Night Walk', what: 'A guided walk after dark', each: 30, terms: 'Half back if you cancel a day before.', pays: true }, // these two are paid for when you book
  kayak: { name: 'Practice Kayak Tour', what: 'Two hours by kayak', each: 50, terms: 'No refund after booking.', pays: true, rises: 5 }
};
const GUEST = { name: 'Practice Guest', email: 'guest@example.com' }, KEEP = 10 * 60e3, MOST = 50;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const today = () => new Date().toISOString().slice(0, 10), real = d => /^20\d\d-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d + 'T12:00Z')) && new Date(d + 'T12:00Z').toISOString().slice(0, 10) == d;

module.exports = ({ port, launch, keep = KEEP }) => {
  const BASE = `http://localhost:${port}`, all = new Map(), ledger = [], seen = {}, pay = require('./pay.js')({ port: port + 1, back: `http://localhost:${port}/practice/approve`, keep });
  let card = null; // { ref, label }: a reference to the saved card, never the card. One person uses this machine, so there is one.

  /* ---------- the made-up businesses: a plain website with a form in three steps ---------- */
  const total = (k, n) => (SHOPS[k].each + (SHOPS[k].rises && seen[k] ? SHOPS[k].rises : 0)) * n;
  const shell = (s, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${s.name}</title><style>body{font:17px/1.5 system-ui;max-width:560px;margin:32px auto;padding:0 20px;color:#173029}h1{font-size:30px}label{display:block;margin:12px 0}input{font:inherit;display:block;padding:8px;width:100%;box-sizing:border-box}button{font:inherit;padding:10px 18px;background:#1d6b57;color:#fff;border:0;border-radius:6px}</style><p>A made-up business for practice</p><h1>${s.name}</h1>${body}</html>`;
  const money = n => `€${n.toFixed(2)}`;
  async function shop(k, step, v) {
    const s = SHOPS[k], n = Math.min(20, Math.max(1, Math.round(+v.people || 1))), hid = o => Object.entries(o).map(([a, b]) => `<input type="hidden" name="${a}" value="${esc(b)}">`).join('');
    if (step == 'details') return s.full ? shell(s, `<p id="full">Sorry, we are full on ${esc(v.date)}.</p>`) : shell(s, `<form method="post" action="/practice/shop/${k}/review">${hid({ date: v.date, time: v.time, people: n })}<label>Name<input name="name" required></label><label>Email<input name="email" type="email" required></label><button>Review</button></form>`);
    if (step == 'review') { const t = total(k, n); return shell(s, `<h2>Check your booking</h2><p>${s.what}, ${esc(v.date)} at ${esc(v.time)}, ${n} ${n == 1 ? 'person' : 'people'}</p><p>${esc(v.name)}, ${esc(v.email)}</p><p>Total <b id="total">${money(t)}</b></p><p id="terms">${s.terms}</p><form method="post" action="/practice/shop/${k}/confirm">${hid({ date: v.date, time: v.time, people: n, name: v.name, email: v.email, total: t })}${s.pays ? '<label>One-time payment pass<input name="pass" required autocomplete="off"></label>' : ''}<button id="confirm">Confirm booking</button></form>`); }
    if (step == 'confirm') { if (+v.total != total(k, n)) return shell(s, '<p id="moved">The price has changed. Start again.</p>'); if (s.pays && !(await pay.charge({ pass: String(v.pass || ''), business: s.name, amount: money(+v.total) })).ok) return shell(s, '<p id="unpaid">The payment did not go through. Nothing is booked.</p>'); const ref = 'PRACTICE-' + randomBytes(3).toString('hex').toUpperCase(); ledger.push({ ref, shop: k, date: v.date, people: n, total: +v.total }); return shell(s, `<p>Booked. Your reference is <b id="ref">${ref}</b>.</p>`); }
    return shell(s, `<p>${s.what}. €${s.each} each.</p><form action="/practice/shop/${k}/details"><label>Date<input name="date" type="date" required></label><label>Time<input name="time" type="time" required></label><label>People<input name="people" type="number" min="1" max="20" required></label><button>See if there is room</button></form>`);
  }

  /* ---------- the robot: a real browser on this machine, with fixed steps and no AI ---------- */
  // It can only open the business it was sent to. Unless `book` holds what the person agreed to, the last request is blocked on the
  // way out, so a mistake in the steps still books nothing.
  async function robot(b, book, pass) {
    const at = `${BASE}/practice/shop/${b.shop}`, say = t => b.log.push(t); let br, pressed = false;
    try {
      br = await launch(); const x = await br.newContext({ viewport: { width: 760, height: 620 }, acceptDownloads: false, serviceWorkers: 'block' }), p = await x.newPage(); p.setDefaultTimeout(8000);
      let may = false; await x.route('**/*', r => { const u = r.request().url().split('?')[0]; return (u == at || u.startsWith(at + '/')) && (may || !u.endsWith('/confirm')) ? r.continue() : r.abort(); });
      say(book ? 'Opened their site again' : 'Opened their site'); await p.goto(at);
      await p.fill('[name=date]', b.date); await p.fill('[name=time]', b.time); await p.fill('[name=people]', String(b.people)); await p.click('button'); say('Chose the date, time and number of people');
      if (await p.locator('#full').count()) return { state: 'full' };
      await p.fill('[name=name]', b.guest.name); await p.fill('[name=email]', b.guest.email); await p.click('button'); say('Filled in the name and email');
      const offer = { total: line(await p.textContent('#total'), 30), terms: line(await p.textContent('#terms'), 200) }, shot = 'data:image/jpeg;base64,' + (await p.screenshot({ type: 'jpeg', quality: 70 })).toString('base64');
      if (!book) { say('Stopped before the last button'); return { state: 'ready', offer, shot }; }
      if (offer.total != book.total || offer.terms != book.terms) { say('The price or terms had changed, so it stopped'); return { state: 'ready', offer, shot, was: book }; }
      if (SHOPS[b.shop].pays) await p.fill('[name=pass]', pass || ''); may = true; pressed = true; await p.click('#confirm'); await p.waitForSelector('#ref, #unpaid, #moved'); if (await p.locator('#unpaid').count()) return { state: 'unpaid' }; if (await p.locator('#moved').count()) return { state: 'failed' }; const ref = line(await p.textContent('#ref'), 40); say('Pressed the last button, as you asked'); return { state: 'booked', ref };
    } catch (e) { console.error('practice robot:', String(e.message).split('\n')[0]); return { state: pressed ? 'unsure' : 'failed' }; } // after the last button it is never tried again by itself
    finally { await br?.close().catch(() => { }); }
  }
  const drop = async b => { const p = b.pay; b.pay = null; if (p) return (await pay.app('payments/void', { id: p.id }).catch(() => ({}))).state; }; // a pass that was not used stops working
  const run = async (b, book, pass) => { b.state = book ? 'booking' : 'preparing'; const r = await robot(b, book, pass); if (b.pay) b.paid = (await drop(b)) == 'paid'; Object.assign(b, { was: undefined }, r); if (r.state == 'ready') b.until = Date.now() + keep; seen[b.shop] = r.state == 'ready'; };
  const fresh = b => { if (b && ['waiting', 'ready', 'paying'].includes(b.state) && Date.now() > b.until) { drop(b); b.state = 'expired'; seen[b.shop] = false; } return b; };

  /* ---------- what the person can do, on the page only ---------- */
  const own = (id, key) => { const b = fresh(all.get(String(id))), k = Buffer.from(String(key || '')); return b && k.length == b.key.length && timingSafeEqual(k, Buffer.from(b.key)) ? b : null; };
  const show = b => ({ state: b.state, place: SHOPS[b.shop].name, what: SHOPS[b.shop].what, date: b.date, time: b.time, people: b.people, guest: b.guest, offer: b.offer, was: b.was, shot: b.shot, ref: b.ref, log: b.log, until: b.until, pays: !!SHOPS[b.shop].pays, card: SHOPS[b.shop].pays ? card?.label : undefined, paid: b.paid, go: b.state == 'paying' ? b.pay?.url : undefined });
  // Coming back from the payment company proves nothing, so the server asks it what the person decided.
  async function look(b) {
    if (b.saving) { const a = await pay.app('cards/get', { id: b.saving }); if (a.state == 'saved') card = { ref: a.card, label: a.label }; if (a.state != 'waiting') b.saving = null; }
    if (b.state != 'paying' || !b.pay?.id) return; const p = await pay.app('payments/get', { id: b.pay.id }); if (b.state != 'paying') return;
    if (p.state == 'approved') { b.log.push('You agreed to the payment at Practice Pay'); run(b, b.offer, p.pass); } else if (p.state != 'waiting') { b.pay = null; b.state = p.state == 'declined' ? 'declined' : 'expired'; seen[b.shop] = false; }
  }
  async function act(b, o) {
    if (o.do == 'look') { await look(b); return 200; }
    if (o.do == 'card' && b.state == 'ready' && SHOPS[b.shop].pays) { const a = await pay.app('cards/new'); b.saving = a.id; return a.url; }
    if (o.do == 'forget' && card && !['paying', 'booking'].includes(b.state)) { const c = card; card = null; await pay.app('cards/forget', { card: c.ref }); return 200; }
    if (o.do == 'pay' && b.state == 'ready' && SHOPS[b.shop].pays && card) {
      if (o.total !== b.offer.total || o.terms !== b.offer.terms) return 409; b.state = 'paying'; b.pay = {};
      try { const n = b.people, p = await pay.app('payments/new', { card: card.ref, business: SHOPS[b.shop].name, amount: b.offer.total, terms: b.offer.terms, what: `${SHOPS[b.shop].what}, ${b.date} at ${b.time}, ${n} ${n == 1 ? 'person' : 'people'}` }); if (p.error) { card = null; throw Error(p.error); } b.pay = p; return p.url; } catch { b.state = 'ready'; b.pay = null; return 409; }
    }
    if (o.do == 'no' && ['waiting', 'ready', 'paying'].includes(b.state)) { drop(b); b.state = 'declined'; seen[b.shop] = false; return 200; }
    if (o.do == 'fill' && b.state == 'waiting') { b.guest = { name: line(o.name, 60) || GUEST.name, email: GUEST.email }; run(b); return 200; }
    if (o.do == 'book' && b.state == 'ready' && !SHOPS[b.shop].pays) { if (o.total !== b.offer.total || o.terms !== b.offer.terms) return 409; run(b, b.offer); return 200; } // only what was on their screen
    return 409;
  }

  /* ---------- what the assistant can do: ask, and hear how it went ---------- */
  const out = (t, o) => ({ content: [{ type: 'text', text: t }], structuredContent: o }), sorry = t => ({ content: [{ type: 'text', text: t }], isError: true });
  const TELL = { waiting: 'Waiting for the traveller to open the link and decide.', preparing: 'The traveller agreed. The robot is filling in the form.', ready: 'The form is filled in and nothing is booked. The traveller has to look at the price and decide on the page.', paying: 'The traveller is deciding about the payment at the payment company. Nothing is booked.', unpaid: 'The payment was refused. Nothing was booked. The traveller can choose another card and ask again.', booking: 'The traveller agreed to the price. The robot is pressing the last button.', booked: 'The practice booking is made.', declined: 'The traveller said no. Nothing was booked. Do not ask again unless they bring it up.', expired: 'Nobody decided in time. Nothing was booked.', full: 'There is no room that day. Nothing was booked. Offer another day.', failed: 'The robot could not finish. Nothing was booked.', unsure: 'The last button was pressed and no answer came back. It may be booked. Do not try again: the traveller should ask the business first.' };
  const TOOLS = [
    { name: 'practice_booking', title: 'Ask for a practice booking', annotations: { title: 'Ask for a practice booking', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      description: 'A rehearsal with made-up businesses. Writes down a booking request and returns a link. Nothing opens and nothing is booked until the traveller agrees on that page, twice. You cannot agree for them: give them the link and wait. Never ask for their name, email, phone or card here.',
      inputSchema: { type: 'object', additionalProperties: false, required: ['business', 'date', 'time', 'people'], properties: { business: { type: 'string', enum: Object.keys(SHOPS), description: Object.entries(SHOPS).map(([k, s]) => `${k}: ${s.name}`).join(', ') }, date: { type: 'string', description: 'YYYY-MM-DD' }, time: { type: 'string', description: 'HH:MM, 24 hours' }, people: { type: 'integer', minimum: 1, maximum: 20 } } },
      run: a => { const n = +a.people; if (!Object.hasOwn(SHOPS, String(a.business))) return sorry('The practice businesses are ' + Object.keys(SHOPS).join(', ') + '.'); if (!real(String(a.date)) || a.date < today()) return sorry('Give a date from today on, as YYYY-MM-DD.'); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)) return sorry('Give a time as HH:MM.'); if (!Number.isInteger(n) || n < 1 || n > 20) return sorry('Between 1 and 20 people.');
        for (const [k, b] of all) if (all.size >= MOST && !['preparing', 'booking', 'paying'].includes(b.state)) all.delete(k); if (all.size >= MOST) return sorry('Too many requests are open.');
        const id = randomBytes(6).toString('hex'), key = randomBytes(16).toString('hex'); all.set(id, { key, shop: a.business, date: a.date, time: a.time, people: n, guest: GUEST, state: 'waiting', until: Date.now() + keep, log: [] });
        const link = `${BASE}/practice/approve#${id}.${key}`; return out(`Nothing is booked. Give the traveller this link so they can read the request and decide: ${link}\nThen call practice_booking_status with ${id}.`, { request: id, state: 'waiting', booked: false, link }); } },
    { name: 'practice_booking_status', title: 'How a practice booking went', annotations: { title: 'How a practice booking went', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      description: 'Says where a practice booking stands. Say that something is booked only when "booked" is true.', inputSchema: { type: 'object', additionalProperties: false, required: ['request'], properties: { request: { type: 'string' } } },
      run: a => { const b = fresh(all.get(String(a.request))); if (!b) return sorry('There is no such request.'); const o = { request: String(a.request), state: b.state, booked: b.state == 'unsure' ? 'unknown' : b.state == 'booked', price: b.offer?.total, cancelling: b.offer?.terms, reference: b.ref, practice: true }; return out(TELL[b.state] + (b.offer ? ` Price shown: ${b.offer.total}. ${b.offer.terms}` : '') + (b.ref ? ` Reference: ${b.ref}.` : ''), o); } }
  ];

  /* ---------- the pages ---------- */
  const file = (s, f, t) => { s.setHeader('Content-Type', t); s.end(fs.readFileSync(path.join(__dirname, f))); };
  async function serve(q, s, p) {
    s.setHeader('Cache-Control', 'no-store'); s.setHeader('Referrer-Policy', 'no-referrer'); s.setHeader('X-Frame-Options', 'DENY'); const bad = c => { s.statusCode = c; s.setHeader('Content-Type', 'application/json'); s.end('{}'); return true; };
    if (q.headers.host != `localhost:${port}`) return bad(403);
    let body = ''; if (q.method == 'POST') for await (const c of q) if ((body += c).length > 5000) return bad(413);
    const m = /^\/practice\/shop\/(\w+)(?:\/(details|review|confirm))?$/.exec(p);
    if (m && Object.hasOwn(SHOPS, m[1])) { if (q.method != (/review|confirm/.test(m[2]) ? 'POST' : 'GET')) return bad(405); s.setHeader('Content-Type', 'text/html; charset=utf-8'); s.end(await shop(m[1], m[2], Object.fromEntries(q.method == 'POST' ? new URLSearchParams(body) : new URL(q.url, BASE).searchParams))); return true; }
    if (p == '/practice/approve') return file(s, 'approve.html', 'text/html; charset=utf-8'), true;
    if (p == '/practice/approve.js') return file(s, 'approve.js', 'text/javascript'), true;
    if (p == '/practice/ledger') { s.setHeader('Content-Type', 'application/json'); s.end(JSON.stringify(ledger)); return true; }
    if (p == '/practice/decide' && q.method == 'POST') { // from our own page only, not from another site open in the same browser
      if (q.headers.origin != BASE || !/^application\/json/.test(q.headers['content-type'] || '')) return bad(403); let o; try { o = JSON.parse(body); } catch { } if (!o || typeof o != 'object') return bad(400);
      const b = own(o.id, o.key); if (!b) return bad(404); let r; try { r = await act(b, o); } catch (e) { console.error('practice pay:', e.message); return bad(502); } s.statusCode = typeof r == 'string' ? 200 : r; s.setHeader('Content-Type', 'application/json'); s.end(JSON.stringify({ ...show(b), ...(typeof r == 'string' ? { go: r } : {}) })); return true;
    }
    return bad(404);
  }
  return { TOOLS, serve, pay };
};
