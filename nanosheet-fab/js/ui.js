/* Story player, camera, labels, experiments. */
(() => {
const { NX, NY, NZ, M, MAXSUB } = NF;
const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, mixv = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const ease = (t) => t * t * (3 - 2 * t), hex = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CHAPTERS = ['Layers', 'Print', 'Carve', 'Placeholder', 'Source & drain', 'Free the sheets', 'Wrap the gate', 'Wire it up', 'Switch it on'];
// the colour of the room says where in the fab you are
const BAYS = {
  white: ['#f1efe9', '#d3cfc6', 0, 'Growth bay'], yellow: ['#ffc928', '#eda800', 0, 'Lithography bay, under yellow light'], rose: ['#f29db3', '#d9708d', 0, 'Plasma etch bay'],
  aqua: ['#8fd6cb', '#57b3a6', 0, 'Wet bench and polishing'], vacuum: ['#08080d', '#08080d', 1, 'Inside the EUV scanner, in vacuum'], dark: ['#20222e', '#0d0e14', .85, 'Test bench'],
};
const VIEWS = { whole: [[-24, 0, 0], [168, NY, 192]], one: [[-15, 0, 3], [111, NY, 108]], long: [[-15, 0, 3], [111, NY, 48]], gate: [[-15, 0, 3], [48, NY, 108]] };
const CAMS = { wide: [.62, .42, 830, 92], top: [.45, .86, 860, 112], one: [.52, .34, 690, 96], near: [.6, .2, 540, 102], power: [.2, .16, 740, 104], field: [.62, .52, 2500, 60], hero: [.4, .24, 790, 100] };
const FACE = { long: .3, gate: 1.12, whole: null, one: null };

let eng, params = { ...NF.DEFAULTS }, flow = NF.build(params), result = null;
const T = { t: 0, on: false, speed: 1, total: 0, idle: true, busy: false };
const pos = { i: 0, n: 0 };                           // simulation state: step index, passes done in it
const ui = { yaw: 0, pitch: 0, zoom: 1, cut: 'auto', names: true, vg: 0, vgHeld: false, tested: false };
const cam = { yaw: .7, pitch: .35, dist: 560, y: 90, r0: [...VIEWS.long[0]], r1: [...VIEWS.long[1]], bg: hex(BAYS.white[0]), bg2: hex(BAYS.white[1]), dark: 0, shift: 0, lift: 0 };
let start0 = [];
const layoutTime = () => { let a = 0; start0 = flow.steps.map((s) => { const b = a; a += s.dur; return b; }); T.total = a; };
layoutTime();
const stepAt = (t) => { let i = flow.steps.length - 1; while (i > 0 && t < start0[i]) i--; return i; };

/* ---------- simulation control ---------- */
function maps(p) {
  NF.LAYERS(p).forEach((l, i) => {
    const o = { seed: p.seed + i * 31, dose: 1, defocus: 0 };
    if (l.id === 'gates') { o.dose = p.dose / 100; o.defocus = p.focus; }
    if (l.id === 'contacts') o.dx = p.shift;
    eng.aerial(i, NF.optics.print(l, o));
  });
}
const chapterStart = (i) => { while (i > 0 && flow.steps[i - 1].ch === flow.steps[i].ch) i--; return i; };
function runTo(i, n) {                                // forward only; at most a few hundred light passes
  while (pos.i < i || (pos.i === i && pos.n < n)) {
    const s = flow.steps[pos.i], end = pos.i < i ? s.subs.length : n;
    if (pos.n < end) { const k = Math.min(end - pos.n, MAXSUB); eng.run(s.subs.slice(pos.n, pos.n + k)); pos.n += k; }
    if (pos.i < i && pos.n >= s.subs.length) { pos.i++; pos.n = 0; } else if (pos.i === i) break;
  }
}
function goTo(i, n) {
  if (pos.i > i || (pos.i === i && pos.n > n) || chapterStart(i) > pos.i) { const c = chapterStart(i); if (eng.snaps.has(c)) { eng.restore(c); pos.i = c; pos.n = 0; } }
  runTo(i, n);
}
// the first step a recipe change touches, so everything before it can be kept
const TOUCH = { sheets: 'wafer', gate: 'dummy', dose: 'dummy', focus: 'dummy', release: 'pull', hk: 'highk', shift: 'contact' };
const firstTouched = (a, b) => Math.min(flow.steps.length - 1, ...Object.keys(TOUCH).filter((k) => a[k] !== b[k]).map((k) => chapterStart(flow.steps.findIndex((s) => s.id === TOUCH[k]))));
async function buildAll(onProgress, from = 0) {
  maps(params); if (from && eng.snaps.has(from)) eng.restore(from); else { from = 0; eng.clear(); } pos.i = from; pos.n = 0;
  const total = flow.steps.slice(from).reduce((a, s) => a + s.subs.length, 0) || 1; let done = 0;
  for (let i = from; i < flow.steps.length; i++) {
    if (chapterStart(i) === i) eng.snap(i);
    const s = flow.steps[i];
    for (let k = 0; k < s.subs.length; k += 48) { eng.run(s.subs.slice(k, k + 48)); done += Math.min(48, s.subs.length - k); await eng.d.queue.onSubmittedWorkDone(); onProgress && onProgress(done / total); }
    pos.i = i; pos.n = s.subs.length;
  }
  result = NF.analyse(await eng.read(), flow.h); ui.tested = true; showResult();
}

/* ---------- per-frame ---------- */
let lastT = 0, lastStep = -1, lastKey = '', shownAt = 0, dragging = false, moved = 0;
function current() {
  if (T.idle) return { i: flow.steps.length - 1, p: 1, s: { ...flow.steps[flow.steps.length - 2], cam: 'hero', view: 'long', bay: 'white', labels: null, power: false } };
  const i = stepAt(T.t), s = flow.steps[i]; return { i, s, p: clamp((T.t - start0[i]) / s.dur, 0, 1) };
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - lastT) / 1000 || 0); lastT = now;
  if (!eng || T.busy) return;
  if (T.on) { T.t = Math.min(T.t + dt * T.speed, T.total - .001); if (T.t >= T.total - .01) { T.on = false; drawPlay(); } }
  const { i, s, p } = current();
  if (!T.idle) {
    if (i !== lastStep) { enter(i, s); lastStep = i; }
    const n = Math.round(s.subs.length * clamp((p - .06) / .76, 0, 1)); if (n !== pos.n || i !== pos.i) goTo(i, n);
    if (s.scene) sayScan(p);
  }
  if (s.power) runPower(dt, p);
  const top = s.subs.length ? (pos.n ? s.subs[Math.min(pos.n, s.subs.length) - 1].top : s.y0) : s.top;
  // ease everything toward this step's framing
  const cutName = ui.cut !== 'auto' && !s.scene ? ui.cut : s.view, V = VIEWS[cutName] || VIEWS.one, C = CAMS[s.cam] || CAMS.one;
  let yaw = C[0], pitch = C[1], dist = C[2], ty = C[3], r0 = V[0], r1 = V[1]; const field = s.view === 'field';
  if (FACE[cutName] != null) { yaw = FACE[cutName]; }
  if (ui.cut !== 'auto' && ui.cut !== 'whole' && s.cam !== 'near') dist = Math.min(dist, 640);
  if (ui.cut === 'whole') dist = Math.max(dist, 780);
  if (!calm && !field) yaw += Math.sin(now / 5200) * .1;
  if (field) { const e = ease(clamp(p / .85, 0, 1)), k = Math.pow(26, e) - 1; r0 = [-15 - NX * k, 0, 3 - NZ * k]; r1 = [111 + NX * k * .6, NY, 108 + NZ * k * .6]; dist = 620 * Math.pow(4.6, e); yaw = .52 + e * .22; pitch = .34 + e * .4; }
  const topNow = field ? mix(top, flow.h.G0 - 4, ease(clamp(p / .22, 0, 1))) : top;               // lift the wiring off to show the transistors
  const wide = innerWidth > 900, k = 1 - Math.exp(-dt * (field ? 9 : 3.4));
  const tall = innerHeight / innerWidth, fit = s.scene ? clamp(tall * .75, 1, 1.6) : clamp(tall * (cutName === 'whole' ? .88 : .64), 1, 2);
  const before = JSON.stringify([cam.yaw, cam.pitch, cam.dist, cam.r1].map((v) => Array.isArray(v) ? v.map((q) => q.toFixed(1)) : v.toFixed(3)));
  cam.yaw = mix(cam.yaw, yaw, k); cam.pitch = mix(cam.pitch, pitch, k); cam.dist = mix(cam.dist, dist, k); cam.y = mix(cam.y, ty, k);
  cam.r0 = mixv(cam.r0, r0, field ? 1 : k); cam.r1 = mixv(cam.r1, r1, field ? 1 : k);
  const B = BAYS[s.bay], kb = 1 - Math.exp(-dt * 4); cam.bg = mixv(cam.bg, hex(B[0]), kb); cam.bg2 = mixv(cam.bg2, hex(B[1]), kb); cam.dark = mix(cam.dark, B[2], kb);
  const panelOpen = !$('panel').hidden || !$('test').hidden; document.body.classList.toggle('open', panelOpen);
  cam.shift = mix(cam.shift, wide ? (T.idle ? .34 : panelOpen ? .02 : .24) : 0, k); cam.lift = mix(cam.lift, wide ? (T.idle ? .02 : .12) : (panelOpen ? (s.power && $('panel').hidden ? .34 : .5) : .3), k);
  const view = shot(s, p, now / 1000, topNow, fit);
  view.moving = before !== JSON.stringify([cam.yaw, cam.pitch, cam.dist, cam.r1].map((v) => Array.isArray(v) ? v.map((q) => q.toFixed(1)) : v.toFixed(3))) || dragging || moved > 0; moved = Math.max(0, moved - 1);
  view.live = !!s.scene || view.uv > 0 || !!s.power;
  const key = i + (s.scene || ''); view.cut = key !== lastKey; if (view.cut) lastKey = key;
  const t0 = performance.now(); eng.draw(view); pace(now, view);
  overlay(s, p, view, dt); progress(i, p);
}
// keep it smooth: trade resolution for speed when the graphics chip falls behind
const beat = []; let paceAt = 0;
function pace(now, v) {
  beat.push(now); if (beat.length > 24) beat.shift(); if (NF.fixedScale || now - paceAt < 700 || beat.length < 24) return;
  const ms = (beat[23] - beat[0]) / 23; if (!(v.moving || v.live || T.on)) return;
  if (ms > 27 && eng.scale > .45) { eng.scale = Math.max(.45, eng.scale * .82); paceAt = now; } else if (ms < 17.6 && eng.scale < 1) { eng.scale = Math.min(1, eng.scale * 1.12); paceAt = now + 1500; }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
function lens(tg, dist, yaw, pitch, fov) {
  const cp = Math.cos(pitch), d = [cp * Math.sin(yaw), Math.sin(pitch), cp * Math.cos(yaw)], eye = tg.map((v, i) => v + d[i] * dist), f0 = d.map((v) => -v), right = nrm(cross(f0, [0, 1, 0])), up = cross(right, f0);
  const t = Math.tan(fov / 2), a = innerWidth / innerHeight, fwd = f0.map((v, i) => v - right[i] * cam.shift * t * a - up[i] * cam.lift * t);
  return { eye, right, up, fwd, f0, fov };
}
function shot(s, p, time, top, fit) {
  const fade = s.dur > 15 ? Math.max(1 - p * s.dur / .5, 1 - (1 - p) * s.dur / .5, 0) : 0;
  if (s.scene) {
    const q = NF.scanner.pose(p, time); $('pct').textContent = Math.round(q.left * 100) + '%';
    const L = lens(q.tg, q.dist * fit / ui.zoom, q.yaw + ui.yaw, clamp(q.pitch + ui.pitch, -.4, 1.2), .62);
    return { ...L, r0: [0, 0, 0], r1: [1, 1, 1], sun: [0, 1, 0], key: 1, bg: cam.bg, bg2: cam.bg2, dark: 1, scan: q.data, time, fade: [fade, .03, .03, .05], fading: fade > 0 };
  }
  const x0 = Math.max(cam.r0[0], -60), x1 = Math.min(cam.r1[0], 200), z0 = Math.max(cam.r0[2], -60), z1 = Math.min(cam.r1[2], 200);
  const L = lens([(x0 + x1) / 2, cam.y, (z0 + z1) / 2], cam.dist * fit / ui.zoom, cam.yaw + ui.yaw, clamp(cam.pitch + ui.pitch, -.1, 1.45), .42);
  let slit = -99, uv = 0;
  if (s.slit) { const a = s.slit - 48; if (pos.n > a && pos.n < s.slit) { slit = (pos.n - a) * 4; uv = 1; } }
  eng.xray(s.power ? { 3: .003, 10: .022, 9: .02, 4: .03 } : {});
  const el = .95 + .1 * Math.sin(cam.yaw), sy = cam.yaw + ui.yaw - .75;
  return { ...L, r0: cam.r0, r1: [cam.r1[0], s.view === 'field' ? top : Math.max(top + 1, 4), cam.r1[2]], sun: nrm([Math.sin(sy) * .62, el, Math.cos(sy) * .62]), key: mix(1.12, .5, cam.dark), bg: cam.bg, bg2: cam.bg2, dark: cam.dark, slit, uv, layer: s.layer || 0, resTop: s.resTop || 1e4, charge: s.power ? charge() : 0, time, far: s.view === 'field', fog: s.view === 'field' ? 5200 : 0, fade: [fade, .03, .03, .05], fading: fade > 0 };
}
function project(v, q) {
  const d = q.map((c, i) => c - v.eye[i]), w = d[0] * v.f0[0] + d[1] * v.f0[1] + d[2] * v.f0[2]; if (w <= 0) return null; const t = Math.tan(v.fov / 2), a = innerWidth / innerHeight;
  const x = (d[0] * v.right[0] + d[1] * v.right[1] + d[2] * v.right[2]) / w / (t * a) + cam.shift, y = (d[0] * v.up[0] + d[1] * v.up[1] + d[2] * v.up[2]) / w / t + cam.lift;
  return [(x * .5 + .5) * innerWidth, (.5 - y * .5) * innerHeight];
}

/* ---------- words ---------- */
function say(title, text) { if ($('title').textContent !== title) { $('title').textContent = title; } $('text').textContent = text; }
function enter(i, s) {
  const dark = s.bay === 'dark' || s.bay === 'vacuum'; document.body.classList.toggle('dark', dark); $('bay').textContent = s.place || BAYS[s.bay][3];
  $('left').hidden = !s.scene; $('test').hidden = !s.power; if (s.power) { $('panel').hidden = true; ui.vgHeld = false; if (result) showResult(); powerWords(); } else if (!s.scene) say(s.title, s.text);
  $('cuts').hidden = !!s.scene || s.view === 'field'; $('say').classList.toggle('card', s.view === 'field'); tags(s); shownAt = performance.now(); electrons.length = 0;
}
function sayScan(p) { const q = NF.scanner.SAY.filter((x) => p >= x[0]).pop(); say(q[1], q[2]); }
let tagEls = [];
function tags(s) {
  const list = s.scene ? NF.scanner.TAGS.map((t) => ({ text: t[0], q: t[1], a: t[2], b: t[3] })) : s.power ? [['Source', -2, 150, 40], ['Drain', 98, 150, 40], ['Gate', 48, 156, 48]].map(([text, ...q]) => ({ text, q, a: 0, b: 1 })) : (s.labels || []).map(([text, ...q]) => ({ text, q, a: .34, b: 1 }));
  $('tags').innerHTML = ''; tagEls = list.map((t) => { const e = document.createElement('div'); e.className = 'tag'; const b = document.createElement('b'); b.textContent = t.text; e.append(b); $('tags').append(e); return { ...t, e }; });
}
const powerWords = () => say(result && !result.ok ? 'It does not switch' : 'Switch it on', result && !result.ok ? result.why : 'A small voltage on the gate pulls electrons into the blue sheets, and current rushes from source to drain. Take the voltage away and it stops. Everything a computer does is this, over and over.');

/* ---------- electrons and test panel ---------- */
const electrons = [], octx = $('over').getContext('2d');
const charge = () => result ? clamp(Math.log10(Math.max(result.curve(ui.vg), 1e-4) / 1e-1) / 3.2, 0, 1) : 0;
function runPower(dt, p) {
  if (!ui.vgHeld) { const c = (p * 12) % 6; ui.vg = .7 * ease(clamp(c < 3.4 ? (c - .8) / 1.6 : 1 - (c - 4.6) / .9, 0, 1)); if (T.t >= T.total - flow.steps[flow.steps.length - 1].dur - .1 && !T.on) ui.vg = .7; $('vg').value = ui.vg; drawVg(); }
  if (!result) return;
  const I = result.curve(ui.vg), flowRate = result.open ? 0 : clamp(I / Math.max(NF.ref || 180, 1), 0, 1.4), h = flow.h;
  while (electrons.length < 240) electrons.push({ x: -16 + Math.random() * 26, s: Math.floor(Math.random() * params.sheets), z: 22 + Math.random() * 26, u: Math.random(), go: false, vy: Math.random() * 6.28 });
  for (const e of electrons) {
    const y = h.YS + e.s * (h.TSI + h.TSIGE) + h.TSIGE + h.TSI / 2;
    if (!e.go) { e.vy += dt * 5; e.x += Math.sin(e.vy * 1.7 + e.u * 9) * dt * 14; e.x = clamp(e.x, -14, 13); e.y = y + Math.sin(e.vy + e.u * 20) * 9; if (Math.random() < flowRate * dt * 1.6) { e.go = true; } }
    else { e.x += dt * (70 + 60 * e.u); e.y = mix(e.y, y + (e.u - .5) * 7, clamp(dt * 9, 0, 1)); if (e.x > 109) { e.go = false; e.x = -16 + Math.random() * 20; } }
  }
}
function overlay(s, p, v, dt) {
  const c = $('over'), r = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; if (c.width !== Math.round(w * r)) c.width = Math.round(w * r); if (c.height !== Math.round(h * r)) c.height = Math.round(h * r);
  octx.setTransform(r, 0, 0, r, 0, 0); octx.clearRect(0, 0, w, h);
  if (s.power && result) { octx.globalCompositeOperation = 'lighter'; for (const e of electrons) { const q = project(v, [e.x, e.y, Math.min(e.z, 47)]); if (!q) continue; const a = e.x > 98 ? (109 - e.x) / 11 : 1; octx.fillStyle = `rgba(120,225,255,${.2 * a})`; octx.beginPath(); octx.arc(q[0], q[1], 6.5, 0, 7); octx.fill(); octx.fillStyle = `rgba(225,250,255,${.95 * a})`; octx.beginPath(); octx.arc(q[0], q[1], 1.9, 0, 7); octx.fill(); } octx.globalCompositeOperation = 'source-over'; }
  const used = [];
  for (const t of tagEls) {
    let on = ui.names && !T.idle && p >= t.a && p <= t.b && (ui.cut === 'auto' || s.scene); const q = on && project(v, t.q);
    if (q) { const flip = q[0] > w - 190; t.e.classList.toggle('flip', flip); if (q[1] < 120 || q[0] < 10 || q[0] > w - 10 || used.some((o) => Math.abs(o[0] - q[0]) < 120 && Math.abs(o[1] - q[1]) < 34)) on = false; else { used.push(q); t.e.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; } }
    t.e.style.opacity = on && q ? 1 : 0;
  }
}
function drawVg() {
  $('vgo').textContent = ui.vg.toFixed(2) + ' V'; if (!result) return; const I = result.curve(ui.vg);
  $('amps').innerHTML = I >= 1 ? I.toFixed(0) + ' <small>microamps flowing</small>' : I * 1000 >= .1 ? (I * 1000).toFixed(1) + ' <small>nanoamps, practically off</small>' : '0 <small>no current</small>';
  const d = $('dot'); if (d) { const q = curveXY(ui.vg); d.setAttribute('cx', q[0]); d.setAttribute('cy', q[1]); }
}
let cw = 320, cmax = 200; const curveXY = (vg) => [8 + (cw - 16) * vg / .7, 104 - 92 * clamp(result.curve(vg) / cmax, 0, 1)];
function showResult() {
  const g = result; $('vword').textContent = g.ok ? 'It works' : g.short || g.sdShort ? 'Short circuit' : g.open ? 'Dead' : 'Faulty'; $('vword').className = g.ok ? 'ok' : 'no'; $('why').textContent = g.why;
  cw = Math.max(200, $('test').clientWidth - 40 || 320); cmax = Math.max(g.curve(.7), g.curve(0), 40) * 1.08; $('chart').setAttribute('viewBox', `0 0 ${cw} 132`);
  const pts = Array.from({ length: 71 }, (_, i) => curveXY(i / 100).map((v) => v.toFixed(1)).join(' '));
  $('chart').innerHTML = `<path d="M8 104H${cw - 8}" stroke="currentColor" opacity=".3"/><path d="M${pts.join('L')}L${cw - 8} 104L8 104Z" fill="currentColor" opacity=".12"/><path d="M${pts.join('L')}" fill="none" stroke="currentColor" stroke-width="2.5"/><circle id="dot" r="6" fill="currentColor"/><text x="8" y="126">off</text><text x="${cw - 8}" y="126" text-anchor="end">gate voltage, on at 0.7 V</text>`;
  const ratio = g.ion / g.ioff; const F = [['Current when on', g.ion >= 1 ? g.ion.toFixed(0) + ' µA' : 'none'], ['On / off ratio', !g.open && Number.isFinite(ratio) && ratio > 1.5 ? (ratio >= 1e4 ? '10^' + Math.log10(ratio).toFixed(1) : Math.round(ratio).toLocaleString('en-US')) + ' : 1' : 'none'], ['Gate length, measured', g.Lg.toFixed(1) + ' nm'], ['Sheet edge the gate grips', Math.round(g.wrap * 100) + ' %']];
  $('facts').innerHTML = F.map(([a, b]) => `<div><dt>${a}</dt><dd>${b.replace(/10\^([\d.]+)/, '10<sup>$1</sup>')}</dd></div>`).join(''); drawVg(); if (current().s.power) powerWords();
}

/* ---------- timeline ---------- */
const spans = () => CHAPTERS.map((c) => { const a = flow.steps.findIndex((s) => s.ch === c), n = flow.steps.filter((s) => s.ch === c); return { c, a, t: start0[a], d: n.reduce((x, s) => x + s.dur, 0) }; });
let SP = [];
function buildLine() { SP = spans(); $('line').innerHTML = SP.map((s) => `<button style="flex-grow:${(6 + s.d).toFixed(1)}" aria-label="Go to ${s.c.replace('&', 'and')}"><span></span><i></i></button>`).join(''); [...$('line').children].forEach((b, i) => { b.firstChild.textContent = SP[i].c; b.onclick = (e) => { const r = b.getBoundingClientRect(), f = e.detail ? clamp((e.clientX - r.left) / r.width, 0, .98) : 0; seek(SP[i].t + (f < .12 ? 0 : f * SP[i].d)); }; }); }
function progress(i, p) { if (T.idle) return; const t = T.t; [...$('line').children].forEach((b, k) => { const s = SP[k], f = clamp((t - s.t) / s.d, 0, 1); b.lastChild.style.setProperty('--p', f.toFixed(3)); b.setAttribute('aria-current', String(t >= s.t && t < s.t + s.d)); }); }
function seek(t) { T.idle = false; document.body.classList.remove('idle'); T.t = clamp(t, 0, T.total - .001); lastStep = -1; }
const ICON = { play: '<svg viewBox="0 0 24 24"><path d="M7 4.2v15.6L20 12z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4.4v16H6zM13.6 4H18v16h-4.4z"/></svg>', again: '<svg viewBox="0 0 24 24"><path d="M12 5V1.6L6.6 6 12 10.4V7.2a5.4 5.4 0 1 1-5.4 5.4H4.4A7.6 7.6 0 1 0 12 5z"/></svg>' };
function drawPlay() { const end = T.t >= T.total - .02; $('play').innerHTML = T.on ? ICON.pause : end ? ICON.again : ICON.play; $('play').setAttribute('aria-label', T.on ? 'Pause' : end ? 'Watch again' : 'Play'); }
function play() { if (T.busy) return; if (T.t >= T.total - .02) seek(0); T.on = !T.on; if (T.on) { $('panel').hidden = true; ui.vgHeld = false; } drawPlay(); }

/* ---------- experiments ---------- */
const BREAKS = [['Miss the target', 'Print the contact holes 11 nanometres off to one side.', { shift: 11 }], ['Stop the acid too early', 'Leave some pink material between the sheets.', { release: 42 }], ['Knock it out of focus', 'Hold the wafer 60 nanometres too low while printing the gate.', { focus: 60 }], ['Shrink the gate too far', 'Ask for a gate only 7 nanometres long.', { gate: 7 }]];
const DIALS = [['gate', 'Gate length', 6, 24, 1, ' nm'], ['sheets', 'Number of sheets', 2, 4, 1, ''], ['dose', 'Light on the gate print', 40, 200, 5, ' %'], ['focus', 'Focus error on the gate print', 0, 80, 5, ' nm'], ['shift', 'Contact holes off target', 0, 16, 1, ' nm'], ['release', 'Acid time under the sheets', 20, 100, 5, ' %'], ['hk', 'Insulator thickness', .5, 3, .5, ' nm']];
let want = { ...params };
function buildPanel() {
  $('breaks').innerHTML = BREAKS.map(() => '<button><b></b><span></span></button>').join('');
  [...$('breaks').children].forEach((b, i) => { b.children[0].textContent = BREAKS[i][0]; b.children[1].textContent = BREAKS[i][1]; b.onclick = () => { want = { ...NF.DEFAULTS, ...BREAKS[i][2] }; syncDials(); rebuild(); }; });
  $('dials').innerHTML = DIALS.map((d) => `<label class="dial" for="d-${d[0]}">${d[1]}<output></output><input type="range" id="d-${d[0]}" min="${d[2]}" max="${d[3]}" step="${d[4]}"></label>`).join('') + '<button class="go" id="again">Build and test</button><button class="plain" id="reset">Back to the working recipe</button>'; $('again').onclick = rebuild;
  DIALS.forEach((d) => { $('d-' + d[0]).oninput = (e) => { want[d[0]] = +e.target.value; syncDials(); }; }); $('reset').onclick = () => { want = { ...NF.DEFAULTS }; syncDials(); }; syncDials();
}
function syncDials() { DIALS.forEach((d) => { const e = $('d-' + d[0]); e.value = want[d[0]]; e.previousElementSibling.textContent = want[d[0]] + d[5]; }); [...$('breaks').children].forEach((b, i) => b.setAttribute('aria-pressed', String(Object.entries({ ...NF.DEFAULTS, ...BREAKS[i][2] }).every(([k, v]) => want[k] === v)))); }
async function rebuild() {
  if (T.busy) return; T.on = false; T.busy = true; $('panel').hidden = true; $('test').hidden = true; $('busy').hidden = false; document.body.classList.remove('idle'); drawPlay();
  const old = params; params = { ...want }; const from = firstTouched(old, params) ; flow = NF.build(params); layoutTime(); buildLine();
  await buildAll((f) => { $('busy').textContent = 'Building it again, ' + Math.round(f * 100) + '%'; }, chapterStart(from));
  $('busy').hidden = true; T.busy = false; T.idle = false; const i = flow.steps.findIndex((s) => s.power); seek(start0[i] + .01); T.on = false; ui.cut = 'auto'; setCut('auto'); hold(); drawPlay();
}
function hold() { ui.vgHeld = true; const a = performance.now(); const up = () => { if (!ui.vgHeld || ui.touched) return; const q = clamp((performance.now() - a - 700) / 1500, 0, 1); ui.vg = .7 * ease(q); $('vg').value = ui.vg; drawVg(); if (q < 1) requestAnimationFrame(up); }; ui.touched = false; up(); }

/* ---------- wiring ---------- */
function setCut(v) { ui.cut = v; [...$('cuts').children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v))); }
function wire() {
  $('play').onclick = play; $('start').onclick = () => { seek(0); T.on = false; play(); }; $('skip').onclick = () => { const i = flow.steps.findIndex((s) => s.power); seek(start0[i] + 2); drawPlay(); openPanel(); };
  $('speed').onclick = () => { T.speed = T.speed === 1 ? 2 : T.speed === 2 ? 4 : 1; $('speed').textContent = T.speed + '×'; };
  const openPanel = () => { T.on = false; drawPlay(); $('panel').hidden = false; $('test').hidden = true; };
  $('lab').onclick = () => { if ($('panel').hidden) openPanel(); else { $('panel').hidden = true; $('test').hidden = !current().s.power; } }; $('panelx').onclick = () => { $('panel').hidden = true; $('test').hidden = !current().s.power; }; $('testx').onclick = () => { $('test').hidden = true; };
  $('vg').oninput = (e) => { ui.vgHeld = true; ui.touched = true; ui.vg = +e.target.value; drawVg(); };
  $('names').onclick = () => { ui.names = !ui.names; $('names').textContent = ui.names ? 'Hide names' : 'Show names'; $('names').setAttribute('aria-pressed', String(ui.names)); };
  [...$('cuts').children].forEach((b) => { b.onclick = () => setCut(b.dataset.v); });
  const c = $('gpu'), pts = new Map(); let pinch = 0;
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); dragging = true; });
  c.addEventListener('pointermove', (e) => { const q = pts.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) ui.zoom = clamp(ui.zoom * d / pinch, .5, 5); pinch = d; } else { ui.yaw -= dx * .006; ui.pitch = clamp(ui.pitch + dy * .005, -1.2, 1.2); } moved = 3; });
  const up = (e) => { pts.delete(e.pointerId); pinch = 0; dragging = pts.size > 0; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', (e) => { e.preventDefault(); ui.zoom = clamp(ui.zoom * Math.exp(-e.deltaY * .0012), .5, 5); moved = 3; }, { passive: false }); c.addEventListener('dblclick', () => { ui.yaw = ui.pitch = 0; ui.zoom = 1; moved = 3; });
  addEventListener('keydown', (e) => { if (/INPUT|SUMMARY|BUTTON/.test(e.target.tagName) && e.key === ' ') return; if (T.idle && e.key !== 'Enter') return; if (e.key === ' ') { e.preventDefault(); play(); } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.tagName !== 'INPUT') { const i = clamp(stepAt(T.t) + (e.key === 'ArrowRight' ? 1 : (T.t - start0[stepAt(T.t)] > 1.2 ? 0 : -1)), 0, flow.steps.length - 1); seek(start0[i] + .001); } else if (e.key === 'Escape') { $('panel').hidden = true; } });
  addEventListener('resize', () => { moved = 3; });
}
async function boot(saved) {
  wire(); buildLine(); buildPanel(); drawPlay();
  try {
    eng = await new NF.Engine().init($('gpu')); eng.onlost = (m) => { $('none').hidden = false; $('nonetext').textContent = 'The graphics chip dropped the connection (' + m + '). Reload the page to start again.'; };
  } catch (e) { console.warn(e); $('none').hidden = false; $('open').hidden = true; $('nonetext').textContent = e.message + ' It works in Chrome or Edge 113 and later, Safari 26 and later, and Firefox 141 and later on Windows.'; return; }
  T.busy = true; await buildAll((f) => { $('bar').firstChild.style.width = f * 100 + '%'; }); NF.ref = result.ion; T.busy = false;
  $('bar').hidden = true; $('skip').hidden = false; $('start').disabled = false; $('start').textContent = 'Start'; requestAnimationFrame(frame);
  if (saved && saved.t > 0) seek(saved.t);
  try { window.claude && claude.hot && claude.hot.snapshot && claude.hot.snapshot(() => ({ t: T.idle ? 0 : T.t })); } catch (e) { /* optional */ }
}
NF.app = { T, ui, pos, cam, seek, play, rebuild, get eng() { return eng; }, get flow() { return flow; }, get result() { return result; }, get start0() { return start0; }, set want(v) { want = v; }, frame, hold };
const hot = window.claude && window.claude.hot; if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
