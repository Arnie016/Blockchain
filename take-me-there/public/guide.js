// Asking one tour operator, writing to them, and the pages for operators. The planner itself is in plan.js.
import { $, $$, esc, main, onLeave, toast } from '/app.js';
import { did } from '/count.js';
import { notice } from '/notice.js';
import { pointed } from '/steps.js';
import { LANGS, V, mem, uuid, who, say, hush, silent, mute, ear } from '/voice.js';

const SB = 'https://uotidixfqtxldmhtmfzg.supabase.co', KEY = 'sb_publishable_B87fjOkbgG1b41I71I3kzQ_dL2IaRAr';
const post = o => fetch('/api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });

// The message a traveller sends an operator. They send it themselves, so the answer comes to them.
export function compose(p, host, { names = [], date = '', nights = 0, people = 0, sid = uuid() } = {}) {
  const text = `Hello ${p.name},\n\nI found you on Take me there and I am planning a trip to ${p.country}.\n${date ? `I would arrive around ${date}${nights ? ` and stay ${nights} nights` : ''}.` : 'My dates: '}\nWe are ${people || '  '} ${people == 1 ? 'person' : 'people'}.\n${names.length ? `Places on my plan so far: ${names.join(', ')}.\n` : ''}\nWhat I would like to ask: \n\nCould you tell me what is available, at what times and at what price?\n\nThank you`;
  host.innerHTML = `<label>Your message to ${esc(p.name)}<textarea rows="12">${esc(text)}</textarea></label><p class="soft">Change anything you like. You send it yourself, so the reply comes straight to you.</p><div class="acts"><a class="btn" data-ch="email">Open in my email</a>${p.wa ? '<a class="btn alt" data-ch="wa" target="_blank" rel="noopener">Open in WhatsApp</a>' : ''}${p.tg ? '<a class="btn alt" data-ch="tg" target="_blank" rel="noopener">Copy, then open Telegram</a>' : ''}<button class="btn alt" data-ch="copy" type="button">Copy</button></div>`;
  const ta = $('textarea', host), set = () => { const t = encodeURIComponent(ta.value); $('[data-ch=email]', host).href = `mailto:${String(p.email).replace(/[^\w.+@-]/g, '')}?subject=${encodeURIComponent('A question from a traveller')}&body=${t}`; const w = $('[data-ch=wa]', host); if (w) w.href = `https://wa.me/${String(p.wa).replace(/\D/g, '')}?text=${t}`; const g = $('[data-ch=tg]', host); if (g) g.href = `https://t.me/${String(p.tg).replace(/\W/g, '')}`; };
  ta.oninput = set; set(); ta.focus();
  host.onclick = e => { const b = e.target.closest('[data-ch]'); if (!b) return; if (b.dataset.ch == 'copy' || b.dataset.ch == 'tg') (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(() => toast('Message copied'), () => toast('Select the text and copy it'));
    if (!host.dataset.sent) { host.dataset.sent = 1; did('enquiry_started'); post({ event: 'enquiry', op: p.id, sid }).catch(() => { }); } };
}

/* ---------- asking about one operator ---------- */
const T = { op: null, turns: [], sid: uuid() };
export async function guide(live, name) {
  const slug = name || new URL(location).searchParams.get('op') || '';
  if (slug != T.op?.slug) { T.op = null; T.turns = []; T.sid = uuid(); if (/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)) try { T.op = (await (await fetch(`${SB}/rest/v1/operators?slug=eq.${slug}&select=id,slug,name,about,town,country,langs,site,email,wa,tg`, { headers: { apikey: KEY } })).json())[0] || null; } catch { } if (!live()) return; }
  const o = T.op; if (!o) { main.innerHTML = '<section class="top"><h1>No such operator</h1><p class="msg">The link may be old, or they are no longer listed. <a href="/plan">Open the planner</a> instead.</p></section>'; return; }
  main.innerHTML = `<section class="gd"><div class="ghead"><div><h1>Ask about ${esc(o.name)}</h1><p class="soft">${esc(o.town ? o.town + ', ' : '')}${esc(o.country)}. Answers come only from what they wrote about themselves.</p></div><a class="link" href="/plan">Back to the planner</a></div>
  <div class="gcols"><div class="gmain"><div id="glog" aria-live="polite"></div>
    <form class="gbar"><button type="button" id="gmic" class="mic" aria-pressed="false" aria-label="Speak"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button><input id="gq" aria-label="Your question" autocomplete="off" enterkeyhint="send" maxlength="600" placeholder="Ask about ${esc(o.name)}"><button class="btn">Ask</button></form><p id="gnote" class="soft gnote"></p>
    <div class="gset"><label>Language <select id="glang">${LANGS.map(l => `<option value="${l[0]}"${l[0] == V.lang ? ' selected' : ''}>${esc(l[1])}</option>`).join('')}</select></label><label class="gtick"><input type="checkbox" id="galoud"${V.aloud ? ' checked' : ''}> Read answers aloud</label></div></div>
  <aside class="gplan"><h2>${esc(o.name)}</h2><p>${esc(o.about)}</p><button class="btn" id="gw">Write to them</button><div class="gwrite form"></div><p><a class="link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Ask about ${o.name}: ${location.origin}/with/${o.slug}`)}">Share on WhatsApp</a></p><p class="soft grisk">You travel at your own risk. Prices, times and availability are for the operator to tell you.</p></aside></div></section>`;
  const log = $('#glog'), q = $('#gq'); let busy = false;
  const draw = () => { log.innerHTML = T.turns.length ? T.turns.map(t => `<div class="gturn"><p class="gme" dir="auto"><span class="soft">You</span> ${esc(t.q)}</p>${(t.notes || []).map(notice).join('')}<div class="gsay${t.says.length ? '' : ' wait'}" dir="auto">${t.says.length ? pointed(t.says, t.notes, esc) : ''}</div></div>`).join('') : '<div class="gstart"><p>Ask what you would ask them: what they run, when, for whom.</p></div>'; const v = T.turns.at(-1)?.via; $('#gnote').textContent = v == 'rules' ? 'Simple mode: the AI is not answering right now, so replies are in English.' : v ? 'Answered by AI from what they wrote. It can be wrong: ask them before you rely on it.' : ''; };
  async function ask(text, voice) {
    text = String(text).trim().slice(0, 600); if (!text || busy) return; hush(); busy = true; if (voice) { V.aloud = true; $('#galoud').checked = true; } const t = { q: text, says: [], via: '' }; T.turns.push(t); q.value = ''; draw();
    const got = m => { if (m.t == 'say') { t.says.push(m.v); if (V.aloud) say(m); if (live()) draw(); } else if (m.t == 'notice') { (t.notes ||= []).push(m); if (live()) draw(); } else if (m.t == 'end') t.via = m.via; };
    try { const r = await post({ sid: T.sid, who, lang: V.lang, mode: 'plan', voice: !!voice, op: o.slug, messages: T.turns.slice(-6).flatMap(t => [{ role: 'user', text: t.q }, ...(t.says.length ? [{ role: 'assistant', text: t.says.join(' ') }] : [])]) }); if (!r.ok || !r.body) throw 0;
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = ''; for (; ;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l) try { got(JSON.parse(l)); } catch { } } } } catch { }
    if (!t.says.length) t.says.push('No answer came back. Check your connection and ask again.'); busy = false; if (live()) draw(); if (silent()) V.idle?.();
  }
  const E = ear({ el: () => $('#gmic'), box: () => q, live, toast, done: t => ask(t, true) }); onLeave(() => { hush(); E.stop(); V.idle = null; });
  $('#gmic').onclick = () => E.toggle(); $('.gbar').onsubmit = e => { e.preventDefault(); E.stop(); ask(q.value, false); };
  $('#glang').onchange = e => { V.lang = e.target.value; mem('tmt-lang', V.lang); if (mute()) toast('You can speak it and read the answers. This device has no voice to read them aloud.'); }; $('#galoud').onchange = e => { V.aloud = e.target.checked; if (!V.aloud) hush(); };
  $('#gw').onclick = e => { e.target.hidden = true; compose(o, $('.gwrite'), { sid: T.sid }); }; draw();
}

