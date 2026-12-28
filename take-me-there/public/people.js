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
const COLS = 'id,user_id,place,country,theme,line,w,h,kind,secs,link,status,reason,views,likes,talk,created_at,profiles!photos_user_id_fkey(handle)';
const list = (q, own) => call(`/rest/v1/photos?select=${COLS}&order=created_at.desc&${q}`, { own });
const file = p => `${SB}/storage/v1/object/public/kept/${p.user_id}/${p.id}.jpg`;
const film = p => p.kind == 'video', clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, noun = p => film(p) ? 'video' : 'photo';
const badge = p => film(p) ? `<span class="len">${clock(+p.secs || 0)}</span>` : '';
// The same moment somewhere else. Only these sites, and the address is checked again here before it becomes a link.
const ELSE = [[/^(www\.|m\.)?youtube\.com$|^youtu\.be$/, 'YouTube'], [/^(www\.|m\.|vm\.|vt\.)?tiktok\.com$/, 'TikTok'], [/^(www\.)?instagram\.com$/, 'Instagram'], [/^(www\.)?vimeo\.com$/, 'Vimeo'], [/^(www\.)?reddit\.com$/, 'Reddit'], [/^maps\.app\.goo\.gl$|^(www\.)?google\.com$/, 'Google Maps'], [/^(www\.)?tripadvisor\.com$/, 'Tripadvisor']];
const away = s => { try { const u = new URL(s), h = u.protocol == 'https:' && !u.username && !u.port && ELSE.find(x => x[0].test(u.hostname)); return h && u.pathname.length > 1 && (!/google\.com$/.test(u.hostname) || u.pathname.startsWith('/maps/')) && u.href.length <= 300 ? { href: u.href, name: h[1] } : null; } catch { return null; } };
const kept = q => list('status=eq.kept&' + q);
const by = p => `<a href="/people/${esc(p.profiles?.handle)}">${esc(p.profiles?.handle)}</a>`;
const told = p => [p.likes && many(p.likes, 'like', 'likes'), p.talk && many(p.talk, 'comment', 'comments')].filter(Boolean).join(', ');
const figure = p => `<figure style="--r:${Math.max(.66, p.w / p.h).toFixed(2)}"><button class="shot" data-id="${esc(p.id)}" aria-label="Open the ${noun(p)} of ${esc(p.place)}"><img src="${esc(file(p))}" alt="${esc(p.place)}, ${esc(p.country)}" loading="lazy" decoding="async">${badge(p)}</button><blockquote>${esc(p.line)}</blockquote><figcaption>${esc(p.place)}, <a href="/country/${encodeURIComponent(p.country)}">${esc(p.country)}</a><br>${film(p) ? 'Video' : 'Photo'}: ${by(p)}${told(p) ? `. ${told(p)}` : ''}</figcaption></figure>`;
const lead = p => `<figure class="lead" style="--r:${Math.max(.8, p.w / p.h).toFixed(2)}"><button class="shot" data-id="${esc(p.id)}" aria-label="Open the ${noun(p)} of ${esc(p.place)}"><img src="${esc(file(p))}" alt="${esc(p.place)}, ${esc(p.country)}" width="${+p.w}" height="${+p.h}" decoding="async">${badge(p)}</button><div><blockquote>${esc(p.line)}</blockquote><figcaption>${esc(p.place)}, <a href="/country/${encodeURIComponent(p.country)}">${esc(p.country)}</a><br>${film(p) ? 'Video' : 'Photo'}: ${by(p)}${told(p) ? `. ${told(p)}` : ''}</figcaption></div></figure>`;
const listen = (box, L) => box.addEventListener('click', e => { const b = e.target.closest('.shot'), p = b && L().find(x => x.id == b.dataset.id); if (p) open(p); });

// Photographs people shared from this very place or its town, for the panel that opens on a place.
export const around = async p => { if (!p.c) return []; const f = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), town = f(p.p.split('/').pop().replace(/ \(.*\)$/, '')), n = f(p.n), rank = x => { const a = f(x.place); return a.includes(n) || n.includes(a) ? 2 : a.includes(town) ? 1 : 0; };
  return (await kept(`country=eq.${encodeURIComponent(p.c)}&limit=80`)).map(x => [rank(x), x]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([, x]) => ({ src: file(x), place: x.place, line: x.line, by: x.profiles?.handle || '' })); };
