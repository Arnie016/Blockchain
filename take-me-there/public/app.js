import * as count from '/count.js';
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const main = $('#main'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const nf = n => Math.round(n).toLocaleString('en');
export const many = (n, one, more) => nf(n) + ' ' + (n == 1 ? one : more);

/* ---------- photographs ---------- */
const SIZES = [330, 500, 960, 1280, 1920, 3840];
export const pic = (f, want, w = 9e9) => {
  const s = SIZES.find(x => x >= want) || 3840;
  return s >= w ? `https://upload.wikimedia.org/wikipedia/commons/${f}` : `https://thumb.wikimedia.org/wikipedia/commons/thumb/${f}/${s}px-${f.split('/').pop()}`;
};
// The experience photographs are served from this site; the rest come from Wikimedia.
const src = (p, want) => p.h ? `/img/${p.h}-${want > 960 ? 1920 : 960}.webp` : pic(p.f, want, p.w);
const imgTag = (p, want, alt, extra = '') => `<img src="${esc(src(p, want))}" alt="${esc(alt)}" loading="lazy" decoding="async" ${extra}>`;
const credit = p => `<a href="${esc(p.src)}" rel="noopener" target="_blank">${esc(p.by)}</a>, ${p.lu ? `<a href="${esc(p.lu)}" rel="noopener" target="_blank">${esc(p.lic)}</a>` : esc(p.lic)}`;
// Wikimedia sometimes asks for a pause, so wait and try again. A thumbnail wider than its original never exists, so
// small ones fall back to the original. If neither works, leave the picture out.
document.addEventListener('error', e => {
  const i = e.target; if (i.tagName != 'IMG') return;
  const n = i.dataset.t = (+i.dataset.t || 0) + 1, u = i.src, m = u.match(/commons\/thumb\/(.+)\/330px-[^/]+$/);
  if (n == 1 && u.startsWith('https://thumb.')) return void setTimeout(() => i.src = u, 2000 + Math.random() * 2500);
  if (n == 2 && m) { i.src = 'https://upload.wikimedia.org/wikipedia/commons/' + m[1]; return; }
  const row = i.closest('.open, .gpic, .fcard'); if (row) row.classList.add('np'); i.remove();
}, true);

/* ---------- data ---------- */
const got = {}, get = u => got[u] ||= fetch(u).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).catch(e => { delete got[u]; throw e; });
const [PHOTOS, EXPS] = await Promise.all([get('/photos.json'), get('/experiences.json')]);
export const countries = () => get('/countries.json');
export const airports = async () => (await get('/airports.json')).map(a => ({ i: a[0], city: a[1], c: a[2], la: a[3], lo: a[4], big: a[5], n: a[6] }));
let AIR; const air = async () => AIR ||= await airports();

EXPS.forEach(e => PHOTOS[e.p].h = e.id);

/* ---------- what this person keeps, on this device only ---------- */
const KEY = 'take-me-there';
const blank = () => ({ trip: [], wish: [], been: {}, flights: [], home: '', date: '', nights: {}, order: [] });
let S = blank(); try { S = Object.assign(S, JSON.parse(localStorage[KEY] || '{}')); } catch { }
const save = () => { try { localStorage[KEY] = JSON.stringify(S); } catch { toast('This browser is not letting the site save anything.'); } badge(); };
const badge = () => { const b = $('#tripn'), n = [...S.trip, ...S.wish].filter(x => !x.done).length; b.hidden = !n; b.textContent = n; };
let tt; export const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2800); };
const pid = p => p.n + '|' + p.p;
const inTrip = p => S.trip.some(x => pid(x) == pid(p));
const toggleTrip = p => { if (inTrip(p)) { S.trip = S.trip.filter(x => pid(x) != pid(p)); toast('Taken off your bucket list'); } else { const { k, n, la, lo, d, c, p: t, im, u } = p; S.trip.push({ k, n, la, lo, d: d.slice(0, 160), c, p: t, im, u }); toast('On your bucket list'); } save(); };

