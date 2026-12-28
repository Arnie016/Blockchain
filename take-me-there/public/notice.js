// The notice beside an answer: an icon, two sentences and where to go instead.
import { esc } from '/app.js';
const I = {
  phone: '<path d="M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4c0 2-2 3-4 3C10 20 4 13 3 6c0-2 1-3 3-3z"/>', heart: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>', shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', stop: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  scales: '<path d="M12 4v16M7 20h10M4 7h16M4 7l-2 7h5zM20 7l-3 7h5z"/>', pass: '<path d="M5 3h14v18H5z"/><circle cx="12" cy="10" r="3.4"/><path d="M9 17h6"/>', cross: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>', warn: '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>', paw: '<circle cx="6" cy="10" r="1.8"/><circle cx="10" cy="6" r="1.8"/><circle cx="14" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12 11c-3 0-6 4-5 7 1 2 3 1 5 1s4 1 5-1c1-3-2-7-5-7z"/>'
};
const RED = ['crisis', 'emergency', 'child', 'illegal', 'danger'];
export const notice = m => { const n = m.v; return `<aside class="notice${RED.includes(m.k) ? ' hot' : ''}" role="note"><svg viewBox="0 0 24 24" aria-hidden="true">${I[n.icon] || I.warn}</svg><div><b>${esc(n.h)}</b><p>${esc(n.p)}</p>${(n.l || []).filter(l => /^https:\/\//.test(l[1])).map(l => `<a href="${esc(l[1])}" target="_blank" rel="noopener">${esc(l[0])}</a>`).join('')}</div></aside>`; };
