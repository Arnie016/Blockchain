/* Electrical test of the finished block. Nothing here assumes the recipe worked:
   nets, gate wrap, gate length and insulator thickness are all read off the voxels,
   then fed to a compact transistor model (EKV-style charge, scale-length short-channel effects). */
(() => {
const { NX, NY, NZ, M } = NF;
function analyse(v, h) {
  const at = (x, y, z) => v[((x + NX) % NX) + NX * (((z + NZ) % NZ) + NZ * y)];
  // 1. follow the metal: flood each conductor network
  const metal = new Uint8Array(16); [M.EPI, M.W, M.CU, M.GATE].forEach((m) => { metal[m] = 1; });
  const lab = new Uint8Array(v.length), stack = new Int32Array(v.length >> 1); const S = NX * NZ;
  const flood = (seedFn, id) => {
    let sp = 0, n = 0; const hits = new Set();
    seedFn((i) => { if (!metal[v[i]]) return; if (!lab[i]) { lab[i] = id; stack[sp++] = i; } else if (lab[i] !== id) hits.add(lab[i]); });
    const go = (j) => { if (metal[v[j]]) { if (!lab[j]) { lab[j] = id; stack[sp++] = j; } else if (lab[j] !== id) hits.add(lab[j]); } };
    while (sp) { const i = stack[--sp]; n++; const x = i % NX, r = (i / NX) | 0, z = r % NZ, y = (r / NZ) | 0;
      go(x ? i - 1 : i + NX - 1); go(x < NX - 1 ? i + 1 : i - NX + 1); go(z ? i - NX : i + NX * (NZ - 1)); go(z < NZ - 1 ? i + NX : i - NX * (NZ - 1)); if (y) go(i - S); if (y < NY - 1) go(i + S); }
    return { n, hits };
  };
  const idx = (x, y, z) => x + NX * (z + NZ * y);
  const gate = flood((f) => { for (let y = h.STI + 8; y < h.G0 - 2; y++) for (let z = 88; z < 104; z++) f(idx(48, y, z)); }, 1);
  const col = (x0, id) => flood((f) => { for (let y = h.Y1 + 4; y < h.Y2 - 2; y++) for (let z = 0; z < NZ; z += 3) f(idx(x0, y, z)); }, id);
  const src = col(0, 2), drn = col(96, 3);
  const short = src.hits.has(1) || drn.hits.has(1), sdShort = drn.hits.has(2) || (src.hits.has(1) && drn.hits.has(1));
  // 2. do the wires reach the crystal, and does crystal still run under the gate?
  let sEpi = 0, dEpi = 0; for (let y = h.STI; y < h.G0; y += 1) for (let z = 24; z < 72; z += 1) { const a = idx(0, y, z), b = idx(96, y, z); if (v[a] === M.EPI && lab[a] === 2) sEpi++; if (v[b] === M.EPI && lab[b] === 3) dEpi++; }
  // 3. slice through the gate and measure the wrap on each sheet
  let area = 0, per = 0, wrapped = 0, hk = 0, hkN = 0, left = 0;
  for (const x of [44, 48, 52]) for (let y = h.STI; y < h.yT + 2; y++) for (let z = 10; z < 86; z++) {
    const m = at(x, y, z); if (m === M.SIGE) left++; if (m !== M.CH) continue; area++;
    for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = at(x, y + dy, z + dz); if (q === M.CH) continue; per++;
      if (q === M.HFO) { let t = 1; while (t < 24 && at(x, y + dy * (t + 1), z + dz * (t + 1)) === M.HFO) t++; if (at(x, y + dy * (t + 1), z + dz * (t + 1)) === M.GATE) { wrapped++; hk += t; hkN++; } }
    }
  }
  const nm = 0.5, W = wrapped / 3 * nm, wrap = per ? wrapped / per : 0, tHk = hkN ? hk / hkN * nm : 0;
  let lg = 0, lgN = 0; for (let z = 28; z < 68; z += 4) for (let s = 0; s < 6; s++) { const y = h.YS + s * (h.TSI + h.TSIGE) + 8; if (y > h.yT) break; let n = 0; for (let x = 8; x < 88; x++) if (at(x, y, z) === M.GATE) n++; if (n) { lg += n; lgN++; } }
  const Lg = lgN ? lg / lgN * nm : 0;
  let sheets = 0; { let on = false; for (let y = h.STI + 6; y < h.yT + 2; y++) { const c = at(48, y, 48) === M.CH; if (c && !on) sheets++; on = c; } }
  const g = { sheets, area: area / 3 * nm * nm, W, wrap, Lg, tHk, left: left / 3 * nm * nm, short, sdShort, open: area === 0 || (!short && !sdShort && (!sEpi || !dEpi)), sEpi, dEpi, gate: gate.n };
  g.curve = (vg, vd = 0.7) => current(g, vg, vd);
  g.ion = g.curve(0.7); g.ioff = g.curve(0); g.ok = !g.short && !g.sdShort && !g.open && g.ion / Math.max(g.ioff, 1e-9) > 1e4 && g.ion > 20;
  g.why = g.sdShort && g.short ? 'The metal plugs missed their marks and now touch the gate. Source, gate and drain are all joined, so nothing can be switched.'
    : g.sdShort ? 'Source and drain are joined together, so the current can never be stopped.'
    : g.short ? 'A metal plug is touching the gate. The gate signal leaks straight into the source or drain, so the switch is dead.'
    : g.area === 0 ? 'The sheets are gone. The gate line never printed, so nothing shielded them from the plasma.'
    : g.open ? 'There is no complete path from source to drain. No current can flow.'
    : g.ion / Math.max(g.ioff, 1e-9) <= 1e4 ? 'It leaks. The gate cannot fully close the channel, so current flows even when it should be off.'
    : g.ion <= 20 ? 'It switches, but the current is too weak to be useful.' : 'It works. Off means off, and on means on.';
  return g;
}
// microamps for one transistor
function current(g, vg, vd) {
  if (g.open) return 1e-6;
  if (g.sdShort) return 400 * vd;
  const kT = 0.0259, eot = 0.55 + g.tHk * 3.9 / 22, gates = 1 + 3 * Math.max(0, Math.min(1, (g.wrap - 0.25) / 0.7));
  const lam = Math.sqrt(11.7 / (gates * 3.9) * 5 * eot * 1.0 + 1e-6);                // how far the drain can reach into the channel, nm
  const L = Math.max(g.Lg, 2), sce = Math.exp(-L / (2.6 * lam)) + g.left / Math.max(g.area, 1) * 0.35;
  const n = 1.03 + 3.2 * sce, vt = 0.33 - 0.9 * sce * vd - 1.1 * sce;
  const cox = 3.9 * 8.854e-21 / eot;                                                 // F per nm² (eot in nm)
  const mu = 160e14, W = Math.max(g.W, 1), vsat = 1.1e14;                            // nm²/Vs, nm, nm/s
  const F = (u) => { const s = Math.log1p(Math.exp(u / 2)); return s * s; };
  const vp = (vg - vt) / n, i = 2 * n * mu * cox * W / L * kT * kT * (F(vp / kT) - F((vp - vd) / kT));
  const vov = 2 * n * kT * Math.log1p(Math.exp((vg - vt) / (2 * n * kT))), sat = mu * vov / (2 * vsat * L);
  let a = i / (1 + sat) * 1e6;
  if (g.short) a = a * 0.08 + 60 * Math.abs(vg - vd);                                 // gate metal tied to a terminal
  return Math.max(a, 1e-7);
}
Object.assign(NF, { analyse });
})();
