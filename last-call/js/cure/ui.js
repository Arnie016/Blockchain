/* Night Cure page: tickets, printer settings, the vat in three.js, the mask/dose screens and QC. */
(function () {
  'use strict';
  const NC = window.NightCure, PF = window.PropForge, PROPS = window.LC_PROPS, T = window.THREE;
  const $ = (id) => document.getElementById(id);
  const GRADES = ['F', 'C', 'B', 'A', 'S'];
  const ORDERS = NC.ORDERS;
  const LS = 'nightcure.v1';
  let best = {};
  try { best = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { best = {}; }

  const st = Object.assign({}, NC.DEFAULTS);
  let order = 0, J = null, mode = 'idle', result = null, view = { qc: false, sup: true };
  const models = new Map();
  function model(prop, orient) {
    const key = prop + ':' + orient;
    if (!models.has(key)) {
      const s = PF.create(), r = s.eval(PROPS[prop].src);
      if (!r.ok) throw new Error(r.text);
      models.set(key, NC.prepare(s.order.map((n) => s.parts[n]), orient));
    }
    return models.get(key);
  }

  /* ---------------- tickets + settings ---------------- */
  function renderOrders() {
    $('orders').innerHTML = '';
    ORDERS.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'ticket' + (i === order ? ' on' : '');
      b.setAttribute('role', 'listitem');
      const g = best[o.prop];
      const ok = g && GRADES.indexOf(g.grade) >= GRADES.indexOf(o.pass) && g.ok;
      const stamp = ok ? `<i class="done">${g.grade} · BAGGED</i>` : g ? `<i class="miss">${g.grade} · REDO</i>` : `<i class="todo">${o.pass}+ · ${o.limit} MIN</i>`;
      b.innerHTML = `<b>#${i + 1} ${o.title}</b>${stamp}<span>${o.ask}</span>`;
      b.onclick = () => { if (mode !== 'printing') { order = i; reset(); } };
      $('orders').append(b);
    });
  }
  function seg(id, key, parse) {
    const el = $(id);
    el.querySelectorAll('button').forEach((b) => {
      b.onclick = () => { if (mode === 'printing') return; st[key] = parse(b.dataset.v); sync(); reset(); };
    });
  }
  seg('layer', 'layer', Number); seg('orient', 'orient', String); seg('sup', 'supports', (v) => v === '1');
  $('exp').oninput = () => { st.exp = +$('exp').value; sync(); preview(); };
  $('bexp').oninput = () => { st.bottomExp = +$('bexp').value; sync(); preview(); };
  $('exp').onchange = $('bexp').onchange = () => { if (mode === 'done') reset(); else preview(); };

  function sync() {
    for (const [id, key, f] of [['layer', 'layer', String], ['orient', 'orient', String], ['sup', 'supports', (v) => (v ? '1' : '0')]])
      $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === f(st[key]))));
    $('o-layer').textContent = st.layer.toFixed(2) + ' mm';
    $('exp').value = st.exp; $('bexp').value = st.bottomExp;
    $('o-exp').textContent = st.exp.toFixed(1) + ' s';
    $('o-bexp').textContent = st.bottomExp.toFixed(1) + ' s';
    const h = st.layer, cd = NC.cureDepth(st.exp), bleed = Math.max(0, Math.floor(cd / h - 0.5));
    const d = $('d-exp');
    d.className = cd < h ? 'warn' : bleed ? '' : 'good';
    d.textContent = cd < h
      ? `cure depth ${cd.toFixed(2)} mm < layer ${h} mm: layers won't bond`
      : `cure depth ${cd.toFixed(2)} mm = ${(cd / h).toFixed(1)} layers · ${bleed ? `bleeds ${bleed} layer${bleed > 1 ? 's' : ''} under overhangs` : 'no bleed from one exposure'}`;
    const grip = NC.cureDepth(st.bottomExp), need = NC.PLATE_BOND * h, db = $('d-bexp');
    db.className = grip < need ? 'warn' : 'good';
    db.textContent = `plate grip: cure ${grip.toFixed(2)} mm, needs ${need.toFixed(2)} mm ${grip < need ? '✗' : '✓'}`;
    const m = model(ORDERS[order].prop, st.orient);
    const N = Math.ceil(m.height / h - 1e-6), t = (N * (st.exp + NC.LIFT) + Math.min(st.bottomLayers, N) * (st.bottomExp - st.exp)) / 60;
    const over = t > ORDERS[order].limit;
    $('eta').innerHTML = `${N} layers · print time <b class="${over ? 'over' : ''}">${t.toFixed(1)} min</b> · ticket allows ${ORDERS[order].limit}`;
  }

  /* ---------------- three.js vat ---------------- */
  const cv = $('c');
  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = T.sRGBEncoding;
  const scene = new T.Scene();
  scene.fog = new T.Fog(0x0c0905, 140, 260);
  const cam = new T.PerspectiveCamera(32, 1, 1, 600);
  scene.add(new T.HemisphereLight(0xffc27a, 0x1a0d05, 0.5));
  const key = new T.DirectionalLight(0xffd9a0, 0.9); key.position.set(40, 80, 30); scene.add(key);
  const uvLight = new T.PointLight(0x8b5cff, 0, 60); uvLight.position.set(0, 2, 0); scene.add(uvLight);

  const room = new T.Group(); scene.add(room);
  const bench = new T.Group(); scene.add(bench); bench.visible = false;
  const VAT = 34;
  // LCD under the vat: the mask canvas is the texture, so the photomask is literally on the floor
  const maskCv = $('mask'), doseCv = $('dose');
  const lcdTex = new T.CanvasTexture(maskCv); lcdTex.magFilter = T.NearestFilter; lcdTex.minFilter = T.NearestFilter;
  const lcdMat = new T.MeshBasicMaterial({ map: lcdTex, color: 0x333333 });
  const lcd = new T.Mesh(new T.PlaneGeometry(1, 1), lcdMat); lcd.rotation.x = -Math.PI / 2; lcd.position.y = 0.02; room.add(lcd);
  const dark = new T.MeshStandardMaterial({ color: 0x141110, roughness: 0.7, metalness: 0.3 });
  const base = new T.Mesh(new T.BoxGeometry(VAT + 16, 6, VAT + 16), dark); base.position.y = -3.05; room.add(base);
  for (const [w, d, x, z] of [[VAT + 2, 1, 0, VAT / 2 + 0.5], [VAT + 2, 1, 0, -VAT / 2 - 0.5], [1, VAT, VAT / 2 + 0.5, 0], [1, VAT, -VAT / 2 - 0.5, 0]]) {
    const wall = new T.Mesh(new T.BoxGeometry(w, 9, d), new T.MeshStandardMaterial({ color: 0x3a3530, roughness: 0.4, metalness: 0.7 }));
    wall.position.set(x, 4.5, z); room.add(wall);
  }
  const resin = new T.Mesh(new T.BoxGeometry(VAT, 7, VAT), new T.MeshStandardMaterial({ color: 0xff6a8a, transparent: true, opacity: 0.22, roughness: 0.15, depthWrite: false }));
  resin.position.y = 3.5; resin.renderOrder = 2; room.add(resin);
  const hood = new T.Mesh(new T.BoxGeometry(VAT + 14, 64, VAT + 14), new T.MeshStandardMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.1, roughness: 0.1, side: T.BackSide, depthWrite: false }));
  hood.position.y = 32; room.add(hood);
  const hoodEdges = new T.LineSegments(new T.EdgesGeometry(hood.geometry), new T.LineBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.45 }));
  hoodEdges.position.copy(hood.position); room.add(hoodEdges);
  const plate = new T.Group(); room.add(plate);
  const plateMesh = new T.Mesh(new T.BoxGeometry(VAT - 4, 2.4, VAT - 4), new T.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.85 }));
  plateMesh.position.y = 1.2; plate.add(plateMesh);
  const arm = new T.Mesh(new T.BoxGeometry(4, 90, 4), new T.MeshStandardMaterial({ color: 0x55504a, roughness: 0.5, metalness: 0.6 }));
  arm.position.set(0, 47, -VAT / 2 + 4); plate.add(arm);
  const hangs = new T.Group(); plate.add(hangs); // part hangs upside down under the plate

  const partMat = new T.MeshStandardMaterial({ color: 0xff4fa0, roughness: 0.38, metalness: 0.0, emissive: 0x2a0012 });
  const debrisMat = new T.MeshStandardMaterial({ color: 0xff7ab8, roughness: 0.5, transparent: true, opacity: 0.9 });
  const box = new T.BoxGeometry(1, 1, 1);
  let partIM = null, debrisIM = null, fallers = [];
  const M4 = new T.Matrix4(), V3 = new T.Vector3(), Q = new T.Quaternion(), S3 = new T.Vector3();

  function makeIM(mat, cap) {
    const im = new T.InstancedMesh(box, mat, cap); im.count = 0; im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.frustumCulled = false; return im;
  }
  function voxelPos(i, upright) {
    const A = J.A, k = Math.floor(i / A), p = i - k * A, x = p % J.nx, z = Math.floor(p / J.nx);
    const px = (x - J.nx / 2 + 0.5) * NC.PX, pz = (z - J.nz / 2 + 0.5) * NC.PX;
    return [px, upright ? (k + 0.5) * J.h : -(k + 0.5) * J.h, pz, k];
  }
  function pushInst(im, x, y, z, sx, sy, sz) {
    if (im.count >= im.instanceMatrix.count) return false;
    M4.compose(V3.set(x, y, z), Q, S3.set(sx, sy, sz)); im.setMatrixAt(im.count++, M4); return true;
  }

  // orbit camera
  const orbit = { th: 0.6, ph: 1.3, r: 88, tx: 0, ty: 8, tz: 0, auto: true };
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, th: orbit.th, ph: orbit.ph }; orbit.auto = false; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; orbit.th = drag.th - (e.clientX - drag.x) * 0.008; orbit.ph = Math.max(0.25, Math.min(1.5, drag.ph - (e.clientY - drag.y) * 0.006)); });
  cv.addEventListener('pointerup', () => { drag = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); orbit.r = Math.max(30, Math.min(200, orbit.r * (1 + Math.sign(e.deltaY) * 0.08))); }, { passive: false });
  function placeCam() {
    cam.position.set(orbit.tx + orbit.r * Math.sin(orbit.ph) * Math.sin(orbit.th), orbit.ty + orbit.r * Math.cos(orbit.ph), orbit.tz + orbit.r * Math.sin(orbit.ph) * Math.cos(orbit.th));
    cam.lookAt(orbit.tx, orbit.ty, orbit.tz);
  }
  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  /* ---------------- screens ---------------- */
  const mctx = maskCv.getContext('2d'), dctx = doseCv.getContext('2d');
  function drawScreens(mask, img, t, h) {
    const nx = J.nx, nz = J.nz;
    if (maskCv.width !== nx || maskCv.height !== nz) { maskCv.width = doseCv.width = nx; maskCv.height = doseCv.height = nz; }
    const mi = mctx.createImageData(nx, nz), di = dctx.createImageData(nx, nz), E = NC.RESIN.P * t;
    for (let p = 0; p < nx * nz; p++) {
      const on = mask[p] > 0.5, o = p * 4;
      mi.data[o] = on ? 190 : 10; mi.data[o + 1] = on ? 150 : 6; mi.data[o + 2] = on ? 255 : 14; mi.data[o + 3] = 255;
      const I = img[p], cd = E * I > NC.RESIN.Ec ? NC.RESIN.Dp * Math.log(E * I / NC.RESIN.Ec) : 0;
      let c = [6, 4, 8];
      if (cd > 0) c = cd < h ? [122, 42, 23] : cd < 1.5 * h ? [255, 79, 160] : [255, 192, 74];
      di.data[o] = c[0]; di.data[o + 1] = c[1]; di.data[o + 2] = c[2]; di.data[o + 3] = 255;
    }
    mctx.putImageData(mi, 0, 0); dctx.putImageData(di, 0, 0);
    lcdTex.needsUpdate = true;
  }
  function preview() {
    if (!J || mode !== 'idle') return;
    const A = J.A;
    let k = 0, most = -1;
    for (let j = 0; j < J.N; j++) { let a = 0; for (let p = 0; p < A; p++) a += J.ideal[j * A + p] | J.sup[j * A + p]; if (a > most) { most = a; k = j; } }
    const mask = new Float32Array(A), img = new Float32Array(A), tmp = new Float32Array(A);
    for (let p = 0; p < A; p++) mask[p] = J.ideal[k * A + p] || J.sup[k * A + p] ? 1 : 0;
    NC.gaussBlur(mask, J.nx, J.nz, st.blur, img, tmp);
    drawScreens(mask, img, st.exp, st.layer);
    $('mask-cap').textContent = `Preview: layer ${k + 1} of ${J.N}, the widest.`;
  }

  /* ---------------- printing ---------------- */
  function feed(text, cls) {
    const d = document.createElement('div'); d.textContent = text; if (cls) d.className = cls;
    $('feed').append(d);
    while ($('feed').children.length > 3) $('feed').firstChild.remove();
  }
  function reset() {
    mode = 'idle'; result = null;
    J = NC.job(model(ORDERS[order].prop, st.orient), st);
    if (partIM) { hangs.remove(partIM); partIM.dispose(); }
    if (debrisIM) { room.remove(debrisIM); debrisIM.dispose(); }
    let cap = 0; for (let i = 0; i < J.ideal.length; i++) cap += J.ideal[i] | J.sup[i];
    partIM = makeIM(partMat, Math.ceil(cap * 1.6) + 4000); hangs.add(partIM);
    debrisIM = makeIM(debrisMat, Math.ceil(cap * 1.2) + 4000); room.add(debrisIM);
    fallers = [];
    lcd.scale.set(J.nx * NC.PX, J.nz * NC.PX, 1);
    plate.position.y = 30; room.visible = true; bench.visible = false;
    Object.assign(orbit, { ty: 8, r: 88, ph: 1.3, auto: true });
    $('qc').className = ''; $('legend').style.display = 'none'; $('feed').innerHTML = '';
    $('print').disabled = false; $('print').textContent = 'Print';
    $('hud').innerHTML = `<b>${ORDERS[order].title}</b><span class="about"> · ${PROPS[ORDERS[order].prop].about.replace(/\s*\(.*\)$/, '')}</span>`;
    renderOrders(); sync(); preview();
  }
  function applyStep() {
    NC.step(J);
    const L = J.last;
    drawScreens(J.mask, J.img, L.t, J.h);
    $('mask-cap').textContent = `Layer ${L.k + 1} of ${J.N} · ${L.t.toFixed(1)} s exposure`;
    for (const i of L.fresh) { const [x, y, z] = voxelPos(i, false); pushInst(partIM, x, y, z, NC.PX, J.h, NC.PX); }
    partIM.instanceMatrix.needsUpdate = true;
    for (const i of L.fell) {
      const [x, , z, k] = voxelPos(i, false);
      const film = !J.plateOk; // nothing on the plate: the cured layer stays stuck to the film, flat
      fallers.push({ x: film ? x : x + (Math.random() - 0.5) * 2, y: Math.max(0.5, (L.k - k) * J.h), z: film ? z : z + (Math.random() - 0.5) * 2, vy: 0, rest: film ? 0.1 + J.h / 2 : 0.12 + Math.random() * 0.6 });
    }
    for (const e of J.events.filter((ev) => ev.k === L.k && (ev.kind !== 'island' || ev.px >= 12))) feed(e.text);
  }
  let printT0 = 0, layerMs = 100, nextAt = 0;
  function startPrint() {
    reset(); // the job is rebuilt from the sliders as they are now
    mode = 'printing'; $('print').disabled = true; $('print').textContent = 'Printing…';
    layerMs = Math.max(40, Math.min(180, 11000 / J.N));
    printT0 = performance.now(); nextAt = printT0;
    feed(`Printing ${J.N} layers at ${st.layer} mm, ${st.exp.toFixed(1)} s each.`, 'info');
  }
  function finish() {
    mode = 'done';
    result = NC.score(J);
    const o = ORDERS[order], okGrade = GRADES.indexOf(result.grade) >= GRADES.indexOf(o.pass), okTime = result.time / 60 <= o.limit + 1e-9;
    result.ok = okGrade && okTime;
    const prev = best[o.prop];
    if (!prev || (result.ok && !prev.ok) || (result.ok === prev.ok && result.iou > prev.iou)) { best[o.prop] = { grade: result.grade, iou: result.iou, ok: result.ok }; try { localStorage.setItem(LS, JSON.stringify(best)); } catch (e) { /* private mode */ } }
    while (fallers.length) settleFallers(1e9);
    if (result.plateOk) buildBench();
    else { plate.position.y = 30; Object.assign(orbit, { ty: 2, r: 70, ph: 0.85 }); }
    renderQC(o, okGrade, okTime);
    renderOrders();
    $('print').disabled = false; $('print').textContent = 'Print again';
  }
  function settleFallers(dt) {
    const keep = [];
    for (const f of fallers) {
      f.vy -= 0.0009 * dt; f.y = Math.max(f.rest, f.y + f.vy * dt);
      if (f.y <= f.rest) { pushInst(debrisIM, f.x, f.rest, f.z, NC.PX, J.h, NC.PX); } else keep.push(f);
    }
    fallers = keep; debrisIM.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- bench (upright, after the wash) ---------------- */
  let benchIMs = [];
  function buildBench() {
    for (const im of benchIMs) { bench.remove(im); if (im.dispose) im.dispose(); }
    benchIMs = [];
    const { A, N, nx, nz, state, sup, ideal } = J;
    const isSup = (i) => sup[i] && !ideal[i];
    // within one pixel / one layer of the model counts as on spec (that is the screen's resolution)
    const near = (i) => {
      if (ideal[i]) return true;
      const k = Math.floor(i / A), p = i - k * A, x = p % nx;
      return (k > 0 && ideal[i - A]) || (k < N - 1 && ideal[i + A]) || (x > 0 && ideal[i - 1]) || (x < nx - 1 && ideal[i + 1]) || (p >= nx && ideal[i - nx]) || (p < A - nx && ideal[i + nx]);
    };
    const shown = (i) => state[i] === 1 && (view.sup || !isSup(i));
    const solid = (k, x, z) => k >= 0 && k < N && x >= 0 && x < nx && z >= 0 && z < nz && shown(k * A + z * nx + x);
    const col = new T.Color(), cPart = new T.Color(0xff4fa0), cBleed = new T.Color(0xffc04a), cSup = new T.Color(0x8d8478);
    const solids = [], ghosts = [];
    for (let k = 0; k < N; k++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const i = k * A + z * nx + x;
      if (shown(i)) {
        if (solid(k + 1, x, z) && solid(k - 1, x, z) && solid(k, x + 1, z) && solid(k, x - 1, z) && solid(k, x, z + 1) && solid(k, x, z - 1)) continue;
        solids.push(i);
      } else if (view.qc && ideal[i]) ghosts.push(i);
    }
    const solidIM = makeIM(new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0 }), Math.max(1, solids.length));
    // r128's setColorAt sizes the colour buffer from the current count, so allocate it up front
    solidIM.instanceColor = new T.InstancedBufferAttribute(new Float32Array(Math.max(1, solids.length) * 3), 3);
    const ghost = makeIM(new T.MeshBasicMaterial({ color: 0x5fd9ff, transparent: true, opacity: 0.28, depthWrite: false }), Math.max(1, ghosts.length));
    for (const i of solids) {
      const [px, py, pz] = voxelPos(i, true);
      pushInst(solidIM, px, py, pz, NC.PX, J.h, NC.PX);
      col.copy(isSup(i) ? cSup : view.qc && !near(i) ? cBleed : cPart);
      solidIM.setColorAt(solidIM.count - 1, col);
    }
    for (const i of ghosts) { const [px, py, pz] = voxelPos(i, true); pushInst(ghost, px, py, pz, NC.PX, J.h, NC.PX); }
    if (solidIM.instanceColor) solidIM.instanceColor.needsUpdate = true;
    benchIMs = [solidIM, ghost];
    bench.add(solidIM, ghost);
    const tray = new T.Mesh(new T.CylinderGeometry(22, 23, 1.2, 48), new T.MeshStandardMaterial({ color: 0x0b0907, roughness: 0.9 }));
    tray.position.y = -0.6; bench.add(tray); benchIMs.push(tray);
    room.visible = false; bench.visible = true;
    Object.assign(orbit, { ty: J.N * J.h * 0.45, r: 60 + J.N * J.h * 1.4, ph: 1.12, auto: true });
    $('legend').style.display = view.qc ? 'block' : 'none';
  }
  function toggle(id, k) {
    $(id).onclick = () => { view[k] = !view[k]; $(id).setAttribute('aria-pressed', String(view[k])); if (mode === 'done') buildBench(); };
  }
  toggle('v-qc', 'qc'); toggle('v-sup', 'sup');

  /* ---------------- QC receipt ---------------- */
  function verdict(r, o, okTime) {
    if (!r.plateOk) return 'Nothing on the plate. You printed a pink pancake onto the film. Bottom exposure, darling.';
    if (r.missPct > 0.5) return 'Layers never held hands. Half a prop is floating in my resin.';
    if (r.islandPx > 400 && !st.supports) return 'Bits of it started in mid-air and fell in the vat. Ever heard of supports?';
    if (r.extraPct > 0.18) return 'Overcooked. Every overhang grew a skirt of bleed. Shorter exposure.';
    if (!okTime) return `Looks fine. It is also ${Math.ceil(r.time / 60 - o.limit)} minutes late. Thicker layers, or lie it down.`;
    if (GRADES.indexOf(r.grade) < GRADES.indexOf(o.pass)) return 'Close. Not merch-shelf close.';
    return r.grade === 'S' ? 'Crisp. Bag them before somebody drops one in a drink.' : 'Passable. Bag it before the door opens.';
  }
  function renderQC(o, okGrade, okTime) {
    const r = result, q = $('qc'), pass = r.ok;
    q.innerHTML = `<h3>Print room QC</h3><hr>
      <div>#${order + 1} ${o.title}</div>
      <div class="g ${pass ? 'pass' : 'fail'}">${r.grade}</div>
      <div style="text-align:center">${pass ? 'BAGGED' : 'REJECTED'} · needs ${o.pass}+ in ${o.limit} min</div><hr>
      <dl><dt>match to model</dt><dd>${(r.iou * 100).toFixed(1)}%</dd>
      <dt>missing</dt><dd>${(r.missPct * 100).toFixed(1)}%</dd>
      <dt>bleed / overcure</dt><dd>${(r.extraPct * 100).toFixed(1)}%</dd>
      <dt>fell in the vat</dt><dd>${r.lostPx} px</dd>
      <dt>print time</dt><dd${okTime ? '' : ' style="color:#b3261e"'}>${(r.time / 60).toFixed(1)} min</dd>
      <dt>layers</dt><dd>${r.layers} × ${st.layer} mm</dd></dl><hr>
      <q>${verdict(r, o, okTime)}</q>
      <div class="acts"><button id="qc-again">Print again</button>${order < ORDERS.length - 1 ? '<button id="qc-next">Next ticket</button>' : ''}${r.plateOk ? '<button id="qc-glb">Export .glb</button>' : ''}</div>`;
    q.className = 'show';
    $('qc-again').onclick = () => reset();
    if ($('qc-next')) $('qc-next').onclick = () => { order++; reset(); };
    if ($('qc-glb')) $('qc-glb').onclick = exportGLB;
    void okGrade;
  }
  function exportGLB() {
    const me = NC.printedMesh(J);
    const bytes = PF.toGLB([['printed_' + ORDERS[order].prop, me]]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
    a.download = `printed_${ORDERS[order].prop}.glb`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  $('print').onclick = startPrint;
  $('skip').onclick = () => { if (mode === 'idle') startPrint(); if (mode === 'printing') { while (!J.done) applyStep(); finish(); } };

  /* ---------------- loop ---------------- */
  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(64, now - lastT); lastT = now;
    if (mode === 'printing') {
      while (now >= nextAt && !J.done) { applyStep(); nextAt += layerMs; }
      const phase = ((now - nextAt + layerMs) / layerMs);
      const lit = phase < 0.6;
      lcdMat.color.setHex(lit ? 0xffffff : 0x2a2a2a); uvLight.intensity = lit ? 1.4 : 0;
      plate.position.y = J.k * J.h + (lit ? 0 : Math.sin((phase - 0.6) / 0.4 * Math.PI) * 2.5);
      $('hud').innerHTML = `<b>${ORDERS[order].title}</b> · layer ${J.k}/${J.N} · ${((J.k * (st.exp + NC.LIFT)) / 60).toFixed(1)} min of ${(J.time / 60).toFixed(1)}`;
      if (J.done && now >= nextAt) finish();
    } else {
      lcdMat.color.setHex(0x333333); uvLight.intensity = 0;
    }
    if (fallers.length) settleFallers(dt);
    if (orbit.auto && !drag) orbit.th += dt * 0.00012;
    placeCam();
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  }

  resize(); reset();
  requestAnimationFrame(frame);

  // hooks for headless checks and agents
  window.nightCure = {
    ready: true, ORDERS,
    order(i) { order = i; reset(); },
    set(o) { Object.assign(st, o); reset(); },
    printNow() { startPrint(); while (!J.done) applyStep(); finish(); return Object.assign({}, result); },
    view(o) { Object.assign(view, o); $('v-qc').setAttribute('aria-pressed', String(view.qc)); $('v-sup').setAttribute('aria-pressed', String(view.sup)); if (mode === 'done') buildBench(); },
    cam(o) { Object.assign(orbit, o); },
    state: () => ({ order, settings: Object.assign({}, st), mode, k: J.k, N: J.N, result: result && Object.assign({}, result) }),
  };
})();