// Used by the front page and the country pages.
export async function shared(box, q, limit = 8) {
  const L = await kept(q + '&limit=' + limit); if (!L.length || !box.isConnected) return 0;
  box.insertAdjacentHTML('afterbegin', L.map(figure).join('')); $$('.shot', box).forEach(b => b.onclick = () => open(L.find(p => p.id == b.dataset.id))); return L.length;
}

/* ---------- stamps: one for every country a person has shared a photo from ---------- */
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const stamp = (country, when, n) => {
  const h = hash(country), id = 'w' + h.toString(36), up = esc(country.toUpperCase()), [dd, mon, yy] = new Date(when).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase().split(' ');
  const fit = (most, px) => country.length > most ? ` textLength="${px}" lengthAdjust="spacingAndGlyphs"` : '', count = many(n, 'PHOTO', 'PHOTOS');
  const shape = [
    `<circle cx="100" cy="100" r="92"/><circle cx="100" cy="100" r="85" stroke-width="1.5"/><circle cx="100" cy="100" r="55" stroke-width="1.5"/><path id="${id}a" d="M35 100a65 65 0 0 1 130 0" stroke="none"/><path id="${id}b" d="M26 100a74 74 0 0 0 148 0" stroke="none"/><text class="nm"><textPath href="#${id}a" startOffset="50%"${fit(13, 184)}>${up}</textPath></text><text class="sm"><textPath href="#${id}b" startOffset="50%">${count}</textPath></text><text class="dt" x="100" y="97">${dd} ${mon}</text><text class="dt" x="100" y="121">${yy}</text>`,
    `<rect x="12" y="40" width="176" height="120" rx="6"/><rect x="19" y="47" width="162" height="106" rx="3" stroke-width="1.5"/><path d="M19 86h162M19 122h162" stroke-width="1.5"/><text class="nm" x="100" y="75"${fit(10, 148)}>${up}</text><text class="dt" x="100" y="111">${dd} ${mon} ${yy}</text><text class="sm" x="100" y="142">${count}</text>`,
    `<ellipse cx="100" cy="100" rx="94" ry="66"/><ellipse cx="100" cy="100" rx="87" ry="59" stroke-width="1.5"/><path d="M38 97h124" stroke-width="1.5"/><text class="nm" x="100" y="86"${fit(9, 132)}>${up}</text><text class="dt" x="100" y="121">${dd} ${mon} ${yy}</text><text class="sm" x="100" y="143">${count}</text>`
  ][h % 3];
  return `<svg class="stamp" viewBox="0 0 200 200" role="img" aria-label="${esc(country)}: ${many(n, 'photo', 'photos')}, the first on ${dd} ${mon} ${yy}" style="--rot:${(h >> 4) % 15 - 7}deg;color:var(--${(h >> 9) % 2 ? 'blue' : 'ink'})"><filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${h % 97}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.15 1.5" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter><g filter="url(#${id})" fill="none" stroke="currentColor" stroke-width="4">${shape}</g></svg>`;
};
const stamps = L => { const by = new Map(); for (const p of [...L].reverse()) { const s = by.get(p.country) || by.set(p.country, { n: 0, when: p.created_at }).get(p.country); s.n++; } return [...by].map(([c, s]) => stamp(c, s.when, s.n)).join(''); };

/* ---------- levels ---------- */
const LEVELS = [[0, 'Newcomer'], [50, 'Noticer'], [200, 'Wanderer'], [500, 'Storyteller'], [1200, 'Guide'], [3000, 'Legend']];
const EARN = [[50, 'a photo that makes the wall'], [5, 'every like your photos get'], [3, "a comment on someone's photo"], [2, 'sharing a photo'], [1, 'liking a photo']];
const points = async u => (await call('/rest/v1/rpc/person_points', { method: 'POST', json: { u } }))[0];
const level = (P, own) => {
  const i = LEVELS.findLastIndex(l => P.points >= l[0]), [from, name] = LEVELS[i], next = LEVELS[i + 1];
  return `<div class="lvl"><p><b>${name}</b> ${many(P.points, 'point', 'points')}</p><progress max="${next ? next[0] - from : 1}" value="${next ? P.points - from : 1}" aria-label="Progress to the next level"></progress><p class="soft">${next ? `${(next[0] - P.points).toLocaleString('en')} more to become a ${next[1]}` : 'The highest level there is'}</p>${own ? `<details><summary>How points work</summary><ul>${EARN.map(e => `<li><b>${e[0]}</b> ${e[1]}</li>`).join('')}</ul><p class="soft">Sharing your own story earns most. Up to 10 likes, 5 comments and 5 shares count each day.</p></details>` : ''}</div>`;
};
const link = p => `${location.origin}/photo/${p.id}`;
async function pass(p) {
  const o = { title: `${p.place}, ${p.country}`, text: `“${p.line}” ${p.profiles?.handle}, ${p.place}`, url: link(p) };
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share(o); } catch (e) { if (e.name != 'AbortError') toast('That did not open. Try again.'); return; } }
  else try { await navigator.clipboard.writeText(o.url); toast('Link copied. Paste it anywhere.'); } catch { prompt('Copy this link', o.url); }
  if (me) call('/rest/v1/shares', { method: 'POST', own: true, json: { photo_id: p.id }, headers: { Prefer: 'return=minimal' } }).catch(() => { });
}

