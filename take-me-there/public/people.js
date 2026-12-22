// Accounts and shared photographs. Loaded only when a page needs it.
import { $, $$, main, esc, toast, many, countries, go, onLeave, MOODS, calm } from '/app.js';
const SB = 'https://uotidixfqtxldmhtmfzg.supabase.co', KEY = 'sb_publishable_B87fjOkbgG1b41I71I3kzQ_dL2IaRAr', WHO = 'take-me-there-who';

/* ---------- who is signed in ---------- */
let me = null; try { me = JSON.parse(localStorage[WHO] || 'null'); } catch { }
const keep = s => { me = s; try { s ? localStorage[WHO] = JSON.stringify(s) : delete localStorage[WHO]; } catch { } };
const oops = (code, o) => Object.assign(Error(code), { code, o });
async function token(body, kind) {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=${kind}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw oops(r.status); return r.json();
}
let fresh; const bearer = async () => {
  if (!me) throw oops('signin'); if (me.exp - 60 > Date.now() / 1000) return me.a;
  fresh ||= token({ refresh_token: me.r }, 'refresh_token').then(t => keep({ ...me, a: t.access_token, r: t.refresh_token, exp: t.expires_at })).catch(e => { if (e.code >= 400 && e.code < 500 && e.code != 429) { keep(null); throw oops('signin'); } throw e; }).finally(() => fresh = null);
  await fresh; return me.a;
};
async function call(path, { own, json, ...o } = {}) {
  const headers = { apikey: KEY, ...o.headers }; if (own) headers.Authorization = 'Bearer ' + await bearer();
  if (json) { headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(json); }
  const r = await fetch(path[0] == '/' ? SB + path : path, { ...o, headers }), t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { }
  if (r.status == 401 && own && j?.error != 'later') { keep(null); throw oops('signin'); } if (!r.ok) throw oops(r.status, j); return j;
}
const account = json => call('/functions/v1/account', { method: 'POST', json, own: json.do == 'leave' });
const signIn = async (handle, password) => { const t = await token({ email: handle.toLowerCase() + '@takemethere.invalid', password }, 'password'); keep({ a: t.access_token, r: t.refresh_token, exp: t.expires_at, id: t.user.id, handle: handle.toLowerCase() }); };

/* ---------- photographs ---------- */
const COLS = 'id,user_id,place,country,theme,line,w,h,status,reason,views,created_at,profiles!photos_user_id_fkey(handle)';
const list = (q, own) => call(`/rest/v1/photos?select=${COLS}&order=created_at.desc&${q}`, { own });
const file = p => `${SB}/storage/v1/object/public/kept/${p.user_id}/${p.id}.jpg`;
const kept = q => list('status=eq.kept&' + q);
const by = p => `<a href="/people/${esc(p.profiles?.handle)}">${esc(p.profiles?.handle)}</a>`;
const figure = p => `<figure style="--r:${Math.max(.66, p.w / p.h).toFixed(2)}"><button class="shot" data-id="${esc(p.id)}" aria-label="Open the photo of ${esc(p.place)}"><img src="${esc(file(p))}" alt="${esc(p.place)}, ${esc(p.country)}" loading="lazy" decoding="async"></button><blockquote>${esc(p.line)}</blockquote><figcaption>${esc(p.place)}, <a href="/country/${encodeURIComponent(p.country)}">${esc(p.country)}</a><br>Photo: ${by(p)}</figcaption></figure>`;
const listen = (box, L) => box.addEventListener('click', e => { const b = e.target.closest('.shot'), p = b && L().find(x => x.id == b.dataset.id); if (p) open(p); });

// Used by the front page and the country pages.
export async function shared(box, q, limit = 8) {
  const L = await kept(q + '&limit=' + limit); if (!L.length || !box.isConnected) return 0;
  box.insertAdjacentHTML('afterbegin', L.map(figure).join('')); $$('.shot', box).forEach(b => b.onclick = () => open(L.find(p => p.id == b.dataset.id))); return L.length;
}

