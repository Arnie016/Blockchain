// Play my trip. The whole plan as a full-screen show: one photograph and one or two spoken sentences at a time.
// The sentences come from the site's own engine. The photographs are real ones from Wikimedia Commons, and each opens as
// a craft from the region before it clears. A place without a photograph gets a plain colour instead of a made-up picture.
import { did } from '/count.js';
import { $, esc, pic, calm, go, km, toggleTrip, inTrip, pack, unpack, asked, bundle, onLeave, main } from '/app.js';
import { crafts, PAL } from '/crafts.js';
import { findPhoto } from '/pics.js';
import { mem } from '/voice.js';
const BLOCK = ['#7A52FF', '#FF7A1A', '#12B5A0', '#FF4F92', '#3D5BD9'], DARK = new Set(['#FF7A1A', '#12B5A0', '#FF4F92']);
// Which craft opens a trip, by where it goes. Each new town gets the next one.
const HOME = { powder: 'India Nepal', wood: 'Japan China South_Korea Taiwan', beads: 'Kenya Tanzania South_Africa Uganda Rwanda Botswana Namibia Zimbabwe Zambia', stitch: 'Bangladesh Pakistan Mexico Ukraine Romania', knit: 'Norway Sweden Finland Iceland Denmark Scotland Ireland Estonia Latvia Lithuania', weave: 'Peru Bolivia Ecuador Guatemala Indonesia Laos Thailand Cambodia Vietnam Malaysia Philippines', tile: 'Turkey Iran Morocco Spain Portugal Uzbekistan Tunisia Egypt Jordan', contour: 'New_Zealand Australia Canada Chile Argentina United_States', engrave: 'Switzerland Austria France Italy Germany United_Kingdom Netherlands Belgium Czech_Republic' };
const RING = ['weave', 'tile', 'engrave', 'knit', 'stitch', 'contour', 'wood', 'beads', 'powder'], first = land => Object.keys(HOME).find(k => HOME[k].split(' ').includes(String(land).replace(/ /g, '_'))) || 'contour';
const I = { snd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="on" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/><path class="off" d="m16 9.5 5 5m0-5-5 5"/></svg>', hold: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="on" d="M9 6v12M15 6v12"/><path class="off" d="M8 5.5v13l11-6.5z"/></svg>', x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>', play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l12-7z"/></svg>' };
const wide = () => innerWidth > 860;

// The thread through the towns, drawn from where they really are.
function thread(B) {
  if (B.length < 2) return ''; const k = Math.cos(B[0].la * Math.PI / 180), X = B.map(b => b.lo * k), Y = B.map(b => -b.la), x0 = Math.min(...X), y0 = Math.min(...Y), s = Math.min(150 / (Math.max(...X) - x0 || .01), 92 / (Math.max(...Y) - y0 || .01)), at = B.map((_, i) => [(12 + (X[i] - x0) * s).toFixed(1), (12 + (Y[i] - y0) * s).toFixed(1)]);
  return `<svg class="pzm" viewBox="0 0 174 116" aria-hidden="true"><path d="M${at.map(p => p.join(' ')).join('L')}"/><path class="gone" pathLength="1" d="M${at.map(p => p.join(' ')).join('L')}"/>${at.map((p, i) => `<circle data-n="${i}" cx="${p[0]}" cy="${p[1]}" r="5"/>`).join('')}</svg>`;
}

