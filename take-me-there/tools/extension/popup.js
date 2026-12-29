// It can see a page only after you click its icon there, and only until you leave that page. It sends nothing anywhere.
// It fills in the trip, the name, the email and the phone. It leaves card, password, passport and code boxes alone, and never presses the site's buttons.
const say = document.getElementById('say'), form = document.getElementById('f'), mine = document.getElementById('mine'), KEYS = ['place', 'date', 'time', 'people', 'name', 'email', 'phone'];
const OURS = ['https://take-me-there-tau.vercel.app', 'http://localhost:4321'], NAMES = { date: 'Date', time: 'Time', people: 'People', name: 'Name', email: 'Email', phone: 'Phone' };
const el = (t, text, more = {}) => Object.assign(document.createElement(t), { textContent: text, ...more });
const show = (title, ...rest) => say.replaceChildren(el('h1', title), ...rest);

// Runs in the page. With `fill` false it only reports what it would do.
function visit(d, fill, where) {
  if (location.href.split('#')[0] !== where) return { moved: true };
  const NO = /card|cvc|cvv|security.?code|expir|iban|account.?n|sort.?code|pass(word|port|code|.?no)|\bpin\b|\botp\b|one.?time|token|coupon|promo|gift|ssn|national.?id|identity|birth|\bdob\b|billing|cardholder/i;
  const IS = [['email', /e-?mail/i], ['phone', /phone|mobile|\btel\b/i], ['people', /people|guests?\b|persons?\b|party|adults?\b|travell?ers?\b|how many|seats|\bpax\b/i], ['date', /\bdate\b|\bday\b|check.?in|arriv/i], ['time', /\btime\b/i], ['name', /\bname\b/i]], KIND = { email: 'email', tel: 'phone', date: 'date', time: 'time' };
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.right + scrollX > 0 && r.bottom + scrollY > 0 && r.left < innerWidth && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const label = e => [...(e.labels || [])].map(l => l.textContent).join(' ') || e.getAttribute('aria-label') || e.placeholder || '';
  const found = [], done = new Set(); let left = 0;
  for (const e of document.querySelectorAll('input, select')) {
    if (e.disabled || e.readOnly || ['hidden', 'submit', 'button', 'reset', 'image', 'checkbox', 'radio', 'range', 'color', 'search'].includes(e.type)) continue;
    const words = `${label(e)} ${e.name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-[\]]/g, ' ')} ${e.id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-]/g, ' ')}`, auto = e.autocomplete || '';
    if (['password', 'file'].includes(e.type) || /\bcc-|password|one-time-code|bday/.test(auto) || NO.test(words)) { if (seen(e)) left++; continue; }
    if (!seen(e)) continue; // hidden boxes are a known way to collect details without asking
    const k = KIND[e.type] || IS.find(([, r]) => r.test(words))?.[0]; if (!k || !d[k] || done.has(k) || (k == 'name' && /user|company|business|hotel|event|promo|last|sur|family|first|given/i.test(words))) continue;
    if (e.value && e.value != d[k] && e.tagName != 'SELECT') continue; let v = String(d[k]);
    if (e.tagName == 'SELECT') { const o = [...e.options].find(o => o.value == v || o.text.trim() == v || o.text.trim().split(' ')[0] == v); if (!o) continue; v = o.value; }
    done.add(k); found.push([k, String(d[k])]);
    if (fill) { Object.getOwnPropertyDescriptor(e.tagName == 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, v); for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); e.style.outline = '3px solid #FFC629'; }
  }
  return { found, left };
}
const trip = () => document.querySelector('[data-trip]')?.dataset.trip || '';

async function start() {
  const d = await chrome.storage.local.get(KEYS), [tab] = await chrome.tabs.query({ active: true, currentWindow: true }), inPage = async (func, ...args) => (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args }))[0].result;
  for (const k of KEYS) form.elements[k].value = d[k] ?? '';
  let at; try { at = new URL(tab.url); } catch { } if (!at || !/^https?:$/.test(at.protocol)) return show('Open a booking page first', el('p', 'Then click this icon again.'));
  if (OURS.includes(at.origin)) {
    let t; try { t = JSON.parse(await inPage(trip)); } catch { } if (!t || !/^20\d\d-\d\d-\d\d$/.test(t.date)) return show('No trip on this page', el('p', 'Open a booking request in Take me there, then click this icon.'));
    const b = el('button', 'Use this trip'); b.addEventListener('click', async () => { const n = { place: String(t.place).slice(0, 80), date: t.date, time: String(t.time).slice(0, 5), people: Math.min(20, Math.max(1, +t.people || 1)) }; await chrome.storage.local.set(n); for (const k in n) form.elements[k].value = n[k]; show('Trip saved', el('p', 'Go to the business’s own website and click this icon there.')); });
    return show(String(t.place).slice(0, 80), el('p', `${t.date} at ${t.time}, for ${t.people}`), b);
  }
  if (at.protocol == 'http:' && at.hostname != 'localhost') return show('This page is not secure', el('p', 'Don’t type your details here. Its address starts with http, not https.'));
  if (!KEYS.some(k => d[k])) { mine.open = true; return show('Add your trip first', el('p', 'Save it below, or pick it up from Take me there.')); }
  const where = tab.url.split('#')[0], r = await inPage(visit, d, false, where), leave = r.left ? [el('p', `${r.left} ${r.left == 1 ? 'box is' : 'boxes are'} for a card, a password or something else private. Fill those in yourself, or let your browser’s saved card do it.`)] : [];
  if (!r.found?.length) return show('Nothing to fill in here', ...leave, el('p', 'When you reach the page with the form, click this icon again.'));
  const list = el('ul', ''); list.append(...r.found.map(([k, v]) => { const li = el('li', ''); li.append(el('span', NAMES[k]), el('b', v)); return li; }));
  const b = el('button', 'Fill these in'); b.addEventListener('click', async () => {
    b.disabled = true; try { const x = await inPage(visit, d, true, where); if (x.moved) return show('The page changed', el('p', 'Click this icon again.')); show(`Filled in ${x.found.length} ${x.found.length == 1 ? 'box' : 'boxes'}`, el('p', 'Check the price and the cancellation terms. Then press the site’s own button if you want to book.'), ...leave); } catch { show('The page changed', el('p', 'Click this icon again.')); }
  });
  show(at.hostname, el('p', 'This site will see:'), list, ...leave, b);
}
form.addEventListener('submit', async e => { e.preventDefault(); const d = Object.fromEntries(KEYS.map(k => [k, form.elements[k].value.trim()])); if (Object.values(d).some(v => /(?:\d[ -]?){13,19}/.test(v))) return show('That looks like a card number', el('p', 'Take it out. Cards never go in here.')); await chrome.storage.local.set(d); mine.open = false; start().catch(oops); });
document.getElementById('wipe').addEventListener('click', async () => { await chrome.storage.local.clear(); form.reset(); show('Forgotten', el('p', 'Nothing is saved in this helper now.')); });
const oops = () => show('Can’t look at this page', el('p', 'Chrome keeps extensions off some pages. Open the booking page and try again.'));
start().catch(oops);
