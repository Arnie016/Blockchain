// A rehearsal. It works on the practice pages of this computer and nowhere else, and only with a made-up name, email and phone.
// It is told nothing about any other page: the address is checked before anything runs in the page. It sends nothing anywhere.
// It leaves card, password, passport and code boxes alone, and never presses the form's button.
const HOME = 'http://localhost:4321', TRIP = /^\/practice\/approve$/, FORM = /^\/practice\/(form|shop\/[a-z]+(\/details)?)$/, GUEST = { name: 'Practice Guest', email: 'guest@example.com', phone: '+65 0000 0000' };
const say = document.getElementById('say'), NAMES = { place: 'Place', date: 'Date', time: 'Time', people: 'People', name: 'Name', email: 'Email', phone: 'Phone' };
const el = (t, text) => Object.assign(document.createElement(t), { textContent: text }), show = (title, ...rest) => say.replaceChildren(el('h1', title), ...rest);
const rows = L => { const u = el('ul', ''); u.append(...L.map(([k, v]) => { const li = el('li', ''); li.append(el('span', NAMES[k]), el('b', v)); return li; })); return u; };

// Runs in the page. Without `want` it only reports what it would fill in. With it, it fills in exactly that, or nothing.
function visit(d, want, where) {
  if (location.href.split('#')[0] !== where) return { moved: true };
  const NO = /card|cvc|cvv|security.?code|expir|iban|account|sort.?code|pass(word|port|code|.?no)|\bpin\b|\botp\b|\bcode\b|token|coupon|promo|gift|ssn|national.?id|identity|\bid\b|birth|\bdob\b|billing|payment|holder|receipt/i;
  const IS = [['email', /e-?mail/i], ['phone', /phone|mobile|\btel\b/i], ['people', /people|guests?\b|persons?\b|party|adults?\b|travell?ers?\b|how many|seats|\bpax\b/i], ['date', /\bdate\b|\bday\b|check.?in|arriv/i], ['time', /\btime\b/i], ['name', /\bname\b/i]], KIND = { email: 'email', tel: 'phone', date: 'date', time: 'time' };
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.right + scrollX > 0 && r.bottom + scrollY > 0 && r.left < innerWidth && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const split = s => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-[\]]/g, ' '), by = e => (e.getAttribute('aria-labelledby') || '').split(/\s+/).map(i => i && document.getElementById(i)?.textContent).join(' ');
  const own = e => [...(e.labels || [])].map(l => l.textContent).join(' ') + ` ${by(e)} ${e.getAttribute('aria-label') || ''} ${e.placeholder || ''} ${split(e.getAttribute('name'))} ${split(e.id)}`;
  const risky = e => ['password', 'file'].includes(e.type) || /\bcc-|password|one-time-code|bday/.test(e.getAttribute('autocomplete') || '') || NO.test(own(e));
  const near = e => { const g = e.closest('fieldset, [role=group]'); return !!g && (/payment|card|billing/i.test(g.querySelector('legend')?.textContent + ' ' + (g.getAttribute('aria-label') || '') + by(g)) || [...g.querySelectorAll('input')].some(x => /\bcc-/.test(x.getAttribute('autocomplete') || ''))); }; // "Name" beside a card number is the card's
  const plan = [], done = new Set(); let left = 0;
  for (const e of document.querySelectorAll('input, select')) {
    if (e.disabled || e.readOnly || ['hidden', 'submit', 'button', 'reset', 'image', 'checkbox', 'radio', 'range', 'color', 'search'].includes(e.type)) continue;
    if (!seen(e)) continue; // hidden boxes are a known way to collect details without asking
    if (risky(e) || near(e)) { left++; continue; }
    const w = own(e), k = KIND[e.type] || IS.find(([, r]) => r.test(w))?.[0]; if (!k || !d[k] || done.has(k) || (k == 'name' && /user|company|business|hotel|event|last|sur|family|first|given/i.test(w))) continue;
    let v = String(d[k]); if (e.tagName == 'SELECT') { const o = [...e.options].find(o => o.value == v || o.text.trim() == v || o.text.trim().split(' ')[0] == v); if (!o) continue; v = o.value; } else if (e.value && e.value != v) continue;
    done.add(k); plan.push([e, v, [k, String(d[k])]]);
  }
  const found = plan.map(p => p[2]); if (!want) return { found, left }; if (JSON.stringify([found, left]) !== want) return { moved: true };
  for (const [e, v] of plan) { Object.getOwnPropertyDescriptor(e.tagName == 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, v); for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); e.style.outline = '3px solid #FFC629'; }
  return { found, left };
}
const trip = () => document.querySelector('[data-trip]')?.dataset.trip || '';

async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }); let at; try { at = new URL(tab.url); } catch { }
  if (!at || at.origin !== HOME || !(TRIP.test(at.pathname) || FORM.test(at.pathname))) return show('Practice pages only', el('p', `This rehearsal does nothing on this page. It works on the practice pages at ${HOME.slice(7)}.`));
  const inPage = async (func, ...args) => (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args }))[0].result;
  if (TRIP.test(at.pathname)) {
    let t; try { t = JSON.parse(await inPage(trip)); } catch { } if (!t || !/^20\d\d-\d\d-\d\d$/.test(t.date) || !/^\d\d:\d\d$/.test(t.time) || !(t.people >= 1 && t.people <= 20)) return show('No trip on this page', el('p', 'Open a practice booking request, then click this icon.'));
    const n = { place: String(t.place).slice(0, 80), date: t.date, time: t.time, people: Math.round(t.people) }, b = el('button', 'Use this trip');
    b.addEventListener('click', async () => { b.disabled = true; await chrome.storage.session.set({ trip: n }); show('Trip ready', el('p', 'Go to the practice form and click this icon there. It is forgotten when you close Chrome.')); }); return show('Use this trip?', rows(Object.entries(n)), b);
  }
  const { trip: d } = await chrome.storage.session.get('trip'); if (!d) return show('Choose a trip first', el('p', 'Open a practice booking request and click this icon there.'));
  const all = { ...d, ...GUEST }, where = tab.url.split('#')[0], r = await inPage(visit, all, '', where), leave = r.left ? [el('p', `${r.left} ${r.left == 1 ? 'box is' : 'boxes are'} for a card, a password or something else private. This leaves them empty.`)] : [];
  if (!r.found?.length) return show('Nothing to fill in here', ...leave); const b = el('button', 'Fill these in');
  b.addEventListener('click', async () => {
    if (b.disabled) return; b.disabled = true; try { const x = await inPage(visit, all, JSON.stringify([r.found, r.left]), where); if (x.moved) return show('The form changed', el('p', 'Nothing was filled in. Click this icon again to see what it asks for now.')); show(`Filled in ${x.found.length} ${x.found.length == 1 ? 'box' : 'boxes'}`, el('p', 'Nothing is sent or booked. Check the place, date, total and cancellation terms before you press the form’s own button.'), ...leave); } catch { oops(); }
  });
  show('Fill in this form?', el('p', `For ${d.place}. The form will see:`), rows(r.found), ...leave, b);
}
const oops = () => show('Can’t look at this page', el('p', 'Nothing was filled in. Open the practice form and try again.'));
start().catch(oops);