/* ---------- for tour operators ---------- */
// What unhappy guests of small stays in Kerala often wrote about in public reviews: things nobody had told them.
const ASKS = [['Full price', 'The full price, and what costs extra:'], ['Parking', 'Parking:'], ['Hot water and power cuts', 'Hot water, and what happens in a power cut:'], ['Food', 'Meals, and what is included:'], ['Arriving and leaving', 'Check-in and check-out times:'], ['Cancelling', 'If a guest cancels:'], ['Stairs and access', 'Stairs, and how a car gets to us:']];
export function operators() {
  main.innerHTML = `<section class="narrow gfor"><div><h1>For tour operators and local guides</h1><p>Travellers plan here by saying what they want to do. When they want a real person, the guide shows them operators this site has checked and helps them write one clear message: their dates, their group, the places on their plan.</p><p>The message reaches you by email, WhatsApp or Telegram, whichever you use. You answer, you quote, you take the booking. This site sells nothing and takes no commission.</p></div>
  <dl class="gfacts"><div><dt>What reaches you</dt><dd>One written enquiry from the traveller, sent by them, so you reply to a real person.</dd></div><div><dt>What it costs</dt><dd>Nothing while this is a pilot. If that ever changes you are told first, and you can leave at any time.</dd></div><div><dt>What is public</dt><dd>Your name, town, what you run, your languages and how to reach you. The <a href="/numbers">live numbers</a> show how many enquiries were started.</dd></div></dl>
  <form class="form" id="gapply" novalidate><h2>Ask to be listed</h2>
    <label>Name of your business<input name="name" required minlength="2" maxlength="80" autocomplete="organization"></label>
    <div class="two"><label>Town<input name="town" maxlength="80"></label><label>Country<input name="country" required minlength="2" maxlength="60" autocomplete="country-name"></label></div>
    <label>What you run <small>In your own words: what, when in the year, for how many people. The guide answers travellers from this text only.</small><textarea name="about" rows="8" required minlength="20" maxlength="3000"></textarea></label>
    <fieldset class="gasks"><legend>Guests are happiest when these are clear before they come</legend><div>${ASKS.map((a, i) => `<button type="button" data-ask="${i}">${esc(a[0])}</button>`).join('')}</div><p class="soft">Press one to add a line, then finish it.</p></fieldset>
    <label>Languages you answer in<input name="langs" maxlength="120" placeholder="Finnish, English"></label>
    <label>Website <small>Starting with https://</small><input name="site" type="url" maxlength="200" inputmode="url"></label>
    <label>Email for enquiries<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
    <div class="two"><label>WhatsApp number <small>Optional, with country code</small><input name="wa" inputmode="tel" maxlength="20"></label><label>Telegram name <small>Optional</small><input name="tg" maxlength="33"></label></div>
    <label class="tick"><input type="checkbox" name="mine" required><span>I run this business or work for it, and these contact details may be shown to travellers.</span></label>
    <p class="err" id="gerr" hidden></p><button class="btn">Ask to be listed</button><p class="soft">Nothing is shown until a person has checked that you are a real operator. The owner of this site will write to the address you gave.</p></form></section>`;
  const box = $('[name=about]');
  $('.gasks').onclick = e => { const i = e.target.dataset.ask; if (!i) return; const a = ASKS[i][1], old = box.value; if (!old.includes(a) && old.length + a.length < 2990) box.value = old.trimEnd() + (old.trim() ? '\n' : '') + a + ' '; e.target.setAttribute('aria-pressed', 'true'); box.focus(); const at = box.value.indexOf(a) + a.length + 1; box.setSelectionRange(at, at); };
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
    + row(he.booking, 'Booking agent', he.booking ? 'Opens a business’s own site in a cloud browser and stops before paying.' : 'Not set up. The planner opens each business’s own site, email or phone instead.')
    + row(he.reviews, 'Google reviews', he.reviews ? 'Up to five per place, fetched when someone opens them and never kept.' : 'Not set up. Places show what travellers and other guides wrote, and link to Google Maps.')
    + row(he.tracing, 'Langfuse tracing', he.tracing ? 'Each answer can be opened and read step by step.' : 'Not set up. Turns are still recorded in the site’s own database.')
    + row(he.record, 'The record', he.record ? 'Every question and answer is written down for 30 days.' : 'Only the production site can write the record.') : '<li>The switches could not be read just now.</li>';
}
