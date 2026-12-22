/* EUV imaging of a periodic mask, solved on the CPU.
   The block repeats every 96 nm, so its spectrum is a handful of discrete diffraction orders.
   For every point of the light source we keep the orders that fit through the lens pupil,
   rebuild the field, and add intensities (Abbe imaging). Photons are then counted per pixel,
   blurred by acid diffusion, and compared with the resist threshold.                         */
(() => {
const { NX, NZ } = NF;
const L = NX / 2;                                     // period, nm
const LAMBDA = 13.5, NA = 0.55;
const ORD = 7;                                        // highest order kept in each direction

function source(kind) {                               // points in units of NA/lambda
  const pts = [[0, 0]];
  const ring = (n, r, o) => { for (let i = 0; i < n; i++) { const a = o + i * 2 * Math.PI / n; pts.push([r * Math.cos(a), r * Math.sin(a)]); } };
  if (kind === 'small') ring(6, 0.3, 0.2); else { ring(6, 0.32, 0.2); ring(10, 0.62, 0); }
  return pts;
}
const sinc = (x) => Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);

// rects in nm: { x, z, w, h } centred. bright = true means the rectangles are openings.
function spectrum(rects, bright, dx, dz) {
  const n = 2 * ORD + 1, re = new Float64Array(n * n), im = new Float64Array(n * n);
  for (let a = -ORD; a <= ORD; a++) for (let b = -ORD; b <= ORD; b++) {
    let r = 0, i = 0;
    for (const q of rects) {
      const amp = (q.w / L) * (q.h / L) * sinc(a * q.w / L) * sinc(b * q.h / L), ph = -2 * Math.PI * (a * (q.x + dx) + b * (q.z + dz)) / L;
      r += amp * Math.cos(ph); i += amp * Math.sin(ph);
    }
    const k = (a + ORD) * n + b + ORD;
    if (bright) { re[k] = r; im[k] = i; } else { re[k] = (a === 0 && b === 0 ? 1 : 0) - r; im[k] = -i; }
  }
  return { re, im, n };
}

function image(spec, defocus) {
  const { n } = spec, fc = NA / LAMBDA, out = new Float32Array(NX * NZ), src = source('wide');
  const cx = new Float64Array(n * NX), sx = new Float64Array(n * NX), cz = new Float64Array(n * NZ), sz = new Float64Array(n * NZ);
  for (let o = 0; o < n; o++) for (let x = 0; x < NX; x++) { const p = 2 * Math.PI * (o - ORD) * (x + 0.5) / NX; cx[o * NX + x] = Math.cos(p); sx[o * NX + x] = Math.sin(p); }
  for (let o = 0; o < n; o++) for (let z = 0; z < NZ; z++) { const p = 2 * Math.PI * (o - ORD) * (z + 0.5) / NZ; cz[o * NZ + z] = Math.cos(p); sz[o * NZ + z] = Math.sin(p); }
  const rr = new Float64Array(n * NX), ri = new Float64Array(n * NX);
  for (const [ux, uz] of src) {
    rr.fill(0); ri.fill(0); const used = [];
    for (let b = 0; b < n; b++) {
      let any = false; const fz = (b - ORD) / L + uz * fc;
      for (let a = 0; a < n; a++) {
        const fx = (a - ORD) / L + ux * fc, f2 = fx * fx + fz * fz; if (f2 > fc * fc) continue;
        const k = a * n + b, R = spec.re[k], I = spec.im[k]; if (Math.abs(R) + Math.abs(I) < 1e-7) continue;
        const ph = -Math.PI * LAMBDA * defocus * f2, c = Math.cos(ph), s = Math.sin(ph), er = R * c - I * s, ei = R * s + I * c; any = true;
        for (let x = 0; x < NX; x++) { const C = cx[a * NX + x], S = sx[a * NX + x]; rr[b * NX + x] += er * C - ei * S; ri[b * NX + x] += er * S + ei * C; }
      }
      if (any) used.push(b);
    }
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      let er = 0, ei = 0;
      for (const b of used) { const C = cz[b * NZ + z], S = sz[b * NZ + z], R = rr[b * NX + x], I = ri[b * NX + x]; er += R * C - I * S; ei += R * S + I * C; }
      out[z * NX + x] += er * er + ei * ei;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= src.length;
  return out;
}

function blur(src, sig) {
  const r = Math.ceil(sig * 3), k = []; let s = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-0.5 * i * i / (sig * sig)); k.push(v); s += v; }
  const t = new Float32Array(src.length), o = new Float32Array(src.length);
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { let a = 0; for (let i = -r; i <= r; i++) a += k[i + r] * src[z * NX + (x + i + NX) % NX]; t[z * NX + x] = a / s; }
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) { let a = 0; for (let i = -r; i <= r; i++) a += k[i + r] * t[((z + i + NZ) % NZ) * NX + x]; o[z * NX + x] = a / s; }
  return o;
}
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function poisson(m, r) {
  if (m > 30) return Math.max(0, Math.round(m + Math.sqrt(m) * Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.28318 * r())));
  const l = Math.exp(-m); let k = 0, p = 1; do { k++; p *= r(); } while (p > l); return k - 1;
}

const BLUR = 5;                                       // acid diffusion, voxels (2.5 nm)
const PHOTONS = 1.35;                                 // absorbed EUV photons per 0.25 nm² at the nominal dose, clear field

/* Returns a map in units of the clearing threshold: > 1 means the resist will wash away.
   "Dose to size" is found first, so 100 % dose prints the drawn width at best focus.     */
function print(layer, o) {
  const clean = blur(image(spectrum(layer.rects, layer.bright, 0, 0), 0), BLUR);
  const at = (x, z) => { const fx = (x * 2 - 0.5 + NX * 4) % NX, fz = (z * 2 - 0.5 + NZ * 4) % NZ, x0 = Math.floor(fx), z0 = Math.floor(fz), a = fx - x0, b = fz - z0, g = (i, j) => clean[(j % NZ) * NX + i % NX]; return (g(x0, z0) * (1 - a) + g(x0 + 1, z0) * a) * (1 - b) + (g(x0, z0 + 1) * (1 - a) + g(x0 + 1, z0 + 1) * a) * b; };
  const q = layer.rects[0], e = [];
  if (q.w < L) e.push(at(q.x - q.w / 2, q.z), at(q.x + q.w / 2, q.z));
  if (q.h < L) e.push(at(q.x, q.z - q.h / 2), at(q.x, q.z + q.h / 2));
  const th = e.reduce((s, v) => s + v, 0) / e.length;
  const raw = (o.dx || o.defocus) ? image(spectrum(layer.rects, layer.bright, o.dx || 0, o.dz || 0), o.defocus || 0) : image(spectrum(layer.rects, layer.bright, 0, 0), 0);
  const r = rng(o.seed || 1), cnt = new Float32Array(raw.length), k = PHOTONS * (o.dose || 1);
  for (let i = 0; i < raw.length; i++) cnt[i] = poisson(raw[i] * k, r) / PHOTONS;
  const b = blur(cnt, BLUR), out = new Float32Array(raw.length);
  for (let i = 0; i < out.length; i++) out[i] = b[i] / th;
  return out;
}
Object.assign(NF, { optics: { print, LAMBDA, NA, L } });
})();