/* ---------- geography ---------- */
const rad = Math.PI / 180;
export const km = (a, b) => { const x = Math.sin((b.la - a.la) * rad / 2) ** 2 + Math.cos(a.la * rad) * Math.cos(b.la * rad) * Math.sin((b.lo - a.lo) * rad / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };
const hours = d => d / 830 + .6;
const hm = h => h < 1 ? Math.round(h * 60) + ' min' : `${Math.floor(h)} h ${String(Math.round(h % 1 * 60) % 60).padStart(2, '0')} min`;
const project = (la, lo) => { // Equal Earth, matching countries.json
  let l = ((lo - 11 + 540) % 360 - 180) * rad, m = Math.sqrt(3) / 2, t = Math.asin(m * Math.sin(la * rad)), t2 = t * t, t6 = t2 ** 3;
  return [489.168 + 190.33 * l * Math.cos(t) / (m * (1.340264 + 3 * -.081106 * t2 + t6 * (7 * .000893 + 9 * .003796 * t2))), 262.605 - 190.33 * t * (1.340264 - .081106 * t2 + t6 * (.000893 + .003796 * t2))];
};
const mapSvg = async (cls, click, label, inner = '') => `<svg class="map" viewBox="0 0 1000 480" role="img" aria-label="${esc(label)}">${(await countries()).map(c => { const k = cls(c[0]); return c[1] ? `<path d="${c[1]}"${k ? ` class="${k}"` : ''}${click(c[0]) ? ` data-c="${esc(c[0])}"` : ''}><title>${esc(c[0])}</title></path>` : ''; }).join('')}${inner}</svg>`;

/* ---------- moving around ---------- */
// A trip travels inside its own link.
// #go=Peru&days=8&month=6&who=… : a trip as wishes, short enough for a person or an assistant to copy.
export const asked = hash => { if (!hash.startsWith('#go=')) return null; const u = new URLSearchParams(hash.slice(1)), g = k => (u.get(k) || '').trim(), L = k => g(k).split(',').map(s => s.trim()).filter(Boolean), date = /^20\d\d-\d\d-\d\d$/.test(g('from')) ? g('from') : ''; return { ask: { land: g('go'), area: g('area'), days: +g('days') || 7, month: date ? +date.slice(5, 7) : +g('month') || 0, date, pace: +g('pace') || 2, want: L('want'), not: L('not'), stay: L('stay'), skip: L('skip'), quiet: g('quiet') ? 1 : 0, moves: +g('moves') || 0 }, people: g('who').slice(0, 200) }; };
export const bundle = t => { const a = t.ask; return { land: a.land, area: a.area, month: a.month, date: a.date, pace: a.pace, want: a.want, bases: t.bases.map(b => [b.t, b.n]), days: t.days.map(d => [d.b, d.slots.map(s => s.id)]) }; };
export const pack = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unpack = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
export const go = (u, rep) => { history[rep ? 'replaceState' : 'pushState'](0, '', u); route(); };
document.addEventListener('click', e => {
  if (e.target.closest?.('[data-tell]')) return import('/tell.js').then(m => m.tell());
  const a = e.target.closest('a[href^="/"]');
  if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && !a.target && !/^\/to\//.test(a.getAttribute('href'))) { e.preventDefault(); if ($('#place').open) $('#place').close(); go(a.getAttribute('href')); }
});
addEventListener('popstate', () => route(true));
const people = () => import('/people.js'), gd = () => import('/guide.js'), pl = () => import('/plan.js'), bk = () => import('/bucket.js');
toggleTrip.save = save; export { inTrip, toggleTrip, place, airportField, near as nearAir, gflights, advice, plus, day }; export const plan = () => S; export { EXPS }; export const expPic = e => src(PHOTOS[e.p], 960);
// Everything this site ever wrote on this device, gone in one go.
export const wipe = async () => { if (!confirm('Delete your bucket list, trips, who is coming, flights, passport and photos from this browser? This cannot be undone.')) return; try { for (const k of Object.keys(localStorage)) if (/^(tmt-|take-me-there)/.test(k)) delete localStorage[k]; sessionStorage.clear(); } catch { } await new Promise(ok => { const r = indexedDB.deleteDatabase(KEY); r.onsuccess = r.onerror = r.onblocked = ok; }); location.href = '/'; };
// A real photograph from a country, for a button that stands for it.
// A photograph with its credit line, by experience or by the start of its title.
export const shot = (k, want) => { const e = EXPS.find(x => x.id == k), p = e ? PHOTOS[e.p] : PHOTOS.find(x => x.t.startsWith(k)); return p ? { src: src(p, want), t: p.t, c: p.c, credit: credit(p) } : null; };
export const landPhoto = c => { const p = PHOTOS.filter(p => p.c == c && p.r < 2.6 && p.r > .9).sort((a, b) => (b.h ? 1 : 0) - (a.h ? 1 : 0))[0]; return p ? src(p, 330) : ''; };
import { canListen, listen, speak, boardHTML, board } from '/extras.js';
let voiced = false;
let leave = [], turn = 0; export const onLeave = f => leave.push(f);
async function route(back) {
  leave.splice(0).forEach(f => f()); const me = ++turn, u = new URL(location), [, a = '', b = ''] = u.pathname.split('/').map(decodeURIComponent);
  const tab = { '': '', to: '', explore: 'home', trip: 'plan', bucket: 'bucket', reviews: '', terms: '', plan: 'plan', flights: 'flights', passport: 'passport', photos: 'photos', share: 'photos', people: 'photos', photo: 'photos', about: '', guide: 'plan', with: 'plan', operators: '', numbers: '', show: 'plan', connect: '', agents: '' }[a] ?? 'home';
  $$('[data-nav]').forEach(n => n.dataset.nav == tab ? n.setAttribute('aria-current', 'page') : n.removeAttribute('aria-current'));
  document.body.className = !a || a == 'connect' ? 'land' : a == 'explore' ? 'home' : (a == 'agents' ? 'nofoot agency' : a == 'flights' ? 'nofoot' : a == 'plan' ? 'nofoot bare' : '');
  const page = { '': async l => (await import('/home.js')).home(l), explore: home, find: () => results(u.searchParams.get('q') || ''), do: () => results('', b), country: () => country(b), trip, flights, passport, about, terms, bucket: async l => onLeave(await (await bk()).bucket(l)), reviews: async l => (await bk()).reviews(l), plan: async l => (await pl()).planner(l), with: async l => (await gd()).guide(l, b), guide: async l => u.searchParams.get('op') ? (await gd()).guide(l) : go('/plan' + (u.searchParams.get('q') ? '?q=' + encodeURIComponent(u.searchParams.get('q')) : ''), true), changelog, operators: async () => (await gd()).operators(), numbers: async l => (await gd()).numbers(l), show: async l => (await import('/play.js')).page(l), connect: async l => (await import('/connect.js')).page(l), agents: async l => (await import('/agency.js')).page(l), photos: async l => (await people()).photos(l), share: async l => (await people()).share(l), people: async l => (await people()).person(b, l), photo: async l => (await people()).photo(b, l) }[a] || missing;
  if (!back) scrollTo(0, 0);
  try { await page(() => me == turn); } catch (e) { if (me != turn) return; console.error(e); const lost = /import|module script/i.test(e?.message || ''); if (lost && !(Date.now() - sessionStorage.getItem('again') < 60000)) { sessionStorage.setItem('again', Date.now()); return location.reload(); } main.innerHTML = `<section><h1>That page did not load</h1><p class="msg">The connection may have dropped.</p><button class="btn">Try again</button></section>`; $('.btn', main).onclick = () => lost ? location.reload() : route(); }
  const h = $('h1', main); document.title = a == 'explore' ? 'Explore, Take me there' : (h && a ? h.textContent.trim() + ', ' : '') + 'Take me there';
  if (!back && a) main.focus({ preventScroll: true });
  if (me == turn) { count.seen(); count.ask(); }
}
const missing = () => { main.innerHTML = `<section><h1>Nothing at this address</h1><p class="msg">The link may be old. <a href="/">Search for something to do</a> instead.</p></section>`; };

/* ---------- home ---------- */
const HINT = [['glowworms', 'glowworms'], ['a balloon ride', 'balloon'], ['fire', 'firefest'], ['a river cruise', 'rivercruise'], ['gorillas', 'gorilla'], ['street food', 'streetfood']];
const WORDS = { fire: 'firefest', fireworks: 'firefest', cruise: 'rivercruise', cruises: 'rivercruise', boat: 'rivercruise', ice: 'glacier', food: 'streetfood', animals: 'safari', snow: 'winter', skiing: 'winter', train: 'rail', diving: 'dive', snorkelling: 'turtles', snorkeling: 'turtles', beach: 'islands', onsen: 'hotspring', dance: 'music', trekking: 'hike', flowers: 'blossom', chimpanzee: 'gorilla', elephants: 'safari', lions: 'safari', northern: 'aurora', lights: 'aurora', bungee: 'fly', skydiving: 'fly', carnival: 'festivals', holi: 'festivals', coffee: 'tea', lava: 'volcano' };
const byId = Object.fromEntries(EXPS.map(e => [e.id, e]));
const guess = q => { q = q.toLowerCase().replace(/^(a|an|the|some)\s+/, '').trim(); if (q.length < 2) return []; const w = WORDS[q] && byId[WORDS[q]]; const m = EXPS.filter(e => e != w && (e.n.toLowerCase().split(/[\s,-]+/).some(x => x.startsWith(q)) || e.n.toLowerCase().includes(q) || e.id.startsWith(q))); return [w, ...m].filter(Boolean); };
const clean = q => q.trim().replace(/^(a|an|the|some)\s+/i, '').replace(/\s+ride$/i, '');

function searchBox(form, input, list, onType) {
  let sel = -1, opts = [];
  const close = () => { list.hidden = true; sel = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const draw = async () => {
    const q = input.value, e = guess(q).slice(0, 4); onType?.(e[0], q);
    let c = []; if (q.trim().length > 1) try { c = (await countries()).map(x => x[0]).filter(n => n.toLowerCase().startsWith(q.trim().toLowerCase())).slice(0, 3); } catch { }
    if (input.value != q) return;
    opts = [...e.map(x => ({ u: '/do/' + x.id, h: imgTag(PHOTOS[x.p], 120, '') + `<span>${esc(x.n)}</span><small>${many(x.a, 'place', 'places')}</small>` })), ...c.map(n => ({ u: '/country/' + encodeURIComponent(n), h: `<span>${esc(n)}</span><small>See its menu</small>` }))];
    sel = -1; list.innerHTML = opts.map((o, i) => `<li role="option" id="o${i}" aria-selected="false">${o.h}</li>`).join('');
    list.hidden = !opts.length || document.activeElement != input; input.setAttribute('aria-expanded', String(!list.hidden));
  };
  input.addEventListener('input', draw); input.addEventListener('focus', draw); input.addEventListener('blur', () => setTimeout(close, 160));
  input.addEventListener('keydown', e => {
    if (e.key == 'Escape') return close(); if (!/^Arrow(Up|Down)$/.test(e.key) || list.hidden) return; e.preventDefault();
    sel = (sel + (e.key == 'ArrowDown' ? 1 : -1) + opts.length + 1) % (opts.length + 1); if (sel == opts.length) sel = -1;
    $$('li', list).forEach((l, i) => l.setAttribute('aria-selected', String(i == sel))); sel < 0 ? input.removeAttribute('aria-activedescendant') : input.setAttribute('aria-activedescendant', 'o' + sel);
  });
  list.addEventListener('mousedown', e => { const l = e.target.closest('li'); if (l) { e.preventDefault(); go(opts[$$('li', list).indexOf(l)].u); } });
  form.addEventListener('submit', e => { e.preventDefault(); if (sel >= 0) return go(opts[sel].u); const q = clean(input.value || (input.dataset.hint ?? '')); if (q.length < 2) return input.focus(); go('/find?q=' + encodeURIComponent(q)); });
}
const combo = 'role="combobox" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false" enterkeyhint="search"';

export const MOODS = { alone: 'Being alone', silence: 'Awkward silences', animals: 'Animals', found: 'Discoveries', ways: 'How people live', far: 'Far from home' };
async function home() {
  main.innerHTML = `
  <div class="hero"><div class="bg"></div>
    <form class="ask" role="search"><label for="q">Where can I find</label>
      <div class="row"><div class="field"><ul class="sug" id="sug" role="listbox" aria-label="Suggestions" hidden></ul><input id="q" ${combo} aria-controls="sug" placeholder="glowworms" data-hint="glowworms"></div><button class="btn">Take me there</button>${canListen ? '<button type="button" class="btn alt mic" id="mic" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>Say it</button>' : ''}</div></form>
    <p class="under"><span>174,179 places to go, described by travellers</span><span id="hc"></span><a href="/plan">Or plan a whole trip in one sentence</a></p></div>
  <section aria-labelledby="w"><div class="head"><h2 id="w">Things worth crossing the world for</h2></div><div class="wall">${EXPS.map(e => { const p = PHOTOS[e.p]; return `<a href="/do/${e.id}" style="--r:${Math.min(1.9, Math.max(.9, p.r)).toFixed(2)}">${imgTag(p, 960, '')}<div><strong>${esc(e.n)}</strong><small>${many(e.a, 'place', 'places')} in ${many(e.b, 'country', 'countries')}</small></div></a>`; }).join('')}<button type="button" id="more"><strong>Something else in mind?</strong>Search all 174,179 places</button></div></section>
  <section aria-labelledby="m"><div class="head"><div><h2 id="m">What you notice when you get there</h2><p style="margin-top:10px">Noticed something too? <a href="/share">Share your own photo</a>.</p></div><div class="tabs" id="moods">${Object.entries(MOODS).map(([k, v], i) => `<button data-k="${k}" aria-pressed="${!i}">${v}</button>`).join('')}</div></div><div class="strip" tabindex="0" aria-label="Photographs"></div></section>
  <div class="duo"><div><h2>Every flight you have ever taken</h2><p>Add them once and watch a plane fly your whole life, country by country.</p><a class="btn" href="/flights">Draw my life flights</a></div>
  <div><h2>Travel is the antidote to ignorance</h2><p>Your passport keeps what stamps can't: what you learned, what you got wrong, what you ate, and what nobody told you about.</p><a class="btn alt" href="/passport">Open my passport</a></div></div>${boardHTML(esc)}`;
  board(main, calm);
  const mic = $('#mic'); if (mic) { let stop; mic.onclick = () => { if (mic.getAttribute('aria-pressed') == 'true') return stop?.(); q.value = ''; q.placeholder = 'Listening'; stop = listen(mic, (t, done) => { q.value = t; if (done && t) { voiced = true; $('.ask').requestSubmit(); } }, why => toast(why == 'blocked' ? 'Allow the microphone to search by voice' : 'I did not catch that. Try again.'), () => { q.placeholder = q.dataset.hint || HINT[0][0]; }); }; onLeave(() => stop?.()); }
  const bg = $('.bg'), q = $('#q'); let cur = null;
  const show = e => { if (!e || e == cur) return; cur = e; const p = PHOTOS[e.p], i = new Image(); i.alt = ''; i.src = src(p, innerWidth * Math.min(devicePixelRatio, 2) > 1300 ? 1920 : 960); i.onload = () => { if (cur != e || !bg.isConnected) return; bg.append(i); i.offsetWidth; i.classList.add('on'); setTimeout(() => $$('img', bg).slice(0, -1).forEach(x => x.remove()), 1200); $('#hc').innerHTML = `${esc(p.t)}. Photo: ${credit(p)}`; }; };
  show(byId.glowworms);
  let n = 0; const tick = calm ? 0 : setInterval(() => { if (q.value || document.activeElement == q || scrollY > 300 || mic?.getAttribute('aria-pressed') == 'true') return; n++; const h = HINT[n % HINT.length]; q.placeholder = q.dataset.hint = h[0]; show(byId[h[1]]); if (n >= HINT.length) clearInterval(tick); }, 4500); onLeave(() => clearInterval(tick));
  searchBox($('.ask'), q, $('#sug'), e => show(e));
  $('#more').onclick = () => { scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); q.focus({ preventScroll: true }); };
  const strip = $('.strip'), mood = k => { strip.innerHTML = PHOTOS.filter(p => p.k == k && p.r < 2.6).sort(() => Math.random() - .5).slice(0, 14).map(p => `<figure style="--r:${Math.max(.66, p.r)}">${imgTag(p, 960, p.t)}<blockquote>${esc(p.l)}</blockquote><figcaption><a href="/country/${encodeURIComponent(p.c)}">${esc(p.t)}, ${esc(p.c)}</a><br>Photo: ${credit(p)}</figcaption></figure>`).join(''); strip.scrollLeft = 0; const now = strip.cur = {}; people().then(m => strip.cur == now && m.shared(strip, 'theme=eq.' + k)).then(n => { if (n) strip.scrollLeft = 0; }).catch(() => { }); };
  mood('alone'); $('#moods').onclick = e => { const b = e.target.closest('button'); if (b) { $$('#moods button').forEach(x => x.setAttribute('aria-pressed', String(x == b))); mood(b.dataset.k); } };
}

/* ---------- results ---------- */
const KIND = { d: 'Do', s: 'See', e: 'Eat' };
const row = (p, i) => `<li><button class="open${p.im ? '' : ' np'}" data-i="${i}">${p.im ? `<img src="${esc(pic(p.im, 330))}" alt="" loading="lazy" decoding="async">` : ''}<div><h3>${esc(p.n)}</h3><small>${esc(p.p)}${p.c && p.c != p.p ? ', ' + esc(p.c) : ''}</small><p>${esc(p.d)}</p></div></button></li>`;
async function results(q, id) {
  const e = id && byId[id]; if (id && !e) return missing(); q = q.trim();
  const st = { c: '', k: '', n: 40 }, ph = e && PHOTOS[e.p];
  main.innerHTML = `${ph ? `<div class="banner"><img src="${esc(src(ph, 1920))}" alt=""><p class="credit">${esc(ph.t)}. Photo: ${credit(ph)}</p><div><h1>${esc(e.n)}</h1><p id="cnt">&nbsp;</p><button class="btn" id="wsh" aria-pressed="${S.wish.some(w => w.x == e.id)}">${S.wish.some(w => w.x == e.id) ? 'On your bucket list' : 'Add to bucket list'}</button></div></div>` : ''}
  <section class="top"><form class="find" role="search"><div class="ac" style="flex:1"><input aria-label="Where can I find" ${combo} aria-controls="sug" value="${esc(q)}" placeholder="Try fire, pottery, or hot springs in Japan"><ul id="sug" class="sug" style="top:100%;bottom:auto" role="listbox" hidden></ul></div><button class="btn">Search</button></form><div id="asp"></div>
  ${ph ? '' : `<div class="head"><div><h1>${esc(q ? q[0].toUpperCase() + q.slice(1) : 'Search')}</h1><p id="cnt" class="soft" style="font-size:19px;margin-top:8px">&nbsp;</p></div></div>`}
  <div class="split"><div class="sticky" id="mp"></div><div><div class="tools"><div class="tabs">${[['', 'Everything'], ...Object.entries(KIND)].map(([k, v]) => `<button data-k="${k}" aria-pressed="${!k}">${v}</button>`).join('')}</div><select aria-label="Country"></select></div><ul class="rows" aria-live="polite"></ul></div></div></section>`;
  searchBox($('.find'), $('.find input'), $('#sug'));
  // "Finland for four days" is a trip, not a thing to find. Place and days alone go straight to the planner; anything more is offered.
  const slot = $('#asp'); if (!e && q.length > 2) fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ read: q.slice(0, 300) }), signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).then(o => {
    const s = o?.said; if (!s?.land || !slot.isConnected) return; const to = '/plan?q=' + encodeURIComponent(q); if (s.days && !s.want?.length) return go(to, true);
    const at = s.area ? s.area.replace(/ \([^)]*\)$/, '') : s.land; slot.innerHTML = `<a class="asp" href="${to}"><span><b>${s.days ? `Plan ${many(s.days, 'day', 'days')} in ${esc(at)}` : `Planning a trip to ${esc(at)}?`}</b><small>See it day by day, then change anything.</small></span><i class="btn">Plan it</i></a>`;
  }).catch(() => { });
  $('#wsh')?.addEventListener('click', ev => { const on = S.wish.some(w => w.x == e.id); S.wish = on ? S.wish.filter(w => w.x != e.id) : [{ t: e.n, x: e.id }, ...S.wish]; save(); ev.target.setAttribute('aria-pressed', String(!on)); ev.target.textContent = on ? 'Add to bucket list' : 'On your bucket list'; toast(on ? 'Taken off your bucket list' : 'On your bucket list'); });
  const rows = $('.rows'), sel = $('select', main); let R, seq = 0;
  const load = async () => {
    const my = ++seq; rows.style.opacity = .5;
    const u = `/api/search?${e ? 'e=' + e.id : 'q=' + encodeURIComponent(q)}&n=${st.n}${st.k ? '&k=' + st.k : ''}${st.c ? '&c=' + encodeURIComponent(st.c) : ''}`;
    try { R = await get(u); } catch (x) { if (my != seq || !rows.isConnected) return; rows.style.opacity = 1; rows.innerHTML = q.length < 2 && !e ? '<li class="msg">Type something you want to do, like “surfing” or “street food in Thailand”.</li>' : '<li class="msg">The search did not answer. <button class="link">Try again</button></li>'; const b = $('button', rows); if (b) b.onclick = load; return; }
    if (my != seq || !rows.isConnected) return; rows.style.opacity = 1;
    const all = Object.entries(R.by).sort((a, b) => b[1] - a[1]), tot = all.reduce((s, x) => s + x[1], 0);
    $('#cnt').textContent = tot ? `${many(tot, 'place', 'places')} in ${many(all.length, 'country', 'countries')}` : 'No places found';
    if (voiced) { voiced = false; const f = R.places[0]; speak(tot ? `${many(tot, 'place', 'places')} in ${many(all.length, 'country', 'countries')}.${f ? ` The first is ${f.n}${f.c ? ', in ' + f.c : ''}.` : ''}` : 'I found nothing for that. Try a simpler word.'); }
    sel.innerHTML = `<option value="">Every country</option>` + [...all].sort((a, b) => a[0].localeCompare(b[0])).map(([c, n]) => `<option value="${esc(c)}"${c == st.c ? ' selected' : ''}>${esc(c)} (${n})</option>`).join('');
    rows.innerHTML = R.places.map(row).join('') || `<li class="msg"><h3>Nothing matches “${esc(q)}” yet</h3><p>Try a simpler word, like “pottery” instead of “pottery workshop for beginners”, or pick one of these.</p><p>${EXPS.slice(0, 6).map(x => `<a href="/do/${x.id}">${esc(x.n)}</a>`).join(', ')}</p></li>`;
    if (R.places.length < R.total && st.n < 200) rows.insertAdjacentHTML('beforeend', '<li><button class="btn alt more">Show more places</button></li>');
    const top = all[0]?.[1] || 1, band = n => n ? 'c' + Math.max(1, Math.ceil(5 * Math.log(n + 1) / Math.log(top + 1))) : '';
    const svg = await mapSvg(c => band(R.by[c]) + (c == st.c ? ' sel' : ''), c => R.by[c], 'Map of the countries where you can find this. The country list beside it does the same job.'); if (my != seq || !rows.isConnected) return;
    $('#mp').innerHTML = svg + `<div class="key">Fewer <i style="background:#C5D0F2"></i><i style="background:#93A6E8"></i><i style="background:#5C76DB"></i><i style="background:#2F429F"></i><i style="background:#141B4D"></i> More. Pick a country to see only its places.</div>${st.c ? `<p style="margin-top:16px"><a href="/country/${encodeURIComponent(st.c)}">See everything in ${esc(st.c)}</a></p>` : ''}`;
  };
  $('#mp').onclick = ev => { const p = ev.target.closest('[data-c]'); if (p) { st.c = st.c == p.dataset.c ? '' : p.dataset.c; st.n = 40; load(); } };
  sel.onchange = () => { st.c = sel.value; st.n = 40; load(); };
  $('.tools .tabs').onclick = ev => { const b = ev.target.closest('button'); if (b) { st.k = b.dataset.k; st.n = 40; $$('.tools .tabs button').forEach(x => x.setAttribute('aria-pressed', String(x == b))); load(); } };
  rows.onclick = ev => { if (ev.target.closest('.more')) { st.n += 60; return load(); } const b = ev.target.closest('.open'); if (b) place(R.places[b.dataset.i]); };
  await load();
}

