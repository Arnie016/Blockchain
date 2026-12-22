/* Nanosheet Fab: all WGSL.
   The device is a periodic block of voxels, 0.5 nm each, one byte per voxel (material id),
   four voxels packed per u32 along x. Index = x + NX * (z + NZ * y); y is up.            */
(() => {
const NX = 192, NY = 256, NZ = 192;

const GRID = /* wgsl */`
const NX: i32 = ${NX}; const NY: i32 = ${NY}; const NZ: i32 = ${NZ};
fn wrapm(a: i32, n: i32) -> i32 { let r = a % n; return select(r, r + n, r < 0); }
`;

const OPS = GRID + /* wgsl */`
struct Op {
  mat: u32, tmask: u32, smask: u32, parity: u32,
  y0: i32, y1: i32, seed: u32, layer: u32,
  f: vec4f,
  rates: array<vec4f, 4>,
};
@group(0) @binding(0) var<uniform> O: Op;
@group(0) @binding(1) var<storage, read_write> A: array<u32>;
@group(0) @binding(2) var<storage, read_write> T: array<u32>;
@group(0) @binding(3) var<storage, read_write> H: array<vec2f>;
@group(0) @binding(4) var<storage, read> aerial: array<f32>;

fn vox(x: i32, y: i32, z: i32) -> u32 {
  if (y < 0) { return 1u; }
  if (y >= NY) { return 0u; }
  let xx = (x + NX) % NX; let zz = (z + NZ) % NZ;
  let i = u32(xx + NX * (zz + NZ * y));
  return (A[i >> 2u] >> ((i & 3u) * 8u)) & 255u;
}
fn inmask(m: u32, mask: u32) -> bool { return ((mask >> m) & 1u) == 1u; }

// Does any neighbour satisfy the mask? 6 faces, plus the 12 edges on odd passes,
// so a front advances as a rounded shape instead of a hard diamond or cube.
fn touches(x: i32, y: i32, z: i32, mask: u32, edges: bool) -> bool {
  if (inmask(vox(x - 1, y, z), mask)) { return true; }
  if (inmask(vox(x + 1, y, z), mask)) { return true; }
  if (inmask(vox(x, y - 1, z), mask)) { return true; }
  if (inmask(vox(x, y + 1, z), mask)) { return true; }
  if (inmask(vox(x, y, z - 1), mask)) { return true; }
  if (inmask(vox(x, y, z + 1), mask)) { return true; }
  if (!edges) { return false; }
  for (var a = -1; a <= 1; a += 2) {
    for (var b = -1; b <= 1; b += 2) {
      if (inmask(vox(x + a, y + b, z), mask)) { return true; }
      if (inmask(vox(x + a, y, z + b), mask)) { return true; }
      if (inmask(vox(x, y + a, z + b), mask)) { return true; }
    }
  }
  return false;
}

// Growth front: vacuum next to a seed material turns into O.mat.
@compute @workgroup_size(4, 8, 4)
fn grow(@builtin(global_invocation_id) g: vec3u) {
  let y = i32(g.z) + O.y0; let z = i32(g.y); let xw = i32(g.x);
  if (y >= O.y1) { return; }
  let wi = u32(xw + (NX / 4) * (z + NZ * y));
  let w = A[wi]; var o = w;
  for (var l = 0; l < 4; l++) {
    let sh = u32(l) * 8u;
    if (((w >> sh) & 255u) != 0u) { continue; }
    if (touches(xw * 4 + l, y, z, O.smask, O.parity == 1u)) { o |= O.mat << sh; }
  }
  T[wi] = o;
}

// Isotropic etch: a target voxel that touches vacuum is removed.
@compute @workgroup_size(4, 8, 4)
fn iso(@builtin(global_invocation_id) g: vec3u) {
  let y = i32(g.z) + O.y0; let z = i32(g.y); let xw = i32(g.x);
  if (y >= O.y1) { return; }
  let wi = u32(xw + (NX / 4) * (z + NZ * y));
  let w = A[wi]; var o = w;
  for (var l = 0; l < 4; l++) {
    let sh = u32(l) * 8u;
    let m = (w >> sh) & 255u;
    if (m == 0u || !inmask(m, O.tmask)) { continue; }
    if (touches(xw * 4 + l, y, z, 1u, O.parity == 1u)) { o &= ~(255u << sh); }
  }
  T[wi] = o;
}

// Fill vacuum in a slab (spin-on, planar growth) or clear target materials from a slab (polish, strip).
@compute @workgroup_size(4, 8, 4)
fn slab(@builtin(global_invocation_id) g: vec3u) {
  let y = i32(g.z) + O.y0; let z = i32(g.y); let xw = i32(g.x);
  if (y >= O.y1) { return; }
  let wi = u32(xw + (NX / 4) * (z + NZ * y));
  let w = A[wi]; var o = w;
  for (var l = 0; l < 4; l++) {
    let sh = u32(l) * 8u;
    let m = (w >> sh) & 255u;
    if (O.mat != 0u) { if (m == 0u) { o |= O.mat << sh; } }
    else if (inmask(m, O.tmask)) { o &= ~(255u << sh); }
  }
  A[wi] = o;
}

// Lithography: resist (6) becomes exposed resist (7) where the aerial image beats the threshold.
// Light is absorbed on the way down, so the bottom of the film gets a little less.
@compute @workgroup_size(4, 8, 4)
fn expose(@builtin(global_invocation_id) g: vec3u) {
  let y = i32(g.z) + O.y0; let z = i32(g.y); let xw = i32(g.x);
  if (y >= O.y1) { return; }
  let wi = u32(xw + (NX / 4) * (z + NZ * y));
  var o = A[wi];
  for (var l = 0; l < 4; l++) {
    let x = xw * 4 + l;
    if (f32(x) < O.f.x || f32(x) >= O.f.y) { continue; }
    let sh = u32(l) * 8u;
    if (((o >> sh) & 255u) != 6u) { continue; }
    let d = aerial[u32(O.layer) * u32(NX * NZ) + u32(x + NX * z)] * exp(-O.f.z * f32(O.y1 - y));
    if (d > 1.0) { o = (o & ~(255u << sh)) | (7u << sh); }
  }
  A[wi] = o;
}

// Directional plasma etch: ions fall straight down, so each column loses only its top-most
// material. H holds (height, leftover energy). Rates are per material, 1 = one voxel per unit energy.
@compute @workgroup_size(8, 8)
fn dirInit(@builtin(global_invocation_id) g: vec3u) {
  let x = i32(g.x); let z = i32(g.y);
  var y = O.y1 - 1;
  loop { if (y < 0 || vox(x, y, z) != 0u) { break; } y--; }
  H[u32(x + NX * z)] = vec2f(f32(y), 0.0);
}
@compute @workgroup_size(6, 8)
fn dirStep(@builtin(global_invocation_id) g: vec3u) {
  let z = i32(g.y);
  for (var l = 0; l < 4; l++) {
    let x = i32(g.x) * 4 + l;
    let hi = u32(x + NX * z);
    var y = i32(H[hi].x); var e = H[hi].y + O.f.x;
    for (var k = 0; k < 300; k++) {
      if (y < 0) { e = 0.0; break; }
      let m = vox(x, y, z);
      if (m == 0u) { y--; continue; }
      let r = O.rates[m / 4u][m % 4u];
      if (r <= 0.0) { e = 0.0; break; }
      let cost = 1.0 / r;
      if (e < cost) { break; }
      e -= cost;
      let i = u32(x + NX * (z + NZ * y));
      A[i >> 2u] = A[i >> 2u] & ~(255u << ((i & 3u) * 8u));
      y--;
    }
    H[hi] = vec2f(f32(y), e);
  }
}
`;

/* ---------- acceleration: 8³ occupancy bricks and a coloured density volume with mips ---------- */
const BRICK = GRID + /* wgsl */`
@group(0) @binding(0) var<storage, read> A: array<u32>;
@group(0) @binding(1) var<storage, read_write> B: array<u32>;
@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) g: vec3u) {
  let b = vec3i(g);
  if (b.x >= NX / 8 || b.y >= NY / 8 || b.z >= NZ / 8) { return; }
  var any = 0u;
  for (var y = 0; y < 8; y++) { for (var z = 0; z < 8; z++) {
    let i = b.x * 2 + (NX / 4) * (b.z * 8 + z + NZ * (b.y * 8 + y));
    any |= A[u32(i)] | A[u32(i + 1)];
  } }
  B[u32(b.x + (NX / 8) * (b.z + (NZ / 8) * b.y))] = select(0u, 1u, any != 0u);
}`;

const DENS = GRID + /* wgsl */`
struct Pal { c: array<vec4f, 16>, s: array<vec4f, 16> };
@group(0) @binding(0) var<storage, read> A: array<u32>;
@group(0) @binding(1) var<uniform> P: Pal;
@group(0) @binding(2) var dst: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) g: vec3u) {
  let c = vec3i(g) * 2;
  var acc = vec4f(0.0);
  for (var y = 0; y < 2; y++) { for (var z = 0; z < 2; z++) {
    let i = c.x + NX * (c.z + z + NZ * (c.y + y));
    let w = A[u32(i) >> 2u] >> ((u32(i) & 3u) * 8u);
    for (var x = 0u; x < 2u; x++) {
      let m = (w >> (x * 8u)) & 255u;
      if (m != 0u) { let k = select(1.0, 0.0, P.s[m].x < 900.0); acc += vec4f(P.c[m].rgb, 1.0) * k; }
    }
  } }
  textureStore(dst, vec3i(g), acc / 8.0);
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_3d<f32>;
@group(0) @binding(1) var dst: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) g: vec3u) {
  let c = vec3i(g) * 2; var a = vec4f(0.0);
  for (var i = 0; i < 8; i++) { a += textureLoad(src, c + vec3i(i & 1, (i >> 1) & 1, i >> 2), 0); }
  textureStore(dst, vec3i(g), a / 8.0);
}`;

const VIEW = /* wgsl */`
struct View {
  eye: vec4f, right: vec4f, up: vec4f, fwd: vec4f,       // right.w = tan(fov/2)*aspect, up.w = tan(fov/2)
  r0: vec4f, r1: vec4f,                                  // visible region, voxels. r0.w = fog distance
  sun: vec4f, bg: vec4f, bg2: vec4f,                     // sun.w = key strength, bg.w = darkness of the room
  fx: vec4f,                                             // slit x, uv level, channel charge, time
  misc: vec4f,                                           // jitter xy, blend, frame
  opt: vec4f,                                            // soft shadow radius, image layer, zoomed out, resist top
};
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var o: VO; o.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); o.uv = p * 2.0 - 1.0; return o;
}
fn hash3(p: vec3f) -> f32 { return fract(sin(dot(p, vec3f(12.9898, 78.233, 37.719))) * 43758.5453); }
`;

const VOXEL = GRID + VIEW + /* wgsl */`
struct Pal { c: array<vec4f, 16>, s: array<vec4f, 16> };  // c = rgb + metal, s = extinction, roughness, glow, -
@group(0) @binding(0) var<uniform> V: View;
@group(0) @binding(1) var<uniform> P: Pal;
@group(0) @binding(2) var<storage, read> A: array<u32>;
@group(0) @binding(3) var<storage, read> B: array<u32>;
@group(0) @binding(4) var<storage, read> aerial: array<f32>;
@group(0) @binding(5) var dens: texture_3d<f32>;
@group(0) @binding(6) var smp: sampler;
@group(0) @binding(7) var prev: texture_2d<f32>;

fn voxAt(c: vec3i) -> u32 {
  if (c.y < 0 || c.y >= NY) { return 0u; }
  let i = u32(wrapm(c.x, NX) + NX * (wrapm(c.z, NZ) + NZ * c.y));
  return (A[i >> 2u] >> ((i & 3u) * 8u)) & 255u;
}
fn brickAt(c: vec3i) -> u32 {
  return B[u32((wrapm(c.x, NX) >> 3u) + (NX / 8) * ((wrapm(c.z, NZ) >> 3u) + (NZ / 8) * (c.y >> 3u)))];
}
fn inside(p: vec3f) -> bool { return all(p >= V.r0.xyz) && all(p <= V.r1.xyz); }

fn room(d: vec3f) -> vec3f {                              // studio light the metals reflect
  let up = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  var c = mix(V.bg2.rgb * 0.22, V.bg.rgb * 0.8, smoothstep(0.42, 0.9, up));
  let box1 = smoothstep(0.55, 0.75, dot(d, normalize(vec3f(-0.35, 0.85, 0.35))));
  let box2 = smoothstep(0.8, 0.92, dot(d, normalize(vec3f(0.85, 0.25, 0.45))));
  c += vec3f(1.0, 0.98, 0.95) * (box1 * 1.7 + box2 * 1.1) * (1.0 - 0.45 * V.bg.w);
  return c;
}
fn boxHit(ro: vec3f, inv: vec3f, lo: vec3f, hi: vec3f) -> vec2f {
  let a = (lo - ro) * inv; let b = (hi - ro) * inv;
  let mn = min(a, b); let mx = max(a, b);
  return vec2f(max(mn.x, max(mn.y, mn.z)), min(mx.x, min(mx.y, mx.z)));
}

struct Hit { t: f32, m: u32, n: vec3f, cut: bool, col: vec3f, T: f32 };

// Walk the voxels along a ray, skipping empty 8³ bricks. Glassy materials tint the ray and let it through.
fn march(ro: vec3f, rd: vec3f, maxSteps: i32, solidOnly: bool) -> Hit {
  var h: Hit; h.t = -1.0; h.m = 0u; h.T = 1.0; h.col = vec3f(0.0); h.cut = false; h.n = vec3f(0.0, 1.0, 0.0);
  let sgn = select(vec3f(-1.0), vec3f(1.0), rd >= vec3f(0.0));
  let rdd = sgn * max(abs(rd), vec3f(1e-6));
  let inv = 1.0 / rdd;
  let bh = boxHit(ro, inv, V.r0.xyz, V.r1.xyz);
  if (bh.y <= max(bh.x, 0.0)) { return h; }
  var t = max(bh.x, 0.0);
  let entry = t;
  if (bh.x > 0.0) {
    let q = (select(V.r1.xyz, V.r0.xyz, sgn > vec3f(0.0)) - ro) * inv;
    if (q.x >= q.y && q.x >= q.z) { h.n = vec3f(-sgn.x, 0.0, 0.0); }
    else if (q.y >= q.z) { h.n = vec3f(0.0, -sgn.y, 0.0); }
    else { h.n = vec3f(0.0, 0.0, -sgn.z); }
  }
  var last = 0u;
  let ahead = select(vec3f(0.0), vec3f(1.0), sgn > vec3f(0.0));
  for (var i = 0; i < maxSteps; i++) {
    if (t >= bh.y - 0.001) { break; }
    let p = ro + rdd * (t + 0.0025);
    let c = vec3i(floor(p));
    if (c.y < 0 || c.y >= NY) { break; }
    var size = 1.0; var m = 0u;
    if (brickAt(c) == 0u) { size = 8.0; } else { m = voxAt(c); }
    if (m != 0u) {
      let ext = P.s[m].x;
      if (ext >= 900.0) {
        h.t = t; h.m = m; h.cut = (t - entry) < 0.01 && (h.n.y < 0.5 || V.opt.z > 0.5);
        if (!h.cut && !solidOnly && P.s[voxAt(c + vec3i(h.n))].x >= 900.0) {   // grazed an edge: pick the face that is really open
          let fy = vec3i(0, -i32(sgn.y), 0); let fx = vec3i(-i32(sgn.x), 0, 0); let fz = vec3i(0, 0, -i32(sgn.z));
          if (P.s[voxAt(c + fy)].x < 900.0) { h.n = vec3f(fy); } else if (P.s[voxAt(c + fx)].x < 900.0) { h.n = vec3f(fx); } else if (P.s[voxAt(c + fz)].x < 900.0) { h.n = vec3f(fz); }
        }
        return h;
      }
      if (solidOnly) { h.T *= 0.997; }
    }
    let lo = floor(p / size) * size;
    let nx = (lo + ahead * size - ro) * inv;
    let tn = min(nx.x, min(nx.y, nx.z));
    if (m != 0u && !solidOnly) {
      let ext = P.s[m].x;
      if (m != last) {                                     // skin of the glass: sheen and a faint rim
        let f = pow(1.0 - abs(dot(rdd, h.n)), 3.0);
        let s = 0.05 + 0.3 * f;
        h.col += h.T * s * room(reflect(rdd, h.n)) * 0.55; h.T *= 1.0 - s * 0.6;
      }
      let a = 1.0 - exp(-ext * max(tn - t, 0.0));
      h.col += h.T * a * P.c[m].rgb * (0.55 + 0.45 * (1.0 - V.bg.w)); h.T *= 1.0 - a;
      if (h.T < 0.03) { h.t = t; h.m = 0u; h.T = 0.0; return h; }
    }
    last = m;
    if (nx.x <= nx.y && nx.x <= nx.z) { h.n = vec3f(-sgn.x, 0.0, 0.0); }
    else if (nx.y <= nx.z) { h.n = vec3f(0.0, -sgn.y, 0.0); }
    else { h.n = vec3f(0.0, 0.0, -sgn.z); }
    t = max(tn, t + 0.0005);
  }
  return h;
}

fn densAt(p: vec3f, l: f32) -> vec4f {
  if (!inside(p)) { return vec4f(0.0); }
  return textureSampleLevel(dens, smp, p / vec3f(f32(NX), f32(NY), f32(NZ)), l);
}
// Ambient light and one bounce of colour, gathered with a few wide cones through the density mips.
fn ambient(p: vec3f, n: vec3f) -> vec4f {
  let a = normalize(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.7));
  let u = normalize(cross(a, n)); let v = cross(n, u);
  var occ = 0.0; var bounce = vec3f(0.0); var sky = vec3f(0.0);
  for (var k = 0; k < 5; k++) {
    var d = n; var w = 0.28;
    if (k > 0) { let q = f32(k) * 1.5708 + 0.4; d = normalize(n * 0.62 + (u * cos(q) + v * sin(q)) * 0.78); w = 0.18; }
    var T = 1.0; var dist = 3.0;
    for (var s = 0; s < 5; s++) {
      let r = dist * 0.55; let l = log2(max(r, 1.0));
      let c = densAt(p + n * 1.5 + d * dist, l);
      let al = clamp(c.a * 1.25, 0.0, 1.0);
      bounce += T * w * c.rgb * 0.5; T *= 1.0 - al; dist *= 1.85;
    }
    occ += w * T; sky += w * T * mix(V.bg2.rgb, vec3f(1.0), 0.35 + 0.45 * clamp(d.y, 0.0, 1.0));
  }
  return vec4f(sky * sky * 0.62 * (1.0 - 0.6 * V.bg.w) + bounce * 0.8 * (1.0 - 0.75 * V.bg.w), occ);
}
fn sunlight(p: vec3f, n: vec3f, nf: vec3f, px: vec2f) -> f32 {
  let nl = dot(n, V.sun.xyz); if (nl <= 0.0) { return 0.0; }
  var d = V.sun.xyz;
  if (V.opt.x > 0.0) {
    let r = vec2f(hash3(vec3f(px, V.misc.w)), hash3(vec3f(px.yx, V.misc.w + 7.0)));
    let q = r.x * 6.2832; let k = sqrt(r.y) * V.opt.x;
    let u = normalize(cross(d, vec3f(0.0, 1.0, 0.1))); d = normalize(d + (u * cos(q) + cross(d, u) * sin(q)) * k);
  }
  let h = march(p + nf * 1.02 + n * 0.25, d, 110, true);
  return select(h.T, 0.0, h.t >= 0.0) * nl;
}

fn shade(p: vec3f, nf: vec3f, m: u32, cut: bool, rd: vec3f, px: vec2f) -> vec3f {
  let pc = P.c[m]; let ps = P.s[m];
  var alb = pc.rgb;
  var n = nf;
  let c = vec3i(floor(p - nf * 0.5));
  if (cut) {                                              // drawn like a section: crisp lines between materials
    let ax = select(vec3i(0, 0, 1), vec3i(1, 0, 0), abs(nf.x) < 0.5);
    var edge = 0.0;
    if (voxAt(c + ax) != m || voxAt(c - ax) != m || voxAt(c + vec3i(0, 1, 0)) != m || voxAt(c - vec3i(0, 1, 0)) != m) { edge = 1.0; }
    alb = mix(alb, alb * 0.45, edge * 0.7);
  } else {
    let e = 1.6; let q = p + nf * 0.2;
    let g = vec3f(densAt(q - vec3f(e, 0.0, 0.0), 0.6).a - densAt(q + vec3f(e, 0.0, 0.0), 0.6).a,
                  densAt(q - vec3f(0.0, e, 0.0), 0.6).a - densAt(q + vec3f(0.0, e, 0.0), 0.6).a,
                  densAt(q - vec3f(0.0, 0.0, e), 0.6).a - densAt(q + vec3f(0.0, 0.0, e), 0.6).a);
    let gl = length(g);
    if (gl > 0.02) { let gn = g / gl; if (dot(gn, nf) > -0.25) { n = normalize(mix(nf, gn, 0.85)); } }
    alb *= 0.96 + 0.07 * hash3(vec3f(c));                 // faint per-voxel grain keeps surfaces physical
  }
  let amb = ambient(p, n);
  let sun = sunlight(p, n, nf, px) * V.sun.w;
  let r = reflect(rd, n);
  let fr = pow(1.0 - clamp(dot(-rd, n), 0.0, 1.0), 5.0);
  var col = alb * (amb.rgb + sun * vec3f(1.0, 0.96, 0.9)) * (1.0 - 0.75 * pc.a);
  let gloss = mix(0.035 * (1.0 - ps.y), 1.0, pc.a) * select(1.0, 0.55, cut);
  let env = mix(room(r), mix(V.bg2.rgb, V.bg.rgb, 0.5), ps.y * 0.75);
  col += env * mix(vec3f(1.0), alb * 1.25, pc.a) * (gloss + (1.0 - gloss) * fr * 0.45) * (0.25 + 0.75 * amb.a) * (1.0 - 0.35 * V.bg.w);
  // the scanning slit, carrying the real computed aerial image
  if (V.fx.y > 0.0 && nf.y > 0.5 && p.y > V.opt.w - 1.5) {
    let a = aerial[u32(V.opt.y) * u32(NX * NZ) + u32(wrapm(c.x, NX) + NX * wrapm(c.z, NZ))];
    let xx = p.x - V.fx.x;
    let band = exp(-pow(xx / 11.0, 2.0));
    col += vec3f(0.55, 0.32, 1.0) * band * V.fx.y * (0.15 + 1.5 * smoothstep(0.3, 1.6, a));
  }
  if (m == 7u) { col += vec3f(0.18, 0.08, 0.42) * 0.5; }
  if (m == 13u && V.fx.z > 0.0) {                         // charge gathers in the sheets under the gate
    let gx = abs(f32(wrapm(c.x, NX / 2)) - 48.0);
    col += vec3f(0.12, 0.75, 1.0) * V.fx.z * smoothstep(30.0, 10.0, gx) * 1.6;
  }
  col += alb * ps.z;
  return col;
}

@fragment fn fs(i: VO) -> @location(0) vec4f {
  let px = i.pos.xy;
  let uv = i.uv + V.misc.xy;
  let rd = normalize(V.fwd.xyz + V.right.xyz * uv.x * V.right.w + V.up.xyz * uv.y * V.up.w);
  let ro = V.eye.xyz;
  let back = mix(V.bg2.rgb, V.bg.rgb, smoothstep(-0.75, 0.55, uv.y));
  var col = back;
  let h = march(ro, rd, 520, false);
  var T = h.T;
  if (h.t >= 0.0 && h.m != 0u) {
    let p = ro + rd * h.t;
    var s = shade(p, h.n, h.m, h.cut, rd, px);
    let fog = smoothstep(V.r0.w * 0.45, V.r0.w, h.t);
    s = mix(s, back, fog);
    col = h.col + T * s;
  } else {
    // studio floor with a contact shadow
    var floorc = back;
    if (rd.y < -0.002) {
      let t = (-3.0 - ro.y) / rd.y; let p = ro + rd * t;
      let ctr = (V.r0.xz + V.r1.xz) * 0.5; let half = (V.r1.xz - V.r0.xz) * 0.5;
      let d = length(max(abs(p.xz - ctr) - half, vec2f(0.0)));
      if (d < 260.0) {
        let sh = march(p + vec3f(0.0, 0.5, 0.0), V.sun.xyz, 70, true);
        let lit = select(1.0, 0.0, sh.t >= 0.0);
        let near = exp(-d / 34.0);
        floorc = back * (1.0 - (0.22 * (1.0 - lit) + 0.3 * near) * smoothstep(260.0, 120.0, d));
      }
    }
    col = h.col + T * floorc;
  }
  let old = textureLoad(prev, vec2i(px), 0).rgb;
  return vec4f(mix(old, max(col, vec3f(0.0)), V.misc.z), 1.0);
}`;

/* ---------- the EUV scanner: signed-distance machine plus analytic light ---------- */
const SCANNER = VIEW + /* wgsl */`
@group(0) @binding(0) var<uniform> V: View;
@group(0) @binding(1) var<uniform> S: array<vec4f, 40>;   // 0..15 light path nodes, 16..31 mirror normals, 32.. params
@group(0) @binding(2) var prev: texture_2d<f32>;

fn sdBox(p: vec3f, b: vec3f, r: f32) -> f32 { let q = abs(p) - b + r; return length(max(q, vec3f(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
fn sdDisc(p: vec3f, n: vec3f, r: f32, h: f32, e: f32) -> f32 {
  let y = dot(p, n); let x = length(p - n * y);
  let d = vec2f(x - r + e, abs(y) - h + e);
  return min(max(d.x, d.y), 0.0) + length(max(d, vec2f(0.0))) - e;
}
fn sdCap(p: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }

// returns distance and part id: 1 optics, 2 steel, 3 reticle, 4 wafer, 5 collector, 6 backs
fn scene(p: vec3f) -> vec2f {
  var d = vec2f(1e3, 0.0);
  let src = S[0].xyz; let ax = S[33].xyz;
  // collector bowl: a spherical shell opened toward the intermediate focus, with a hole for the laser
  let cc = src + ax * 0.55; let q = p - cc; let r = length(q);
  var bowl = abs(r - 1.95) - 0.05;
  let c = dot(q / max(r, 1e-3), -ax);
  bowl = max(bowl, (0.42 - c) * 1.6);
  bowl = max(bowl, 0.13 - length(q - ax * dot(q, ax)));
  if (bowl < d.x) { d = vec2f(bowl, 5.0); }
  // droplet nozzle and catcher
  let nz = sdCap(p, src + vec3f(0.0, 1.35, 0.0), src + vec3f(0.0, 2.1, 0.0), 0.11);
  let ct = sdCap(p, src + vec3f(0.0, -1.5, 0.0), src + vec3f(0.0, -2.0, 0.0), 0.17);
  let st = min(nz, ct); if (st < d.x) { d = vec2f(st, 2.0); }
  // illuminator and projection mirrors
  for (var i = 3; i <= 12; i++) {
    if (i == 6) { continue; }
    let o = S[i]; let n = S[16 + i].xyz; let rad = S[16 + i].w;
    let k = p - o.xyz; if (dot(k, k) > (rad + 1.2) * (rad + 1.2)) { d.x = min(d.x, length(k) - rad - 0.5); continue; }
    let m = sdDisc(k + n * 0.06, n, rad, 0.06, 0.02); if (m < d.x) { d = vec2f(m, 1.0); }
    let b = sdDisc(k + n * 0.22, n, rad * 0.72, 0.1, 0.03); if (b < d.x) { d = vec2f(b, 6.0); }
  }
  // reticle on its stage
  let rp = p - S[6].xyz - vec3f(S[32].x, 0.0, 0.0);
  let rt = sdBox(rp - vec3f(0.0, 0.05, 0.0), vec3f(0.62, 0.045, 0.62), 0.01); if (rt < d.x) { d = vec2f(rt, 3.0); }
  let rs = sdBox(rp - vec3f(0.0, 0.27, 0.0), vec3f(0.95, 0.15, 0.8), 0.05); if (rs < d.x) { d = vec2f(rs, 2.0); }
  // wafer on its stage
  let wp = p - S[13].xyz - vec3f(S[32].y, 0.0, S[32].z);
  let wf = sdDisc(wp + vec3f(0.0, 0.025, 0.0), vec3f(0.0, 1.0, 0.0), 1.35, 0.022, 0.01); if (wf < d.x) { d = vec2f(wf, 4.0); }
  let ws = sdBox(wp + vec3f(0.0, 0.24, 0.0), vec3f(1.65, 0.17, 1.55), 0.06); if (ws < d.x) { d = vec2f(ws, 2.0); }
  let gr = sdBox(p - vec3f(S[13].x, S[13].y - 0.62, 0.0), vec3f(3.1, 0.16, 2.1), 0.04); if (gr < d.x) { d = vec2f(gr, 6.0); }
  return d;
}
fn nrm(p: vec3f) -> vec3f {
  let e = vec2f(0.004, -0.004);
  return normalize(e.xyy * scene(p + e.xyy).x + e.yyx * scene(p + e.yyx).x + e.yxy * scene(p + e.yxy).x + e.xxx * scene(p + e.xxx).x);
}
// closest approach between the view ray and a beam segment: x = distance, y = position on the segment, z = depth
fn beam(ro: vec3f, rd: vec3f, a: vec3f, b: vec3f) -> vec3f {
  let u = b - a; let w = ro - a;
  let uu = dot(u, u); let ur = dot(u, rd); let uw = dot(u, w); let rw = dot(rd, w);
  let den = max(uu - ur * ur, 1e-5);
  let s = clamp((uw - ur * rw) / den, 0.0, 1.0);
  let t = max(ur * s - rw, 0.0);
  return vec3f(length(ro + rd * t - a - u * s), s, t);
}
const UV3 = vec3f(0.56, 0.36, 1.0);
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let uv = i.uv + V.misc.xy;
  let rd = normalize(V.fwd.xyz + V.right.xyz * uv.x * V.right.w + V.up.xyz * uv.y * V.up.w);
  let ro = V.eye.xyz; let time = V.fx.w;
  var col = mix(vec3f(0.0025, 0.0025, 0.005), vec3f(0.009, 0.007, 0.017), smoothstep(-1.0, 0.8, uv.y));
  var t = 0.5; var id = 0.0;
  for (var k = 0; k < 90; k++) {
    let s = scene(ro + rd * t);
    if (s.x < 0.0015 * t) { id = s.y; break; }
    t += s.x * 0.9; if (t > 48.0) { break; }
  }
  let front = S[32].w;                                    // how far the light has travelled along the path
  if (id > 0.0) {
    let p = ro + rd * t; let n = nrm(p); let r = reflect(rd, n);
    let ao = clamp(0.35 + 0.65 * scene(p + n * 0.22).x / 0.22, 0.0, 1.0);
    let key = max(dot(n, normalize(vec3f(-0.4, 0.8, 0.5))), 0.0); let rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    let soft = smoothstep(0.3, 0.9, dot(r, normalize(vec3f(-0.3, 0.7, 0.65)))) + 0.6 * smoothstep(0.75, 0.95, dot(r, normalize(vec3f(0.9, 0.1, 0.4))));
    var alb = vec3f(0.33, 0.35, 0.4); var met = 0.4;
    if (id == 1.0) { alb = vec3f(0.62, 0.6, 0.72); met = 1.0; }
    if (id == 5.0) { alb = vec3f(0.66, 0.6, 0.55); met = 0.95; }
    if (id == 6.0) { alb = vec3f(0.13, 0.135, 0.16); met = 0.15; }
    if (id == 3.0) {
      alb = vec3f(0.2, 0.2, 0.27); met = 0.5;
      let q = p - S[6].xyz - vec3f(S[32].x, 0.0, 0.0);
      if (n.y < -0.5) { let g = abs(fract(q.xz * 5.0) - 0.5); alb = mix(vec3f(0.8, 0.74, 0.95), vec3f(0.12), step(0.23, min(g.x, g.y))); }
    }
    if (id == 4.0) {
      let q = p - S[13].xyz - vec3f(S[32].y, 0.0, S[32].z);
      let g = fract(q.xz * vec2f(3.4, 2.6)); let line = step(0.05, min(min(g.x, g.y), min(1.0 - g.x, 1.0 - g.y)));
      let a = atan2(q.z, q.x) + length(q.xz) * 1.4 + dot(r, vec3f(1.2, 0.4, 0.8)) * 2.0;
      let rb = 0.5 + 0.5 * cos(vec3f(0.0, 2.1, 4.2) + a * 2.0);
      alb = mix(vec3f(0.12, 0.13, 0.16), mix(vec3f(0.3, 0.33, 0.42), rb, 0.4), line); met = 0.75;
      let cell = floor(q.xz * vec2f(3.4, 2.6));
      if (cell.y > -0.5 || true) { let done = step((cell.x + 0.5) / 3.4, S[32].y * -1.0 - 0.15) * step(abs(cell.y + 0.5), 0.6); alb += UV3 * 0.25 * done * line; }
    }
    col = alb * (0.045 + 0.3 * key) * ao * (1.0 - met * 0.45) + alb * soft * (0.2 + 0.75 * met) * ao + vec3f(0.3, 0.26, 0.5) * rim * 0.28;
    // light spilling on parts near a lit stretch of the path
    for (var k = 0; k < 13; k++) {
      let on = smoothstep(f32(k) - 0.15, f32(k) + 0.35, front); if (on <= 0.0) { break; }
      let q = p - S[k].xyz; let pw = S[k].w;
      col += UV3 * alb * on * pw * 0.55 / (0.12 + dot(q, q) * 5.0);
    }
    col = mix(col, vec3f(0.005, 0.0045, 0.009), smoothstep(20.0, 44.0, t));
  } else { t = 1e3; }
  // tin droplets, laser and plasma
  let src = S[0].xyz; let ax = S[33].xyz;
  for (var k = 0; k < 7; k++) {
    let f = fract(time * 0.9 + f32(k) / 7.0); let y = 1.3 - 2.7 * f;
    if (y < 0.0 && f < 0.96) { continue; }
    let c = src + vec3f(0.0, y, 0.0); let w = c - ro; let s = dot(w, rd); let d = length(w - rd * s);
    if (s < t) { col += vec3f(0.95, 0.93, 1.0) * smoothstep(0.045, 0.02, d); }
  }
  let pulse = pow(0.5 + 0.5 * cos(time * 0.9 * 7.0 * 6.2832), 10.0);
  let ls = beam(ro, rd, src - ax * 4.2, src);
  if (ls.z < t) { col += vec3f(1.0, 0.16, 0.08) * exp(-pow(ls.x / 0.035, 2.0)) * (0.35 + 1.1 * pulse) * S[34].x; }
  let w = src - ro; let sd = dot(w, rd); let pd = length(w - rd * sd);
  if (sd < t + 0.3) { col += (vec3f(0.95, 0.85, 1.0) * exp(-pd * pd / 0.006) * 2.4 + UV3 * exp(-pd * pd / 0.09) * 0.8) * (0.45 + 0.75 * pulse) * S[34].x; }
  // the EUV light itself, brightest at the start and dimmer after every mirror
  for (var k = 0; k < 13; k++) {
    let vis = front - f32(k); if (vis <= 0.0) { break; }
    let a = S[k].xyz; let b = mix(a, S[k + 1].xyz, min(vis, 1.0));
    let q = beam(ro, rd, a, b);
    if (q.z > t + 0.05) { continue; }
    let r0 = S[16 + k].w * 0.42; let r1 = S[17 + k].w * 0.42;
    let wd = max(mix(r0, r1, q.y * min(vis, 1.0)), 0.05);
    let p = mix(S[k].w, S[k + 1].w, q.y);
    let run = 0.72 + 0.28 * sin((f32(k) + q.y * min(vis, 1.0)) * 13.0 - time * 9.0);
    let g = exp(-pow(q.x / wd, 2.0)) * 0.34 + exp(-pow(q.x / 0.035, 2.0)) * 0.55;
    col += mix(UV3, vec3f(0.86, 0.8, 1.0), 0.25) * g * run * (0.16 + 0.9 * sqrt(p));
    if (vis < 1.0) { let h = b - ro; let s = dot(h, rd); let d = length(h - rd * s); if (s < t + 0.2) { col += vec3f(0.9, 0.85, 1.0) * exp(-d * d / 0.008) * 1.6; } }
  }
  let old = textureLoad(prev, vec2i(i.pos.xy), 0).rgb;
  return vec4f(mix(old, col, V.misc.z), 1.0);
}`;

const POST = VIEW + /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> F: vec4f;              // fade amount, fade colour rgb
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let uv = vec2f(i.uv.x, -i.uv.y) * 0.5 + 0.5;
  var c = textureSampleLevel(src, smp, uv, 0.0).rgb;
  c = pow(clamp(c * (1.0 + c * 0.12) / (1.0 + c * 0.32) * 1.16, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
  c = mix(c, F.yzw, F.x);
  c += (hash3(vec3f(i.pos.xy, 1.0)) - 0.5) / 255.0;
  return vec4f(c, 1.0);
}`;

window.NF = window.NF || {};
Object.assign(NF, { NX, NY, NZ, WGSL: { OPS, BRICK, DENS, MIP, VOXEL, SCANNER, POST } });
})();
