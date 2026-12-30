// Checking and booking, with a person in charge. Nothing starts until the traveller has read what will be done and pressed approve.
// Two agents can work on a business's own website. Our own only looks: it reads hours, prices and room for the day and shows every
// step (api/look.js). The other one fills in the form and stops before paying; then the same browser is theirs (api/book.js).
import { did } from '/count.js';
import { $, $$, esc, toast } from '/app.js';
import { V, say, hush, silent, ear } from '/voice.js';
import { which, yes, no } from '/hands.js';
import { status } from '/steps.js';
const post = o => fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }, long = d => new Date(d + 'T12:00Z').toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const me = { get: () => { try { return JSON.parse(sessionStorage.tmtme || '{}'); } catch { return {}; } }, set: o => { try { sessionStorage.tmtme = JSON.stringify(o); } catch { } } }; // name and email: this tab only, gone when it closes
// What the agent reports as it goes, in words. Anything it does not recognise is counted as ordinary work.
const SAY = [[/browser\.(ready|reattached)/, 'Opened a browser'], [/browser\.released/, 'Closed the browser'], [/tool|action|step/, 'Worked on the page'], [/model|llm|message|reason/, 'Read the page and decided what to do'], [/fail|error/, 'Hit a problem and is trying another way']];

export async function book({ X, P, save, done, setDate, asked = '', only = '', mark = () => { } }) {
  const d = document.createElement('dialog'); d.className = 'bk'; d.setAttribute('aria-label', 'Check and book'); document.body.append(d);
  let on = false, eyes = false, timer = 0, run = null, over = false, quit = null; await Promise.all([fetch('/api/book').then(r => r.json()).then(o => { on = o.on; }).catch(() => { }), fetch('/api/look').then(r => r.json()).then(o => { eyes = o.on; }).catch(() => { })]);
  // Hands-free: say which stop, hear what will happen, say yes. A run never starts on anything but a clear yes or a press.
  let talk = false, hear = null; const was = V.idle, tell = (v, next, k) => { if (!talk) return; hush(); hear = next || null; say({ v, k }); };
  const E = ear({ el: () => $('[data-talk]', d), box: () => $('.heard', d), live: () => !over, toast, done: t => { const h = $('.heard', d); if (h) h.value = t; hear?.(t); } });
  V.idle = () => { if (talk && hear && !over && !E.on && document.visibilityState == 'visible') E.start(); };
  const quiet = () => { talk = false; hear = null; hush(); E.stop(); };
  const pick = t => { if (no(t)) { quiet(); return toast('Stopped listening'); } const L = list().filter(x => x.p.u), i = which(t, L.map(x => x.p.n)); if (i < 0) return tell('I did not find that on your trip. Say the name of a stop.', pick); if (!L[i].date) return tell('First choose the day your trip starts, on the screen.'); if (!eyes) return tell('The agent is not available right now.'); agree(L[i]); };
  const mic = () => eyes ? `<div class="talk"><button type="button" class="btn alt" data-talk aria-pressed="false">Say it instead</button><input class="heard" readonly aria-label="What you said" placeholder="Try: check the first museum"></div>` : '';
  d.addEventListener('click', e => { if (!e.target.closest('[data-talk]')) return; e.stopImmediatePropagation(); if (E.on || !silent()) return quiet(); talk = true; if (!hear) hear = pick; E.start(); }, true);
  const shut = async () => { clearTimeout(timer); if (run && !run.closed) { run.closed = true; post({ do: 'stop', ticket: run.ticket }).catch(() => { }); } };
  d.addEventListener('close', () => { over = true; quiet(); V.idle = was; quit?.abort(); shut(); d.remove(); done(); });
  addEventListener('pagehide', () => { if (run && !run.closed) navigator.sendBeacon?.('/api/book', new Blob([JSON.stringify({ do: 'stop', ticket: run.ticket })], { type: 'application/json' })); }, { once: true });
  const list = () => X.plan.days.flatMap((x, i) => x.slots.map(s => ({ p: P(s.id), w: s.w, d: i, date: x.date }))).filter(x => x.p.u || x.p.e || x.p.f);
  const letter = x => { const m = me.get(), t = `Hello,\n\nDo you have room for ${X.people} ${X.people == 1 ? 'person' : 'people'}${x.date ? ` on ${long(x.date)}` : ''}${x.w ? `, ${x.w.toLowerCase()}` : ''}? Please tell me the price, the times and how to reserve.\n\nThank you${m.name ? '\n' + m.name : ''}`; return `mailto:${encodeURIComponent(x.p.e).replace(/%40/g, '@')}?subject=${encodeURIComponent('Do you have room' + (x.date ? ' on ' + long(x.date) : '') + '?')}&body=${encodeURIComponent(t)}`; };
  const top = (h, s) => `<header><div><h2>${h}</h2>${s ? `<p class="soft">${s}</p>` : ''}</div><button class="x" data-x aria-label="Close">×</button></header>`;

  // One stop: what is known, and the ways to reach the business. "Booked" is only ever something the traveller writes down.
  function single() {
    const x = X.plan.days.flatMap((y, i) => y.slots.map(s => ({ p: P(s.id), w: s.w, d: i, date: y.date }))).find(y => y.p.id == only); if (!x) { only = ''; return first(); } const p = x.p, m = X.marks[p.id], st = status(p, m), h = p.u && host(p.u);
    d.innerHTML = top(esc(p.n), `Day ${x.d + 1}, ${esc(x.w.toLowerCase())}${x.date ? ', ' + long(x.date) : ''}, ${X.people} ${X.people == 1 ? 'person' : 'people'}`) + `<div class="bkb"><p class="stt big s-${st.k}">${esc(st.t)}.</p>${p.r ? `<p>${esc(String(p.r).slice(0, 160))}<small class="soft blk">Written down by travellers. It is not today’s price.</small></p>` : ''}${p.h ? `<p>${esc(String(p.h).slice(0, 160))}<small class="soft blk">Listed hours. Check them before you go.</small></p>` : ''}
      ${x.date ? '' : `<label class="need">Which day does the trip start? <input type="date" data-day min="${new Date().toISOString().slice(0, 10)}"></label>`}
      <div class="ways1">${p.u ? `<a class="btn big" data-ext="site" href="${esc(p.u)}" target="_blank" rel="noopener">Check on their site</a><small>You leave Take me there and open ${esc(h)}.</small>` : ''}${p.e ? `<a class="btn${p.u ? ' alt' : ''} big" data-ext="mail" href="${esc(letter(x))}">Write to them</a><small>Opens your own email app with a message you can change. Nothing is sent from here.</small>` : ''}${p.f ? `<a class="btn${p.u || p.e ? ' alt' : ''} big" data-ext="call" href="tel:${esc(String(p.f).replace(/[^\d+]/g, ''))}">Call ${esc(p.f)}</a>` : ''}${eyes && p.u ? `<button class="btn alt big" data-see1${x.date ? '' : ' disabled'}>Let the agent read their site</button><small>${x.date ? 'It only looks. It cannot reserve or pay.' : 'Choose a day first.'}</small>` : ''}${on && p.u ? `<button class="btn alt big" data-go1${x.date ? '' : ' disabled'}>Let the agent fill in their form</button><small>It stops before paying. You approve first.</small>` : ''}</div>
      <div class="own"><p>${m?.k == 'you' ? 'You wrote down that this is booked. Take me there did not check it.' : 'Already booked it with them yourself?'}</p><button class="btn alt" data-own>${m?.k == 'you' ? 'It is not booked' : 'I booked this myself'}</button></div><p class="soft">Contact details come from travellers and can be out of date. Check that the site belongs to the business before you type anything into it. No fee is added and this site earns nothing.</p><button class="link" data-all>Check other stops</button></div>`;
    d.onchange = e => { if ('day' in e.target.dataset && e.target.value) { setDate(e.target.value); single(); } };
    d.onclick = e => { const b = e.target.closest('[data-x],[data-ext],[data-see1],[data-go1],[data-own],[data-all]'); if (!b) return; const k = b.dataset; if ('x' in k) return d.close(); if (k.ext) { mark(p.id, { k: 'link', t: { site: 'You opened their site', mail: 'You started a message', call: 'You opened their number' }[k.ext] }); return setTimeout(() => { if (d.isConnected) single(); }, 50); } if ('see1' in k) return agree(x); if ('go1' in k) return approve(x); if ('all' in k) { only = ''; return first(); }
      if (m?.k == 'you') { delete X.marks[p.id]; delete X.book[p.id]; save(); } else { mark(p.id, { k: 'you' }); X.book[p.id] = `You marked this booked on ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' })}`; save(); } single(); };
  }
  function first() {
    if (only) return single(); hear = pick;
    const t = X.plan, L = list(), days = [...new Set(L.map(x => x.d))];
    d.innerHTML = top('Check and book', on ? 'Pick a stop. The agent opens their own website, looks for your date and fills in the form. You approve before it starts, and you pay yourself.' : eyes ? 'Pick a stop. An agent opens their own website, reads what it says about your day and shows you every step. You book with them yourself, and no fee is added.' : 'Each stop opens the business itself. Nobody sits in between and no fee is added.')
      + `<div class="bkb">${mic()}${t.ask.date ? '' : `<label class="need">Which day does the trip start? <input type="date" data-day min="${new Date().toISOString().slice(0, 10)}"></label>`}
      ${days.map(i => `<section><h3>Day ${i + 1}${L.find(x => x.d == i).date ? ', ' + long(L.find(x => x.d == i).date) : ''}</h3><ul>${L.map((x, n) => x.d != i ? '' : `<li><div><b>${esc(x.p.n)}</b><small>${esc([x.w, x.p.r].filter(Boolean).join(', ')).slice(0, 110)}</small><small class="stt s-${status(x.p, X.marks[x.p.id]).k}">${esc(status(x.p, X.marks[x.p.id]).t)}</small></div><span class="acts">${eyes && x.p.u ? `<button class="btn" data-see="${n}"${x.date ? '' : ' disabled'}>Check their site for me</button>` : ''}${on && x.p.u ? `<button class="btn alt" data-go="${n}"${x.date ? '' : ' disabled'}>Fill in their form</button>` : ''}${x.p.u ? `<a class="btn${on || eyes ? ' alt' : ''}" data-ext1="${esc(x.p.id)}" href="${esc(x.p.u)}" target="_blank" rel="noopener">Open their site</a>` : ''}${x.p.e ? `<a class="btn alt" href="${esc(letter(x))}">Write to them</a>` : ''}${x.p.f ? `<a class="link" href="tel:${esc(String(x.p.f).replace(/[^\d+]/g, ''))}">${esc(x.p.f)}</a>` : ''}</span></li>`).join('')}</ul></section>`).join('') || '<p>None of these stops lists a website, email or phone. Open one to search for it.</p>'}
      <p class="soft">Contact details were written down by travellers and can be out of date. Check that a site belongs to the business before you type anything into it.</p></div>`;
    d.onchange = e => { if ('day' in e.target.dataset && e.target.value) { setDate(e.target.value); first(); } };
    d.onclick = e => { const z = e.target.closest('[data-ext1]'); if (z) return mark(z.dataset.ext1, { k: 'link', t: 'You opened their site' }); const b = e.target.closest('[data-x],[data-go],[data-see]'); if (!b) return; 'x' in b.dataset ? d.close() : b.dataset.see ? agree(L[b.dataset.see]) : approve(L[b.dataset.go]); };
  }

  // Our own agent. It only looks, so it needs no name and no email.
  function agree(x) {
    const h = host(x.p.u); d.classList.remove('wide');
    d.innerHTML = top('Check their site', esc(x.p.n)) + `<div class="bkb"><div class="deal"><p>An agent <b>will</b> open <b>${esc(h)}</b> and look for opening hours, prices and room for <b>${X.people} ${X.people == 1 ? 'person' : 'people'}</b> on <b>${esc(long(x.date))}</b>. It may press buttons and pick your date to see what is free.</p><p>It <b>will not</b> type your name, email or phone, reserve, sign in or pay. It cannot: those buttons and fields are locked for it.</p></div><p class="soft">It takes about half a minute and you see each page it opens. An AI reads the pages and can be wrong, so it shows the words it relies on. You can do this five times a day.</p><div class="acts"><button class="btn" data-start>Start</button><button class="link" data-back>Go back</button></div>${mic()}</div>`;
    const go = t => no(t) ? (first(), tell('All right, I did not start. Which stop shall I check?', pick)) : yes(t) ? see(x) : tell('Say yes to start, or no to go back.', go);
    hear = go; tell(`I will open the website of ${x.p.n} and look for ${long(x.date)}, for ${X.people} ${X.people == 1 ? 'person' : 'people'}. I only look, and I book nothing. Shall I start?`, go);
    d.onchange = null; d.onclick = e => { const b = e.target.closest('[data-x],[data-back],[data-start]'); if (!b) return; 'x' in b.dataset ? d.close() : 'back' in b.dataset ? first() : see(x); };
  }
  const ROOM = { yes: 'There was room', no: 'No room that day', not_shown: 'Room is not shown online' }, OPEN = { yes: 'Open that day', no: 'Closed that day', unclear: 'The site does not say if it is open' };
  async function see(x) {
    d.classList.add('wide'); quit = new AbortController(); hear = null; E.stop(); tell('Opening their website now.');
    d.innerHTML = top(esc(x.p.n), `${esc(host(x.p.u))}, ${esc(long(x.date))}, ${X.people} ${X.people == 1 ? 'person' : 'people'}`) + `<div class="bkl"><div class="bks"><p class="now" role="status">Starting</p><ol></ol><div class="ans"></div><div class="acts"><button class="btn alt" data-back>Stop</button></div></div><div class="bkv shots"><div class="bw"><p><span>${esc(host(x.p.u))}</span></p><div class="skel">Their page appears here</div></div></div></div>`;
    const ol = $('.bks ol', d), now = $('.now', d), acts = $('.bks .acts', d); let got = null, id = '';
    d.onclick = async e => { const b = e.target.closest('[data-x],[data-back],[data-again],[data-vote]'); if (!b) return; const h = b.dataset; if ('x' in h) return d.close(); if (h.vote) { b.closest('.vote').innerHTML = 'Thank you. That is how it gets better.'; return void fetch('/api/look', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'verdict', id, v: h.vote }) }).catch(() => { }); } quit?.abort(); 'again' in h ? see(x) : (d.classList.remove('wide'), first()); };
    const fail = (v, again) => { tell(v + ' Which other stop shall I check?', pick); now.textContent = v; acts.innerHTML = `<a class="btn" href="${esc(x.p.u)}" target="_blank" rel="noopener">Open their site</a>${again ? '<button class="btn alt" data-again>Try again</button>' : ''}<button class="link" data-back>Back to the list</button>`; };
    try {
      did('site_checked', X.plan.ask.land); const r = await fetch('/api/look', { method: 'POST', signal: quit.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sid: X.sid, lang: V.lang, c: X.plan.ask.land, id: x.p.id, date: x.date, people: X.people, family: X.fam }) });
      if (!r.ok) return fail({ 429: 'You have used today’s five checks. Open their site yourself, or come back tomorrow.', 400: 'The agent needs a day from today on, and a website that is in the guide.', 503: 'The agent is not available right now.' }[r.status] || 'The agent did not start.', r.status >= 500);
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (; ;) { const { value, done: end } = await rd.read(); if (end) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let o; try { o = JSON.parse(l); } catch { continue; }
        if (o.t == 'step') { if (now.dataset.v) ol.insertAdjacentHTML('beforeend', `<li>${esc(now.dataset.v)}</li>`); now.dataset.v = now.textContent = o.v; }
        else if (o.t == 'shot') $('.bw', d).innerHTML = `<p><span>${esc(String(o.u || '').replace(/^https?:\/\/(www\.)?/, '').slice(0, 90))}</span></p><img alt="The page the agent is looking at" src="data:image/jpeg;base64,${o.v}">`;
        else if (o.t == 'answer') { got = o; id = o.id || ''; } else if (o.t == 'none') { fail(o.v, o.why == 'lost' || o.why == 'down'); got = 0; } } }
    } catch (e) { if (e.name == 'AbortError') return; return fail('The connection was lost.', true); }
    if (got === 0 || over) return; if (!got) return fail('The agent did not finish.', true); if (now.dataset.v) ol.insertAdjacentHTML('beforeend', `<li>${esc(now.dataset.v)}</li>`);
    const a = got.v, q = k => { const f = (a.proof || []).find(y => y.of == k); return f ? `<q>${esc(f.quote)}</q>` : ''; }, head = a.open == 'no' ? OPEN.no : a.room == 'yes' || a.room == 'no' ? ROOM[a.room] : OPEN[a.open] || OPEN.unclear;
    now.textContent = head; $('.bks', d).classList.add('done'); const words = a.say || [head, a.hours && 'Hours: ' + a.hours, a.price && 'Price: ' + a.price].filter(Boolean).join('. ') + '.';
    if (talk) { hush(); say({ v: words, k: a.say ? got.k : undefined }); say({ v: 'Say the name of another stop, or say stop.' }); hear = pick; }
    $('.ans', d).innerHTML = `<p>${esc(words)}</p><dl class="seen">${[['open', 'That day', OPEN[a.open]], ['hours', 'Hours', a.hours], ['price', 'Price', a.price], ['room', 'Room', ROOM[a.room]], ['reserve', 'How to reserve', a.reserve], ['watch', 'Watch out', a.watch]].filter(r => r[2]).map(([k, t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}${q(k)}</dd></div>`).join('')}</dl>${id ? '<p class="vote">Was this right? <button data-vote="right">Yes</button><button data-vote="wrong">No</button></p>' : ''}`;
    acts.innerHTML = `<a class="btn" href="${esc(/^https?:/.test(got.u || '') ? got.u : x.p.u)}" target="_blank" rel="noopener">Open this page</a><button class="btn alt" data-back>Check another stop</button>${mic()}`;
    X.book[x.p.id] = `Checked ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' })}: ${head.toLowerCase()}${a.price ? ', ' + String(a.price).slice(0, 40) : ''}`; mark(x.p.id, { k: 'checked', src: host(/^https?:/.test(got.u || '') ? got.u : x.p.u), t: `${head.toLowerCase()}${a.price ? ', ' + String(a.price).slice(0, 40) : ''}` }); save();
  }

  // The agreement: exactly what will happen, in plain words, with the details it may use.
  function approve(x) {
    const m = me.get(), h = host(x.p.u);
    d.innerHTML = top('Before the agent starts', esc(x.p.n)) + `<form class="bkb form"><div class="deal"><p>It <b>will</b> open <b>${esc(h)}</b>, look for <b>${X.people} ${X.people == 1 ? 'person' : 'people'}</b> on <b>${esc(long(x.date))}</b>, note the price and the cancellation terms, and fill in the details below.</p><p>It <b>will not</b> pay, confirm, sign in, make an account, or type a card number or password. It stops there and hands you the browser.</p></div>
      <div class="two"><label>Name for the booking<input name="name" required maxlength="80" autocomplete="name" value="${esc(m.name || '')}"></label><label>Email<input name="email" type="email" required maxlength="120" autocomplete="email" value="${esc(m.email || '')}"></label></div>
      <div class="two"><label>Phone <small>Optional</small><input name="phone" type="tel" maxlength="30" autocomplete="tel" value="${esc(m.phone || '')}"></label><label>Time you prefer <small>Optional</small><input name="time" maxlength="20" placeholder="19:00" value=""></label></div>
      <label>Anything they should know <small>Optional</small><input name="note" maxlength="200" placeholder="Vegetarian, one child of six"></label>
      <p class="soft">These details go to the cloud browser (Browser Use) and to ${esc(h)}. This site does not store them. What the browser sees is handled by an AI, which can make mistakes, so check every field before you pay.</p><p class="err" hidden></p>
      <div class="acts"><button class="btn">Approve and start</button><button type="button" class="link" data-back>Go back</button></div></form>`;
    d.onchange = null; d.onclick = e => { const b = e.target.closest('[data-x],[data-back]'); if (b) 'x' in b.dataset ? d.close() : first(); };
    $('form', d).onsubmit = async e => {
      e.preventDefault(); const f = e.target, o = Object.fromEntries(new FormData(f)), err = $('.err', f), bad = s => { err.textContent = s; err.hidden = false; b.disabled = false; b.textContent = 'Approve and start'; }, b = $('.btn', f); if (!f.checkValidity()) return bad('Fill in a name and an email address that works.');
      me.set({ name: o.name, email: o.email, phone: o.phone }); b.disabled = true; b.textContent = 'Starting';
      let r; try { r = await post({ do: 'start', approved: true, c: X.plan.ask.land, id: x.p.id, people: X.people, date: x.date, ...o }); } catch { return bad('It could not start. Check your connection and try again.'); }
      if (!r.ok) { const c = (await r.json().catch(() => ({}))).error; return bad({ slow: 'You have used today’s bookings here. Open their site yourself, or try again tomorrow.', site: 'This address is not one the agent may open. Use “Open their site” instead.', form: 'Check the name, the email and the date. The date has to be today or later.', credit: 'The booking agent has run out of credit. Open their site yourself for now.', off: 'The booking agent is not switched on. Open their site yourself for now.' }[c] || 'The booking agent did not answer. Try again in a minute, or open their site yourself.'); }
      const { ticket } = await r.json(); if (over) return void post({ do: 'stop', ticket }).catch(() => { }); run = { ticket, closed: false }; watch(x);
    };
  }

  function watch(x) {
    d.classList.add('wide'); d.innerHTML = top(esc(x.p.n), `${esc(host(x.p.u))}, ${esc(long(x.date))}, ${X.people} ${X.people == 1 ? 'person' : 'people'}`) + `<div class="bkl"><div class="bks"><p class="now" role="status">Opening a browser</p><ol></ol><div class="ans"></div><div class="acts"><button class="btn alt" data-stop>Stop the agent</button></div><p class="soft">Only watch for now. When the agent stops, this browser is yours.</p></div><div class="bkv"><p class="soft">The browser appears here in a few seconds.</p></div></div>`;
    d.onclick = async e => { const b = e.target.closest('[data-x],[data-stop],[data-back],[data-paid]'); if (!b) return; const h = b.dataset; if ('x' in h) return d.close(); if ('paid' in h) { mark(x.p.id, { k: 'you' }); X.book[x.p.id] = `You booked this yourself on ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' })}`; save(); } await shut(); run = null; d.classList.remove('wide'); first(); if ('stop' in h) toast('Stopped. The browser is closed and nothing was paid by the agent.'); };
    const ol = $('.bks ol', d), now = $('.now', d); let after = 0, url = '', last = '', misses = 0;
    const frame = watching => { if (!url) return; const u = new URL(url); watching ? u.searchParams.set('readOnly', 'true') : u.searchParams.delete('readOnly'); $('.bkv', d).innerHTML = `<iframe src="${esc(u.href)}" title="The browser the agent is using" allow="clipboard-read; clipboard-write" referrerpolicy="no-referrer"></iframe>`; };
    const look = async () => {
      if (over || !run || run.closed) return; let o; try { const r = await post({ do: 'look', ticket: run.ticket, after }); if (!r.ok) throw 0; o = await r.json(); misses = 0; } catch { if (++misses > 8) { now.textContent = 'The connection to the agent was lost. Nothing was paid by the agent.'; return; } timer = setTimeout(look, 4000); return; }
      if (over || !run || run.closed) return; after = o.after; if (o.live && o.live != url) { url = o.live; frame(true); }
      for (const s of o.steps) { const w = SAY.find(([r]) => r.test(s.type))?.[1]; if (!w) continue; if (w == last) { const li = ol.lastElementChild, n = +(li.dataset.n || 1) + 1; li.dataset.n = n; li.textContent = `${w}, ${n} times`; } else { ol.insertAdjacentHTML('beforeend', `<li>${esc(w)}</li>`); last = w; } now.textContent = w; }
      if (!['completed', 'failed', 'cancelled'].includes(o.status)) { if (o.status == 'queued' || o.status == 'dispatching') now.textContent = 'Waiting for a browser'; timer = setTimeout(look, 2500); return; }
      finish(o);
    };
    const finish = o => {
      const a = o.answer || {}, ok = o.status == 'completed', room = { available: 'They have room', not_available: 'No room on that date', unclear: 'It could not tell if there is room' }[a.found] || 'The agent could not finish'; now.textContent = 'Your turn'; $('.bks', d).classList.add('done'); $('.bks>.soft', d).textContent = 'The agent has let go. Click and type in the browser yourself. It closes after about 15 minutes, or when you close it.';
      $('.ans', d).innerHTML = `<h3>${ok ? esc(room) : 'The agent could not finish'}</h3><dl>${[['Price shown', a.price], ['Option', a.option], ['Cancelling', a.terms], ['How to reserve', a.contact]].filter(r => r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(String(v).slice(0, 300))}</dd></div>`).join('')}</dl>${a.summary ? `<p>${esc(String(a.summary).slice(0, 600))}</p>` : ''}${{ ready_to_pay: '<p><b>The next step is payment.</b> Check the date, the number of people and the price on their page, then pay there yourself.</p>', needs_login: '<p><b>They want you to sign in.</b> Do that yourself in the browser, or open their site in your own.</p>' }[a.stage] || ''}`;
      $('.bks .acts', d).innerHTML = '<button class="btn" data-paid>I booked it</button><button class="btn alt" data-back>Close the browser</button>'; frame(false);
      if (ok) { X.book[x.p.id] = `Checked ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' })}: ${room.toLowerCase()}${a.price ? ', ' + String(a.price).slice(0, 40) : ''}`; mark(x.p.id, { k: 'checked', src: host(x.p.u), t: `${room.toLowerCase()}${a.price ? ', ' + String(a.price).slice(0, 40) : ''}` }); save(); }
    };
    look();
  }
  first(); d.showModal(); if (asked) { talk = true; pick(asked); }
}