/* ---------- a country as a menu ---------- */
const advice = c => `https://www.gov.uk/foreign-travel-advice/${({ 'United States': 'usa', 'Czech Republic': 'czech-republic', 'DR Congo': 'democratic-republic-of-the-congo', "Côte d'Ivoire": 'cote-d-ivoire', 'Bahamas': 'bahamas', 'Myanmar': 'myanmar', 'São Tomé and Principe': 'sao-tome-and-principe' }[c]) || c.normalize('NFD').replace(/[\u0300-\u036f']/g, '').toLowerCase().replace(/[^a-z]+/g, '-')}`;
const gflights = (a, b, d) => 'https://www.google.com/travel/flights?q=' + encodeURIComponent(`Flights ${a ? 'from ' + a + ' ' : ''}to ${b}${d ? ' on ' + d : ''} one way`);
async function country(c) {
  const C = (await countries()).find(x => x[0].toLowerCase() == c.toLowerCase()); if (!C) return missing(); c = C[0];
  const ph = PHOTOS.filter(p => p.c == c && p.r < 2.6).sort((a, b) => b.r - a.r)[0];
  main.innerHTML = `${ph ? `<div class="banner"><img src="${esc(src(ph, 1920))}" alt=""><p class="credit">${esc(ph.t)}. Photo: ${credit(ph)}</p><div><h1>${esc(c)}</h1></div></div>` : ''}<section class="top">${ph ? '' : `<h1 style="margin-bottom:24px">${esc(c)}</h1>`}
  <p style="font-size:20px;max-width:60ch;margin-bottom:16px">Order it like a menu. Press + on anything that sounds good and it goes on your bucket list.</p>
  <p style="margin-bottom:18px"><a class="btn" href="/plan?q=${encodeURIComponent('A trip to ' + c)}">Plan a trip to ${esc(c)}</a></p>  <div class="linkrow"><a href="/passport#add=${encodeURIComponent(c)}">I've been here</a><a href="${gflights('', c)}" target="_blank" rel="noopener">Flights to ${esc(c)}</a><a href="https://en.wikivoyage.org/wiki/${encodeURIComponent(c)}" target="_blank" rel="noopener">Read the travel guide</a>${c == 'United Kingdom' ? '' : `<a href="${advice(c)}" target="_blank" rel="noopener">Official safety advice</a>`}</div>
  <div id="sh" hidden><h2 style="margin-bottom:18px">What people noticed here</h2><div class="strip" tabindex="0" aria-label="Photographs people shared"></div></div>
  <div class="menu">${Object.entries({ s: 'See', d: 'Do', e: 'Eat' }).map(([k, v]) => `<div data-k="${k}"><h2>${v}</h2><ul></ul></div>`).join('')}</div></section>`;
  const sh = $('#sh'); people().then(m => m.shared($('.strip', sh), 'country=eq.' + encodeURIComponent(c), 12)).then(n => { if (n) sh.hidden = false; }).catch(() => { });
  await Promise.all($$('.menu>div').map(async box => {
    let n = 10, R; const ul = $('ul', box), draw = async () => {
      R = await get(`/api/search?c=${encodeURIComponent(c)}&k=${box.dataset.k}&n=${n}`);
      ul.innerHTML = R.places.map((p, i) => `<li><button class="open${p.im ? '' : ' np'}" data-i="${i}">${p.im ? `<img src="${esc(pic(p.im, 330))}" alt="" loading="lazy" decoding="async">` : ''}<div><h3>${esc(p.n)}</h3><small class="soft">${esc(p.p)}</small><p>${esc(p.d)}</p></div></button><button class="add" data-i="${i}" aria-pressed="${inTrip(p)}" aria-label="Add ${esc(p.n)} to your bucket list">${inTrip(p) ? '✓' : '+'}</button></li>`).join('') || '<li class="soft">No listings yet.</li>';
      if (R.total > n && n < 200) ul.insertAdjacentHTML('beforeend', `<li style="border:0"><button class="btn alt more" style="margin:4px 0;justify-self:start">More of ${nf(R.total)}</button></li>`);
    }; await draw();
    ul.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('more')) { n = Math.min(200, n + 20); return draw(); } const p = R.places[b.dataset.i]; if (b.classList.contains('add')) { toggleTrip(p); const on = inTrip(p); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '✓' : '+'; } else place(p); };
  }));
}

