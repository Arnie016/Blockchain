// Who is coming, what the guide noticed for them, and the one question worth asking next. All of it is drawn from the trip on screen.
import { esc, pic, many } from '/app.js';

const FOOD = { veg: 'Vegetarian', jain: 'Jain', vegan: 'Vegan', halal: 'Halal', kosher: 'Kosher', nobeef: 'No beef', nopork: 'No pork', gluten: 'No gluten', nuts: 'Nut allergy', fish: 'Fish allergy' };
const WAYS = [['walk1', 'Someone cannot walk far'], ['walk2', 'Someone uses a wheelchair'], ['sick', 'Someone gets car sick'], ['swim', 'Someone cannot swim']];
export const count = f => f ? Math.max(1, f.a + f.k.length + f.o) : 2;
// The kinds of company someone travels in. A family or a couple needs no word of its own: the numbers say it.
const KIND = [['solo', 'Just me', 1], ['', 'Two or a family', 2], ['friends', 'Friends', 4], ['uni', 'Uni group', 12], ['expedition', 'Expedition', 6], ['science', 'Science team', 5]];
const CALL = { solo: () => 'Just you', friends: n => n + ' friends', uni: n => 'Uni group of ' + n, expedition: n => 'Expedition of ' + n, science: n => 'Field team of ' + n };
export const blankFam = n => ({ a: Math.max(1, n || 2), k: [], o: 0, food: [], walk: 0 });
const age = a => a == null ? 'Child' : a < 1 ? 'Baby' : 'Age ' + a;