// A place with no photograph shows where it is instead: every stop of this town in its true position, and the way you walk between them.
function sky(S, n) {
  const s = S[n], T = S.map((x, i) => ({ ...x, i })).filter(x => x.kind == 'stop' && x.base == s.base && x.la); if (!s.la || T.length < 2) return '';
  const k = Math.cos(s.la * Math.PI / 180), X = T.map(t => t.lo * k), Y = T.map(t => -t.la), mid = a => { const b = [...a].sort((p, q) => p - q); return b[b.length >> 1]; }, cx = mid(X), cy = mid(Y), far = T.map((_, i) => Math.max(Math.abs(X[i] - cx), Math.abs(Y[i] - cy))).sort((a, b) => a - b), R = Math.max(far[Math.floor((far.length - 1) * .8)] * 1.15, .004), put = v => 200 + 150 * Math.tanh(v / R * 1.1) / Math.tanh(1.1), at = T.map((_, i) => [put(X[i] - cx).toFixed(1), put(Y[i] - cy).toFixed(1)]), j = T.findIndex(t => t.i == n), line = L => L.map(p => p.join(' ')).join('L');
  return `<svg viewBox="0 0 400 400" aria-hidden="true"><path class="all" d="M${line(at)}"/>${j ? `<path d="M${line(at.slice(0, j + 1))}"/>` : ''}${at.map((p, i) => `<circle class="${i < j ? 'was' : ''}" cx="${p[0]}" cy="${p[1]}" r="6"/>`).join('')}<circle class="ring" cx="${at[j][0]}" cy="${at[j][1]}" r="34"/><circle class="here" cx="${at[j][0]}" cy="${at[j][1]}" r="17"/></svg>`;
}
const from = (S, n) => { const s = S[n], p = S[n - 1]; if (!s.la || p?.kind != 'stop' || p.base != s.base) return ''; const d = km(p, s) * 1.3; return d < .1 ? `Next door to ${p.title}.` : d < 2.5 ? `About ${Math.max(2, Math.round(d * 13))} minutes on foot from ${p.title}.` : `About ${Math.round(d)} km from ${p.title}.`; };

