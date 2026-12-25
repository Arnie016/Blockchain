// The guide: talk a trip through, hear the answer, keep the choices yours. Loaded only when someone opens it.
import { $, $$, esc, main, pic, onLeave, toast, inTrip, toggleTrip, place, plan } from '/app.js';
import { canListen, listen } from '/extras.js';

const SB = 'https://uotidixfqtxldmhtmfzg.supabase.co', KEY = 'sb_publishable_B87fjOkbgG1b41I71I3kzQ_dL2IaRAr';
const LANGS = [['en-US', 'English'], ['fi-FI', 'Suomi'], ['sv-SE', 'Svenska'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español'], ['it-IT', 'Italiano'], ['pt-PT', 'Português'], ['nl-NL', 'Nederlands'], ['ja-JP', '日本語'], ['ko-KR', '한국어'], ['zh-CN', '中文'], ['hi-IN', 'हिन्दी'], ['id-ID', 'Bahasa Indonesia'], ['th-TH', 'ไทย'], ['vi-VN', 'Tiếng Việt'], ['ar-SA', 'العربية']];
const MULTI = ['en', 'es', 'fr', 'de', 'hi', 'ru', 'pt', 'ja', 'it', 'nl']; // languages Deepgram can tell apart on its own
const ADVICE = [['United Kingdom', 'https://www.gov.uk/foreign-travel-advice'], ['United States', 'https://travel.state.gov/'], ['Australia', 'https://www.smartraveller.gov.au/'], ['Canada', 'https://travel.gc.ca/']];
const mem = (k, v) => { try { if (v === undefined) return localStorage[k]; localStorage[k] = v; } catch { } };
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const who = mem('tmt-who') || (() => { const u = uuid(); mem('tmt-who', u); return u; })(); // a random number for this browser, so the site can count who comes back
const aware = () => { try { return JSON.parse(mem('tmt-aware') || '[]'); } catch { return []; } };
const post = o => fetch('/api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
const where = p => esc(p.p) + (p.c && p.c != p.p ? ', ' + esc(p.c) : '');
// Kept while the tab is open, so going to the trip page and back does not lose the conversation.
const T = { sid: uuid(), turns: [], mode: 'plan', pos: null, lang: mem('tmt-lang') || (LANGS.find(l => l[0].slice(0, 2) == (navigator.language || 'en').slice(0, 2)) || LANGS[0])[0], aloud: false, hands: false, start: 0, reached: false, busy: false, op: null };

/* ---------- speaking ---------- */
const line = []; let playing = null, after = null;
const hush = () => { line.length = 0; try { if (playing?.pause) playing.pause(); speechSynthesis?.cancel(); } catch { } playing = null; };
const own = (text, done) => { try { const u = new SpeechSynthesisUtterance(text); u.lang = T.lang; u.onend = u.onerror = done; playing = u; speechSynthesis.speak(u); } catch { done(); } };
function pump() {
  if (playing) return; const o = line.shift(); if (!o) { if (!T.busy) after?.(); return; }
  const done = () => { playing = null; pump(); };
  if (!o.k) return own(o.v, done);
  const a = new Audio(`/api/say?l=${encodeURIComponent(T.lang)}&k=${o.k}&t=${encodeURIComponent(o.v)}`); let bad = false; const fail = () => { if (bad) return; bad = true; playing = null; own(o.v, done); };
  playing = a; a.onended = done; a.onerror = fail; a.play().catch(fail);
}

/* ---------- the page ---------- */
export async function guide(live) {
  const slug = new URL(location).searchParams.get('op');
  if ((slug || null) != (T.op?.slug || null)) {
    T.op = null; T.turns = [];
    if (slug && /^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)) try { T.op = (await (await fetch(`${SB}/rest/v1/operators?slug=eq.${slug}&select=id,slug,name,about,town,country,langs,site,email,wa,tg`, { headers: { apikey: KEY } })).json())[0] || null; } catch { }
    if (!live()) return;
  }
  const o = T.op;
  main.innerHTML = `<section class="gd"><div class="ghead"><div><h1>${o ? 'Ask about ' + esc(o.name) : 'Guide'}</h1><p class="soft">${o ? `${esc(o.town ? o.town + ', ' : '')}${esc(o.country)}. Answers come only from what they wrote about themselves.` : 'Say what you want to do. It finds real places, tells you what to check, and puts you in touch with local people. You decide.'}</p></div>
  ${o ? '<a class="link" href="/guide">Back to the guide</a>' : `<div class="tabs" role="group" aria-label="What you need"><button data-m="plan">Plan a trip</button><button data-m="here">I am there now</button></div>`}</div>
  ${o ? '' : `<div class="grailrow"><ol id="grail" class="grail"><li>Say what you want</li><li>Pick places</li><li>Know before you go</li><li>Reach real people</li></ol><p id="gtime" class="soft"></p></div>`}
  <div class="gcols"><div class="gmain"><div id="glog" aria-live="polite"></div>
    <form class="gbar"><button type="button" id="gmic" class="mic" aria-pressed="false" aria-label="Speak">${'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>'}</button><input id="gq" aria-label="Your question" autocomplete="off" enterkeyhint="send" maxlength="600"><button class="btn">Ask</button></form>
    <p id="gnote" class="soft gnote"></p>
    <div class="gset"><label>Language <select id="glang">${LANGS.map(l => `<option value="${l[0]}"${l[0] == T.lang ? ' selected' : ''}>${esc(l[1])}</option>`).join('')}</select></label><label class="gtick"><input type="checkbox" id="galoud"${T.aloud ? ' checked' : ''}> Read answers aloud</label><button type="button" class="link" id="gpos" hidden>Share where I am</button><button type="button" class="link" id="gnew">Start again</button></div>
  </div><aside id="gplan" class="gplan" aria-label="Your plan"></aside></div></section>`;
  const log = $('#glog'), q = $('#gq'), mic = $('#gmic'), note = $('#gnote');
  const START = { plan: ['Northern lights in Finland', 'Street food in Vietnam', 'Somewhere quiet by the sea'], here: ['What is near me?', 'Somewhere to eat near me', 'Something to see near me'] };

  const cards = (t, ti) => t.places.map((p, i) => `<article class="gcard"><button class="gpic${p.im ? '' : ' np'}" data-t="${ti}" data-i="${i}">${p.im ? `<img src="${esc(pic(p.im, 330))}" alt="" loading="lazy" decoding="async">` : ''}<b>${esc(p.n)}</b><small>${where(p)}${p.km != null ? `, ${esc(p.km)} km away` : ''}</small></button><button class="add" data-t="${ti}" data-i="${i}" aria-pressed="${inTrip(p)}" aria-label="Add ${esc(p.n)} to trip">${inTrip(p) ? '✓' : '+'}</button></article>`).join('');
  const opcards = (t, ti) => t.ops.map((p, i) => `<article class="gop"><h3>${esc(p.name)}</h3><p class="soft">${esc(p.town ? p.town + ', ' : '')}${esc(p.country)}${p.langs ? '. Answers in ' + esc(p.langs) : ''}</p><p>${esc(p.about.length > 320 ? p.about.slice(0, 320).replace(/\s+\S*$/, '') + ' …' : p.about)}</p><div class="acts"><button class="btn" data-w="${ti},${i}">Write to them</button>${T.op ? '' : `<a class="link" href="/guide?op=${esc(p.slug)}">Ask about them</a>`}${p.site ? `<a class="link" href="${esc(p.site)}" target="_blank" rel="noopener">Their site</a>` : ''}</div><div class="gwrite form"></div></article>`).join('');
  // What to ask next, one tap each, so a plan keeps moving.
  const next = (t, ti) => ti == T.turns.length - 1 && t.next?.length ? `<div class="gsug gnext">${t.next.map(s => `<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : '';
  const turnHTML = (t, ti) => `<div class="gturn" data-turn="${ti}"><p class="gme"><span class="soft">You</span> ${esc(t.q)}</p><p class="gsay">${t.says.map(esc).join(' ')}</p><div class="gcards">${cards(t, ti)}</div><div class="gops">${opcards(t, ti)}</div>${next(t, ti)}</div>`;
  const draw = () => {
    log.innerHTML = T.turns.length ? T.turns.map(turnHTML).join('') : `<div class="gstart"><p>${o ? 'Ask what you would ask them: what they run, when, for whom.' : T.mode == 'here' ? 'Share where you are, then ask what is close.' : 'Start with what you want to do or feel, not where. For example:'}</p>${o ? '' : `<div class="gsug">${START[T.mode].map(s => `<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}</div>`;
    $$('[data-m]', main).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m == T.mode)));
    $('#gpos').hidden = T.mode != 'here' || !!o; $('#gpos').textContent = T.pos ? 'Position shared' : 'Share where I am';
    q.placeholder = o ? 'Ask about ' + o.name : T.mode == 'here' ? 'What is near me?' : 'I want to …';
    const last = T.turns.at(-1); note.textContent = last?.via == 'rules' ? 'Simple mode: the AI is not answering right now, so replies are in English and come straight from the search.' : last?.via ? 'Answered by AI from this site’s places. It can be wrong: check before you rely on it.' : '';
    side();
  };
  const side = () => {
    const S = plan(), lands = [...new Set(S.trip.map(p => p.c).filter(Boolean))], read = aware(), el = $('#gplan'); if (!el) return;
    el.innerHTML = (o ? `<h2>${esc(o.name)}</h2><p>${esc(o.about)}</p><button class="btn" data-w="op">Write to them</button><div class="gwrite form"></div>` : `<h2>Your plan</h2>` + (S.trip.length ? `<ul class="gtrip">${S.trip.map((p, i) => `<li><span><b>${esc(p.n)}</b><small>${where(p)}</small></span><button class="link" data-off="${i}" aria-label="Take ${esc(p.n)} off the trip">Remove</button></li>`).join('')}</ul><a class="btn" href="/trip">See the route and distances</a>` : `<p class="soft">Nothing yet. Places you add show up here.</p>`)
      + (lands.length ? `<h3>Know before you go</h3><p class="soft">The guide does not know today’s entry rules, health advice or safety picture. Your own government does.</p><ul class="gaware">${lands.map(c => `<li><label class="gtick"><input type="checkbox" data-c="${esc(c)}"${read.includes(c) ? ' checked' : ''}><span>I have read official travel advice for <b>${esc(c)}</b></span></label><button class="link" data-ask="${esc(c)}">What should I be aware of there?</button></li>`).join('')}</ul><p class="soft">Official advice from ${ADVICE.map(a => `<a href="${a[1]}" target="_blank" rel="noopener">${a[0]}</a>`).join(', ')}. From elsewhere, look for your foreign ministry’s travel pages.</p>` : ''))
      + `<p class="soft grisk">You travel at your own risk. This site sells nothing, books nothing and checks nothing for you. Prices, times and availability are for the operator to tell you.</p>`;
    const done = [T.turns.length > 0, S.trip.length > 0, lands.length > 0 && lands.every(c => read.includes(c)), T.reached];
    $$('#grail li').forEach((li, i) => { li.classList.toggle('on', done[i]); done[i] ? li.setAttribute('aria-label', li.textContent + ', done') : li.removeAttribute('aria-label'); });
    const t = $('#gtime'); if (t) t.textContent = T.start ? `Planning for ${Math.max(1, Math.round((Date.now() - T.start) / 60000))} min` : 'The aim: a plan in about ten minutes';
  };
  const clock = setInterval(side, 30000); onLeave(() => { clearInterval(clock); hush(); stopEar?.(); after = null; });
  const dlg = $('#place'), back = () => { $$('.add', log).forEach(b => { const p = T.turns[b.dataset.t]?.places[b.dataset.i]; if (p) { b.setAttribute('aria-pressed', String(inTrip(p))); b.textContent = inTrip(p) ? '✓' : '+'; } }); side(); };
  dlg.addEventListener('close', back); onLeave(() => dlg.removeEventListener('close', back));

  // The message a traveller sends an operator. They send it themselves, so the answer comes to them.
  const compose = (p, host) => {
    const S = plan(), mine = S.trip.filter(x => x.c == p.country), names = (mine.length ? mine : S.trip).map(x => x.n).slice(0, 6), nights = Object.values(S.nights || {}).reduce((n, v) => n + (+v || 0), 0);
    const text = `Hello ${p.name},\n\nI found you on Take me there and I am planning a trip to ${p.country}.\n${S.date ? `I would arrive around ${S.date}${nights ? ` and stay ${nights} nights` : ''}.` : 'My dates: '}\nWe are    people.\n${names.length ? `Places on my plan so far: ${names.join(', ')}.\n` : ''}\nWhat I would like to ask: \n\nCould you tell me what is available, at what times and at what price?\n\nThank you`;
    host.innerHTML = `<label>Your message to ${esc(p.name)}<textarea rows="12">${esc(text)}</textarea></label><p class="soft">Change anything you like. You send it yourself, so the reply comes straight to you.</p><div class="acts"><a class="btn" data-ch="email">Open in my email</a>${p.wa ? '<a class="btn alt" data-ch="wa" target="_blank" rel="noopener">Open in WhatsApp</a>' : ''}${p.tg ? '<a class="btn alt" data-ch="tg" target="_blank" rel="noopener">Copy, then open Telegram</a>' : ''}<button class="btn alt" data-ch="copy" type="button">Copy</button></div>`;
    const ta = $('textarea', host), set = () => { const t = encodeURIComponent(ta.value); $('[data-ch=email]', host).href = `mailto:${String(p.email).replace(/[^\w.+@-]/g, '')}?subject=${encodeURIComponent('A question from a traveller')}&body=${t}`; const w = $('[data-ch=wa]', host); if (w) w.href = `https://wa.me/${String(p.wa).replace(/\D/g, '')}?text=${t}`; const g = $('[data-ch=tg]', host); if (g) g.href = `https://t.me/${String(p.tg).replace(/\W/g, '')}`; };
    ta.oninput = set; set(); ta.focus();
    host.onclick = e => { const b = e.target.closest('[data-ch]'); if (!b) return; if (b.dataset.ch == 'copy' || b.dataset.ch == 'tg') (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(() => toast('Message copied'), () => toast('Select the text and copy it'));
      if (!host.dataset.sent) { host.dataset.sent = 1; T.reached = true; side(); post({ event: 'enquiry', op: p.id, sid: T.sid }).catch(() => { }); } };
  };

  async function ask(text, voice) {
    text = String(text).trim().slice(0, 600); if (!text || T.busy) return;
    hush(); T.busy = true; T.hands = !!voice; if (!T.start) T.start = Date.now(); if (voice && !T.aloud) { T.aloud = true; $('#galoud').checked = true; }
    $$('.gnext', log).forEach(n => n.remove());
    const turn = { q: text, says: [], places: [], ops: [], via: '' }, ti = T.turns.push(turn) - 1; q.value = '';
    if (ti == 0) log.innerHTML = ''; log.insertAdjacentHTML('beforeend', turnHTML(turn, ti));
    const el = $(`[data-turn="${ti}"]`, log), sayEl = $('.gsay', el); sayEl.classList.add('wait'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const got = m => {
      if (m.t == 'say') { turn.says.push(m.v); sayEl.classList.remove('wait'); sayEl.append(m.v + ' '); if (T.aloud) { line.push(m); pump(); } }
      else if (m.t == 'places') { turn.places.push(...m.v); $('.gcards', el).innerHTML = cards(turn, ti); }
      else if (m.t == 'ops') { turn.ops.push(...m.v); $('.gops', el).innerHTML = opcards(turn, ti); }
      else if (m.t == 'trip') { m.v.forEach(p => { if (!inTrip(p)) toggleTrip(p); }); back(); }
      else if (m.t == 'end') turn.via = m.via;
    };
    const S = plan(), seen = [...new Set(T.turns.flatMap(t => t.places.map(p => p.n + '|' + p.p)))].slice(-14);
    const messages = T.turns.slice(-6).flatMap(t => [{ role: 'user', text: t.q }, ...(t.says.length ? [{ role: 'assistant', text: t.says.join(' ') }] : [])]);
    try {
      const r = await post({ sid: T.sid, who, lang: T.lang, mode: T.mode, voice: !!voice, messages, pos: T.mode == 'here' ? T.pos : null, op: T.op?.slug, trip: S.trip.map(p => p.n + '|' + p.p), seen });
      if (!r.ok || !r.body) throw 0;
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (; ;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l) try { got(JSON.parse(l)); } catch { } } }
    } catch { }
    if (!turn.says.length) got({ t: 'say', v: 'The guide did not answer. Check your connection and ask again.' });
    T.busy = false; sayEl.classList.remove('wait');
    const lands = Object.entries(turn.places.reduce((m, p) => { if (p.c) m[p.c] = (m[p.c] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    turn.next = (T.op ? [] : T.mode == 'here' ? ['Somewhere to eat near me', 'Something to see near me'] : lands.length > 1 ? lands.slice(0, 3).map(c => 'Only in ' + c) : lands.length ? ['Find a local guide in ' + lands[0], `What should I be aware of before going to ${lands[0]}?`] : []).filter(s => s.toLowerCase() != text.toLowerCase());
    if (live() && turn.next.length && ti == T.turns.length - 1) el.insertAdjacentHTML('beforeend', next(turn, ti));
    if (live()) { const last = T.turns.at(-1); note.textContent = last.via == 'rules' ? 'Simple mode: the AI is not answering right now, so replies are in English and come straight from the search.' : last.via ? 'Answered by AI from this site’s places. It can be wrong: check before you rely on it.' : ''; side(); }
    if (!playing && !line.length) after?.();
  }

  /* ---------- listening ---------- */
  let stopEar = null;
  const rest = () => { stopEar = null; mic.setAttribute('aria-pressed', 'false'); q.placeholder = o ? 'Ask about ' + o.name : T.mode == 'here' ? 'What is near me?' : 'I want to …'; };
  const failed = why => toast(why == 'blocked' ? 'The microphone is blocked for this site. Type instead, or allow it in your browser.' : 'I did not catch that. Try again, or type.');
  // With a Deepgram pass the microphone streams straight to Deepgram, which tells languages apart. Otherwise the browser listens.
  async function paid(pass) {
    const two = T.lang.slice(0, 2), stream = await navigator.mediaDevices.getUserMedia({ audio: true }); let ws, rec, heard = '', over = false, quiet;
    const stop = send => { if (over) return; over = true; clearTimeout(quiet); try { rec?.state != 'inactive' && rec.stop(); } catch { } stream.getTracks().forEach(t => t.stop()); try { ws.close(); } catch { } rest(); if (send && heard.trim()) ask(heard.trim(), true); };
    try {
      ws = new WebSocket(`wss://api.deepgram.com/v1/listen?model=nova-3&language=${MULTI.includes(two) ? 'multi' : two}&interim_results=true&smart_format=true&endpointing=500`, ['bearer', pass]);
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = ws.onclose = no; setTimeout(no, 5000); });
    } catch (e) { stream.getTracks().forEach(t => t.stop()); throw e; }
    rec = new MediaRecorder(stream); rec.ondataavailable = e => { if (e.data.size && ws.readyState == 1) ws.send(e.data); }; rec.start(250);
    quiet = setTimeout(() => stop(true), 12000);
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type != 'Results') return; const t = m.channel?.alternatives?.[0]?.transcript || ''; if (t) { clearTimeout(quiet); quiet = setTimeout(() => stop(true), 12000); }
      if (m.is_final && t) heard += (heard ? ' ' : '') + t; q.value = (heard + ' ' + (m.is_final ? '' : t)).trim(); if (m.speech_final && heard.trim()) stop(true); };
    ws.onclose = () => stop(true); ws.onerror = () => stop(false);
    return () => stop(true);
  }
  async function hear() {
    hush(); q.value = ''; q.placeholder = 'Listening'; mic.setAttribute('aria-pressed', 'true'); stopEar = () => rest();
    let cap = null; try { cap = await (await fetch('/api/voice', { method: 'POST' })).json(); } catch { }
    if (!live() || mic.getAttribute('aria-pressed') != 'true') return;
    if (cap?.pass && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) try { stopEar = await paid(cap.pass); return; } catch (e) { if (e?.name == 'NotAllowedError') { rest(); return failed('blocked'); } }
    if (!canListen) { rest(); return toast('This browser cannot listen. Type your question instead.'); }
    const end = listen(mic, (t, done) => { q.value = t; if (done && t) ask(t, true); }, why => { failed(why); }, rest, T.lang); stopEar = () => { end(); rest(); };
  }
  mic.onclick = () => stopEar ? stopEar() : hear();
  after = () => { if (T.hands && T.aloud && live() && !stopEar && !T.busy && document.visibilityState == 'visible') { T.hands = false; hear(); } }; // after a spoken answer, listen for the reply

  $('.gbar', main).onsubmit = e => { e.preventDefault(); stopEar?.(); ask(q.value, false); };
  $('#glang').onchange = e => { T.lang = e.target.value; mem('tmt-lang', T.lang); };
  $('#galoud').onchange = e => { T.aloud = e.target.checked; if (!T.aloud) hush(); };
  $('#gnew').onclick = () => { hush(); T.turns = []; T.sid = uuid(); T.start = 0; T.reached = false; draw(); q.focus(); };
  const locate = then => { if (!navigator.geolocation) return toast('This browser cannot share a position.'); navigator.geolocation.getCurrentPosition(g => { T.pos = { la: +g.coords.latitude.toFixed(3), lo: +g.coords.longitude.toFixed(3) }; $('#gpos').textContent = 'Position shared'; then?.(); }, () => toast('Your position was not shared. You can still ask about a town by name.'), { maximumAge: 300000, timeout: 10000 }); };
  $('#gpos').onclick = () => locate();
  main.onclick = e => {
    const m = e.target.closest('[data-m]'); if (m) { T.mode = m.dataset.m; if (!T.turns.length) draw(); else { $$('[data-m]', main).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m == T.mode))); $('#gpos').hidden = T.mode != 'here'; } return; }
    const s = e.target.closest('[data-s]'); if (s) return T.mode == 'here' && !T.pos ? locate(() => ask(s.dataset.s, false)) : ask(s.dataset.s, false);
    const c = e.target.closest('.gpic'); if (c) return place(T.turns[c.dataset.t].places[c.dataset.i]);
    const a = e.target.closest('.add'); if (a && a.dataset.t != null) { toggleTrip(T.turns[a.dataset.t].places[a.dataset.i]); return back(); }
    const w = e.target.closest('[data-w]'); if (w) { const p = w.dataset.w == 'op' ? o : T.turns[w.dataset.w.split(',')[0]].ops[w.dataset.w.split(',')[1]]; w.hidden = true; return compose(p, w.closest('.gop, .gplan').querySelector('.gwrite')); }
    const off = e.target.closest('[data-off]'); if (off) { toggleTrip(plan().trip[off.dataset.off]); return back(); }
    const k = e.target.closest('[data-ask]'); if (k) return ask(`What should I be aware of before going to ${k.dataset.ask}?`, false);
  };
  main.onchange = e => { const c = e.target.closest('[data-c]'); if (!c) return; const set = new Set(aware()); c.checked ? set.add(c.dataset.c) : set.delete(c.dataset.c); mem('tmt-aware', JSON.stringify([...set])); side(); };
  onLeave(() => { main.onclick = main.onchange = null; });
  draw();
}