// People drawn to scale: a six-year-old really is about two thirds of a grown-up.
const tall = a => a == null ? .78 : a < 1 ? .44 : Math.min(1, .5 + a * .031);
const body = (h, c, old) => { const H = 62 * h, w = 20 * (.62 + h * .38), r = 7.2 * (.8 + (1 - h) * .28), y = 64 - H; return `<svg width="${w + (old ? 7 : 0)}" height="66" viewBox="0 0 ${w + (old ? 7 : 0)} 66" aria-hidden="true"><circle cx="${w / 2}" cy="${y + r}" r="${r}" fill="${c}"/><path d="M${w * .5} ${y + 2 * r + 2}c${w * .42} 0 ${w * .5} ${H * .1} ${w * .5} ${H * .2}V64H0V${y + 2 * r + 2 + H * .2}c0-${H * .1} ${w * .08}-${H * .2} ${w * .5}-${H * .2}z" fill="${c}"/>${old ? `<path d="M${w + 4.6} 64V${66 - H * .46}q0-3.4-3-3.4" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>` : ''}</svg>`; };
const PACK = { expedition: '<path d="M1 27q0-6 5-6h4v26H4q-3 0-3-4z" fill="#FF7A1A"/>', science: '<rect x="1" y="48" width="13" height="16" rx="1.5" fill="#12B5A0"/><path d="M4.500 48v-3h6v3" fill="none" stroke="#12B5A0" stroke-width="2"/>', solo: '<path d="M1 27q0-6 5-6h4v24H4q-3 0-3-4z" fill="var(--sun, #FFC629)"/>', uni: '', friends: '' };
const crew = (n, k) => { const one = i => `<svg width="${PACK[k] ? 27 : 20}" height="66" viewBox="${PACK[k] ? '0 0 27 66' : '0 0 20 66'}" aria-hidden="true">${PACK[k] || ''}<g transform="translate(${PACK[k] ? 7 : 0} 0)"><circle cx="10" cy="9.200" r="7.200" fill="${['var(--ink)', 'var(--blue)', 'var(--soft)'][i % 3]}"/><path d="M10 18.400c8.400 0 10 6.200 10 12.400V64H0V30.800c0-6.200 1.600-12.400 10-12.400z" fill="${['var(--ink)', 'var(--blue)', 'var(--soft)'][i % 3]}"/></g></svg>`; return Array.from({ length: Math.min(6, n) }, (_, i) => one(k == 'solo' ? 0 : i)).join(''); };
const group = (n, f) => Array.from({ length: Math.min(4, n) }, f).join('');
export function lineup(f, each, lens, editing, people) {
  const F = f || blankFam(people), E = [...(each || [])], cell = (i, pics, label, e) => e ? `<button class="fg" data-lens="${i}" aria-pressed="${lens == i}"><span>${pics}</span><b>${esc(label)}</b><small>${e.n ? many(e.n, 'stop', 'stops') : 'nothing yet'}</small></button>` : `<div class="fg"><span>${pics}</span><b>${esc(label)}</b></div>`;
  const L = []; if (F.kind) L.push(cell(-1, crew(F.a, F.kind), CALL[F.kind](F.a) + (F.about ? '?' : ''))); else if (F.a) L.push(cell(-1, group(F.a, () => body(1, 'var(--ink)')), F.a == 1 ? '1 adult' : F.a + ' adults')); F.k.forEach((a, i) => L.push(cell(i, body(tall(a), 'var(--blue)'), age(a), E[i]))); if (F.o) L.push(cell(F.k.length, group(F.o, () => body(.95, 'var(--soft)', 1)), F.o == 1 ? 'Grandparent' : F.o + ' grandparents', E[F.k.length]));
  const say = [...F.food.map(k => FOOD[k]), F.walk == 1 && WAYS[0][1], F.walk == 2 && WAYS[1][1], F.sick && WAYS[2][1], F.swim && WAYS[3][1]].filter(Boolean);
  return `<div class="figs">${L.join('')}<button class="link fch" data-fam aria-expanded="${!!editing}">${f ? 'Change' : 'Who is coming?'}</button></div>${say.length ? `<p class="soft">${esc(say.join('. '))}.</p>` : ''}${lens != null && lens >= 0 && E[lens] ? `<p class="soft">${E[lens].n ? `The stops this ${/^\d* ?grand/i.test(E[lens].l) ? 'person' : 'child'} may enjoy most are the bright ones below, going by what travellers wrote.` : 'No stop on this trip is clearly meant for them yet. The guide on the left has ideas.'}</p>` : ''}${editing ? editor(editing) : ''}`;
}
const step = (k, n, lo, hi, l) => `<div class="stpr" role="group" aria-label="${l}"><button type="button" data-fe="${k},-1" aria-label="One less"${n <= lo ? ' disabled' : ''}>−</button><b>${n}</b><button type="button" data-fe="${k},1" aria-label="One more"${n >= hi ? ' disabled' : ''}>+</button></div>`;
const pickAge = (a, i) => `<select data-age="${i}" aria-label="Age of child ${i + 1}"><option value="">Age?</option>${Array.from({ length: 18 }, (_, n) => `<option value="${n}"${a === n ? ' selected' : ''}>${n ? (n == 1 ? '1 year' : n + ' years') : 'Under 1'}</option>`).join('')}</select>`;
const tick = (on, k, l) => `<button type="button" class="tk" data-ft="${k}" aria-pressed="${!!on}">${l}</button>`;
const kinds = f => `<div class="tks kd" role="group" aria-label="Who is going">${KIND.map(([k, l]) => `<button type="button" class="tk" data-fk="${k}" aria-pressed="${(f.kind || '') == k}">${l}</button>`).join('')}</div>`;
export const editor = (f, go = '') => `<form class="fed" data-fed>${kinds(f)}${f.kind == 'solo' ? '' : `<div class="frow"><span>${f.kind ? 'People' : 'Adults'}</span>${step('a', f.a, f.kind ? 2 : 0, f.kind ? 60 : 20, f.kind ? 'People' : 'Adults')}</div>`}${f.kind ? '' : `<div class="frow"><span>Children</span>${step('k', f.k.length, 0, 10, 'Children')}</div>${f.k.length ? `<div class="ages">${f.k.map(pickAge).join('')}</div>` : ''}<div class="frow"><span>Grandparents</span>${step('o', f.o, 0, 8, 'Grandparents')}</div>`}
  <div><h4>Food</h4><div class="tks">${Object.entries(FOOD).map(([k, l]) => tick(f.food.includes(k), 'f:' + k, l)).join('')}</div></div><div><h4>Good to know</h4><div class="tks">${WAYS.map(([k, l]) => tick(k == 'walk1' ? f.walk == 1 : k == 'walk2' ? f.walk == 2 : f[k], k, l)).join('')}</div></div>
  <div class="acts"><button class="btn">${go || `Redraw for ${f.kind == 'solo' ? 'me' : 'us'}`}</button>${go ? '' : '<button type="button" class="link" data-forget>Forget who is coming</button>'}</div><p class="soft">Kept in this browser. It goes along when a trip is worked out, and to Booking.com if you press “Find a bed”. This site never writes it down.</p></form>`;