const seen = new Set();
function open(p) {
  const d = $('#place'), own = me?.id == p.user_id;
  d.innerHTML = `<div class="sheet"><button class="x" aria-label="Close">×</button><img class="whole" src="${esc(file(p))}" width="${+p.w}" height="${+p.h}" alt="${esc(p.place)}, ${esc(p.country)}"><div class="in">
  <p class="said">${esc(p.line)}</p><div><h2 style="font-size:24px">${esc(p.place)}</h2><p class="soft"><a href="/country/${encodeURIComponent(p.country)}">${esc(p.country)}</a>. Photo by ${by(p)}, ${new Date(p.created_at).toLocaleDateString('en', { month: 'long', year: 'numeric' })}. Opened ${many(p.views, 'time', 'times')}.</p></div>
  <div class="acts"><a class="btn" href="/find?q=${encodeURIComponent(p.place)}">Take me there</a><a class="btn alt" href="/country/${encodeURIComponent(p.country)}">What to do in ${esc(p.country)}</a></div>
  <p>${own ? '<button class="link" id="rm">Delete this photo</button>' : '<button class="link" id="rep">Report this photo</button>'}</p><div id="rb"></div></div></div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0; $('.x', d).onclick = () => d.close(); d.onclick = e => { if (e.target == d) d.close(); };
  if (!own && !seen.has(p.id)) { seen.add(p.id); call('/rest/v1/rpc/photo_opened', { method: 'POST', json: { p: p.id } }).catch(() => { }); }
  $('#rm', d)?.addEventListener('click', async () => { if (await remove(p)) { d.close(); go(location.pathname, true); } });
  $('#rep', d)?.addEventListener('click', () => {
    if (!me) { $('#rb').innerHTML = '<p class="warn"><a href="/share">Sign in</a> to report a photo, so nobody can hide other people\'s photos anonymously.</p>'; return; }
    $('#rb').innerHTML = `<form class="form"><label>What is wrong with it?<select name="w"><option>It is not a real photo</option><option>It is someone else's photo</option><option>It shows me and I want it gone</option><option>It is offensive or unsafe</option><option>The place is wrong</option></select></label><button class="btn">Send report</button></form>`;
    $('#rb form').onsubmit = async e => { e.preventDefault(); try { await call('/rest/v1/rpc/report_photo', { method: 'POST', own: true, json: { p: p.id, why: e.target.w.value } }); $('#rb').innerHTML = '<p class="warn">Reported. Thank you.</p>'; } catch { toast('The report was not sent. Try again.'); } };
  });
}
async function remove(p) {
  if (!confirm('Delete this photo for good?')) return false;
  try {
    const path = `${p.user_id}/${p.id}.jpg`;
    for (const b of ['kept', 'unchecked']) await call('/storage/v1/object/' + b, { method: 'DELETE', own: true, json: { prefixes: [path] } });
    await call('/rest/v1/photos?id=eq.' + p.id, { method: 'DELETE', own: true }); toast('Photo deleted'); return true;
  } catch (e) { toast(e.code == 'signin' ? 'Sign in again to delete it.' : 'It was not deleted. Try again.'); return false; }
}

/* ---------- /photos ---------- */
const wall = L => `<div class="seen">${L.map(figure).join('')}</div>`;
export async function photos(live) {
  const SIZE = 30; let k = '', L = [], more = false;
  main.innerHTML = `<section class="top"><div class="head"><div><h1>What people noticed</h1><p style="font-size:19px;margin-top:12px">Photographs by people who went, with the one thing that stayed with them.</p></div><a class="btn" href="/share">Share a photo</a></div>
  <div class="tabs" id="th">${[['', 'Everything'], ...Object.entries(MOODS)].map(([a, b]) => `<button data-k="${a}" aria-pressed="${!a}">${b}</button>`).join('')}</div><div id="ph" style="margin-top:26px" aria-live="polite"></div></section>`;
  const box = $('#ph'), draw = async add => {
    const mine = k, n = await kept(`${k ? 'theme=eq.' + k + '&' : ''}limit=${SIZE}&offset=${add ? L.length : 0}`); if (!live() || mine != k) return;
    L = add ? [...L, ...n] : n; more = n.length == SIZE;
    box.innerHTML = L.length ? wall(L) + (more ? '<button class="btn alt more">Show more photos</button>' : '') : `<div class="blank"><h2>${k ? `Nobody has shared “${esc(MOODS[k])}” yet` : 'The first photo here could be yours'}</h2><p>Pick one from your phone that still makes you feel something. It doesn't need to be perfect, it needs to be real.</p><a class="btn" href="/share">Share a photo</a></div>`;
    const b = $('.more', box); if (b) b.onclick = () => draw(true).catch(() => toast('No more photos loaded. Try again.'));
  };
  listen(box, () => L); $('#th').onclick = e => { const b = e.target.closest('button'); if (!b) return; k = b.dataset.k; $$('#th button').forEach(x => x.setAttribute('aria-pressed', String(x == b))); draw().catch(() => toast('Those photos did not load. Try again.')); };
  await draw();
}

