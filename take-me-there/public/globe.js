// The life flight globe: every flight drawn as an arc, with a plane that flies them in order.
const load = () => window.THREE ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/three.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
export async function makeGlobe(box, say, state, calm) {
  await load(); const T = window.THREE, r = Math.PI / 180;
  const R = new T.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2)); box.prepend(R.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 50), world = new T.Group(); scene.add(world);
  scene.add(new T.AmbientLight(0xffffff, 1.5)); const sun = new T.DirectionalLight(0xffffff, 1.9); sun.position.set(-3, 2.5, 4); scene.add(sun);
  const tex = await new T.TextureLoader().loadAsync('/earth.jpg'); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
  world.add(new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.MeshLambertMaterial({ map: tex })));
  scene.add(new T.Mesh(new T.SphereGeometry(1.14, 64, 48), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 n;void main(){n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 n;void main(){float a=pow(max(0.,.62-dot(n,vec3(0,0,1.))),4.);gl_FragColor=vec4(.45,.6,1.,a*.9);}' })));
  const v = (la, lo, h = 1) => { const p = (90 - la) * r, t = (lo + 180) * r; return new T.Vector3(-h * Math.sin(p) * Math.cos(t), h * Math.cos(p), h * Math.sin(p) * Math.sin(t)); };
  const shape = new T.Shape([[0, 1.1], [.12, .75], [.14, .28], [1, -.22], [1, -.42], [.14, -.16], [.1, -.72], [.36, -.95], [.36, -1.08], [0, -.98], [-.36, -1.08], [-.36, -.95], [-.1, -.72], [-.14, -.16], [-1, -.42], [-1, -.22], [-.14, .28], [-.12, .75]].map(a => new T.Vector2(...a)));
  const plane = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: .12, bevelEnabled: false }), new T.MeshBasicMaterial({ color: 0xffffff })); plane.scale.setScalar(.034); plane.visible = false; world.add(plane);
  const arcs = new T.Group(); world.add(arcs); const mat = new T.MeshBasicMaterial({ color: 0xFFC629 }); let L = [], at = -1, t0 = 0, stopAt = 0, playing = false, face = new T.Quaternion(), dead = false, dirty = true;
  const point = (f, u) => { const w = f.w, s = Math.sin(w), p = w < 1e-4 ? f.A.clone() : f.A.clone().multiplyScalar(Math.sin((1 - u) * w) / s).addScaledVector(f.B, Math.sin(u * w) / s); return p.normalize().multiplyScalar(1.004 + f.h * Math.sin(Math.PI * u)); };
  const look = (p, k = 1) => { // turn the world so p faces the camera, keeping north up
    const la = Math.asin(p.y / p.length()), lo = Math.atan2(p.x, p.z); const q = new T.Quaternion().setFromEuler(new T.Euler(la * .85, -lo, 0, 'XYZ')); k == 1 ? face.copy(q) : face.slerp(q, k); };
  const api = {
    get playing() { return playing; },
    set(F) { api.stop(true); arcs.children.forEach(m => m.geometry.dispose()); arcs.clear(); L = F.map(f => { const A = v(f.a.la, f.a.lo), B = v(f.b.la, f.b.lo), w = A.angleTo(B), o = { ...f, A, B, w, h: Math.min(.34, w * .17) }; const pts = Array.from({ length: 65 }, (_, i) => point(o, i / 64)), g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 96, .0032, 6); o.m = new T.Mesh(g, mat); o.n = g.index.count; arcs.add(o.m); return o; }); if (L.length) look(point(L.at(-1), .5)); else look(v(15, 90)); dirty = true; },
    play(i = 0, only) { if (!L.length || i < 0) return; playing = true; at = i; stopAt = only ? i + 1 : L.length; t0 = performance.now(); L.forEach((f, j) => f.m.geometry.setDrawRange(0, j < i ? f.n : 0)); plane.visible = true; look(L[i].A); state(true); },
    stop(quiet) { playing = false; plane.visible = false; L.forEach(f => f.m.geometry.setDrawRange(0, f.n)); if (!quiet) say(''); state(false); dirty = true; },
    end() { dead = true; ro.disconnect(); R.dispose(); R.forceContextLoss?.(); tex.dispose(); }
  };
  const size = () => { const w = box.clientWidth, h = box.clientHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.position.z = w / h < 1 ? 3.9 / Math.max(.62, w / h) * .92 : 3.9; cam.updateProjectionMatrix(); dirty = true; }; const ro = new ResizeObserver(size); ro.observe(box); size();
  let drag = null; const el = R.domElement;
  el.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointerup', () => drag = null); el.addEventListener('pointercancel', () => drag = null);
  el.addEventListener('pointermove', e => { if (!drag) return; const k = 2.4 / box.clientHeight; face.premultiply(new T.Quaternion().setFromEuler(new T.Euler((e.clientY - drag[1]) * k, (e.clientX - drag[0]) * k, 0))); drag = [e.clientX, e.clientY]; world.quaternion.copy(face); dirty = true; });
  const m = new T.Matrix4(), step = now => {
    if (dead) return; requestAnimationFrame(step); if (document.hidden) return;
    if (playing) {
      const f = L[at], dur = calm ? 300 : 1300 + f.w * 1400, u = Math.min(1, (now - t0) / dur), e = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2, p = point(f, e), q = point(f, Math.min(1, e + .012)), b = point(f, Math.max(0, e - .012));
      f.m.geometry.setDrawRange(0, Math.floor(f.n * e / 3) * 3); const fwd = q.sub(b).normalize(), up = p.clone().normalize(), side = fwd.clone().cross(up).normalize(); m.makeBasis(side, up.clone().cross(side).normalize(), up); plane.quaternion.setFromRotationMatrix(m); plane.position.copy(p);
      say(`${f.a.city} to ${f.b.city}${f.y ? ', ' + f.y : ''}`); if (!drag) look(p, calm ? 1 : .07);
      if (u >= 1) { f.m.geometry.setDrawRange(0, f.n); if (++at >= stopAt) { at = -1; api.stop(true); say(stopAt == L.length && L.length > 1 ? 'And you are still going.' : `Landed in ${f.b.city}.`); } else t0 = now; }
      dirty = true;
    }
    if (world.quaternion.angleTo(face) > .0005) { world.quaternion.slerp(face, playing || drag ? 1 : .12); dirty = true; }
    if (dirty) { R.render(scene, cam); dirty = false; }
  }; requestAnimationFrame(step); return api;
}