/* ---------- one place ---------- */
const strip = h => new DOMParser().parseFromString(h || '', 'text/html').body.textContent.trim().replace(/\s+/g, ' ');
const safe = u => /^https?:\/\//.test(u || '') ? u : /^\/\//.test(u || '') ? 'https:' + u : '';
const commons = q => fetch('https://commons.wikimedia.org/w/api.php?origin=*&format=json&formatversion=2&action=query&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=500&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl&' + q).then(r => r.json()).then(j => j.query?.pages || []);
const who = i => { const m = i.extmetadata || {}, l = safe(m.LicenseUrl?.value); return `<a href="${esc(safe(i.descriptionurl))}" target="_blank" rel="noopener">${esc(strip(m.Artist?.value).slice(0, 80) || 'See the photo page')}</a>, ${l ? `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(m.LicenseShortName?.value)}</a>` : esc(m.LicenseShortName?.value || '')}`; };
async function place(p, own) { // own: how a page with its own trip adds and removes a place
  const d = $('#place'), at = encodeURIComponent(`${p.n} ${p.p} ${p.c}`), here = encodeURIComponent(`${p.p} ${p.c}`);
  const file = p.im && decodeURIComponent(p.im.split('/').pop());
  d.innerHTML = `<div class="sheet"><button class="x" aria-label="Close">×</button>${p.im ? `<img class="main" src="${esc(pic(p.im, 960))}" alt="${esc(p.n)}"><p class="cap" id="cr">Photo: <a href="https://commons.wikimedia.org/wiki/File:${esc(encodeURIComponent(file))}" target="_blank" rel="noopener">Wikimedia Commons</a></p>` : ''}<div class="in">
  <div><h2>${esc(p.n)}</h2><p class="soft">${esc(p.p)}${p.c && p.c != p.p ? `, <a href="/country/${encodeURIComponent(p.c)}">${esc(p.c)}</a>` : ''}</p></div>
  <p class="big">${esc(p.d)}</p>
  <div class="acts"><button class="btn" id="add" aria-pressed="${own ? own.on() : inTrip(p)}">${own ? own.on() ? own.off : own.add : inTrip(p) ? 'On your bucket list' : 'Add to bucket list'}</button>${p.c ? `<a class="btn alt" href="/passport#add=${encodeURIComponent(p.c)}">I've been here</a>` : ''}</div>
  <dl id="ct" class="ct" hidden></dl>
  <div id="sy" hidden></div>
  <div id="nr" hidden><h3 style="margin-bottom:10px">Photos people took nearby</h3><div class="near"></div></div>
  <div><h3>Before you book</h3><div class="out"><a href="https://www.google.com/maps/search/?api=1&query=${at}" target="_blank" rel="noopener">Google Maps</a><a href="https://www.tripadvisor.com/Search?q=${at}" target="_blank" rel="noopener">Tripadvisor</a><a href="https://www.getyourguide.com/s/?q=${at}" target="_blank" rel="noopener">Tours and tickets</a><a href="https://www.booking.com/searchresults.html?ss=${here}" target="_blank" rel="noopener">Places to stay</a><a href="${gflights('', p.p + ', ' + p.c)}" target="_blank" rel="noopener">Flights</a><a href="https://en.wikivoyage.org/wiki/${esc(p.u)}" target="_blank" rel="noopener">Full travel guide</a></div></div>
  <p class="warn">You go at your own risk. A traveller wrote this${/^20\d\d$/.test(p.y) ? ' and it was last checked in ' + p.y : ''}, so confirm it is open, legal and safe first${p.x ? '' : '. The exact spot is not recorded, only the town'}.</p></div></div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0; $('.x', d).onclick = () => d.close(); d.onclick = e => { if (e.target == d) d.close(); };
  const facts = o => { const web = /^https?:\/\//.test(o.site || '') ? o.site : '', L = [['Hours', esc(o.h)], ['Price', esc(o.r)], ['Address', esc(o.ad)], ['Phone', o.f && `<a href="tel:${esc(String(o.f).replace(/[^\d+]/g, ''))}">${esc(o.f)}</a>`], ['Email', o.e && `<a href="mailto:${esc(o.e)}">${esc(o.e)}</a>`], ['Website', web && `<a href="${esc(web)}" target="_blank" rel="noopener">${esc(web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').slice(0, 48))}</a>`]].filter(x => x[1]); if (!L.length || !$('#ct')) return; $('#ct').innerHTML = L.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); $('#ct').hidden = false; };
  if (p.full) facts(p); const info = p.c ? get(`/api/plan?c=${encodeURIComponent(p.c)}&id=${encodeURIComponent(pid(p))}`).then(o => { if (d.open && $('.sheet h2', d)?.textContent == p.n) facts({ ...o, site: o.u }); return o; }).catch(() => null) : Promise.resolve(null); const sy = $('#sy'); info.then(async o => { if (sy.isConnected) await (await bk()).said(sy, p, o, () => sy.isConnected); }).catch(() => { });
  $('#add').onclick = e => { if (own) { own.flip(); const on = own.on(); e.target.setAttribute('aria-pressed', String(on)); return void (e.target.textContent = on ? own.off : own.add); } toggleTrip(p); const on = inTrip(p); e.target.setAttribute('aria-pressed', String(on)); e.target.textContent = on ? 'On your bucket list' : 'Add to bucket list'; $$('.menu .add').forEach(b => { if (b.previousElementSibling?.querySelector('h3')?.textContent == p.n) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '✓' : '+'; } }); };
  const box = $('.sheet', d), mine = () => box.isConnected;
  if (file) commons('titles=' + encodeURIComponent('File:' + file)).then(r => { const i = r[0]?.imageinfo?.[0]; if (i && mine()) $('#cr').innerHTML = 'Photo: ' + who(i); }).catch(() => { });
  // Real photographs people took close to this spot, straight from Wikimedia Commons.
  if (p.x) commons(`generator=geosearch&ggsnamespace=6&ggsradius=400&ggslimit=30&ggscoord=${p.la}|${p.lo}`).then(r => {
    const L = r.filter(x => x.imageinfo?.[0] && /jpeg|webp/.test(x.imageinfo[0].mime) && x.imageinfo[0].width > 1400 && !/map|plan|logo|sign|diagram|1[89]\d\d/i.test(x.title) && x.title.slice(5).replace(/ /g, '_') != file).slice(0, 6); if (!L.length || !mine()) return;
    $('.near', d).innerHTML = L.map(x => { const i = x.imageinfo[0]; return `<a href="${esc(safe(i.descriptionurl))}" target="_blank" rel="noopener" title="${esc(strip(i.extmetadata?.Artist?.value).slice(0, 80))}, ${esc(i.extmetadata?.LicenseShortName?.value || '')}"><img src="${esc(safe(i.thumburl))}" alt="${esc(x.title.slice(5).replace(/\.\w+$/, ''))}" loading="lazy"></a>`; }).join(''); $('#nr').hidden = false;
  }).catch(() => { });
}