/* ---------- for tour operators ---------- */
export function operators() {
  main.innerHTML = `<section class="narrow gfor"><div><h1>For tour operators and local guides</h1><p>Travellers plan here by saying what they want to do. When they want a real person, the guide shows them operators this site has checked and helps them write one clear message: their dates, their group, the places on their plan.</p><p>The message reaches you by email, WhatsApp or Telegram, whichever you use. You answer, you quote, you take the booking. This site sells nothing and takes no commission.</p></div>
  <dl class="gfacts"><div><dt>What reaches you</dt><dd>One written enquiry from the traveller, sent by them, so you reply to a real person.</dd></div><div><dt>What it costs</dt><dd>Nothing while this is a pilot. If that ever changes you are told first, and you can leave at any time.</dd></div><div><dt>What is public</dt><dd>Your name, town, what you run, your languages and how to reach you. The <a href="/numbers">live numbers</a> show how many enquiries were started.</dd></div></dl>
  <form class="form" id="gapply" novalidate><h2>Ask to be listed</h2>
    <label>Name of your business<input name="name" required minlength="2" maxlength="80" autocomplete="organization"></label>
    <div class="two"><label>Town<input name="town" maxlength="80"></label><label>Country<input name="country" required minlength="2" maxlength="60" autocomplete="country-name"></label></div>
    <label>What you run <small>In your own words: what, when in the year, for how many people. The guide answers travellers from this text only.</small><textarea name="about" rows="6" required minlength="20" maxlength="3000"></textarea></label>
    <label>Languages you answer in<input name="langs" maxlength="120" placeholder="Finnish, English"></label>
    <label>Website <small>Starting with https://</small><input name="site" type="url" maxlength="200" inputmode="url"></label>
    <label>Email for enquiries<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
    <div class="two"><label>WhatsApp number <small>Optional, with country code</small><input name="wa" inputmode="tel" maxlength="20"></label><label>Telegram name <small>Optional</small><input name="tg" maxlength="33"></label></div>
    <label class="tick"><input type="checkbox" name="mine" required><span>I run this business or work for it, and these contact details may be shown to travellers.</span></label>
    <p class="err" id="gerr" hidden></p><button class="btn">Ask to be listed</button><p class="soft">Nothing is shown until a person has checked that you are a real operator. The owner of this site will write to the address you gave.</p></form></section>`;
  const f = $('#gapply'), err = $('#gerr'), say = s => { err.textContent = s; err.hidden = !s; };
  f.onsubmit = async e => {
    e.preventDefault(); say(''); const d = Object.fromEntries(new FormData(f)), b = $('.btn', f);
    if (!f.checkValidity()) return say(!d.mine ? 'Tick the box to confirm this is your business.' : (d.about || '').trim().length < 20 ? 'Say a little more about what you run: at least a sentence.' : 'Fill in the name, the country and an email address that works.');
    if (d.site && !/^https:\/\/\S{3,}$/i.test(d.site.trim())) return say('The website has to start with https://');
    b.disabled = true; b.textContent = 'Sending';
    try { const r = await post({ apply: d }); if (r.ok) { f.innerHTML = `<h2>Thank you</h2><p>Your details are with the owner of this site. Nothing is shown until a person has checked them. You will hear back at ${esc(d.email)}.</p>`; return; }
      say(r.status == 429 ? 'Too many requests from here today. Try again tomorrow.' : r.status == 400 ? 'Something in the form was not accepted. Check the email, the website and the WhatsApp number.' : 'This could not be sent right now. Try again in a while.'); }
    catch { say('This could not be sent. Check your connection and try again.'); }
    b.disabled = false; b.textContent = 'Ask to be listed';
  };
}

