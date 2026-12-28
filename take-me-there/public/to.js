// The small working parts of an answer page: the photograph as grain, copying the questions, and the request to local hosts.
import { stipple } from '/stipple.js';
import { seen, ask, did } from '/count.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let tt; const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); };
const box = $('.th .lpic'); if (box) stipple(box, { pal: ['#170B22', '#4A2A86', '#FFB37A'], at: innerWidth > innerHeight ? [.72, .46] : [.6, .4], focus: [.5, .5], r: innerWidth > innerHeight ? .5 : .46, still: calm });
$('[data-copy]')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText($$('.tq li').map(l => l.textContent).join('\n')); toast('Copied'); } catch { toast('Your browser would not copy. Select the text instead.'); } });

const form = $('form[data-page]'), KEY = 'tmt-asks', kept = () => { try { return JSON.parse(localStorage[KEY] || '{}'); } catch { return {}; } }, keep = o => { try { localStorage[KEY] = JSON.stringify(o); } catch { } };
const post = b => fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const sent = (page, email) => {
  const d = document.createElement('div'); d.className = 'done'; d.innerHTML = '<h3 tabindex="-1">Your request is in</h3><p></p><p>If you have heard nothing after three days, write to the names on this page yourself.</p><button class="pill line" type="button">Take it back and delete it</button>';
  $('p', d).textContent = email ? `Hosts will answer you at ${email}.` : 'Hosts will answer you by email.'; form.hidden = true; form.after(d);
  $('button', d).onclick = async e => { e.target.disabled = true; try { const r = await post({ drop: kept()[page] }), o = await r.json(); if (!r.ok) throw 0; const k = kept(); delete k[page]; keep(k); d.remove(); form.hidden = false; toast(o.passed ? 'Deleted here. It had already been passed to a host.' : 'Deleted'); } catch { e.target.disabled = false; toast('That did not work. Try again in a minute.'); } };
  return d;
};
if (form) {
  const page = form.dataset.page, err = $('.err', form), say = s => { err.textContent = s; err.hidden = !s; }; if (kept()[page]) sent(page);
  form.onsubmit = async e => {
    e.preventDefault(); say(''); const f = form.elements, v = n => f[n].value.trim();
    if (v('name').length < 2) { say('Add your name, so a host knows who is asking.'); return f.name.focus?.() ?? $('[name=name]', form).focus(); }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email'))) { say('Add an email address a host can answer to.'); return f.email.focus(); }
    if (!f.agreed.checked) { say('Tick the box to let us pass your request on.'); return f.agreed.focus(); }
    const b = $('button', form); b.disabled = true;
    try { const r = await post({ page, name: v('name'), email: v('email'), when: v('when'), people: +v('people') || null, note: v('note'), site: v('site'), agreed: true }), o = await r.json().catch(() => ({}));
      if (r.ok) { did('request_sent'); if (o.id) keep({ ...kept(), [page]: o.id }); const email = v('email'); form.reset(); $('h3', sent(page, email)).focus(); }
      else say(r.status == 429 ? 'That is a lot of requests for one day. Try again tomorrow.' : r.status == 400 ? 'Something in the form is not right. Check your name and email.' : 'Your request did not go through. Try again in a minute, or write to the names above.');
    } catch { say('Your request did not go through. Check your connection and try again.'); } b.disabled = false;
  };
}

// Page counts only, the same as on the rest of the site.
if (location.hostname != 'localhost') { window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); }; window.va('beforeSend', e => ({ ...e, url: e.url.split(/[?#]/)[0] })); const s = document.createElement('script'); s.src = '/_vercel/insights/script.js'; s.defer = true; document.head.append(s); }
seen(); ask();
