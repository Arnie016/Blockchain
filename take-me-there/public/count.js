// Counting visits. Vercel counts pages without cookies for everybody. Google Analytics starts only for people who say yes here,
// never when the browser asks not to be tracked, and it never gets search words, trips, names or who is coming.
const KEY = 'tmt-count', HOSTS = ['take-me-there-tau.vercel.app', 'takemethere.arnz.dev'];
const PAGES = ['', 'explore', 'find', 'do', 'country', 'trip', 'plan', 'show', 'connect', 'flights', 'passport', 'photos', 'photo', 'share', 'people', 'bucket', 'reviews', 'with', 'operators', 'numbers', 'about', 'terms', 'to'];
const EVENTS = ['trip_planned', 'show_played', 'options_opened', 'site_checked', 'request_sent', 'enquiry_started', 'connector_copied'];
const get = () => { try { return localStorage[KEY]; } catch { return 'no'; } }, no = () => navigator.globalPrivacyControl === true || ['1', 'yes'].includes(navigator.doNotTrack || window.doNotTrack || ''), here = HOSTS.includes(location.hostname);
export const choice = () => no() ? 'blocked' : get() || '';
// The address with everything personal cut off: only the kind of page, and the name of an answer page.
const page = () => { const [a = '', b = ''] = location.pathname.split('/').slice(1); return location.origin + '/' + (PAGES.includes(a) ? a : 'other') + (['to', 'with'].includes(a) && /^[a-z0-9-]{3,80}$/.test(b) ? '/' + b : ''); };
let frame = null, ready = false, last = ''; const wait = [];
const tell = (name, more) => { const m = { count: { name, page: page(), more } }; ready ? frame.contentWindow.postMessage(m, location.origin) : wait.push(m); };
// Google's script runs in an empty page of its own (count.html), because on this page it could read links that hold your dates and party.
function start() {
  if (frame || !here || choice() != 'yes') return; const f = frame = document.createElement('iframe'); f.src = '/count.html'; f.hidden = true; f.title = 'Counting visits'; f.referrerPolicy = 'no-referrer'; f.tabIndex = -1; document.body.append(f);
}
addEventListener('message', e => { if (e.origin != location.origin || !frame || e.source != frame.contentWindow || !e.data?.counting) return; ready = true; wait.splice(0).forEach(m => frame.contentWindow.postMessage(m, location.origin)); });
function stop() { frame?.remove(); frame = null; ready = false; last = ''; wait.length = 0; for (const c of document.cookie.split(';')) { const n = c.trim().split('=')[0]; if (/^_ga(_|$)/.test(n)) for (const d of ['', '; Domain=' + location.hostname]) document.cookie = `${n}=; Max-Age=0; Path=/${d}`; } }
export function choose(v) { try { localStorage[KEY] = v; } catch { } document.querySelector('.count')?.remove(); if (v == 'yes') { start(); seen(); } else stop(); }
export function seen() { start(); const p = page(); if (!frame || p == last) return; last = p; tell('page_view'); }
export function did(name, land) { if (frame && EVENTS.includes(name)) tell(name, land && /^[\p{L} .,'()-]{2,40}$/u.test(land) ? { country_planned: land } : {}); }
// Asks once, after a while, and never on top of the planner, a show or the search box.
let t = 0; export function ask() {
  clearTimeout(t); if (!here && location.hostname != 'localhost' || choice() || get()) return;
  t = setTimeout(function up() {
    // On the two front pages the first screen holds the search box, so wait until it has been scrolled past.
    if (/^\/(explore)?$/.test(location.pathname) && scrollY < innerHeight * .7) return t = setTimeout(up, 1500);
    if (choice() || document.querySelector('.count,dialog[open]') || /^\/(plan|trip|show|share|terms)/.test(location.pathname)) return;
    const d = document.createElement('aside'); d.className = 'count'; d.setAttribute('aria-label', 'Counting visits'); d.innerHTML = '<p>May Google Analytics count your visit? It learns which pages people use, never what you search or who you travel with. <a href="/terms#count">Details</a></p><div><button type="button" data-v="yes">Allow</button><button type="button" data-v="no">No thanks</button></div>';
    d.onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) choose(v); }; document.body.append(d);
  }, 15000);
}