// b: the trip, as it goes into a link. at: the stop to start from. have(id): what the planner already knows about a stop.
export async function play(b, { at = null, tap = false, have = () => null, done = () => { }, who = null } = {}) {
  let sound = mem('tmt-snd') != 'off', T; const voice = new Audio(); voice.preload = 'auto'; if (sound && !tap) { voice.src = '/quiet.wav'; voice.play().catch(() => { }); } // phones only let a page speak from the moment of the press
  const D = document.createElement('dialog'); D.className = 'pz'; D.setAttribute('aria-label', 'Your trip, played'); D.innerHTML = '<p class="pzw">Getting your trip ready</p>'; document.body.append(D); D.showModal();
  let over = false; const shut = () => { if (D.open) D.close(); }; let quit = () => { }; D.addEventListener('close', () => { if (over) return; over = true; quit(); D.remove(); done(); }); onLeave(shut);
  try { const r = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ show: b, voice: sound, family: who }) }); if (!r.ok) throw 0; T = await r.json(); did('show_played', b.land); } catch { if (!over) { D.innerHTML = '<div class="pzw"><p>The show did not load. Check your connection and try again.</p><button class="pill">Close</button></div>'; $('.pill', D).onclick = shut; } return; }
  if (over) return; const S = T.scenes, k0 = RING.indexOf(first(T.land)), kind = n => RING[(k0 + n) % RING.length], colour = s => BLOCK[s.kind == 'open' ? 0 : ((s.day ?? T.days) + 1) % BLOCK.length];
  D.innerHTML = `<div class="pzs"><img crossorigin="anonymous" alt=""></div><div class="pzp"></div>
    <div class="pzc"><div class="pzt">${thread(T.bases)}</div><div class="pzx"></div></div><div class="pzg"></div>
    <button class="pzn l" aria-label="Back"></button><button class="pzn r" aria-label="Next"></button>
    <div class="pzb" aria-hidden="true">${S.map(() => '<i><b></b></i>').join('')}</div>
    <header class="pzh"><p class="mono"><b>${esc(T.where)}</b><span></span></p><div><button data-snd aria-pressed="${sound}" aria-label="Read aloud">${I.snd}</button><button data-hold aria-pressed="false" aria-label="Pause">${I.hold}</button><button data-x aria-label="Close">${I.x}</button></div></header>`;
  const stage = $('.pzs', D), flat = $('.pzp', D), text = $('.pzx', D), bars = [...D.querySelectorAll('.pzb b')], now = $('.pzh span', D), say = m => { const p = document.createElement('p'); p.className = 'pzo'; p.role = 'status'; p.textContent = m; $('.pzo', D)?.remove(); D.append(p); setTimeout(() => p.remove(), 2600); };
  let i = -1, held = tap || calm, art = null, spent = 0, last = 0, long = 5000, frame = 0, after = 0, talking = null, shown = -1;

  // The words are as big as the space lets them be.
  const fit = () => { const h = $('h2', text); if (!h) return; const bare = D.classList.contains('bare'), w = innerWidth, tall = innerHeight; let z = wide() ? Math.min(w * (bare ? .15 : .115), tall * (bare ? .3 : .22)) : w * (bare ? .27 : .2); const most = wide() ? tall * (bare ? .52 : .4) : tall * (bare ? .4 : .16), least = wide() ? 40 : 27; h.style.fontSize = z + 'px'; for (let q = 0; q < 40 && z > least && (h.scrollWidth > h.clientWidth + 1 || h.offsetHeight > most); q++) h.style.fontSize = (z *= .94) + 'px'; };
  addEventListener('resize', fit); document.fonts?.ready.then(() => over || fit());
  const bare = v => { if (D.classList.contains('bare') != v) { D.classList.toggle('bare', v); fit(); } };

  /* ---------- the pictures ---------- */
  // Looks for each photograph a little ahead of time. Tries the size that fits, then the original, then gives up.
  const want = Math.min(1920, (wide() ? innerWidth * .6 : innerWidth * 1.3) * Math.min(devicePixelRatio || 1, 2)), test = (u, cors) => new Promise((y, n) => { const m = new Image(); if (cors) m.crossOrigin = 'anonymous'; m.onload = () => y(u); m.onerror = n; m.src = u; }), nap = t => new Promise(r => setTimeout(r, t));
  const got = S.map(() => null), look = n => got[n] ||= (async () => { const s = S[n]; let f = s.im || (s.id && have(s.id)?.im) || ''; if (!f && s.id) try { f = await findPhoto({ n: s.title, p: s.town, w: s.w }); } catch { } if (!f || over) return null; s.im = f; const small = pic(f, want), full = pic(f, 9e9, 1); for (const [u, c] of [[small, 1], [full, 1], [small, 0]]) { try { return { src: await test(u, c), plain: !c }; } catch { await nap(500); } if (over) return null; } return null; })();
  const L = [{}, ...S.map(s => ({ kind: kind(s.base), pal: PAL[kind(s.base)], src: '' }))];
  async function paint(n) {
    const p = await look(n); if (over || n != i) return; if (!p) return bare(true); L[n + 1].src = p.src; const cut = D.classList.contains('bare'); let ok = false;
    if (!p.plain && !calm) { if (!art) { L[0] = { ...L[n + 1] }; const im = $('img', stage); await new Promise(y => { im.onload = im.onerror = y; im.src = p.src; }); art = crafts(stage, L, { open: true, every: 1e9 }); art.pause(true); ok = !!$('canvas', stage); } else ok = await art.go(n + 1, cut); }
    if (over || n != i) return; if (!ok) { flat.innerHTML = ''; const m = new Image(); m.alt = ''; m.src = p.src; flat.append(m); } flat.classList.toggle('on', !ok); bare(false); shown = n;
  }

  /* ---------- the voice ---------- */
  const mute = () => { voice.onended = voice.onerror = null; voice.pause(); try { speechSynthesis?.cancel(); } catch { } talking = null; };
  const own = s => { if (!window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(s.say); u.lang = 'en-US'; u.rate = .98; u.onend = () => { if (talking == u) { talking = null; end(); } }; u.onerror = () => { if (talking == u) talking = null; }; talking = u; speechSynthesis.speak(u); };
  const url = s => `/api/say?l=en-US&k=${s.k}&t=${encodeURIComponent(s.say)}`;
  function read(s) { mute(); if (!sound || held) return; if (!s.k) return own(s); talking = voice; voice.src = url(s); voice.onended = () => { talking = null; end(); }; voice.onerror = () => { if (talking == voice) own(s); }; voice.play().catch(e => { if (talking != voice) return; if (e.name == 'NotAllowedError') { talking = null; sound = false; $('[data-snd]', D).setAttribute('aria-pressed', 'false'); say('Press the speaker to hear it'); } else if (e.name != 'AbortError') own(s); }); const nx = S[i + 1]; if (nx?.k && !nx.pre) { nx.pre = new Audio(); nx.pre.preload = 'auto'; nx.pre.src = url(nx); } }
  function end() { clearTimeout(after); if (calm || held || i >= S.length - 1) return; after = setTimeout(() => step(1), 650); }

  /* ---------- the show ---------- */
  function step(d) { const n = Math.max(0, Math.min(S.length - 1, i + d)); if (n != i) show(n); }
  function show(n) {
    i = n; const s = S[n], c = colour(s), end = n == S.length - 1, p = s.id && { k: s.k3, n: s.title, p: s.town, c: T.land, la: s.la, lo: s.lo, d: s.line || '', im: s.im || '', u: '' }; clearTimeout(after); spent = 0; last = 0; long = Math.max(4600, s.say.length * 66);
    D.style.setProperty('--c', c); D.classList.toggle('dk', !DARK.has(c)); D.dataset.k = s.kind; now.textContent = `${n + 1} of ${S.length}`; bars.forEach((b, j) => b.style.transform = `scaleX(${j < n ? 1 : 0})`);
    $('.gone', D)?.style.setProperty('stroke-dashoffset', 1 - (T.bases.length > 1 ? s.base / (T.bases.length - 1) : 1)); D.querySelectorAll('.pzm circle').forEach(o => { o.classList.toggle('was', +o.dataset.n <= s.base); o.classList.toggle('here', +o.dataset.n == s.base); });
    text.innerHTML = `<p class="mono">${esc(s.kicker)}</p><h2>${esc(s.title)}</h2>${s.kind == 'care' ? `<ul>${s.line.split(/(?<=\.) (?=\p{Lu}|\d)/u).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(s.line || (s.kind == 'stop' ? 'No travel guide has written about this one yet.' : ''))}</p>`}${from(S, n) || s.also ? `<p class="pza">${esc([from(S, n), s.also].filter(Boolean).join(' '))}</p>` : ''}<div class="pzd">${end ? `<button class="pill" data-open>Open the trip</button><button class="pill line" data-send>Send it to someone</button><button class="pill line" data-again>Watch again</button>` : p ? `<button class="pill line" data-save aria-pressed="${inTrip(p)}">${inTrip(p) ? 'On your bucket list' : 'Add to bucket list'}</button>` : ''}<a class="pzf" target="_blank" rel="noopener" hidden>About this photograph</a></div>`;
    $('.pzg', D).innerHTML = s.kind == 'stop' ? sky(S, n) : '';
    const sv = $('[data-save]', text); if (sv) sv.onclick = () => { toggleTrip({ ...p, im: s.im || '' }); const on = inTrip(p); sv.setAttribute('aria-pressed', String(on)); sv.textContent = on ? 'On your bucket list' : 'Add to bucket list'; };
    const seen = shown; if (seen >= 0 && !s.im && !have(s.id)?.im) bare(true); fit(); look(n).then(f => { if (over || i != n || !f) return; const a = $('.pzf', text); a.href = 'https://commons.wikimedia.org/wiki/File:' + s.im.split('/').pop(); a.hidden = false; }); paint(n); look(n + 1 < S.length ? n + 1 : n); if (n + 2 < S.length) look(n + 1).then(() => !over && look(n + 2)); read(s); if (end) hold(true, true); wake();
  }
  const wake = () => { if (!frame && !over) frame = requestAnimationFrame(tick); };
  function tick(t) { frame = 0; if (over || i < 0) return; const dt = last ? Math.min(100, t - last) : 0; last = t; if (!held) spent += dt; let f = spent / long; if (talking == voice && voice.duration > 0 && isFinite(voice.duration)) f = voice.currentTime / voice.duration; else if (talking) { if (spent > long * 1.6 + 2500 && i < S.length - 1) { mute(); return step(1); } f = Math.min(.97, f); } else if (f >= 1 && !held && !after && i < S.length - 1) return step(1); bars[i].style.transform = `scaleX(${Math.min(1, f)})`; if (!held) wake(); }
  // quiet: the last scene stops the clock by itself but lets the voice finish
  function hold(v, quiet) { held = v; $('[data-hold]', D)?.setAttribute('aria-pressed', String(v)); $('[data-hold]', D)?.setAttribute('aria-label', v ? 'Play' : 'Pause'); clearTimeout(after); after = 0; if (quiet) return; if (v) { if (talking == voice) voice.pause(); else mute(); } else { last = 0; if (talking == voice && voice.paused) voice.play().catch(() => { }); else if (spent < long * .9 || i == S.length - 1) read(S[i]); wake(); } }
  const link = () => location.origin + '/show#t=' + pack(b);
  D.addEventListener('click', async e => { const x = e.target.closest('button'); if (!x) return; const h = x.dataset;
    if ('x' in h) return shut(); if (x.classList.contains('pzn')) return after = 0, step(x.classList.contains('l') ? -1 : 1);
    if ('hold' in h) return i == S.length - 1 && held ? (hold(false, true), show(0)) : hold(!held);
    if ('snd' in h) { sound = !sound; mem('tmt-snd', sound ? 'on' : 'off'); x.setAttribute('aria-pressed', String(sound)); sound ? held && i < S.length - 1 ? say('Sound is on') : (held = false, read(S[i]), held = i == S.length - 1 || calm) : (mute(), wake()); return; }
    if ('open' in h) return location.pathname == '/plan' ? shut() : (shut(), go('/plan#t=' + pack(b))); if ('again' in h) { held = calm; hold(calm, true); return show(0); }
    if ('send' in h) { const u = link(); if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share({ title: `${T.where}, ${T.days} days`, url: u }); } catch (e) { if (e.name == 'AbortError') return; } try { await navigator.clipboard.writeText(u); say('Link copied. It holds the trip, not who is coming.'); } catch { say('This browser blocked copying'); } }
    if ('start' in h) { x.remove(); D.classList.remove('wait'); voice.src = '/quiet.wav'; voice.play().catch(() => { }); held = calm; show(0); } });
  const keys = e => { if (e.key == 'ArrowRight') { after = 0; step(1); } else if (e.key == 'ArrowLeft') { after = 0; step(-1); } else if (e.key == ' ' && !e.target.closest?.('button,a')) hold(!held); else return; e.preventDefault(); }; addEventListener('keydown', keys);
  const away = () => { if (document.hidden && !held) hold(true); }; document.addEventListener('visibilitychange', away);
  quit = () => { mute(); clearTimeout(after); cancelAnimationFrame(frame); art?.stop(); document.removeEventListener('visibilitychange', away); removeEventListener('keydown', keys); removeEventListener('resize', fit); };
  if (calm) $('[data-hold]', D).setAttribute('aria-pressed', 'true'); D.tabIndex = -1; D.focus();
  if (tap) { const was = sound; sound = false; show(0); sound = was; D.classList.add('wait'); const p = document.createElement('button'); p.className = 'pzgo'; p.dataset.start = ''; p.innerHTML = I.play + '<span>Play</span>'; D.append(p); p.focus(); } else show(Math.max(0, S.findIndex(s => s.id && s.id == at)));
}

// A trip someone sent as a show.
export async function page(live) {
  let who = null; const go = asked(location.hash); let h = location.hash.startsWith('#t=') && location.hash.slice(3), b; try { b = unpack(h); } catch { }
  if (go) { main.innerHTML = '<section><h1>A trip to watch</h1><p class="msg">Working out the trip.</p></section>'; try { const r = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(go) }); if (r.ok) { const p = await r.json(); b = bundle(p); h = pack(b); who = p.who; } } catch { } if (!live()) return; }
  main.innerHTML = `<section><h1>A trip to watch</h1><p class="msg">${b ? 'The show is closed.' : 'This link is not complete. Ask for it again.'}</p><p><a class="btn" href="/plan${b ? '#t=' + esc(h) : ''}">${b ? 'Open the trip' : 'Plan a trip'}</a></p></section>`;
  if (b && live()) await play(b, { tap: true, who });
}