/* ---------- /people/<name> ---------- */
export async function person(name, live) {
  const h = name.toLowerCase(), P = /^[a-z0-9_]{3,20}$/.test(h) ? await call(`/rest/v1/profiles?select=id,handle,created_at&handle=eq.${h}`) : []; if (!live()) return;
  if (!P.length) { main.innerHTML = '<section class="top"><h1>Nobody goes by that name</h1><p class="msg">They may have closed their account. <a href="/photos">See everyone\'s photos</a>.</p></section>'; return; }
  const L = await kept('limit=200&user_id=eq.' + P[0].id), n = new Set(L.map(p => p.country)).size, v = L.reduce((s, p) => s + p.views, 0); if (!live()) return;
  main.innerHTML = `<section class="top"><div class="head"><h1>${esc(P[0].handle)}</h1>${me?.id == P[0].id ? '<a class="btn" href="/share">Share a photo</a>' : ''}</div>${L.length ? `<div class="sum"><div><b>${L.length}</b>${L.length == 1 ? 'photo' : 'photos'}</div><div><b>${n}</b>${n == 1 ? 'country' : 'countries'}</div><div><b>${v.toLocaleString('en')}</b>${v == 1 ? 'time opened' : 'times opened'}</div></div>${wall(L)}` : '<p class="msg">No photos on the wall yet.</p>'}</section>`;
  listen(main.firstElementChild, () => L);
}

/* ---------- /share ---------- */
const WRONG = { name: 'Names are 3 to 20 letters, numbers or underscores. Some names are reserved.', password: 'That password is too short or too easy to guess. Use at least 10 characters.', taken: 'Someone already has that name. Try another.', slow: 'Too many tries from this connection. Wait a while and try again.', code: 'That name and recovery code do not match.' };
const said = e => WRONG[e.o?.error] || (e.code == 400 ? 'That name and password do not match.' : e.code == 429 ? WRONG.slow : 'The connection dropped. Try again.');
const busy = async (f, label, work) => { const b = $('.btn', f), t = b.textContent, er = $('.err', f); er.textContent = ''; b.disabled = true; b.textContent = label; try { await work(); } catch (e) { if (er.isConnected) er.textContent = e.say || said(e); } finally { b.disabled = false; b.textContent = t; } };

export async function share(live) { me ? await adding(live) : door('join', live); }
function door(kind, live) {
  const T = { join: ['Share a photo', 'Pick a name first. Your photos will be signed with it.', 'Create my name'], in: ['Welcome back', '', 'Sign in'], reset: ['Choose a new password', 'Use the recovery code you saved when you joined.', 'Change password'] }[kind];
  main.innerHTML = `<section class="top"><div class="narrow"><h1>${T[0]}</h1>${T[1] ? `<p style="font-size:19px">${T[1]}</p>` : ''}<form class="form">
  <label>Name${kind == 'join' ? '<small>Letters, numbers or underscores. Everyone can see it, so it doesn\'t have to be your real one.</small>' : ''}<input name="h" required minlength="3" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" pattern="[A-Za-z0-9_]+" title="Letters, numbers or underscores"></label>
  ${kind == 'reset' ? '<label>Recovery code<input name="c" required autocomplete="off" autocapitalize="characters" spellcheck="false"></label>' : ''}
  <label>${kind == 'reset' ? 'New password' : 'Password'}${kind == 'in' ? '' : '<small>At least 10 characters</small>'}<input name="p" type="password" required ${kind == 'in' ? '' : 'minlength="10"'} maxlength="72" autocomplete="${kind == 'in' ? 'current-password' : 'new-password'}"></label>
  ${kind == 'join' ? '<label class="tick"><input type="checkbox" required><span>I am 16 or older</span></label>' : ''}
  <p class="err" role="alert"></p><button class="btn">${T[2]}</button></form>
  <p>${kind == 'join' ? 'Already have a name? <button class="link" data-d="in">Sign in</button>' : 'New here? <button class="link" data-d="join">Pick a name</button>'}${kind == 'in' ? '. <button class="link" data-d="reset">I forgot my password</button>' : ''}</p></div></section>`;
  $$('[data-d]', main).forEach(b => b.onclick = () => { door(b.dataset.d, live); scrollTo(0, 0); });
  const f = $('form', main); f.onsubmit = e => {
    e.preventDefault(); const h = f.h.value.trim(), p = f.p.value;
    busy(f, 'One moment', async () => {
      const r = kind == 'in' ? null : await account({ do: kind, handle: h, password: p, code: f.c?.value });
      let ok = true; try { await signIn(h, p); } catch (x) { if (!r) throw x; ok = false; }
      if (!live()) return; r ? code(r.code, ok, live) : await adding(live); scrollTo(0, 0);
    });
  };
}
function code(c, ok, live) {
  main.innerHTML = `<section class="top"><div class="narrow"><h1>Save this code</h1><p style="font-size:19px">We never ask for your email, so this code is the only way back in if you forget your password. It won't be shown again.</p><p class="code">${esc(c)}</p><div class="acts"><button class="btn alt" id="cp">Copy code</button><button class="btn" id="ok">I saved it</button></div></div></section>`;
  $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(c); toast('Code copied'); } catch { toast('Select the code and copy it by hand.'); } };
  $('#ok').onclick = () => { ok ? adding(live) : door('in', live); scrollTo(0, 0); };
}