const seen = new Set();
export async function photo(id, live) {
  const [p] = /^[0-9a-f-]{36}$/.test(id) ? await kept('id=eq.' + id) : []; if (!live()) return;
  await photos(live); if (!live()) return; p ? open(p) : toast('That photo is no longer here');
}
function open(p) {
  const d = $('#place'), own = me?.id == p.user_id;
  d.className = 'photo'; d.addEventListener('close', () => { d.classList.remove('photo'); const v = $('video', d); if (v) { v.pause(); v.removeAttribute('src'); v.load(); } }, { once: true });
  d.innerHTML = `<div class="sheet"><button class="x" aria-label="Close">×</button>${film(p) ? `<video class="whole" src="${esc(file(p).replace(/jpg$/, 'mp4'))}" poster="${esc(file(p))}" width="${+p.w}" height="${+p.h}" controls muted loop playsinline ${calm ? 'preload="none"' : 'autoplay'} aria-label="Video of ${esc(p.place)}, ${esc(p.country)}. It has no sound."></video>` : `<img class="whole" src="${esc(file(p))}" width="${+p.w}" height="${+p.h}" alt="${esc(p.place)}, ${esc(p.country)}">`}<div class="in">
  <p class="said">${esc(p.line)}</p><div><h2 style="font-size:24px">${esc(p.place)}</h2><p class="soft"><a href="/country/${encodeURIComponent(p.country)}">${esc(p.country)}</a>. ${film(p) ? 'Video' : 'Photo'} by ${by(p)}, ${new Date(p.created_at).toLocaleDateString('en', { month: 'long', year: 'numeric' })}. Opened ${many(p.views, 'time', 'times')}.</p></div>
  <div class="acts"><a class="btn" href="/find?q=${encodeURIComponent(p.place)}">Take me there</a><a class="btn alt" href="/country/${encodeURIComponent(p.country)}">What to do in ${esc(p.country)}</a></div>
  ${away(p.link) ? `<p><a href="${esc(away(p.link).href)}" target="_blank" rel="noopener nofollow ugc">More of this on ${away(p.link).name}</a></p>` : ''}
  <div class="acts">${own ? `<p>${many(p.likes, 'like', 'likes')}</p>` : `<button class="btn alt" id="lk" aria-pressed="false">Like${p.likes ? ' ' + p.likes : ''}</button>`}<button class="btn alt" id="ps">Share</button></div>
  <div><h3>Comments</h3><ul class="talk"></ul>${me ? '<form class="form" id="tk"><label><span class="vis">Say something about this ${noun(p)}</span><textarea name="b" required minlength="2" maxlength="280" placeholder="Been there? What did you notice?"></textarea></label><p class="err" role="alert"></p><button class="btn">Comment</button></form>' : '<p><a href="/share">Sign in</a> to like or comment.</p>'}</div>
  <p>${own ? '<button class="link" id="rm">Delete this ' + noun(p) + '</button>' : '<button class="link" id="rep">Report this ' + noun(p) + '</button>'}</p><div id="rb"></div></div></div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0; $('.x', d).onclick = () => d.close(); d.onclick = e => { if (e.target == d) d.close(); };
  if (!own && !seen.has(p.id)) { seen.add(p.id); call('/rest/v1/rpc/photo_opened', { method: 'POST', json: { p: p.id } }).catch(() => { }); }
  $('#rm', d)?.addEventListener('click', async () => { if (await remove(p)) { d.close(); go(location.pathname.startsWith('/photo/') ? '/photos' : location.pathname, true); } });
  $('#ps', d).onclick = () => pass(p);
  const lk = $('#lk', d), mark = on => { lk.setAttribute('aria-pressed', String(on)); lk.textContent = (on ? 'Liked' : 'Like') + (p.likes ? ' ' + p.likes : ''); }; let mine = false;
  if (lk) {
    if (me) call(`/rest/v1/likes?select=photo_id&photo_id=eq.${p.id}`, { own: true }).then(r => { mine = r.length > 0; if (lk.isConnected) mark(mine); }).catch(() => { });
    lk.onclick = async () => {
      if (!me) return toast('Sign in to like photos'); lk.disabled = true; const on = !mine;
      try { await call('/rest/v1/likes' + (on ? '' : '?photo_id=eq.' + p.id), on ? { method: 'POST', own: true, json: { photo_id: p.id }, headers: { Prefer: 'return=minimal' } } : { method: 'DELETE', own: true }); mine = on; p.likes += on ? 1 : -1; mark(on); } catch (e) { toast(e.code == 'signin' ? 'Sign in again to like photos' : 'That did not go through. Try again.'); } lk.disabled = false;
    };
  }
  const ul = $('.talk', d), chat = async () => {
    const T = await call(`/rest/v1/comments?select=id,user_id,body,created_at,profiles!comments_user_id_fkey(handle)&photo_id=eq.${p.id}&order=created_at&limit=200`); if (!ul.isConnected) return;
    ul.innerHTML = T.map(t => `<li data-id="${esc(t.id)}"><p>${esc(t.body)}</p><small><a href="/people/${esc(t.profiles?.handle)}">${esc(t.profiles?.handle)}</a>, ${new Date(t.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short' })}${me && (own || me.id == t.user_id) ? ' <button class="link" data-t="rm">Delete</button>' : me ? ' <button class="link" data-t="rep">Report</button>' : ''}</small></li>`).join('') || '<li class="soft">No comments yet.</li>';
  }; chat().catch(() => { ul.innerHTML = '<li class="soft">The comments did not load.</li>'; });
  ul.onclick = async e => { const b = e.target.closest('[data-t]'); if (!b) return; const id = b.closest('li').dataset.id; try { if (b.dataset.t == 'rm') { await call('/rest/v1/comments?id=eq.' + id, { method: 'DELETE', own: true }); p.talk = Math.max(0, p.talk - 1); await chat(); } else { await call('/rest/v1/rpc/report_comment', { method: 'POST', own: true, json: { c: id } }); b.replaceWith('Reported'); } } catch { toast('That did not go through. Try again.'); } };
  const tk = $('#tk', d); if (tk) tk.onsubmit = e => { e.preventDefault(); busy(tk, 'Sending', async () => { const body = tk.b.value.trim().replace(/\s+/g, ' '); try { await call('/rest/v1/comments', { method: 'POST', own: true, json: { photo_id: p.id, body }, headers: { Prefer: 'return=minimal' } }); } catch (z) { z.say = z.o?.message == 'daily limit' ? 'That is a lot of comments for one day. Come back tomorrow.' : z.o?.code == '23514' ? 'Comments need a few words and cannot contain links.' : z.code == 'signin' ? 'Sign in again to comment.' : ''; throw z; } tk.reset(); p.talk++; await chat(); }); };
  $('#rep', d)?.addEventListener('click', () => {
    if (!me) { $('#rb').innerHTML = '<p class="warn"><a href="/share">Sign in</a> to report a photo, so nobody can hide other people\'s photos anonymously.</p>'; return; }
    $('#rb').innerHTML = `<form class="form"><label>What is wrong with it?<select name="w"><option>It is not real</option><option>It is someone else's</option><option>It shows me and I want it gone</option><option>It is offensive or unsafe</option><option>The place is wrong</option></select></label><button class="btn">Send report</button></form>`;
    $('#rb form').onsubmit = async e => { e.preventDefault(); try { await call('/rest/v1/rpc/report_photo', { method: 'POST', own: true, json: { p: p.id, why: e.target.w.value } }); $('#rb').innerHTML = '<p class="warn">Reported. Thank you.</p>'; } catch { toast('The report was not sent. Try again.'); } };
  });
}
async function remove(p) {
  if (!confirm(`Delete this ${noun(p)} for good?`)) return false;
  try {
    const base = `${p.user_id}/${p.id}`;
    for (const [b, prefixes] of film(p) ? [['clips', [base]], ['kept', [base + '.mp4', base + '.jpg']]] : [['kept', [base + '.jpg']], ['unchecked', [base + '.jpg']]]) await call('/storage/v1/object/' + b, { method: 'DELETE', own: true, json: { prefixes } });
    await call('/rest/v1/photos?id=eq.' + p.id, { method: 'DELETE', own: true }); toast(film(p) ? 'Video deleted' : 'Photo deleted'); return true;
  } catch (e) { toast(e.code == 'signin' ? 'Sign in again to delete it.' : 'It was not deleted. Try again.'); return false; }
}

/* ---------- /photos ---------- */
const wall = L => `<div class="seen">${L.map(figure).join('')}</div>`;
export async function photos(live) {
  const SIZE = 30, worth = p => p.likes * 5 + p.talk * 3 + p.views; let k = '', L = [], more = false, top = null;
  main.innerHTML = `<section class="top"><div class="head"><div><h1>What people noticed</h1><p style="font-size:19px;margin-top:12px">Photographs and short videos by people who went, with the one thing that stayed with them.</p><p class="soft" id="ws" style="margin-top:6px"></p></div><a class="btn" href="/share">Share a moment</a></div>
  <div class="tabs" id="th">${[['', 'Everything'], ['video', 'Videos'], ...Object.entries(MOODS)].map(([a, b]) => `<button data-k="${a}" aria-pressed="${!a}">${b}</button>`).join('')}</div><div id="ph" style="margin-top:26px" aria-live="polite"></div></section>`;
  const box = $('#ph'), draw = async add => {
    const mine = k, n = await kept(`${k == 'video' ? 'kind=eq.video&' : k ? 'theme=eq.' + k + '&' : ''}limit=${SIZE}&offset=${add ? L.length : 0}`); if (!live() || mine != k) return;
    L = add ? [...L, ...n] : n; more = n.length == SIZE; if (!add) top = n.reduce((a, p) => worth(p) > worth(a) ? p : a, n[0]); // the most looked-at of the newest leads the page
    box.innerHTML = L.length ? lead(top) + (L.length > 1 ? wall(L.filter(p => p != top)) : '') + (more ? '<button class="btn alt more">Show more photos</button>' : '') : `<div class="blank"><h2>${k ? `${k == 'video' ? 'Nobody has shared a video yet' : `Nobody has shared “${esc(MOODS[k])}” yet`}` : 'The first moment here could be yours'}</h2><p>Pick one from your phone that still makes you feel something. It doesn't need to be perfect, it needs to be real.</p><a class="btn" href="/share">Share a moment</a></div>`;
    const b = $('.more', box); if (b) b.onclick = () => draw(true).catch(() => toast('No more photos loaded. Try again.'));
  };
  listen(box, () => L); $('#th').onclick = e => { const b = e.target.closest('button'); if (!b) return; k = b.dataset.k; $$('#th button').forEach(x => x.setAttribute('aria-pressed', String(x == b))); draw().catch(() => toast('Those photos did not load. Try again.')); };
  await draw();
  call('/rest/v1/rpc/wall_stats', { method: 'POST', json: {} }).then(([s]) => { const e = $('#ws'); if (e && s?.photos) e.textContent = `${many(s.photos, 'moment', 'moments')} from ${many(s.countries, 'country', 'countries')}, shared by ${many(s.people, 'person', 'people')}.`; }).catch(() => { });
}

/* ---------- /people/<name> ---------- */
export async function person(name, live) {
  const h = name.toLowerCase(), P = /^[a-z0-9_]{3,20}$/.test(h) ? await call(`/rest/v1/profiles?select=id,handle,created_at&handle=eq.${h}`) : []; if (!live()) return;
  if (!P.length) { main.innerHTML = '<section class="top"><h1>Nobody goes by that name</h1><p class="msg">They may have closed their account. <a href="/photos">See everyone\'s photos</a>.</p></section>'; return; }
  const [L, X] = await Promise.all([kept('limit=200&user_id=eq.' + P[0].id), points(P[0].id)]), n = new Set(L.map(p => p.country)).size, v = L.reduce((s, p) => s + p.views, 0); if (!live()) return;
  main.innerHTML = `<section class="top"><div class="head"><div><h1>${esc(P[0].handle)}</h1><p class="soft" style="margin-top:8px">Sharing since ${new Date(P[0].created_at).toLocaleDateString('en', { month: 'long', year: 'numeric' })}</p></div>${me?.id == P[0].id ? '<a class="btn" href="/share">Share a photo</a>' : ''}</div>${L.length ? `<div class="pp"><div>${level(X, me?.id == P[0].id)}<div class="sum"><div><b>${L.length}</b>${L.length == 1 ? 'photo' : 'photos'}</div><div><b>${n}</b>${n == 1 ? 'country' : 'countries'}</div><div><b>${v.toLocaleString('en')}</b>${v == 1 ? 'time opened' : 'times opened'}</div><div><b>${X.liked.toLocaleString('en')}</b>${X.liked == 1 ? 'like' : 'likes'}</div></div></div><div><h2 class="sub">Stamps</h2><div class="stamps">${stamps(L)}</div></div></div><h2 class="sub">Photos</h2>${wall(L)}` : level(X, me?.id == P[0].id) + '<p class="msg">No photos on the wall yet.</p>'}</section>`;
  listen(main.firstElementChild, () => L);
}

/* ---------- /share ---------- */
const WRONG = { name: 'Names are 3 to 20 letters, numbers or underscores. Some names are reserved.', password: 'That password is too short or too easy to guess. Use at least 10 characters.', taken: 'Someone already has that name. Try another.', slow: 'Too many tries from this connection. Wait a while and try again.', code: 'That name and recovery code do not match.' };
const said = e => WRONG[e.o?.error] || (e.code == 400 ? 'That name and password do not match.' : e.code == 429 ? WRONG.slow : 'The connection dropped. Try again.');
const busy = async (f, label, work) => { const b = $('.btn', f), t = b.textContent, er = $('.err', f); er.textContent = ''; b.disabled = true; b.textContent = label; try { await work(); } catch (e) { if (er.isConnected) er.textContent = e.say || said(e); } finally { b.disabled = false; b.textContent = t; } };

export async function share(live) { me ? await adding(live) : door('join', live); }
function door(kind, live) {
  const T = { join: ['Share a photo or video', 'Pick a name first. What you share will be signed with it.', 'Create my name'], in: ['Welcome back', '', 'Sign in'], reset: ['Choose a new password', 'Use the recovery code you saved when you joined.', 'Change password'] }[kind];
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
  let C, L, X; try { [C, L, X] = await Promise.all([countries(), list(`user_id=eq.${me.id}&limit=100`, true), points(me.id)]); } catch (e) { if (e.code == 'signin') return live() && door('in', live); throw e; } if (!live()) return;
  main.innerHTML = `<section class="top"><div class="pass"><div><h1>Share a photo or video</h1><p style="font-size:19px;margin:14px 0 26px">Real ones only, taken by you. Each is checked before anyone sees it, and only the good ones go up. Videos show up to 30 seconds, without sound.</p>
  <form class="form" id="add"><label class="drop"><input type="file" name="f" accept="image/*,video/mp4,video/quicktime,video/webm" required><span>Choose a photo or video</span></label><div id="cut" hidden></div>
  <div class="two"><label>Where was it?<input name="place" required minlength="2" maxlength="80" placeholder="Waitomo Caves"></label><label>Country<select name="country" required><option value="">Choose</option>${C.map(c => c[0]).sort((a, b) => a.localeCompare(b)).map(c => `<option>${esc(c)}</option>`).join('')}</select></label></div>
  <label>What is it about?<select name="theme">${Object.entries(MOODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>What did you notice?<small>One honest line. It appears under your photo or video.</small><textarea name="line" required minlength="8" maxlength="160" placeholder="Nobody spoke for twenty minutes and it was the best part."></textarea></label>
  <label>Link, if you like<small>Your own YouTube, TikTok or Instagram post, or your review on Google Maps or Tripadvisor.</small><input name="link" type="url" inputmode="url" maxlength="300" autocomplete="off" placeholder="https://"></label>
  <label class="tick"><input type="checkbox" required><span>I took this myself. AI did not make or change it, and anyone recognisable in it is happy to be here. It stays mine, and this site can show it until I delete it.</span></label>
  <p class="err" role="alert"></p><button class="btn">Send it</button><progress id="up" max="1" value="0" hidden aria-label="Sending"></progress><p class="soft">An AI looks at what you send and your line to decide if they fit. It can be wrong, so it will tell you why.</p></form><div id="out" role="status"></div></div>
  <div>${level(X, true)}<h2 style="font-size:30px;margin:34px 0 14px">What you shared</h2><ul class="mine"></ul><p style="margin-top:28px">Signed in as <a href="/people/${esc(me.handle)}">${esc(me.handle)}</a>. <button class="link" id="bye">Sign out</button></p><p><button class="link soft" id="gone">Delete my account and everything I shared</button></p></div></div></section>`;
  const f = $('#add'), urls = []; onLeave(() => urls.forEach(URL.revokeObjectURL));
  const mine = () => {
    $('.mine').innerHTML = L.map(p => `<li data-id="${esc(p.id)}">${p.status == 'kept' ? `<button class="shot" data-id="${esc(p.id)}" aria-label="Open"><img src="${esc(file(p))}" alt="" loading="lazy">${badge(p)}</button>` : '<i></i>'}<div><b>${esc(p.place)}, ${esc(p.country)}</b><p>${STATE[p.status]}${p.status == 'kept' ? `, opened ${many(p.views, 'time', 'times')}${told(p) ? ', ' + told(p) : ''}` : ''}</p>${p.reason ? `<p>${esc(p.reason)}</p>` : ''}<p>${p.status == 'checking' ? '<button class="link" data-a="again">Check it now</button> ' : ''}<button class="link" data-a="rm">Delete</button></p></div></li>`).join('') || '<li class="none">Nothing yet. Your first one will show up here.</li>';
  }; mine(); listen($('.mine'), () => L);
  const check = async id => {
    const r = await call(location.origin + '/api/review', { method: 'POST', own: true, json: { id } }); const p = L.find(x => x.id == id); if (p) { p.status = r.keep ? 'kept' : 'declined'; p.reason = r.reason; } if (live()) mine(); return r;
  };
  $('.mine').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'), p = b && L.find(x => x.id == b.closest('li').dataset.id); if (!p) return;
    if (b.dataset.a == 'rm') { if (await remove(p)) { L = L.filter(x => x != p); mine(); } return; }
    b.disabled = true; b.textContent = 'Checking'; try { const r = await check(p.id); toast(r.keep ? 'It is on the wall' : 'Not added this time'); } catch (x) { mine(); toast(x.code == 409 ? 'This one cannot be checked again. Delete it and send it once more.' : 'The checker did not answer. Try again later.'); }
  });
  // What was chosen: null, a photo, or a video with the second it should start at.
  let pick = null; const MOST = 30, HEAVY = 50 * 1024 * 1024, moving = x => /^video\//.test(x.type) || /\.(mov|mp4|m4v|webm)$/i.test(x.name);
  const blank = () => { pick = null; const d = $('.drop'), c = $('#cut'); $('img,video', d)?.remove(); $('span', d).textContent = 'Choose a photo or video'; c.hidden = true; c.innerHTML = ''; };
  f.f.onchange = () => {
    const x = f.f.files[0], d = $('.drop'), c = $('#cut'); blank(); $('.err', f).textContent = ''; if (!x) return; const me1 = pick = { file: x, video: moving(x), at: 0 };
    $('span', d).textContent = 'Choose a different one'; if (pick.video && x.size > HEAVY) { $('.err', f).textContent = `That video is ${Math.round(x.size / 1048576)} MB and the most is 50. Trim it on your phone, or film in 1080p.`; f.f.value = ''; blank(); return; }
    const u = URL.createObjectURL(x), m = document.createElement(pick.video ? 'video' : 'img'); urls.push(u);
    if (!pick.video) { m.alt = 'The photo you chose'; m.onerror = e => { e.stopPropagation(); m.remove(); }; m.src = u; d.prepend(m); return; }
    m.muted = m.playsInline = true; m.preload = 'auto'; m.setAttribute('aria-label', 'The video you chose'); m.onerror = e => { e.stopPropagation(); m.remove(); if (pick == me1) $('span', d).textContent = 'This browser cannot show that video, but you can still send it. The first 30 seconds are used.'; };
    m.onloadedmetadata = () => {
      if (pick != me1) return; const long = m.duration; m.currentTime = .1; if (!isFinite(long)) return;
      if (long < 2) { $('.err', f).textContent = 'That video is shorter than two seconds. Choose a longer one.'; f.f.value = ''; return blank(); }
      if (long <= MOST + .5) return; const last = Math.min(600, Math.floor(long - MOST)); c.hidden = false;
      c.innerHTML = `<label>Which 30 seconds?<small id="cw"></small><input type="range" name="at" min="0" max="${last}" step="1" value="0"></label><button type="button" class="link" id="cp1">Play this part</button>`;
      const r = $('input', c), show = () => { me1.at = +r.value; $('#cw').textContent = `From ${clock(me1.at)} to ${clock(me1.at + MOST)}, out of ${clock(Math.floor(long))}`; r.setAttribute('aria-valuetext', $('#cw').textContent); }; show();
      r.oninput = () => { show(); m.pause(); m.currentTime = me1.at + .1; }; $('#cp1').onclick = () => { m.currentTime = me1.at; m.play().catch(() => { }); }; m.ontimeupdate = () => { if (m.currentTime > me1.at + MOST) m.pause(); };
    }; m.src = u; d.prepend(m);
  };
  // A video takes a while to leave a phone, so this one shows how far it is.
  const send = async (path, body, type) => { const a = await bearer(), bar = $('#up'); return new Promise((ok, bad) => { const q = new XMLHttpRequest(); q.open('POST', SB + path); for (const [k, v] of [['apikey', KEY], ['Authorization', 'Bearer ' + a], ['Content-Type', type]]) q.setRequestHeader(k, v); q.upload.onprogress = e => { bar.hidden = false; bar.value = e.loaded / e.total; }; q.onload = () => { bar.hidden = true; q.status < 300 ? ok() : bad(oops(q.status)); }; q.onerror = q.ontimeout = () => { bar.hidden = true; bad(oops(0)); }; q.timeout = 6e5; onLeave(() => q.abort()); q.onabort = () => bad(oops(0)); q.send(body); }); };
  const TYPE = x => /webm/i.test(x.type + x.name) ? 'video/webm' : /quicktime|\.mov$/i.test(x.type + x.name) ? 'video/quicktime' : 'video/mp4';
  f.onsubmit = e => {
    e.preventDefault(); $('#out').innerHTML = ''; const P = pick; if (!P) return;
    busy(f, P.video ? 'Sending your video' : 'Sending your photo', async () => {
      const link = f.link.value.trim(); if (link && !away(link)) throw Object.assign(Error(), { say: 'That link is not from a site we can show. Use YouTube, TikTok, Instagram, Vimeo, Reddit, Google Maps or Tripadvisor.' });
      const v = $('.drop video'), x = P.video ? { w: 720, h: 720 } : await ready(P.file); // a video is measured by the server
      const id = crypto.randomUUID(), row = { id, place: f.place.value.trim(), country: f.country.value, theme: f.theme.value, line: f.line.value.trim().replace(/\s+/g, ' '), w: x.w, h: x.h, kind: P.video ? 'video' : 'photo', start_at: P.at, link: link ? away(link).href : null };
      v?.pause();
      try {
        await call('/rest/v1/photos', { method: 'POST', own: true, json: row, headers: { Prefer: 'return=minimal' } });
      } catch (z) { if (z.o?.message == 'daily limit') z.say = z.o.hint == 'person' ? `That is ${P.video ? 'three videos' : 'ten photos'} today. Come back tomorrow with more.` : `The wall has taken all the ${P.video ? 'videos' : 'photos'} it can today. Try again tomorrow.`; if (z.code == 'signin') z.say = 'You were signed out. Reload the page and sign in again.'; throw z; }
      try { P.video ? await send(`/storage/v1/object/clips/${me.id}/${id}`, P.file, TYPE(P.file)) : await call(`/storage/v1/object/unchecked/${me.id}/${id}.jpg`, { method: 'POST', own: true, body: x.blob, headers: { 'Content-Type': 'image/jpeg' } }); }
      catch (z) { call('/rest/v1/photos?id=eq.' + id, { method: 'DELETE', own: true }).catch(() => { }); z.say = `The ${noun(row)} did not finish sending. Try again.`; throw z; }
      L.unshift({ ...row, user_id: me.id, status: 'checking', views: 0, likes: 0, talk: 0, created_at: new Date().toISOString(), profiles: { handle: me.handle } }); if (!live()) return; mine(); $('.btn', f).textContent = P.video ? 'Preparing and checking it. This can take a minute or two' : 'Having a look at it';
      let r = null; try { r = await check(id); } catch { } if (!live()) return;
      f.reset(); blank(); if (r?.keep && P.video) { const [now] = await list('id=eq.' + id, true).catch(() => []); if (now) L = L.map(p => p.id == id ? now : p); if (!live()) return; mine(); }
      $('#out').innerHTML = !r ? `<p class="warn">Your ${noun(row)} arrived, but the checker did not answer. It is waiting under “What you shared”, where you can try the check again.</p>` : r.keep ? `<div class="won"><h2>It's on the wall</h2><p>Everyone can see it now, signed ${esc(me.handle)}.</p><a class="btn" href="/people/${esc(me.handle)}">See my page</a></div>` : `<div class="warn"><b>Not added this time.</b> ${esc(r.reason)}</div>`;
      $('#out').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    });
  };
  $('#bye').onclick = () => { bearer().then(a => fetch(SB + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + a } })).catch(() => { }).finally(() => { keep(null); go('/photos'); }); };
  $('#gone').onclick = async () => { if (!confirm('Delete your name and every photo you shared? This cannot be undone.')) return; try { await account({ do: 'leave' }); keep(null); toast('Your account and photos are gone'); go('/photos'); } catch { toast('Your account was not deleted. Try again.'); } };
}
