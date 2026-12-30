// "Something is wrong, or could be better": a few words from a visitor, straight to the people who run the site.
import { esc } from '/app.js';
export function tell() {
  const d = document.createElement('dialog'), page = location.pathname; d.className = 'bk'; d.setAttribute('aria-label', 'Tell us'); document.body.append(d); d.addEventListener('close', () => d.remove());
  d.innerHTML = `<header><div><h2>Tell us</h2><p class="soft">What is broken, wrong or missing? A person reads every message.</p></div><button class="x" data-x aria-label="Close">×</button></header><form class="form bkb" novalidate>
    <label>What is it about?<select name="kind"><option value="bug">Something is broken</option><option value="place">A place is wrong</option><option value="idea">An idea</option><option value="other">Something else</option></select></label>
    <label>What happened, and what did you expect?<textarea name="text" rows="6" maxlength="2000" required></textarea></label>
    <label>Your email, if you want an answer<input type="email" name="email" maxlength="120" autocomplete="email"></label><input name="site" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
    <p class="soft">We also get the page you are on, ${esc(page)}, without what you searched for. Your message is kept in our mailbox at AgentMail.</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn">Send</button></div></form>`;
  d.onclick = e => { if (e.target.closest('[data-x]')) d.close(); };
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = f.querySelector('.btn'), er = f.querySelector('.err'), bad = s => { er.textContent = s; er.hidden = false; b.disabled = false; }; if (f.text.value.trim().length < 5) return bad('Write a few words about what is wrong.'); if (!f.checkValidity()) return bad('Check the email address, or leave it empty.'); b.disabled = true; er.hidden = true;
    let r, o = {}; try { r = await fetch('/api/tell', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: f.kind.value, text: f.text.value, email: f.email.value.trim(), page, site: f.site.value }) }); o = await r.json(); } catch { }
    if (!r?.ok) return bad(o.error == 'slow' ? 'That is enough messages for today. Try again tomorrow.' : 'It was not sent. Your words are still here, so try again in a minute.');
    f.innerHTML = '<h3>Thank you, it arrived</h3><p>We fix what is broken first. If you left your email, a person will answer you there.</p>';
  };
  d.showModal();
}