// Redrawing the picture leaves behind the hidden details phones add, such as the exact spot and time.
async function ready(f) {
  let b; try { b = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw Object.assign(Error(), { say: 'This browser cannot open that file. Try a JPEG or PNG.' }); }
  const s = Math.min(1, 2000 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
  if (Math.min(c.width, c.height) < 600) throw Object.assign(Error(), { say: 'That picture is too small or too narrow. Use the original from your camera.' });
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  for (const q of [.88, .78, .65, .5]) { const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (blob && blob.size < 3e6) return { blob, w: c.width, h: c.height }; }
  throw Object.assign(Error(), { say: 'That picture is too large to send. Try a smaller one.' });
}
const STATE = { kept: 'On the wall', checking: 'Waiting to be checked', declined: 'Not added', hidden: 'Hidden after reports' };
async function adding(live) {
  let C, L; try { [C, L] = await Promise.all([countries(), list(`user_id=eq.${me.id}&limit=100`, true)]); } catch (e) { if (e.code == 'signin') return live() && door('in', live); throw e; } if (!live()) return;
  main.innerHTML = `<section class="top"><div class="pass"><div><h1>Share a photo</h1><p style="font-size:19px;margin:14px 0 26px">Real photographs only, taken by you. Each one is checked before anyone sees it, and only the good ones go up.</p>
  <form class="form" id="add"><label class="drop"><input type="file" name="f" accept="image/*" required><span>Choose a photo</span></label>
  <div class="two"><label>Where was it?<input name="place" required minlength="2" maxlength="80" placeholder="Waitomo Caves"></label><label>Country<select name="country" required><option value="">Choose</option>${C.map(c => c[0]).sort((a, b) => a.localeCompare(b)).map(c => `<option>${esc(c)}</option>`).join('')}</select></label></div>
  <label>What is it about?<select name="theme">${Object.entries(MOODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>What did you notice?<small>One honest line. It appears under your photo.</small><textarea name="line" required minlength="8" maxlength="160" placeholder="Nobody spoke for twenty minutes and it was the best part."></textarea></label>
  <label class="tick"><input type="checkbox" required><span>I took this photo. AI did not make or change it, and anyone recognisable in it is happy to be here. It stays mine, and this site can show it until I delete it.</span></label>
  <p class="err" role="alert"></p><button class="btn">Send my photo</button><p class="soft">An AI looks at your photo and line to decide if they fit. It can be wrong, so it will tell you why.</p></form><div id="out" role="status"></div></div>
  <div><h2 style="font-size:30px;margin-bottom:14px">Your photos</h2><ul class="mine"></ul><p style="margin-top:28px">Signed in as <a href="/people/${esc(me.handle)}">${esc(me.handle)}</a>. <button class="link" id="bye">Sign out</button></p><p><button class="link soft" id="gone">Delete my account and all my photos</button></p></div></div></section>`;
  const f = $('#add'), urls = []; onLeave(() => urls.forEach(URL.revokeObjectURL));
  const mine = () => {
    $('.mine').innerHTML = L.map(p => `<li data-id="${esc(p.id)}">${p.status == 'kept' ? `<button class="shot" data-id="${esc(p.id)}" aria-label="Open"><img src="${esc(file(p))}" alt="" loading="lazy"></button>` : '<i></i>'}<div><b>${esc(p.place)}, ${esc(p.country)}</b><p>${STATE[p.status]}${p.status == 'kept' ? `, opened ${many(p.views, 'time', 'times')}` : ''}</p>${p.reason ? `<p>${esc(p.reason)}</p>` : ''}<p>${p.status == 'checking' ? '<button class="link" data-a="again">Check it now</button> ' : ''}<button class="link" data-a="rm">Delete</button></p></div></li>`).join('') || '<li class="none">Nothing yet. Your first one will show up here.</li>';
  }; mine(); listen($('.mine'), () => L);
  const check = async id => {
    const r = await call(location.origin + '/api/review', { method: 'POST', own: true, json: { id } }); const p = L.find(x => x.id == id); if (p) { p.status = r.keep ? 'kept' : 'declined'; p.reason = r.reason; } if (live()) mine(); return r;
  };
  $('.mine').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'), p = b && L.find(x => x.id == b.closest('li').dataset.id); if (!p) return;
    if (b.dataset.a == 'rm') { if (await remove(p)) { L = L.filter(x => x != p); mine(); } return; }
    b.disabled = true; b.textContent = 'Checking'; try { const r = await check(p.id); toast(r.keep ? 'It is on the wall' : 'Not added this time'); } catch (x) { mine(); toast(x.code == 409 ? 'This one cannot be checked again. Delete it and send it once more.' : 'The checker did not answer. Try again later.'); }
  });
  f.f.onchange = () => { const d = $('.drop'), x = f.f.files[0]; $('img', d)?.remove(); if (!x) return; const u = URL.createObjectURL(x), i = new Image(); urls.push(u); i.alt = 'The photo you chose'; i.src = u; i.onerror = e => { e.stopPropagation(); i.remove(); }; d.prepend(i); $('span', d).textContent = 'Choose a different one'; };
  f.onsubmit = e => {
    e.preventDefault(); $('#out').innerHTML = '';
    busy(f, 'Sending your photo', async () => {
      const x = await ready(f.f.files[0]), id = crypto.randomUUID(), row = { id, place: f.place.value.trim(), country: f.country.value, theme: f.theme.value, line: f.line.value.trim().replace(/\s+/g, ' '), w: x.w, h: x.h };
      try {
        await call('/rest/v1/photos', { method: 'POST', own: true, json: row, headers: { Prefer: 'return=minimal' } });
      } catch (z) { if (z.o?.message == 'daily limit') z.say = z.o.hint == 'person' ? 'That is ten photos today. Come back tomorrow with more.' : 'The wall has taken all the photos it can today. Try again tomorrow.'; if (z.code == 'signin') z.say = 'You were signed out. Reload the page and sign in again.'; throw z; }
      try { await call(`/storage/v1/object/unchecked/${me.id}/${id}.jpg`, { method: 'POST', own: true, body: x.blob, headers: { 'Content-Type': 'image/jpeg' } }); }
      catch (z) { call('/rest/v1/photos?id=eq.' + id, { method: 'DELETE', own: true }).catch(() => { }); z.say = 'The photo did not finish sending. Try again.'; throw z; }
      L.unshift({ ...row, user_id: me.id, status: 'checking', views: 0, created_at: new Date().toISOString(), profiles: { handle: me.handle } }); if (!live()) return; mine(); $('.btn', f).textContent = 'Having a look at it';
      let r = null; try { r = await check(id); } catch { } if (!live()) return;
      f.reset(); $('.drop img')?.remove(); $('.drop span').textContent = 'Choose a photo';
      $('#out').innerHTML = !r ? '<p class="warn">Your photo arrived, but the checker did not answer. It is waiting under “Your photos”, where you can try the check again.</p>' : r.keep ? `<div class="won"><h2>It's on the wall</h2><p>Everyone can see it now, signed ${esc(me.handle)}.</p><a class="btn" href="/people/${esc(me.handle)}">See my page</a></div>` : `<div class="warn"><b>Not added this time.</b> ${esc(r.reason)}</div>`;
      $('#out').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    });
  };
  $('#bye').onclick = () => { bearer().then(a => fetch(SB + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + a } })).catch(() => { }).finally(() => { keep(null); go('/photos'); }); };
  $('#gone').onclick = async () => { if (!confirm('Delete your name and every photo you shared? This cannot be undone.')) return; try { await account({ do: 'leave' }); keep(null); toast('Your account and photos are gone'); go('/photos'); } catch { toast('Your account was not deleted. Try again.'); } };
}
