// A TikTok, YouTube, Reddit or Vimeo link, read through each site's own public service for showing a video elsewhere: its caption and who made it.
// The link itself is never opened and no video is copied. Then the places the caption names are looked up in the open guides.
const P = require('./plan.js');
const HOSTS = [[/^(?:www\.|m\.|vm\.|vt\.)?tiktok\.com$/, 'TikTok', 'https://www.tiktok.com/oembed?url='], [/^(?:www\.|m\.)?youtube\.com$|^youtu\.be$/, 'YouTube', 'https://www.youtube.com/oembed?format=json&url='], [/^(?:www\.|old\.|new\.)?reddit\.com$/, 'Reddit', 'https://www.reddit.com/oembed?url='], [/^(?:www\.)?vimeo\.com$/, 'Vimeo', 'https://vimeo.com/api/oembed.json?url=']];
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), web = u => /^https:\/\/(?:www\.)?(?:tiktok|youtube|reddit|vimeo)\.com\//.test(u || '') ? String(u).slice(0, 200) : '';
module.exports = async link => {
  let u; try { u = new URL(String(link).trim()); } catch { return { error: 'link' }; } const h = u.protocol == 'https:' && HOSTS.find(x => x[0].test(u.hostname)); if (!h) return { error: 'site' };
  const get = () => fetch(h[2] + encodeURIComponent(u.href.slice(0, 500)), { signal: AbortSignal.timeout(6000), headers: { Accept: 'application/json' } }).catch(() => null);
  let r = await get(); if (!r || r.status >= 500) r = await get(); // these sites stumble now and then: ask once more
  if (!r?.ok) return { error: r && r.status < 500 ? 'gone' : 'later' };
  const j = await r.json().catch(() => null), title = String(j?.title || '').replace(/\s+/g, ' ').trim().slice(0, 600); if (!j) return { error: 'later' };
  // TikTok now hands over its player without the caption or the name. The creator is still in the link, so say what is known and ask for the rest.
  if (!title && !j.author_name) { const who = h[1] == 'TikTok' && (u.pathname.match(/^\/(@[\w.]{2,24})\/video\/\d+/) || [])[1]; return { site: h[1], url: u.origin + u.pathname, title: '', bare: true, by: who || '', byUrl: who ? 'https://www.tiktok.com/' + who : '', contact: [], land: '', area: '', places: [] }; }
  const flat = title.replace(/#/g, ' '), said = P.read(flat); let land = said.land; const N = norm(flat), glued = N.replace(/[^a-z0-9]/g, '');
  if (!land) land = P.lands().filter(l => norm(l).length > 4 && glued.includes(norm(l).replace(/[^a-z0-9]/g, ''))).sort((a, b) => b.length - a.length)[0] || '';
  const L = land ? P.within(land, '') || [] : [], hit = L.filter(p => p.N.length > 5 && (N.includes(p.N) || (p.N.length > 7 && glued.includes(p.N.replace(/[^a-z0-9]/g, ''))))).sort((a, b) => b.N.length - a.N.length || b.s - a.s), seen = new Set();
  return { site: h[1], url: u.origin + u.pathname + (u.searchParams.get('v') ? '?v=' + encodeURIComponent(u.searchParams.get('v')) : ''), title, by: String(j.author_name || '').slice(0, 80), byUrl: web(j.author_url), contact: [...new Set(title.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g) || [])].slice(0, 2), land, area: said.area || '', places: hit.filter(p => !seen.has(p.N) && seen.add(p.N)).slice(0, 6).map(p => ({ id: p.id, k: p.k, n: p.n, p: p.p, c: land, d: p.d, la: p.la, lo: p.lo, im: p.im })) };
};
