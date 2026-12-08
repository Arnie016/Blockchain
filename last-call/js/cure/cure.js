/* Night Cure: a masked-photopolymer (MSLA resin) print simulator for Prop Forge props.
 *
 * The same chain as photolithography, turned on its side: each layer is a photomask shown on an
 * LCD, the screen's diffusion blurs it into an aerial image, the resin cures where the dose passes
 * a threshold, and light keeps travelling into the layers already printed (Beer-Lambert), so the
 * underside of an overhang collects dose from every layer printed after it.
 *
 *   cure depth  Cd = Dp * ln(E / Ec)          (Jacobs working curve)
 *   dose at depth d below the screen: E * I(x,y) * exp(-d / Dp)
 *
 * A layer sticks to the layer above it (or to the build plate) only where its cure depth reaches
 * across the layer. Cured pixels that are not connected to the plate fall off into the vat.
 *
 * Works in the browser (window.NightCure) and in Node (module.exports). No dependencies.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NightCure = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Game-scale resin. Real resins sit near Dp 0.1-0.2 mm; everything here is ~2x coarser so a
  // 24 mm mini fits a ~100 px screen and its features stay readable.
  const RESIN = { name: 'Flamingo Pink', P: 3.0, Ec: 2.0, Dp: 0.3 }; // mW/cm2, mJ/cm2, mm
  const PX = 0.25;      // mm per LCD pixel
  const FINE = 0.05;    // mm, z step of the reference the print is scored against
  const LIFT = 5;       // s per layer to peel and come back down
  const PLATE_BOND = 2; // the first layer must cure this many layer heights deep to grip the plate
  const MAX_MM = 24;    // the longest side of a mini

  // What the last shift left on the printer: grey-resin settings, wrong for Flamingo Pink.
  const DEFAULTS = { layer: 0.25, exp: 4.0, bottomExp: 3, bottomLayers: 3, blur: 0.6, supports: false, orient: 'up' };

  // Tonight's tickets: a Prop Forge prop, the grade it must reach and the minutes the print may take.
  const ORDERS = [
    { prop: 'stanchion', title: 'Door kit minis', ask: 'Brass queue posts. Anything that stands up.', pass: 'B', limit: 16 },
    { prop: 'cocktail', title: 'Martini charms', ask: 'Thin stem, thin bowl. Don\'t drown it in bleed.', pass: 'A', limit: 13 },
    { prop: 'id_scanner', title: 'Scanner keyrings', ask: 'Due in 10. That tilted head won\'t print itself.', pass: 'S', limit: 10 },
    { prop: 'bar_stool', title: 'Stool magnets', ask: 'Due in 8. Seat, spokes and foot ring.', pass: 'S', limit: 8 },
  ];

  /* ---------------- geometry -> columns ---------------- */
  // tris: flat [x,y,z]*3 per triangle in metres, Y up. Returns transformed copy for the orientation.
  function collect(parts, orient) {
    const out = [];
    for (const me of parts) {
      const v = me.v, t = me.t;
      for (let i = 0; i < t.length; i++) {
        const k = t[i] * 3, x = v[k], y = v[k + 1], z = v[k + 2];
        if (orient === 'side') out.push(x, -z, y); // rotate 90 degrees about X: lie it on its back
        else out.push(x, y, z);
      }
    }
    return Float64Array.from(out);
  }

  // Build the column table: for every screen pixel, the sorted list of surface crossings along +Y
  // with +1 entering / -1 leaving. Winding > 0 is inside, so overlapping shells union correctly.
  function prepare(parts, orient = 'up') {
    const tr = collect(parts, orient);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tr.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], tr[i + a]); hi[a] = Math.max(hi[a], tr[i + a]); }
    const size = hi.map((h, a) => h - lo[a]);
    const S = MAX_MM / Math.max(...size); // mm per metre
    const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
    const margin = 6;
    const nx = Math.ceil(size[0] * S / PX) + margin * 2, nz = Math.ceil(size[2] * S / PX) + margin * 2;
    const height = size[1] * S;
    const cols = Array.from({ length: nx * nz }, () => []);
    // pixel centre (mm) -> world (m); a tiny jitter keeps rays off shared edges and vertices
    const jx = 1.37e-4, jz = 0.91e-4;
    for (let i = 0; i < tr.length; i += 9) {
      const ax = (tr[i] - cx) * S, ay = (tr[i + 1] - lo[1]) * S, az = (tr[i + 2] - cz) * S;
      const bx = (tr[i + 3] - cx) * S, by = (tr[i + 4] - lo[1]) * S, bz = (tr[i + 5] - cz) * S;
      const qx = (tr[i + 6] - cx) * S, qy = (tr[i + 7] - lo[1]) * S, qz = (tr[i + 8] - cz) * S;
      // normal y sign (CCW outward): n = (b-a) x (c-a)
      const ny = (bz - az) * (qx - ax) - (bx - ax) * (qz - az);
      if (Math.abs(ny) < 1e-12) continue; // vertical face: never crossed by a vertical ray
      const sign = ny > 0 ? -1 : 1;
      const x0 = Math.min(ax, bx, qx), x1 = Math.max(ax, bx, qx), z0 = Math.min(az, bz, qz), z1 = Math.max(az, bz, qz);
      const i0 = Math.max(0, Math.floor(x0 / PX + nx / 2 - 0.5)), i1 = Math.min(nx - 1, Math.ceil(x1 / PX + nx / 2 - 0.5));
      const k0 = Math.max(0, Math.floor(z0 / PX + nz / 2 - 0.5)), k1 = Math.min(nz - 1, Math.ceil(z1 / PX + nz / 2 - 0.5));
      const det = (bx - ax) * (qz - az) - (qx - ax) * (bz - az);
      for (let kz = k0; kz <= k1; kz++) {
        const pz = (kz - nz / 2 + 0.5) * PX + jz;
        for (let ix = i0; ix <= i1; ix++) {
          const px = (ix - nx / 2 + 0.5) * PX + jx;
          const u = ((px - ax) * (qz - az) - (qx - ax) * (pz - az)) / det;
          const w = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / det;
          if (u < 0 || w < 0 || u + w > 1) continue;
          cols[kz * nx + ix].push(ay + u * (by - ay) + w * (qy - ay), sign);
        }
      }
    }
    for (let c = 0; c < cols.length; c++) {
      const a = cols[c];
      if (a.length < 4) continue;
      const pairs = [];
      for (let j = 0; j < a.length; j += 2) pairs.push([a[j], a[j + 1]]);
      pairs.sort((p, q) => p[0] - q[0]);
      cols[c] = pairs.flat();
    }
    return { nx, nz, S, height, cols, orient, size };
  }

  // Occupancy at layer centres for a layer height h (mm).
  function fill(model, h) {
    const { nx, nz, cols } = model, A = nx * nz;
    const N = Math.max(1, Math.ceil(model.height / h - 1e-6));
    const g = new Uint8Array(N * A);
    for (let c = 0; c < A; c++) {
      const a = cols[c];
      if (!a.length) continue;
      let w = 0, j = 0;
      for (let k = 0; k < N; k++) {
        const y = (k + 0.5) * h;
        while (j < a.length && a[j] <= y) { w += a[j + 1]; j += 2; }
        if (w > 0) g[k * A + c] = 1;
      }
    }
    return { N, g };
  }

  /* ---------------- supports ---------------- */
  // Walk the ideal part up from the plate the way a perfect print would. Every region of a layer
  // that touches nothing printed below it is an island; drop 3x3 pillars under it on a 5 px
  // lattice (at least one), down to the plate or onto the part. Crude, like a quick auto-support.
  function supports(ideal, N, nx, nz) {
    const A = nx * nz, sup = new Uint8Array(N * A), held = new Uint8Array(N * A), L = 5, W = 3;
    const solid = (i) => ideal[i] || sup[i];
    const pillar = (k, x, z) => {
      const sx = Math.max(0, Math.min(nx - W, x - 1)), sz = Math.max(0, Math.min(nz - W, z - 1));
      for (let j = k - 1; j >= 0; j--) {
        let hit = false;
        for (let dz = 0; dz < W && !hit; dz++) for (let dx = 0; dx < W; dx++) if (ideal[j * A + (sz + dz) * nx + sx + dx]) { hit = true; break; }
        if (hit) break;
        for (let dz = 0; dz < W; dz++) for (let dx = 0; dx < W; dx++) { const i = j * A + (sz + dz) * nx + sx + dx; sup[i] = 1; held[i] = 1; }
      }
    };
    const seen = new Uint8Array(A);
    for (let k = 0; k < N; k++) {
      const o = k * A;
      seen.fill(0);
      for (let p0 = 0; p0 < A; p0++) {
        if (seen[p0] || !solid(o + p0)) continue;
        // one connected region of this layer
        const comp = [p0], st = [p0]; seen[p0] = 1;
        let ok = k === 0;
        while (st.length) {
          const p = st.pop(), x = p % nx;
          if (!ok && held[o - A + p]) ok = true;
          for (const q of [x > 0 ? p - 1 : -1, x < nx - 1 ? p + 1 : -1, p - nx, p + nx]) if (q >= 0 && q < A && !seen[q] && solid(o + q)) { seen[q] = 1; comp.push(q); st.push(q); }
        }
        if (!ok) {
          let placed = 0;
          for (const p of comp) { const x = p % nx, z = (p / nx) | 0; if (x % L === 2 && z % L === 2) { pillar(k, x, z); placed++; } }
          if (!placed) { const p = comp[comp.length >> 1]; pillar(k, p % nx, (p / nx) | 0); }
        }
        for (const p of comp) held[o + p] = 1;
      }
    }
    return sup;
  }

  /* ---------------- optics ---------------- */
  function gaussBlur(src, nx, nz, sigma, out, tmp) {
    if (sigma < 0.05) { out.set(src); return out; }
    const r = Math.ceil(sigma * 3), ker = new Float32Array(r * 2 + 1);
    let s = 0;
    for (let i = -r; i <= r; i++) s += ker[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
    for (let i = 0; i < ker.length; i++) ker[i] /= s;
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++) { const xx = x + i; if (xx >= 0 && xx < nx) a += src[z * nx + xx] * ker[i + r]; }
      tmp[z * nx + x] = a;
    }
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++) { const zz = z + i; if (zz >= 0 && zz < nz) a += tmp[zz * nx + x] * ker[i + r]; }
      out[z * nx + x] = a;
    }
    return out;
  }

  /* ---------------- the print ---------------- */
  function job(model, settings = {}) {
    const st = Object.assign({}, DEFAULTS, settings);
    const { nx, nz } = model, A = nx * nz, h = st.layer;
    const { N, g: ideal } = fill(model, h);
    const sup = st.supports ? supports(ideal, N, nx, nz) : new Uint8Array(N * A);
    const J = {
      st, model, nx, nz, A, N, h, ideal, sup,
      dose: new Float32Array(N * A), state: new Uint8Array(N * A), // 0 liquid, 1 part, 2 lost
      mask: new Float32Array(A), img: new Float32Array(A), tmp: new Float32Array(A),
      k: 0, done: false, events: [], lostPx: 0, plateOk: true, last: null,
      time: N * (st.exp + LIFT) + Math.min(st.bottomLayers, N) * (st.bottomExp - st.exp),
    };
    return J;
  }

  function step(J) {
    if (J.done) return J;
    const { st, nx, nz, A, h, k, dose, state } = J;
    const { P, Ec, Dp } = RESIN;
    const t = k < st.bottomLayers ? st.bottomExp : st.exp, E = P * t;
    const base = k * A;
    for (let p = 0; p < A; p++) J.mask[p] = J.ideal[base + p] || J.sup[base + p] ? 1 : 0;
    gaussBlur(J.mask, nx, nz, st.blur, J.img, J.tmp);
    const I = J.img;
    // dose into this layer and back up through the ones already printed
    let jMin = k;
    for (let j = k; j >= 0; j--) {
      const f = Math.exp(-((k - j + 0.5) * h) / Dp);
      if (E * f < Ec * 0.05) break;
      jMin = j;
      const o = j * A;
      for (let p = 0; p < A; p++) if (I[p] > 1e-3) dose[o + p] += E * I[p] * f;
    }
    // bleed: liquid resin in earlier layers that now passes threshold
    const fresh = [], fell = [];
    let bled = 0, bledLost = 0;
    for (let j = jMin; j < k; j++) {
      const o = j * A;
      for (let p = 0; p < A; p++) {
        if (state[o + p] || dose[o + p] < Ec) continue;
        const x = p % nx, z = (p / nx) | 0;
        const nb = (j > 0 && state[o - A + p] === 1) || state[o + A + p] === 1 ||
          (x > 0 && state[o + p - 1] === 1) || (x < nx - 1 && state[o + p + 1] === 1) ||
          (z > 0 && state[o + p - nx] === 1) || (z < nz - 1 && state[o + p + nx] === 1);
        state[o + p] = nb ? 1 : 2;
        if (nb) { bled++; fresh.push(o + p); } else { bledLost++; fell.push(o + p); }
      }
    }
    // this layer: where it bonds upward, then flood through the layer
    const bondDepth = k === 0 ? PLATE_BOND * h : h;
    const seed = [], cured = new Uint8Array(A);
    let curedN = 0;
    for (let p = 0; p < A; p++) {
      if (dose[base + p] < Ec) continue;
      cured[p] = 1; curedN++;
      const bonds = E * I[p] * Math.exp(-bondDepth / Dp) >= Ec;
      if (bonds && (k === 0 || state[base - A + p] === 1)) seed.push(p);
    }
    for (const p of seed) { state[base + p] = 1; fresh.push(base + p); }
    while (seed.length) {
      const p = seed.pop(), x = p % nx;
      const nb = [x > 0 ? p - 1 : -1, x < nx - 1 ? p + 1 : -1, p - nx, p + nx];
      for (const q of nb) if (q >= 0 && q < A && cured[q] && !state[base + q]) { state[base + q] = 1; fresh.push(base + q); seed.push(q); }
    }
    // whatever cured but is not holding on falls into the vat (or stays stuck to the film)
    let lost = 0;
    for (let p = 0; p < A; p++) if (cured[p] && !state[base + p]) { state[base + p] = 2; lost++; fell.push(base + p); }
    if (k === 0 && curedN && lost === curedN) { J.plateOk = false; J.events.push({ k, kind: 'plate', px: lost, text: `Layer 1 never gripped the plate. ${lost} px of pink stuck to the film instead.` }); }
    else if (lost > 0) {
      const crust = lost > 40 && !J.plateOk ? 'crust' : 'island';
      if (J.plateOk) J.events.push({ k, kind: crust, px: lost, text: `Layer ${k + 1}: ${lost} px cured with nothing above to hold on to. Fell into the vat.` });
    }
    J.lostPx += lost + bledLost;
    J.last = { k, t, E, cured: curedN, lost, bled, jMin, fresh, fell };
    J.k++;
    if (J.k >= J.N) J.done = true;
    return J;
  }

  // Cure depth (mm) for a given exposure and image intensity; 0 if it never gels.
  function cureDepth(t, I = 1) { const E = RESIN.P * t * I; return E > RESIN.Ec ? RESIN.Dp * Math.log(E / RESIN.Ec) : 0; }

  function run(J) { while (!J.done) step(J); return J; }

  /* ---------------- scoring ---------------- */
  const refCache = new Map();
  function score(J) {
    const { model, nx, nz, A, h, state, sup, ideal } = J;
    let ref = refCache.get(model);
    if (!ref) { ref = fill(model, FINE); refCache.set(model, ref); }
    let inter = 0, uni = 0, miss = 0, extra = 0, target = 0, supPx = 0;
    for (let f = 0; f < ref.N; f++) {
      const k = Math.min(J.N - 1, Math.floor(((f + 0.5) * FINE) / h)), o = k * A, of = f * A;
      for (let p = 0; p < A; p++) {
        const T = ref.g[of + p] === 1;
        const isSup = sup[o + p] && !ideal[o + p];
        const Pp = state[o + p] === 1 && !isSup;
        if (isSup && state[o + p] === 1) supPx++;
        if (T) target++;
        if (T && Pp) inter++;
        if (T || Pp) uni++;
        if (T && !Pp) miss++;
        if (Pp && !T) extra++;
      }
    }
    const iou = uni ? inter / uni : 0;
    const grade = !J.plateOk ? 'F' : iou >= 0.9 ? 'S' : iou >= 0.82 ? 'A' : iou >= 0.72 ? 'B' : iou >= 0.6 ? 'C' : 'F';
    const islands = J.events.filter((e) => e.kind === 'island');
    return {
      iou, grade, plateOk: J.plateOk, missPct: target ? miss / target : 1, extraPct: target ? extra / target : 0,
      islands: islands.length, islandPx: islands.reduce((s, e) => s + e.px, 0), lostPx: J.lostPx, supPx: supPx > 0,
      time: J.time, layers: J.N,
    };
  }

  /* ---------------- printed part -> mesh ---------------- */
  // Exposed voxel faces of the part (supports clipped off), in metres at the prop's own scale,
  // Y up, so it can go back into Last Call or through PropForge.toGLB.
  function printedMesh(J, { withSupports = false } = {}) {
    const { nx, nz, A, N, h, state, sup, ideal, model } = J;
    const keep = (k, x, z) => {
      if (k < 0 || k >= N || x < 0 || x >= nx || z < 0 || z >= nz) return false;
      const i = k * A + z * nx + x;
      return state[i] === 1 && (withSupports || !(sup[i] && !ideal[i]));
    };
    const v = [], t = [], sc = 1 / model.S; // mm -> m at the prop's own scale
    const faces = [
      [1, 0, 0, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [-1, 0, 0, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
      [0, 1, 0, [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [0, -1, 0, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
      [0, 0, 1, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
    ];
    for (let k = 0; k < N; k++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      if (!keep(k, x, z)) continue;
      for (const [dx, dy, dz, q] of faces) {
        if (keep(k + dy, x + dx, z + dz)) continue;
        const b = v.length / 3;
        for (const [a, c, d] of q) v.push(((x + a - nx / 2) * PX) * sc, ((k + c) * h) * sc, ((z + d - nz / 2) * PX) * sc);
        t.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    return { v, t, m: new Array(t.length / 3).fill('#ff4fa0|0'), get nt() { return this.t.length / 3; }, get nv() { return this.v.length / 3; } };
  }

  return { ORDERS, cureDepth, RESIN, PX, FINE, LIFT, MAX_MM, PLATE_BOND, DEFAULTS, prepare, fill, supports, job, step, run, score, printedMesh, gaussBlur };
});