// One press in the editor. Gives back the new draft.
export function edit(f, h) {
  const n = { ...f, k: [...f.k], food: [...f.food] };
  if (h.fk != null) { const k = KIND.find(x => x[0] == h.fk); if (k[0]) { n.kind = k[0]; n.a = k[2]; n.k = []; n.o = 0; } else { delete n.kind; n.a = 2; } delete n.about; delete n.her; return n; }
  delete n.about;
  if (h.fe) { const [k, d] = h.fe.split(','); if (k == 'k') +d > 0 ? n.k.push(null) : n.k.pop(); else n[k] = Math.max(0, n[k] + +d * (k == 'a' && n.a >= (+d > 0 ? 20 : 25) ? 5 : 1)); }
  if (h.ft) { const k = h.ft; if (k.startsWith('f:')) { const x = k.slice(2); n.food = n.food.includes(x) ? n.food.filter(y => y != x) : [...n.food, x]; } else if (/^walk/.test(k)) n.walk = n.walk == +k[4] ? 0 : +k[4]; else n[k] ? delete n[k] : n[k] = 1; }
  if (h.age != null) n.k[+h.age] = h.v === '' ? null : +h.v;
  return n;
}

/* ---------- what it noticed ---------- */
export function notes(L, P, quiet, all) {
  const S = (L || []).map((n, i) => [n, i]).filter(([n]) => !quiet.includes(n.id + n.t)); if (!S.length) return '';
  const pic1 = n => { const p = n.fix.map(f => P(f.do.to || (f.do.t == 'add' ? f.do.id : ''))).find(p => p?.im); return p ? `<img src="${esc(pic(p.im, 330))}" alt="" loading="lazy">` : ''; };
  return `<section class="nt"><h3>What I noticed about this trip</h3><ul>${S.slice(0, all ? 99 : 2).map(([n, i]) => { const im = pic1(n); return `<li class="${im ? 'wi' : ''}">${im}<div><h4>${esc(n.t)}</h4><p>${esc(n.why)}</p>${n.src ? `<small>${n.u ? `<a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.src)}</a>` : esc(n.src)}</small>` : ''}<div class="acts">${n.fix.map((f, j) => `<button class="fx" data-fix="${i},${j}">${esc(f.l)}</button>`).join('')}<button class="link" data-ok="${i}">Got it</button></div></div></li>`; }).join('')}</ul>${S.length > 2 && !all ? `<button class="link" data-allnotes>Show ${S.length - 2} more</button>` : ''}</section>`;
}

/* ---------- one question at a time ---------- */
export const quiz = (q, on) => !q ? '' : `<section class="qz" data-q="${q.id}"><h3>${esc(q.q)}</h3><p>${esc(q.why)}</p>${q.ages ? `<div class="ages">${Array.from({ length: q.ages }, (_, i) => pickAge(on.ages?.[i] ?? null, i)).join('')}</div><div class="acts"><button class="btn" data-qgo>Redraw for these ages</button><button class="link" data-qskip>Skip</button></div>`
  : `<div class="${q.opts.some(o => o.im) ? 'qph' : 'tks'}">${q.opts.map((o, i) => o.im ? `<button class="qp" data-qo="${i}" aria-pressed="${on.has?.(i)}"><img src="${esc(pic(o.im, 330))}" alt=""><b>${esc(o.l)}</b><small>${esc(o.d || '')}</small></button>` : `<button class="tk" data-qo="${i}"${q.many && !o.none ? ` aria-pressed="${on.has?.(i)}"` : ''}>${esc(o.l)}${o.d ? `<small>${esc(o.d)}</small>` : ''}</button>`).join('')}</div><div class="acts">${q.many ? `<button class="btn" data-qgo${on.size ? '' : ' disabled'}>Redraw with ${on.size == 1 ? 'this' : 'these'}</button>` : ''}<button class="link" data-qskip>Skip</button></div>`}</section>`;
