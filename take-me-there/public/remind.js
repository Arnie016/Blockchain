// "Remind me": by email, or as a file for the calendar.
import { esc } from '/app.js';
export function remind({ land, date, kind, file }) {
  const d = document.createElement('dialog'); d.className = 'bk'; d.setAttribute('aria-label', 'Remind me'); document.body.append(d); d.addEventListener('close', () => d.remove());
  d.innerHTML = `<header><div><h2>Remind me</h2><p class="soft">Passport, visa, vaccines, insurance and bookings, each on the day it should be done.</p></div><button class="x" data-x aria-label="Close">×</button></header><div class="bkb"><form class="form bkb" style="padding:0" novalidate><label>Email<input type="email" name="email" required maxlength="120" autocomplete="email"></label><p class="soft">We send one email with a button to turn the reminders on. AgentMail sends them for us and holds your address until the last one goes out. Every email has a link to stop.</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn">Email me</button><button type="button" class="btn alt" data-file>Add to my calendar instead</button></div></form></div>`;
  d.onclick = e => { const b = e.target.closest('[data-x],[data-file]'); if (!b) return; d.close(); if ('file' in b.dataset) file(); };
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = f.querySelector('.btn'), er = f.querySelector('.err'), email = f.email.value.trim(), bad = s => { er.textContent = s; er.hidden = false; b.disabled = false; }; if (!f.checkValidity()) return bad('Type an email address that works.'); b.disabled = true; er.hidden = true;
    let r, o = {}; try { r = await fetch('/api/remind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'ask', email, land, date, kind, agreed: true }) }); o = await r.json(); } catch { }
    if (!r?.ok) return bad({ slow: 'That is enough emails for today. Try again tomorrow, or use your calendar.', form: 'Check the email address.', soon: 'The trip is too close or too far away for reminders. Use your calendar instead.' }[o.error] || 'The email could not be sent. Use your calendar instead, or try again in a minute.');
    d.querySelector('.bkb').innerHTML = `<h3>Check your email</h3><p>We wrote to <b>${esc(email)}</b> from ${esc(o.from)}. Press the button in that email to turn the reminders on. If you do not see it, look in spam.</p>`;
  };
  d.showModal();
}