/* ---------- live numbers ---------- */
export async function numbers(live) {
  main.innerHTML = `<section class="gnum"><h1>Live numbers</h1><p class="msg">What the guide has actually been used for, counted from its own record. No browser can add to these: only this site’s production server can, and it proves who it is with a signed pass each time.</p><dl id="gn"><div><dt>Loading</dt><dd>…</dd></div></dl><h2>What is switched on</h2><ul id="gs" class="gon"></ul></section>`;
  const [st, he] = await Promise.all([fetch(`${SB}/rest/v1/rpc/guide_stats`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json()).then(a => Array.isArray(a) ? a[0] : null).catch(() => null), fetch('/api/health').then(r => r.json()).catch(() => null)]);
  if (!live()) return; const n = v => Number(v || 0).toLocaleString('en-US');
  $('#gn').innerHTML = st ? [[n(st.talks), 'conversations'], [n(st.turns), 'questions asked'], [n(st.turns_week), 'questions in the last 7 days'], [n(st.devices), 'different browsers'], [n(st.came_back), 'came back on another day'], [n(st.langs), 'languages'], [n(st.lands), 'countries people asked from'], [n(st.by_ai), 'answered by AI'], [n(st.by_voice), 'asked by voice'], [st.first_ms ? (st.first_ms / 1000).toFixed(1) + ' s' : 'no data', 'typical wait for the first words'], [n(st.operators), 'checked operators'], [n(st.enquiries), 'enquiries started']].map(r => `<div><dd>${esc(r[0])}</dd><dt>${esc(r[1])}</dt></div>`).join('') : '<div><dt>The numbers could not be read just now.</dt><dd></dd></div>';
  const row = (on, what, how) => `<li class="${on ? 'on' : ''}"><b>${on ? 'On' : 'Off'}</b><span>${esc(what)}<small>${esc(how)}</small></span></li>`;
  $('#gs').innerHTML = he ? row(he.brain.own_key || he.brain.gateway, 'AI answers', he.brain.own_key ? 'Through the site’s own Anthropic key, with Vercel’s gateway as a spare.' : he.brain.gateway ? 'Through Vercel’s gateway. If it refuses, plain search answers.' : 'Not connected here.')
    + row(true, 'Plain search, the spare', 'Answers from the site’s places with no AI when everything else is down.')
    + row(he.ears == 'deepgram', 'Deepgram listening and voice', he.ears == 'deepgram' ? 'Speech goes to Deepgram to be understood and read aloud.' : 'Not set up. The browser’s own listening and voice are used.')
    + row(he.tracing, 'Langfuse tracing', he.tracing ? 'Each answer can be opened and read step by step.' : 'Not set up. Turns are still recorded in the site’s own database.')
    + row(he.record, 'The record', he.record ? 'Every question and answer is written down for 30 days.' : 'Only the production site can write the record.') : '<li>The switches could not be read just now.</li>';
}
