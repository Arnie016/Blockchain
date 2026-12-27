// Booking, with a person in charge. Nothing starts until the traveller has read what will be done and pressed approve.
// The agent works on the business's own website in a browser in the cloud and stops before paying. Then the same browser is theirs.
import { $, $$, esc, toast } from '/app.js';
const post = o => fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }, long = d => new Date(d + 'T12:00Z').toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const me = { get: () => { try { return JSON.parse(sessionStorage.tmtme || '{}'); } catch { return {}; } }, set: o => { try { sessionStorage.tmtme = JSON.stringify(o); } catch { } } }; // name and email: this tab only, gone when it closes
// What the agent reports as it goes, in words. Anything it does not recognise is counted as ordinary work.
const SAY = [[/browser\.(ready|reattached)/, 'Opened a browser'], [/browser\.released/, 'Closed the browser'], [/tool|action|step/, 'Worked on the page'], [/model|llm|message|reason/, 'Read the page and decided what to do'], [/fail|error/, 'Hit a problem and is trying another way']];

export async function book({ X, P, save, done, setDate }) {
  const d = document.createElement('dialog'); d.className = 'bk'; d.setAttribute('aria-label', 'Check and book'); document.body.append(d);
  let on = false, timer = 0, run = null, over = false; try { on = (await (await fetch('/api/book')).json()).on; } catch { }
  const shut = async () => { clearTimeout(timer); if (run && !run.closed) { run.closed = true; post({ do: 'stop', ticket: run.ticket }).catch(() => { }); } };
  d.addEventListener('close', () => { over = true; shut(); d.remove(); done(); });
  addEventListener('pagehide', () => { if (run && !run.closed) navigator.sendBeacon?.('/api/book', new Blob([JSON.stringify({ do: 'stop', ticket: run.ticket })], { type: 'application/json' })); }, { once: true });
  const list = () => X.plan.days.flatMap((x, i) => x.slots.map(s => ({ p: P(s.id), w: s.w, d: i, date: x.date }))).filter(x => x.p.u || x.p.e || x.p.f);
  const letter = x => { const m = me.get(), t = `Hello,\n\nDo you have room for ${X.people} ${X.people == 1 ? 'person' : 'people'}${x.date ? ` on ${long(x.date)}` : ''}${x.w ? `, ${x.w.toLowerCase()}` : ''}? Please tell me the price, the times and how to reserve.\n\nThank you${m.name ? '\n' + m.name : ''}`; return `mailto:${encodeURIComponent(x.p.e).replace(/%40/g, '@')}?subject=${encodeURIComponent('Do you have room' + (x.date ? ' on ' + long(x.date) : '') + '?')}&body=${encodeURIComponent(t)}`; };
  const top = (h, s) => `<header><div><h2>${h}</h2>${s ? `<p class="soft">${s}</p>` : ''}</div><button class="x" data-x aria-label="Close">×</button></header>`;

  function first() {
    const t = X.plan, L = list(), days = [...new Set(L.map(x => x.d))];
    d.innerHTML = top('Check and book', on ? 'Pick a stop. The agent opens their own website, looks for your date and fills in the form. You approve before it starts, and you pay yourself.' : 'The booking agent is not switched on yet, so each stop opens the business itself. Nobody sits in between and no fee is added.')
      + `<div class="bkb">${t.ask.date ? '' : `<label class="need">Which day does the trip start? <input type="date" data-day min="${new Date().toISOString().slice(0, 10)}"></label>`}
      ${days.map(i => `<section><h3>Day ${i + 1}${L.find(x => x.d == i).date ? ', ' + long(L.find(x => x.d == i).date) : ''}</h3><ul>${L.map((x, n) => x.d != i ? '' : `<li><div><b>${esc(x.p.n)}</b><small>${esc([x.w, x.p.r].filter(Boolean).join(', ')).slice(0, 110)}</small>${X.book[x.p.id] ? `<small class="got">${esc(X.book[x.p.id])}</small>` : ''}</div><span class="acts">${on && x.p.u ? `<button class="btn" data-go="${n}"${x.date ? '' : ' disabled'}>Let the agent check</button>` : ''}${x.p.u ? `<a class="btn${on ? ' alt' : ''}" href="${esc(x.p.u)}" target="_blank" rel="noopener">Open their site</a>` : ''}${x.p.e ? `<a class="btn alt" href="${esc(letter(x))}">Write to them</a>` : ''}${x.p.f ? `<a class="link" href="tel:${esc(String(x.p.f).replace(/[^\d+]/g, ''))}">${esc(x.p.f)}</a>` : ''}</span></li>`).join('')}</ul></section>`).join('') || '<p>None of these stops lists a website, email or phone. Open one to search for it.</p>'}
      <p class="soft">Contact details were written down by travellers and can be out of date. Check that a site belongs to the business before you type anything into it.</p></div>`;
    d.onchange = e => { if ('day' in e.target.dataset && e.target.value) { setDate(e.target.value); first(); } };
    d.onclick = e => { const b = e.target.closest('[data-x],[data-go]'); if (!b) return; 'x' in b.dataset ? d.close() : approve(L[b.dataset.go]); };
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
    d.onclick = async e => { const b = e.target.closest('[data-x],[data-stop],[data-back],[data-paid]'); if (!b) return; const h = b.dataset; if ('x' in h) return d.close(); if ('paid' in h) { X.book[x.p.id] = `You booked this yourself on ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' })}`; save(); } await shut(); run = null; d.classList.remove('wide'); first(); if ('stop' in h) toast('Stopped. The browser is closed and nothing was paid by the agent.'); };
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
      if (ok) { X.book[x.p.id] = `Checked ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' })}: ${room.toLowerCase()}${a.price ? ', ' + String(a.price).slice(0, 40) : ''}`; save(); }
    };
    look();
  }
  first(); d.showModal();
}