/* ---------- airport picker ---------- */
function airportField(input, onPick) {
  const ul = document.createElement('ul'); ul.hidden = true; ul.setAttribute('role', 'listbox'); ul.id = input.id + '-l'; input.setAttribute('aria-controls', ul.id); input.after(ul); let L = [], sel = -1;
  const f = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pick = a => { input.value = `${a.city} (${a.i})`; input.dataset.i = a.i; ul.hidden = true; input.setAttribute('aria-expanded', 'false'); onPick?.(a); };
  input.addEventListener('input', async () => { delete input.dataset.i; const q = f(input.value.trim()); if (q.length < 2) return ul.hidden = true; const A = await air(); L = A.map(a => { const c = f(a.city), i = a.i.toLowerCase(); return [i == q ? 9 : c == q ? 7 : c.startsWith(q) ? 5 : f(a.n).includes(q) ? 3 : f(a.c).startsWith(q) ? 2 : 0, a]; }).filter(x => x[0]).sort((x, y) => y[0] + y[1].big * 1.5 - x[0] - x[1].big * 1.5).slice(0, 7).map(x => x[1]); sel = L.length ? 0 : -1; draw(); });
  const draw = () => { ul.hidden = !L.length; input.setAttribute('aria-expanded', String(!!L.length)); ul.innerHTML = L.map((a, i) => `<li role="option" aria-selected="${i == sel}">${esc(a.city)} (${a.i})<br><small>${esc(a.n)}, ${esc(a.c)}</small></li>`).join(''); };
  input.addEventListener('keydown', e => { if (ul.hidden) return; if (/Arrow(Up|Down)/.test(e.key)) { e.preventDefault(); sel = (sel + (e.key == 'ArrowDown' ? 1 : -1) + L.length) % L.length; draw(); } else if (e.key == 'Enter' && sel >= 0) { e.preventDefault(); pick(L[sel]); } else if (e.key == 'Escape') ul.hidden = true; });
  ul.addEventListener('mousedown', e => { const l = e.target.closest('li'); if (l) { e.preventDefault(); pick(L[$$('li', ul).indexOf(l)]); } }); input.addEventListener('blur', () => setTimeout(() => ul.hidden = true, 150));
}
const near = (A, p) => A.reduce((b, a) => { const d = km(a, p) - a.big * 90; return d < b[0] ? [d, a] : b; }, [1e9])[1];
const acAttr = 'role="combobox" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false"';

/* ---------- trip ---------- */
const plus = (d, n) => { const x = new Date(d + 'T12:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const day = d => new Date(d + 'T12:00Z').toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
function shortest(start, stops) { // nearest first, then uncross the route
  let left = [...stops], r = [], at = start || left[0]; while (left.length) { left.sort((a, b) => km(at, a) - km(at, b)); at = left.shift(); r.push(at); }
  const len = r => (start ? km(start, r[0]) + km(r.at(-1), start) : 0) + r.slice(1).reduce((s, x, i) => s + km(r[i], x), 0);
  for (let go = true, g = 0; go && g < 60; g++) { go = false; for (let i = 0; i < r.length - 1; i++)for (let j = i + 1; j < r.length; j++) { const n = [...r.slice(0, i), ...r.slice(i, j + 1).reverse(), ...r.slice(j + 1)]; if (len(n) < len(r) - .5) { r = n; go = true; } } } return r;
}
const bare = t => t.replace(/ \([^)]*\)$/, '');
const towns = () => { const m = new Map(); for (const p of S.trip) { const k = p.p + '|' + p.c; if (!m.has(k)) m.set(k, { k, t: bare(p.p), c: p.c, la: p.la, lo: p.lo, L: [] }); m.get(k).L.push(p); } const o = S.order; return [...m.values()].sort((a, b) => (o.indexOf(a.k) + 1 || 99) - (o.indexOf(b.k) + 1 || 99)); };
async function trip(live = () => true) {
  if (!S.trip.length) { main.innerHTML = `<section class="top"><h1>Between countries</h1><p class="msg" style="font-size:20px">Save places in more than one country and this page works out the route, the distances and where to fly.</p><a class="btn" href="/">Find something to do</a></section>`; return; }
  const A = await air(), T = towns(), H = A.find(a => a.i == S.home), day0 = S.date; if (!live()) return;
  let total = 0, h = 0, cur = day0, flightsN = 0; const pts = [], legs = []; let prev = H && { la: H.la, lo: H.lo, t: H.city, a: H };
  const hop = (a, b, d) => { const D = km(a, b); total += D; if (D < 1) return ''; if (D < 260) { h += D / 60; return `<p class="go">${nf(D)} km over land, about ${hm(D / 60)} by road<a href="https://www.google.com/maps/dir/?api=1&origin=${a.la},${a.lo}&destination=${b.la},${b.lo}" target="_blank" rel="noopener">Directions</a></p>`; } const x = a.a || near(A, a), y = b.a || near(A, b); if (x == y) { h += D / 60; return `<p class="go">${nf(D)} km over land or water</p>`; } h += hours(D); flightsN++; return `<p class="go">Fly ${esc(x.city)} (${x.i}) to ${esc(y.city)} (${y.i}), ${nf(D)} km, about ${hm(hours(D))} in the air<a href="${gflights(x.i, y.i, d)}" target="_blank" rel="noopener">See prices${d ? ' for ' + day(d) : ''}</a></p>`; };
  if (H) pts.push(H);
  for (const [i, s] of T.entries()) { const way = prev ? hop(prev, s, cur) : ''; pts.push(s); const n = S.nights[s.k] ?? 2; legs.push(`<li>${way}<div class="stop"><div><h3>${esc(s.t)}${s.c != s.t ? ', ' + esc(s.c) : ''}</h3>${cur ? `<small class="soft">${day(cur)} to ${day(plus(cur, n))}</small>` : ''}</div><label>Nights <input type="number" min="0" max="60" value="${n}" data-n="${esc(s.k)}"></label></div>${s.L.map(p => `<div class="it"><button class="link open" data-p="${esc(pid(p))}">${esc(p.n)}</button><button class="link soft" data-x="${esc(pid(p))}" aria-label="Remove ${esc(p.n)}">Remove</button></div>`).join('')}${T.length > 1 ? `<div class="go">${i ? `<button class="link" data-up="${i}">Move earlier</button>` : ''}${i < T.length - 1 ? `<button class="link" data-up="${i + 1}">Move later</button>` : ''}</div>` : ''}</li>`); if (cur) cur = plus(cur, n); prev = s; }
  if (H) { legs.push(`<li>${hop(prev, prev && { la: H.la, lo: H.lo, a: H }, cur)}<h3>Home, ${esc(H.city)}</h3></li>`); pts.push(H); }
  const nights = T.reduce((s, x) => s + (S.nights[x.k] ?? 2), 0), xy = pts.map(p => project(p.la, p.lo));
  const line = xy.slice(1).map((b, i) => { const a = xy[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); return `<path class="route" d="M${a}Q${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2 - d * .18} ${b}"/>`; }).join('') + T.slice(0, 14).map(s => { const [x, y] = project(s.la, s.lo); return `<text x="${x + 6}" y="${y - 6}">${esc(s.t)}</text>`; }).join('');
  const inC = new Set(T.map(s => s.c)), svg = await mapSvg(c => inC.has(c) ? 'c2' : '', () => false, 'Your route on a world map', line); if (!live()) return;
  main.innerHTML = `<section class="top"><h1>Between countries</h1><p style="margin:-6px 0 22px"><a href="/plan">Back to the planner</a></p><div class="sum"><div><b>${T.length}</b>${T.length == 1 ? 'stop' : 'stops'}</div><div><b>${nights}</b>nights</div><div><b>${nf(total)} km</b>${H ? 'there and back' : 'between stops'}</div><div><b>${hm(h)}</b>moving, before waits</div></div>
  <div class="split"><div class="sticky">${svg}<div class="form" style="margin-top:20px"><div class="two"><label>Fly from<span class="ac"><input id="hm" ${acAttr} placeholder="City or airport code" value="${H ? esc(`${H.city} (${H.i})`) : ''}"></span></label><label>Leave on<input type="date" id="dt" value="${esc(day0)}"></label></div><div style="display:flex;gap:10px;flex-wrap:wrap">${T.length > 2 ? '<button class="btn" id="best">Put stops in the shortest order</button>' : ''}<button class="btn alt" id="copy">Copy the plan</button></div></div>
  <p class="warn" style="margin-top:20px">Distances are straight lines and times are estimates. Prices open on Google Flights, where they are live. Check visas and official travel advice for each country before you pay for anything.</p></div><ol class="legs">${legs.join('')}</ol></div></section>`;
  airportField($('#hm'), a => { S.home = a.i; save(); trip(live); });
  $('#hm').addEventListener('change', e => { if (!e.target.value.trim()) { S.home = ''; save(); trip(live); } });
  $('#dt').onchange = e => { S.date = e.target.value; save(); trip(live); };
  $('#best')?.addEventListener('click', () => { S.order = shortest(H, T).map(x => x.k); save(); trip(live); toast('Shortest order found'); });
  $('#copy').onclick = async () => { const s = T.map(x => `${x.t}, ${x.c} (${S.nights[x.k] ?? 2} nights)\n` + x.L.map(p => '  ' + p.n).join('\n')).join('\n\n'); try { await navigator.clipboard.writeText('My trip\n\n' + s); toast('Plan copied'); } catch { toast('This browser blocked copying'); } };
  const ol = $('.legs'); ol.onchange = e => { if (e.target.dataset.n) { S.nights[e.target.dataset.n] = Math.min(60, Math.max(0, +e.target.value || 0)); save(); trip(live); } };
  ol.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x) { toggleTrip(S.trip.find(p => pid(p) == b.dataset.x)); trip(live); } else if (b.dataset.p) place({ x: 1, y: '', ...S.trip.find(p => pid(p) == b.dataset.p) }); else if (b.dataset.up) { const o = T.map(x => x.k), i = +b.dataset.up;[o[i - 1], o[i]] = [o[i], o[i - 1]]; S.order = o; save(); trip(live); } };
}

