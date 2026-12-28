// Draws the trip that plan_trip returned. It talks to whoever shows it (Claude, ChatGPT, our own connect page) by the MCP Apps messages.
(() => {
  const $ = document.getElementById('card'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TINT = ['#7A52FF', '#FF7A1A', '#FF4F92', '#12B5A0', '#FFC629'], INK = ['#fff', '#170B22', '#170B22', '#170B22', '#170B22'], alone = window.parent == window;
  let id = 0, T = null, at = 0; const wait = {}, post = m => alone || window.parent.postMessage({ jsonrpc: '2.0', ...m }, '*');
  const ask = (method, params) => new Promise((ok, no) => { wait[++id] = { ok, no }; post({ id, method, params }); }), tell = (method, params) => post({ method, params });
  const open = url => { if (alone) return window.open(url, '_blank', 'noopener'); ask('ui/open-link', { url }).catch(() => { }); };
  const day = d => new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }), many = (n, w) => `${n} ${w}${n == 1 ? '' : 's'}`;

  // The route, with the towns where they really lie towards each other.
  function map(N, on) {
    const W = 360, H = 206, k = Math.cos(N[0].lat * Math.PI / 180), X = N.map(n => n.lng * k), Y = N.map(n => -n.lat), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, s = Math.min((W - 150) / (w || 1e-9), (H - 84) / (h || 1e-9));
    const P = N.length == 1 ? [[W / 2, H / 2]] : N.map((n, i) => [W / 2 + (X[i] - x0 - w / 2) * s, H / 2 + (Y[i] - y0 - h / 2) * s]), used = [];
    const name = (n, i) => { const [x, y] = P[i], t = n.town.replace(/ \([^)]*\)$/, ''), short = t.length > 22 ? t.slice(0, 21) + '…' : t, w = short.length * 7.4; let best = null; for (const [dx, dy, a] of [[13, 5, 'start'], [-13, 5, 'end'], [0, -31, 'middle'], [0, 27, 'middle'], [9, -22, 'start'], [-9, -22, 'end'], [9, 24, 'start'], [-9, 24, 'end']]) { const l = a == 'start' ? x + dx : a == 'end' ? x + dx - w : x - w / 2, b = [l, y + dy - 13, l + w, y + dy + 17]; let c = Math.max(0, -b[0]) + Math.max(0, b[2] - W) + Math.max(0, -b[1]) + Math.max(0, b[3] - H); for (const u of used) c += Math.max(0, Math.min(b[2], u[2]) - Math.max(b[0], u[0])) * Math.max(0, Math.min(b[3], u[3]) - Math.max(b[1], u[1])) / 20; for (let j = 1; j < P.length; j++) for (let q = 0; q <= 24; q++) { const lx = P[j - 1][0] + (P[j][0] - P[j - 1][0]) * q / 24, ly = P[j - 1][1] + (P[j][1] - P[j - 1][1]) * q / 24; if (lx > b[0] && lx < b[2] && ly > b[1] && ly < b[3]) c += 5; } P.forEach(([px, py], j) => { if (j != i && px > b[0] - 6 && px < b[2] + 6 && py > b[1] - 6 && py < b[3] + 6) c += 30; }); if (!best || c < best.c - .01) best = { c, x: x + dx, y: y + dy, a, b }; } used.push(best.b);
      return `<text x="${best.x}" y="${best.y}" text-anchor="${best.a}">${esc(short)}<tspan x="${best.x}" dy="16">${n.nights ? many(n.nights, 'night') : 'day trip'}</tspan></text>`; };
    return `<svg class="map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Route: ${esc(N.map(n => n.town).join(', '))}">${N.length > 1 ? `<path pathLength="1" d="M${P.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}"/>` : ''}${N.map((n, i) => `<g data-town="${i}" class="${i == on ? 'on' : ''}"><circle cx="${P[i][0]}" cy="${P[i][1]}" r="6.5"/>${name(n, i)}</g>`).join('')}</svg>`;
  }
  const stop = (s, i) => `<li style="--c:${TINT[(at + i) % 5]};--i:${INK[(at + i) % 5]}">${s.photo ? `<img src="${esc(s.photo.replace('/960px-', '/500px-'))}" alt="" loading="lazy">` : ''}<div><small>${esc(s.when)}</small><b>${esc(s.name)}</b><small>${esc(s.photo && s.about?.length > 90 ? s.about.slice(0, 88).replace(/[\s,;:(]+\S*$/, '') + ' …' : s.about)}</small>${s.may_be_closed ? '<small><strong>It may be closed that day.</strong></small>' : ''}${s.photo_page ? `<a class="cr" href="${esc(s.photo_page)}">Who took this photo</a>` : ''}</div></li>`;
  function draw() {
    const d = T.days[at], on = T.nights.findIndex(n => n.town == d.town), t = T.title, when = T.start_date ? 'from ' + day(T.start_date) : T.month ? 'in ' + T.month : '', keep = document.activeElement?.dataset?.day;
    $.innerHTML = `<section class="top"><div class="tt"><h1 class="${t.length > 26 ? 's' : t.length > 12 ? 'm' : ''}">${esc(t)}</h1><p>${esc([many(T.days_total, 'day'), when].filter(Boolean).join(' '))}${T.travellers ? ', for ' + esc(T.travellers) : ''}.</p></div>${map(T.nights, on)}</section>
      <div class="days" role="group" aria-label="Day">${T.days.map((x, i) => `<button data-day="${i}" aria-pressed="${i == at}" aria-label="Day ${x.day}">${x.day}</button>`).join('')}</div>
      <div class="dh"><h2>Day ${d.day}, ${esc(d.town)}</h2>${d.date ? `<p>${esc(day(d.date))}</p>` : ''}</div>
      ${d.stops.length ? `<ul class="stops">${d.stops.map(stop).join('')}</ul>` : '<p class="open">An open day. Keep it for the weather, for rest, or for what you find.</p>'}
      ${T.worth_knowing?.length ? `<details class="know"><summary>${many(T.worth_knowing.length, 'thing')} worth knowing before you go</summary><ul>${T.worth_knowing.map(n => `<li><b>${esc(n.what)}.</b> ${esc(n.why)}${n.source ? ` <span>(${esc(n.source)})</span>` : ''}</li>`).join('')}</ul></details>` : ''}
      <div class="go"><button class="main" data-url="${esc(T.links.open_and_change)}">Open and change it</button><button data-url="${esc(T.links.watch_and_listen)}">Watch it</button><button data-say="Show me other ways to do this trip.">Other ways to do it</button></div>
      <p class="foot">${esc(T.note)}</p>`;
    for (const i of $.querySelectorAll('img')) i.onerror = () => { i.remove(); size(); }; if (keep != null) $.querySelector(`[data-day="${at}"]`)?.focus({ preventScroll: true }); $.querySelector(`[data-day="${at}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); size();
  }
  let last = 0; const size = () => { const h = Math.ceil($.getBoundingClientRect().height); if (h != last) { last = h; tell('ui/notifications/size-changed', { width: Math.ceil(document.documentElement.clientWidth), height: h }); } };
  new ResizeObserver(size).observe($);
  const show = r => { const s = r?.structuredContent; if (s?.days?.length && s.nights?.length) { T = s; at = 0; draw(); } else { const t = (r?.content || []).find(c => c.type == 'text')?.text; $.innerHTML = `<p class="wait">${esc((t || 'There is no trip to show yet.').slice(0, 400))}</p>`; size(); } };
  $.addEventListener('click', e => {
    const a = e.target.closest('a'), b = e.target.closest('button,[data-town]'); if (a) { e.preventDefault(); return open(a.href); } if (!b) return; const h = b.dataset;
    if (h.day) { at = +h.day; return draw(); } if (h.town) { at = Math.max(0, T.days.findIndex(d => d.town == T.nights[h.town].town)); return draw(); }
    if (h.url) return open(h.url); if (h.say) alone || ask('ui/message', { role: 'user', content: { type: 'text', text: h.say } }).catch(() => { });
  });
  $.addEventListener('keydown', e => { if (e.target.dataset?.day == null) return; const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && T.days[at + d]) { e.preventDefault(); at += d; draw(); } });
  addEventListener('message', e => {
    if (e.source != window.parent) return; const m = e.data; if (!m || m.jsonrpc != '2.0') return;
    if (m.method == 'ui/notifications/tool-result') show(m.params); else if (m.method == 'ui/notifications/tool-cancelled') $.innerHTML = '<p class="wait">This was stopped before the trip was ready.</p>';
    else if (m.method == 'ping' || m.method == 'ui/resource-teardown') post({ id: m.id, result: {} });
    else if (m.id != null && wait[m.id]) { const w = wait[m.id]; delete wait[m.id]; m.error ? w.no(m.error) : w.ok(m.result); }
  });
  ask('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: 'take-me-there', version: '1.0.0' }, appCapabilities: { availableDisplayModes: ['inline'] } }).then(() => { tell('ui/notifications/initialized', {}); size(); }, () => { });
})();