/* ---------- life flights ---------- */
const SAMPLE = [['DEL', 'SIN', 2009], ['SIN', 'KUL', 2012], ['SIN', 'BKK', 2014], ['BKK', 'HND', 2016], ['HND', 'SIN', 2016], ['SIN', 'AKL', 2019], ['AKL', 'SYD', 2019], ['SYD', 'SIN', 2019], ['SIN', 'DOH', 2023], ['DOH', 'LHR', 2023], ['LHR', 'KEF', 2023], ['KEF', 'JFK', 2024], ['JFK', 'LIM', 2024]].map(([a, b, y]) => ({ a, b, y }));
async function flights(live = () => true) {
  const A = await air(), by = Object.fromEntries(A.map(a => [a.i, a])); if (!live()) return;
  const shared = shareIn(location.hash), S2 = shared && (await shared); if (!live()) return; const read = !!S2;
  let demo = false; const mine = () => (read ? S2.f : demo ? SAMPLE : S.flights).filter(f => by[f.a] && by[f.b]);
  main.innerHTML = `<div class="fly"><div class="sky"><div class="hud"><p id="now" aria-live="off"></p><button class="btn" id="play">Fly it all</button></div></div><div class="side"><h1>${read ? esc(S2.n || 'Someone') + "'s life flights" : 'Life flights'}</h1><div id="st"></div>
  ${read ? '<a class="btn" href="/flights">Draw my own</a>' : `<form class="form" style="margin:18px 0 26px"><div class="two"><label>From<span class="ac"><input id="fa" ${acAttr} placeholder="Singapore"></span></label><label>To<span class="ac"><input id="fb" ${acAttr} placeholder="Auckland"></span></label></div><div class="two"><label>Year<input id="fy" type="number" min="1930" max="2100" value="${new Date().getFullYear()}"></label><label style="align-content:end"><button class="btn">Add flight</button></label></div></form>`}<ul class="flist"></ul></div></div>`;
  let globe; const draw = () => {
    const F = mine(), D = F.reduce((s, f) => s + km(by[f.a], by[f.b]), 0), C = new Set(F.flatMap(f => [by[f.a].c, by[f.b].c]));
    $('#st').innerHTML = F.length ? `${demo ? '<p class="soft">This is a made-up example. Add your own flight to replace it.</p>' : ''}<div class="sum"><div><b>${F.length}</b>${F.length == 1 ? 'flight' : 'flights'}</div><div><b>${C.size}</b>${C.size == 1 ? 'country' : 'countries'}</div><div><b>${nf(D)} km</b>${(D / 40075).toFixed(1)} times around Earth</div></div>` : '<p class="soft" style="font-size:19px">Add your first flight and it takes off on the globe.</p>';
    $('.flist').innerHTML = F.map((f, i) => `<li><span>${esc(by[f.a].city)} to ${esc(by[f.b].city)}<small>${f.y ? esc(f.y) + ', ' : ''}${nf(km(by[f.a], by[f.b]))} km</small></span>${read || demo ? '' : `<button class="link soft" data-i="${S.flights.indexOf(f)}" aria-label="Remove flight ${esc(by[f.a].city)} to ${esc(by[f.b].city)}">Remove</button>`}</li>`).join('') + (read ? '' : `<li style="gap:10px;padding:18px 0;justify-content:start;flex-wrap:wrap">${!F.length ? '<button class="btn alt" id="demo">Watch an example</button>' : demo ? '' : '<button class="btn alt" id="share">Copy a link to share</button><a class="btn alt" href="/passport">Add what you learned</a>'}</li>`);
    $('#play').hidden = !F.length; globe?.set(F.map(f => ({ a: by[f.a], b: by[f.b], y: f.y })));
    $('#demo')?.addEventListener('click', () => { demo = true; draw(); globe?.play(); }); $('#share')?.addEventListener('click', share);
  }; draw();
  $('.flist').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { S.flights.splice(+b.dataset.i, 1); save(); draw(); } };
  if (!read) {
    airportField($('#fa')); airportField($('#fb'));
    $('.side form').onsubmit = e => { e.preventDefault(); const a = $('#fa').dataset.i, b = $('#fb').dataset.i; if (!a || !b) { toast('Pick both airports from the list'); return $(a ? '#fb' : '#fa').focus(); } if (a == b) return toast('Those are the same airport'); demo = false; const y = Math.min(2100, Math.max(1930, +$('#fy').value || 0)) || 0; S.flights.push({ a, b, y }); S.flights.sort((x, z) => x.y - z.y); for (const c of [by[a].c, by[b].c]) S.been[c] ||= {}; save(); draw(); globe?.play(S.flights.findIndex(f => f.a == a && f.b == b && f.y == y), 1); const A = by[b]; $('#fa').value = `${A.city} (${A.i})`; $('#fa').dataset.i = A.i; $('#fb').value = ''; delete $('#fb').dataset.i; $('#fb').focus({ preventScroll: true }); };
  }
  try { const { makeGlobe } = await import('/globe.js'); if (!live()) return; globe = await makeGlobe($('.sky'), s => { const n = $('#now'); if (n) n.textContent = s; }, r => { const b = $('#play'); if (b) b.textContent = r ? 'Stop' : 'Fly it all'; }, calm); if (!live()) return globe.end(); onLeave(() => globe.end()); globe.set(mine().map(f => ({ a: by[f.a], b: by[f.b], y: f.y }))); $('#play').onclick = () => globe.playing ? globe.stop() : globe.play(); if (read) globe.play(); }
  catch (e) { console.error(e); $('#now').textContent = 'The globe needs WebGL, which this browser has turned off. Your list still works.'; $('#play').hidden = true; }
}

/* ---------- sharing: everything travels inside the link, nothing is uploaded ---------- */
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pipe = async (u, s) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());
async function share() {
  const n = (prompt('What name should people see on it?', S.name || '') || '').trim().slice(0, 40); if (!n) return; S.name = n; save();
  const s = b64(await pipe(new TextEncoder().encode(JSON.stringify({ n, b: S.been, f: S.flights })), new CompressionStream('deflate-raw')));
  const u = `${location.origin}${location.pathname}#p=${s}`; if (u.length > 30000) return toast('That is too much writing for one link. Shorten a few entries first.');
  try { await navigator.clipboard.writeText(u); toast('Link copied. Anyone who has it can read it.'); } catch { prompt('Copy this link', u); }
}
function shareIn(h) {
  const m = h.match(/^#p=([\w-]+)$/); if (!m) return null;
  return (async () => { try {
    const o = JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), new DecompressionStream('deflate-raw')))), names = new Set((await countries()).map(c => c[0])), been = {};
    for (const [c, e] of Object.entries(o.b || {})) if (names.has(c)) been[c] = Object.fromEntries(ASK.map(([k]) => [k, String(e?.[k] || '').slice(0, 2000)]).filter(x => x[1]));
    return { n: String(o.n || '').slice(0, 40), b: been, f: (Array.isArray(o.f) ? o.f : []).slice(0, 2000).map(f => ({ a: String(f.a), b: String(f.b), y: +f.y || 0 })) };
  } catch { toast('That shared link is incomplete. Ask for it again.'); return null; } })();
}

/* ---------- photos you add stay in this browser ---------- */
const db = () => new Promise((ok, no) => { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore('ph', { keyPath: 'id' }).createIndex('c', 'c'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (m, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('ph', m), r = f(t.objectStore('ph')); t.oncomplete = () => { ok(r?.result); d.close(); }; t.onerror = () => no(t.error); }); };
const myPhotos = () => tx('readonly', s => s.getAll()).catch(() => []);
async function addPhoto(c, file) { const b = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(b.width, b.height)), v = document.createElement('canvas'); v.width = b.width * k; v.height = b.height * k; v.getContext('2d').drawImage(b, 0, 0, v.width, v.height); const blob = await new Promise(r => v.toBlob(r, 'image/jpeg', .85)); await tx('readwrite', s => s.put({ id: Date.now() + Math.random(), c, blob })); }

/* ---------- passport ---------- */
const ASK = [['learned', 'What did you learn there?'], ['wrong', 'What did you believe before you went that turned out to be wrong?'], ['people', 'Who did you meet?'], ['ate', 'What did you eat?'], ['did', 'What did you do?'], ['loved', 'What did you love?'], ['disliked', "What didn't you like?"], ['hidden', 'What is underrated, that nobody told you about?'], ['better', 'What would make life better for the people who live there?']];
const has = (e, k) => !!(e?.[k] || '').trim(), foods = b => Object.values(b).flatMap(e => (e.ate || '').split(/[,\n;]+/).map(s => s.trim().toLowerCase()).filter(Boolean));
const ACH = [['First stamp', 'Go to one country', 1, b => Object.keys(b).length], ['Wrong, and glad', 'Drop 3 beliefs that turned out to be wrong', 3, b => Object.values(b).filter(e => has(e, 'wrong')).length], ['Ten tastes', 'Eat 10 different things', 10, b => new Set(foods(b)).size], ['Not just the sights', 'Write about someone you met in 3 countries', 3, b => Object.values(b).filter(e => has(e, 'people')).length], ['Off the list', 'Share 3 things nobody told you about', 3, b => Object.values(b).filter(e => has(e, 'hidden')).length], ['Honest traveller', "Say what you didn't like, once", 1, b => Object.values(b).filter(e => has(e, 'disliked')).length], ['Looking closer', 'Think about how life could be better in 3 countries', 3, b => Object.values(b).filter(e => has(e, 'better')).length], ['Around the Earth', 'Fly 40,075 km', 40075, (b, f, by) => f.reduce((s, x) => s + (by[x.a] && by[x.b] ? km(by[x.a], by[x.b]) : 0), 0)], ['Ten countries, ten lessons', 'Learn something in 10 countries', 10, b => Object.values(b).filter(e => has(e, 'learned')).length]];
async function passport(live = () => true) {
  const C = await countries(), A = await air(), by = Object.fromEntries(A.map(a => [a.i, a])), sh = await (shareIn(location.hash) || null); if (!live()) return;
  const add = decodeURIComponent((location.hash.match(/^#add=(.+)/) || [])[1] || ''); if (add) history.replaceState(0, '', '/passport');
  const read = !!sh, B = read ? sh.b : S.been, F = read ? sh.f : S.flights, P = read ? [] : await myPhotos(); if (!live()) return;
  const names = Object.keys(B).sort((a, b) => (Object.keys(B[b]).length > 0) - (Object.keys(B[a]).length > 0) || a.localeCompare(b)), learned = names.filter(c => has(B[c], 'learned') || has(B[c], 'wrong'));
  const urls = []; onLeave(() => urls.forEach(URL.revokeObjectURL)); const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
  const svg = await mapSvg(c => learned.includes(c) ? 'c5' : B[c] ? 'c1' : '', () => !read, 'World map of where you have been and where you learned something'); if (!live()) return;
  main.innerHTML = `<section class="top"><div class="head"><h1>${read ? esc(sh.n || 'Someone') + "'s passport" : 'Your passport'}</h1>${read ? '<a class="btn" href="/passport">Start my own</a>' : names.length ? '<button class="btn alt" id="share">Copy a link to share</button>' : ''}</div>
  ${svg}<div class="key"><i style="background:var(--mist)"></i> Not yet <i style="background:#C5D0F2;margin-left:12px"></i> Been there <i style="background:#141B4D;margin-left:12px"></i> Learned something there</div>
  <p style="font-size:clamp(22px,2.6vw,32px);line-height:1.25;margin:34px 0;max-width:34ch;font-weight:500">${names.length ? `Been to ${many(names.length, 'country', 'countries')}. Learned something from ${learned.length == names.length ? 'every one' : nf(learned.length)}.` : read ? 'Nothing written yet.' : 'A stamp proves you were there. This is for what changed in your head.'}</p>
  <div class="pass"><div>${read ? '' : `<form class="form" id="new"><label>Add a country<select id="cs"><option value="">Choose, or press it on the map</option>${C.map(c => c[0]).sort((a, b) => a.localeCompare(b)).map(c => `<option>${esc(c)}</option>`).join('')}</select></label></form><div id="ed" style="margin-top:20px"></div>`}
  <div id="en" style="margin-top:30px">${names.map(c => `<article class="entry"><div class="it" style="display:flex;justify-content:space-between;gap:12px"><h2 style="font-size:30px"><a href="/country/${encodeURIComponent(c)}" style="text-decoration:none">${esc(c)}</a></h2>${read ? '' : `<button class="link" data-e="${esc(c)}">${Object.keys(B[c]).length ? 'Edit' : 'Write about it'}</button>`}</div><dl>${ASK.filter(([k]) => has(B[c], k)).map(([k, q]) => `<div><dt>${esc(q)}</dt><dd>${esc(B[c][k])}</dd></div>`).join('')}</dl><div class="ph">${P.filter(p => p.c == c).map(p => `<img src="${url(p.blob)}" alt="Your photo from ${esc(c)}">`).join('')}</div></article>`).join('')}</div></div>
  <div><h2 style="font-size:30px;margin-bottom:14px">Achievements</h2><ul class="ach">${ACH.map(([n, d, t, f]) => { const v = Math.min(t, f(B, F, by)); return `<li class="${v >= t ? 'got' : ''}"><b>${n}</b><p>${esc(d)}</p><span class="n">${v >= t ? 'Earned' : `${nf(v)} of ${nf(t)}`}</span></li>`; }).join('')}</ul>${read ? '' : `<p class="warn" style="margin-top:28px">Your passport, bucket list, trips and photos live only in this browser. Nobody else can see them unless you share a link, and shared links leave out photos. To show one to everybody, <a href="/share">share it on the wall</a>. <button class="link" id="bk">Save a backup file</button> or <label class="link" style="cursor:pointer">load one<input type="file" id="ld" accept="application/json" class="vh" hidden></label>, or <button class="link" id="wp">delete everything on this device</button>.</p>`}</div></div></section>`;
  if (read) return;
  const edit = c => {
    const e = S.been[c] || {}; $('#cs').value = c;
    $('#ed').innerHTML = `<form class="form"><h2 style="font-size:32px">${esc(c)}</h2><p class="soft">Answer what you like and skip the rest.</p>${ASK.map(([k, q]) => `<label>${esc(q)}${k == 'ate' ? '<small>Separate dishes with commas</small>' : ''}<textarea name="${k}" maxlength="2000">${esc(e[k] || '')}</textarea></label>`).join('')}<label>Your own photos<small>They stay on this device. No AI pictures, please.</small><input type="file" name="ph" accept="image/*" multiple></label><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn">Save ${esc(c)}</button>${S.been[c] ? '<button type="button" class="btn alt" id="rm">Remove country</button>' : ''}</div></form>`;
    const f = $('#ed form'); f.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    f.onsubmit = async ev => { ev.preventDefault(); const o = {}; for (const [k] of ASK) { const v = f[k].value.trim(); if (v) o[k] = v; } const before = ACH.map(a => a[3](S.been, S.flights, by) >= a[2]); S.been[c] = o; save(); let bad = 0; for (const x of f.ph.files) try { await addPhoto(c, x); } catch { bad++; } const won = ACH.find((a, i) => !before[i] && a[3](S.been, S.flights, by) >= a[2]); await passport(live); scrollTo(0, 0); toast(bad ? 'Saved, but some photos could not be read' : won ? 'Achievement earned: ' + won[0] : c + ' saved'); };
    $('#rm')?.addEventListener('click', async () => { if (!confirm(`Remove ${c} and everything you wrote about it?`)) return; delete S.been[c]; save(); const mine = (await myPhotos()).filter(p => p.c == c); for (const p of mine) await tx('readwrite', s => s.delete(p.id)); passport(live); });
  };
  $('#cs').onchange = e => e.target.value && edit(e.target.value); $('.map').onclick = e => { const p = e.target.closest('[data-c]'); if (p) edit(p.dataset.c); };
  $('#en').onclick = e => { const b = e.target.closest('[data-e]'); if (b) edit(b.dataset.e); }; $('#share')?.addEventListener('click', share);
  $('#bk').onclick = () => { const a = document.createElement('a'); a.href = url(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = 'take-me-there-backup.json'; a.click(); toast('Backup saved, without photos'); };
  $('#wp').onclick = wipe;
  $('#ld').onchange = async e => { try { const o = JSON.parse(await e.target.files[0].text()), ok = o && Array.isArray(o.trip) && Array.isArray(o.flights) && o.been && typeof o.been == 'object'; if (!ok) throw 0; if (!confirm('Replace what is in this browser with the backup?')) return; S = Object.assign(blank(), o); save(); passport(live); } catch { toast('That is not a backup from this site'); } };
  if (add && C.some(c => c[0] == add)) edit(add);
}

// What changed, from the same file that sits in the code.
async function changelog() {
  const r = await fetch('/changelog.md'); if (!r.ok) throw Error('changelog'); const L = (await r.text()).split('\n').filter(l => l.trim()); let on = false, h = '';
  for (const l of L) { const li = l.startsWith('- '); if (li != on) { h += li ? '<ul>' : '</ul>'; on = li; } h += li ? `<li>${esc(l.slice(2))}</li>` : l.startsWith('## ') ? `<h2>${esc(l.slice(3))}</h2>` : l.startsWith('# ') ? `<h1>${esc(l.slice(2))}</h1>` : `<p>${esc(l)}</p>`; }
  main.innerHTML = `<section class="top"><div class="prose">${h}${on ? '</ul>' : ''}</div></section>`;
}
function terms() {
  main.innerHTML = `<section class="top"><div class="prose"><h1>Terms and privacy</h1><p style="font-size:21px">Plain words, because you should be able to read them before a trip and not after.</p>
  <h2>Using this site</h2><p>It is free. It helps you find places and plan a trip. It is not a travel agency: it sells nothing, takes no commission, holds no money and makes no bookings in its own name. When you book, you book with the business itself, under that business's terms.</p>
  <p><strong>You travel at your own risk.</strong> Descriptions were written by volunteers and can be wrong, old or unsafe. Plans, warnings and estimates are worked out by software, which makes mistakes. Nothing here is medical, legal or safety advice. Check with the business, a doctor and your government before you go. As far as the law allows, this site is not responsible for what happens on your trip.</p>
  <p>The planner will not help with fake papers, buying drugs, paid sex, anything that harms a child, smuggling, trespassing or cruelty to animals. When a question touches the law, visas, health or danger, a notice shows where the official answer is. Those notices are a pointer, not advice, and they can miss things.</p>
  <p>Do not use the site to harm people, to send unwanted messages, or to collect its pages by machine in a way that slows it for others. Photographs you share must be yours, real, and fit for children to see.</p>
  <h2>What is kept, and where</h2><p>On your device only: bucket list, trips, who is coming, flights, passport, private photos. You can <a href="/passport">delete all of it in one press</a>. On our side: the questions you ask the planner, for 30 days and without the words about your family; and, if you made an account, your name, your photos and your comments until you delete them. <a href="/about">How this works</a> lists every company that receives something, and when.</p>
  <h2 id="count">Counting visits</h2><p>Every page view is counted without cookies by Vercel, which hosts this site. Google Analytics is separate and off until you allow it. If you do, Google sees the kind of page you open, your browser and roughly where you are, and whether you planned a trip, watched one, sent a request or started a message to a host, with the country of the trip. It never gets what you typed, your trip, or who is coming. It sets a cookie that lasts up to 90 days, and nothing goes to advertising.</p><p class="tcount" role="status"></p><p><button class="btn" type="button" data-count></button></p>
  <h2>Requests to local hosts</h2><p>When you fill in “Hear from a local host” on an answer page, your name, email, dates and note are kept with Supabase for 90 days, so that a person can pass them to hosts who offer that activity. They then hold your details under their own rules. You can take a request back from the same page.</p>
  <h2>Using it inside Claude or ChatGPT</h2><p>When you add this site as a connector, your assistant sends us the request it wrote for you, and we send back a plan. We do not store it and we never see the rest of your chat. What your assistant keeps is up to the company that runs it.</p>
  <h2>Google Maps</h2><p>This site can show reviews from Google Maps. By reading them you are also bound by <a href="https://maps.google.com/help/terms_maps/" target="_blank" rel="noopener">Google Maps' additional terms of service</a> and <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Google's terms</a>. Google receives the name and position of the place, and not who you are. Its <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">privacy policy</a> applies to that, and to the writers' pictures, which your browser loads from Google.</p>
  <h2>Other people's words and pictures</h2><p>Guide text belongs to its writers at Wikivoyage under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. Every photograph names its photographer.</p></div></section>`;
  const b = $('[data-count]', main), s = $('.tcount', main), draw = () => { const c = count.choice(); s.textContent = c == 'blocked' ? 'It is off for you, because your browser asks sites not to track you.' : c == 'yes' ? 'You have allowed it on this device.' : 'It is off on this device.'; b.hidden = c == 'blocked'; b.textContent = c == 'yes' ? 'Turn it off' : 'Allow it'; };
  b.onclick = () => { count.choose(count.choice() == 'yes' ? 'no' : 'yes'); draw(); }; draw();
  if (location.hash == '#count') $('#count', main).scrollIntoView();
}
function about() {
  main.innerHTML = `<section class="top"><div class="prose"><h1>How this works</h1><p style="font-size:21px">Most travel sites ask where you want to go. This one asks what you want to do, then shows you everywhere on Earth you can do it.</p>
  <h2>Where the places come from</h2><p>Volunteers on Wikivoyage have written travel guides for more than 30,000 destinations. This site reads every “see”, “do” and “eat” listing in the English guides from September 2026: 174,179 of them. The descriptions are theirs, shortened. If one is wrong, fix it in the guide and everybody benefits.</p>
  <h2>Searching by voice</h2><p>Where your browser supports it, “Say it” lets you ask out loud and hear the answer. The listening and the speaking are done by your browser, which may send the sound to its maker to turn it into words (Chrome sends it to Google). This site keeps nothing you say.</p>
  <h2>The planner</h2><p>The <a href="/plan">planner</a> turns one sentence, spoken or typed, into a day-by-day trip you can take apart. It only uses places from this site and shows the steps it really took. Prices and opening hours were written down by travellers, so they are a guide and not an offer. When you want a real person, it shows you <a href="/operators">operators the site has checked</a> and helps you write to them. You send the message yourself. The planner can be wrong and descriptions can be out of date, so you travel at your own risk.</p>
  <h2>The booking agent</h2><p>When it is switched on, an agent can open a business's own website in a browser in the cloud, look for your date and fill in the form. It starts only after you read what it will do and press approve, and it is told to stop before anything is paid, confirmed or signed. You take over that browser and pay the business yourself. This site never sees your card or password, sells nothing and takes no commission. The name, email and phone you type go to Browser Use, which runs the browser, and to that business. This site does not store them.</p>
  <h2>What it costs</h2><p>The cost of a trip is an estimate, not a price. It starts from the hotel and meal rates the US State Department sets for its own staff in about a thousand towns, last read in December 2026, scaled to what travellers say they spend. Some of those rates are years old, and the site says so. Flights, visas and insurance are not in it. To show it in your money, the site looks at which country your connection is in, for that one answer, and does not keep it. The rates are from <a href="https://www.exchangerate-api.com" rel="noopener">Exchange Rate API</a>, once a day.</p>
  <h2>Esoteric mode</h2><p>It is off until you turn it on. It looks through the same guides for the strange and the daring, and puts how to stay safe beside each idea. It leaves out countries many governments warn against, and dangerous things when children are coming. The advice is general, so ask a local guide.</p>
  <h2>Video and Reddit links</h2><p>When you paste a link, our server asks TikTok, YouTube, Reddit or Vimeo what it says about it. YouTube gives the title and the creator. TikTok gives neither, so paste the caption with the link. No video is copied, and your address is not passed on. Places are found from those words, so check that they are the right ones.</p>
  <h2>“Check their site for me”</h2><p>An agent opens a place's own website in a browser on our server and reads what it says about your day. It only looks: it fills in nothing, books nothing and leaves when a site asks robots to stay out or wants proof of a person. Pictures of those pages go to Anthropic, which does the reading. We keep a record of the visit (the place, the date, how many people, each step and the answer) so we can check how often it is right. It holds no name.</p>
  <h2>Reminder emails</h2><p>If you ask for reminders by email, AgentMail sends them for us. It gets your address, the country and the day you leave. Nothing is scheduled until you press the button in the first email, and this site keeps no list of addresses. The link to stop is in every email and deletes the ones still waiting.</p><p>If you write to us, your email is kept at AgentMail and sorted there by kind and country, partly by AgentMail's own AI. A person reads it. No reply is written or sent by a machine.</p>
  <h2>Telling us something</h2><p>What you write in “Tell us” goes to our mailbox at AgentMail, with the page you were on and your email if you gave one. A person reads it. It is not shown to anyone else on the site.</p>
  <h2>Sharing and agreeing</h2><p>A trip link holds the trip itself, so we keep no copy. If you add your name to say you agree, the name travels in that link and anyone who has the link can read it. Our server marks the name so that it falls off when the trip changes. It does not check who typed it.</p>
  <h2>On Telegram</h2><p>When the Telegram chat is on, Telegram passes your message to us and we send back a plan. We keep neither. It uses no AI.</p>
  <h2>What the planner keeps</h2><p>Each question and its answer for 30 days, with the language, the country your connection comes from, and a random number for your browser so the site can count how many people come back. No name and no address. A position you share is used for that one answer and not kept. When the AI is on, your question goes to Anthropic to be answered, and Anthropic may search the web for it. If Anthropic does not answer, the question may go to an open model instead, through Vercel or, once it is switched on, to Qwen at Alibaba Cloud. When the paid voice is on, the sound of your voice goes to Deepgram, or to Sarvam in Indian languages, through this site's server, which does not keep it, and the answer goes to the same company to be read aloud; otherwise your browser does the listening, as above. When tracing is on, the question, the answer and the steps between them also go to Langfuse, a tool for reading how the guide answered. The words about your family are cut out first, and so is anything that would show a position you shared. For a photograph, only the words beside it and the verdict go there, never the picture. The <a href="/numbers">live numbers</a> page shows which of these are on. Your trip itself stays in your browser, and a shared link carries the trip inside the link.</p>
  <p>The street map in the planner is drawn by OpenFreeMap from OpenStreetMap data, and photographs are looked up on Wikimedia Commons, so both see your connection's address when you open a trip.</p>
  <h2>Where the pictures come from</h2><p>Real people with real cameras. Every photograph comes from Wikimedia Commons with its photographer credited, and the big ones were mostly picked from its juried featured pictures. The short lines under the Wikimedia photographs on the front page are ours, not the photographers'. Photographs signed with a name that opens a page on this site were shared by visitors, and the line under them is their own.</p>
  <h2>How shared photos are chosen</h2><p>Every photo people share is looked at by an AI before anyone else can see it. It turns away pictures that look computer-made, screenshots, adverts, blurry shots and anything unsafe, and it says why. The AI only judges; it never makes or changes a picture. It can be fooled, so if you see a photo that doesn't belong, report it. Three reports from different people hide it.</p>
  <h2>The same photo twice</h2><p>Before the AI looks, the site checks whether the picture is already on the wall, even if it was resized, cropped a little or saved again. If it is, it is turned away, whoever sends it.</p>
  <h2>Levels</h2><p>Sharing a photo that makes the wall earns 50 points. Every like it gets earns 5 more. Commenting, sharing and liking earn a little, up to a daily limit, so a good photo always counts for more than a lot of clicking. “Opened” is how many times people opened your photo here. It is a close estimate, not an exact count of people.</p>
  <h2>What is left out</h2><p>Flight prices are not shown here because prices we stored would be out of date. Each leg of your trip opens a live search instead. When Google reviews are switched on, they are fetched from Google while you read them, shown on a page of their own with their writers' names, and not kept. Until then the link opens Google Maps.</p>
  <h2>Your privacy</h2><p>Your bucket list, trips, flights and passport are saved only in this browser, with or without an account. You can <a href="/passport">delete all of it in one press</a>.</p><p>When you tell the planner who is coming, such as children's ages, what someone cannot eat or that someone uses a wheelchair, that stays in this browser too. It is sent along when a trip is worked out and is not written down: before a question is kept, the words about your family are cut out of it. A shared trip link never holds it. If you press “Find a bed”, the number of people and the children's ages go to Booking.com in that link. When the AI is on, Anthropic receives who is coming together with your question.</p><p> You need an account only to share photos. It is a name and a password: no email address. The photos you share, the line you write, the place, your comments, your level and your name are public once a photo is accepted. They are stored with Supabase, and checked by an AI model through Vercel. The hidden details phones add to photos, like the exact spot, are removed before sending. Deleting your account deletes your photos too.</p><p> A shared link carries the whole passport inside it, so treat it like a letter: whoever holds it can read it. The site counts page visits without cookies and never sends your search words to that counter. Google Analytics runs only if you allow it, and you can <a href="/terms#count">change that at any time</a>.</p>
  <h2>Your safety</h2><p>You are responsible for your own travel. Lava, reefs, heights, wild animals and unfamiliar cities can hurt you. Use licensed guides, buy insurance, keep your distance from wildlife, and read your government's travel advice before you book.</p></div></section>`;
}
// Page counts only. Search words and shared passports are cut off the address before it is counted.
if (location.hostname != 'localhost') {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', e => ({ ...e, url: e.url.split(/[?#]/)[0] }));
  const s = document.createElement('script'); s.src = '/_vercel/insights/script.js'; s.defer = true; document.head.append(s);
}
badge(); route();
// A link to the same planner on Telegram, once it is switched on.
(async () => { try { let n = sessionStorage.getItem('tg'); if (n === null) { const o = await (await fetch('/api/telegram')).json(); n = o.on && /^\w{5,40}$/.test(o.name || '') ? o.name : ''; sessionStorage.setItem('tg', n); } const s = document.getElementById('tgl'); if (n && s) s.innerHTML = `. <a href="https://t.me/${n}" rel="noopener">Plan on Telegram</a>`; } catch { } })();
