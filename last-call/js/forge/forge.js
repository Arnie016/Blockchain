/* Prop Forge — a tiny agent-facing low-poly prop modeler for Last Call.
 *
 * Clean-room JavaScript. The design borrows ideas (not code) from Sculta, formerly Forma
 * (github.com/wrong-nebula/sculta, GPL-3.0-or-later): a compact pipe language
 * (`name = prim(...) | op | op`), four agent tools (eval / inspect / tx / export), strict
 * transactional eval that rolls back anything that is not watertight, and short diagnostics
 * an agent can read in a few tokens. Differences on purpose: Y-up metres (three.js / glTF /
 * Last Call), props sit on y=0, no CSG booleans (props are unions of closed shells), and
 * game-specific checks (triangle budget, footprint fit).
 *
 * Works in the browser (window.PropForge) and in Node (module.exports). No dependencies.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PropForge = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EPS = 1e-9;
  const D2R = Math.PI / 180;

  /* ================= materials ================= */
  // named swatches in display sRGB, tuned to the Flamingo's palette
  const SWATCH = {
    brass: '#d9b04a', brass_dark: '#8f6f24', velvet: '#8a0f2a', chrome: '#c9d2d8', gunmetal: '#2c3036',
    black: '#141216', wood: '#6b4a2c', glass: '#cfe6ee', flamingo: '#ff4fa0', neon_cyan: '#59e3ff',
    neon_gold: '#ffd23f', chalk: '#1b1a20', white: '#f2f0ea', rubber: '#1a1a1c',
  };
  const DEFAULT_MAT = '#9a96a0|0';
  function matKey(color, em) {
    let hex = SWATCH[color] || color;
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error('mat: colour must be "#rrggbb" or one of ' + Object.keys(SWATCH).join(', '));
    return hex.toLowerCase() + '|' + (+em || 0);
  }
  function parseMat(key) { const [hex, em] = key.split('|'); return { hex, em: +em, rgb: hexRgb(hex) }; }
  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

  /* ================= mesh ================= */
  // v: flat xyz, t: flat triangle indices (CCW seen from outside), m: material key per triangle.
  // Meshes are never mutated after construction, so scene snapshots are cheap.
  class Mesh {
    constructor(v, t, m) { this.v = v; this.t = t; this.m = m || new Array(t.length / 3).fill(DEFAULT_MAT); }
    get nv() { return this.v.length / 3; }
    get nt() { return this.t.length / 3; }
  }
  function triNormal(v, a, b, c) {
    const ax = v[a * 3], ay = v[a * 3 + 1], az = v[a * 3 + 2];
    const ux = v[b * 3] - ax, uy = v[b * 3 + 1] - ay, uz = v[b * 3 + 2] - az;
    const wx = v[c * 3] - ax, wy = v[c * 3 + 1] - ay, wz = v[c * 3 + 2] - az;
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz);
    return l < EPS ? [0, 0, 0, 0] : [nx / l, ny / l, nz / l, l / 2];
  }
  function tagOf(ny) { return ny > 0.7 ? 'top' : ny < -0.7 ? 'bottom' : 'side'; }
  function signedVolume(me) {
    const v = me.v, t = me.t; let s = 0;
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
      s += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
    }
    return s / 6;
  }
  function flipped(me) {
    const t = me.t.slice();
    for (let i = 0; i < t.length; i += 3) { const k = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = k; }
    return new Mesh(me.v, t, me.m);
  }
  // every generator below is consistently wound; this fixes a global inside-out
  const orient = (me) => (signedVolume(me) < 0 ? flipped(me) : me);
  function bbox(me) {
    const v = me.v, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) { if (v[i + k] < lo[k]) lo[k] = v[i + k]; if (v[i + k] > hi[k]) hi[k] = v[i + k]; }
    return { lo, hi, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] };
  }
  function union(list) {
    const v = [], t = [], m = [];
    for (const me of list) {
      const off = v.length / 3;
      for (const x of me.v) v.push(x);
      for (const i of me.t) t.push(i + off);
      for (const k of me.m) m.push(k);
    }
    return new Mesh(v, t, m);
  }
  // apply a 3x4 affine map [a b c tx; d e f ty; g h i tz]
  function affine(me, M) {
    const v = me.v, o = new Array(v.length);
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i], y = v[i + 1], z = v[i + 2];
      o[i] = M[0] * x + M[1] * y + M[2] * z + M[3];
      o[i + 1] = M[4] * x + M[5] * y + M[6] * z + M[7];
      o[i + 2] = M[8] * x + M[9] * y + M[10] * z + M[11];
    }
    const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]);
    const out = new Mesh(o, me.t, me.m);
    return det < 0 ? flipped(out) : out;
  }
  function rotMatrix(rx, ry, rz) {
    // applied X, then Y, then Z (degrees)
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx * D2R), Math.sin(rx * D2R), Math.cos(ry * D2R), Math.sin(ry * D2R), Math.cos(rz * D2R), Math.sin(rz * D2R)];
    const X = [1, 0, 0, 0, cx, -sx, 0, sx, cx], Y = [cy, 0, sy, 0, 1, 0, -sy, 0, cy], Z = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
    const mul = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return r; };
    const R = mul(Z, mul(Y, X));
    return [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0];
  }

  /* ================= generators ================= */
  // lathe: profile [[r, y], ...] revolved about +Y. Open ends get a flat cap; r=0 points are poles.
  // closed=true treats the profile as a loop (torus).
  function lathe(profile, segs, closed) {
    segs = Math.max(3, Math.round(segs));
    let P = profile.map((p) => [Math.max(0, +p[0]), +p[1]]);
    if (!closed) {
      if (P[0][0] > EPS) P.unshift([0, P[0][1]]);
      if (P[P.length - 1][0] > EPS) P.push([0, P[P.length - 1][1]]);
    }
    const v = [], ring = [];
    for (const [r, y] of P) {
      if (r <= EPS && !closed) { ring.push([v.length / 3]); v.push(0, y, 0); continue; }
      const idx = [];
      for (let k = 0; k < segs; k++) { const a = (2 * Math.PI * k) / segs; idx.push(v.length / 3); v.push(r * Math.cos(a), y, r * Math.sin(a)); }
      ring.push(idx);
    }
    const t = [];
    const at = (rg, k) => (rg.length === 1 ? rg[0] : rg[k % segs]);
    const push = (a, b, c) => { if (a !== b && b !== c && a !== c) t.push(a, b, c); };
    const n = P.length, last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const lo = ring[i], up = ring[(i + 1) % n];
      if (lo.length === 1 && up.length === 1) continue;
      for (let k = 0; k < segs; k++) {
        push(at(lo, k), at(up, k), at(lo, k + 1));
        push(at(lo, k + 1), at(up, k), at(up, k + 1));
      }
    }
    return orient(new Mesh(v, t));
  }
  // ear clipping for a simple polygon [[x, z], ...]; returns index triples
  function earclip(poly) {
    let A = 0;
    for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; A += p[0] * q[1] - q[0] * p[1]; }
    const sg = A >= 0 ? 1 : -1;
    const idx = poly.map((_, i) => i), tris = [];
    const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const inside = (p, a, b, c) => cr(a, b, p) * sg >= 0 && cr(b, c, p) * sg >= 0 && cr(c, a, p) * sg >= 0;
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      let cut = false;
      for (let i = 0; i < idx.length; i++) {
        const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
        const a = poly[ia], b = poly[ib], c = poly[ic];
        if (cr(a, b, c) * sg <= EPS) continue;
        let ok = true;
        for (const j of idx) if (j !== ia && j !== ib && j !== ic && inside(poly[j], a, b, c)) { ok = false; break; }
        if (!ok) continue;
        tris.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) throw new Error('extrude: polygon is self-intersecting or degenerate');
    }
    tris.push(idx.slice());
    return tris;
  }
  // prism: polygon in XZ extruded along +Y from y0 to y0+h
  function prism(poly, h, y0) {
    const n = poly.length;
    if (n < 3) throw new Error('extrude: need at least 3 points');
    const v = [];
    for (const [x, z] of poly) v.push(x, y0, z);
    for (const [x, z] of poly) v.push(x, y0 + h, z);
    const t = [];
    for (const [a, b, c] of earclip(poly)) { t.push(a, c, b); t.push(a + n, b + n, c + n); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push(i, j, j + n, i, j + n, i + n); }
    // the caps and the sides agree only for one polygon orientation; check and rebuild sides if not
    let me = new Mesh(v, t);
    if (!edgeReport(me).wt) {
      const t2 = [];
      for (const [a, b, c] of earclip(poly)) { t2.push(a, c, b); t2.push(a + n, b + n, c + n); }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; t2.push(i, j + n, j, i, i + n, j + n); }
      me = new Mesh(v, t2);
    }
    return orient(me);
  }
  // tube: a closed pipe of radius r along a 3D polyline, with flat end caps
  function tube(path, r, segs) {
    segs = Math.max(3, Math.round(segs));
    const P = path.map((p) => [+p[0], +p[1], +p[2]]);
    if (P.length < 2) throw new Error('tube: need at least 2 points');
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const T = P.map((p, i) => nrm(i === 0 ? sub(P[1], P[0]) : i === P.length - 1 ? sub(P[i], P[i - 1]) : sub(P[i + 1], P[i - 1])));
    let N = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    N = nrm(sub(N, T[0].map((x) => x * dot(N, T[0]))));
    const v = [], t = [];
    for (let i = 0; i < P.length; i++) {
      if (i > 0) { N = nrm(sub(N, T[i].map((x) => x * dot(N, T[i])))); } // parallel transport
      const B = crs(T[i], N);
      for (let k = 0; k < segs; k++) {
        const a = (2 * Math.PI * k) / segs, c = Math.cos(a) * r, s = Math.sin(a) * r;
        v.push(P[i][0] + N[0] * c + B[0] * s, P[i][1] + N[1] * c + B[1] * s, P[i][2] + N[2] * c + B[2] * s);
      }
    }
    for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < segs; k++) {
      const a = i * segs + k, b = i * segs + ((k + 1) % segs), c = a + segs, d = b + segs;
      t.push(a, b, d, a, d, c);
    }
    const c0 = v.length / 3; v.push(...P[0]);
    const c1 = v.length / 3; v.push(...P[P.length - 1]);
    const L = (P.length - 1) * segs;
    for (let k = 0; k < segs; k++) { t.push(c0, (k + 1) % segs, k); t.push(c1, L + k, L + ((k + 1) % segs)); }
    return orient(new Mesh(v, t));
  }

  /* ================= analysis ================= */
  function edgeReport(me) {
    const t = me.t, n = me.nv, dir = new Map();
    for (let i = 0; i < t.length; i += 3) for (let e = 0; e < 3; e++) {
      const a = t[i + e], b = t[i + (e + 1) % 3], k = a * n + b;
      dir.set(k, (dir.get(k) || 0) + 1);
    }
    let boundary = 0, nonManifold = 0;
    for (const [k, c] of dir) {
      const a = Math.floor(k / n), b = k % n, back = dir.get(b * n + a) || 0;
      if (c > 1) nonManifold++;
      else if (back === 0) boundary++;
    }
    return { wt: boundary === 0 && nonManifold === 0, B: boundary, NM: nonManifold, edges: dir.size / 2 };
  }
  function shells(me) {
    const par = Array.from({ length: me.nv }, (_, i) => i);
    const f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    const t = me.t;
    for (let i = 0; i < t.length; i += 3) { par[f(t[i + 1])] = f(t[i]); par[f(t[i + 2])] = f(t[i]); }
    const used = new Set(t), roots = new Set();
    for (const i of used) roots.add(f(i));
    return { count: roots.size, used: used.size };
  }
  function analyze(me) {
    const er = edgeReport(me), sh = shells(me), bb = bbox(me), vol = signedVolume(me);
    // Euler characteristic over used vertices: sum over shells of (2 - 2g)
    const chi = sh.used - er.edges + me.nt;
    const genus = Math.max(0, Math.round((2 * sh.count - chi) / 2));
    const mats = new Set(me.m);
    let degenerate = 0;
    for (let i = 0; i < me.t.length; i += 3) if (triNormal(me.v, me.t[i], me.t[i + 1], me.t[i + 2])[3] < 1e-12) degenerate++;
    return { V: sh.used, T: me.nt, WT: er.wt, B: er.B, NM: er.NM, shells: sh.count, g: genus, vol, bbox: bb, mats: mats.size, degenerate };
  }
  const f3 = (x) => (Math.abs(x) < 5e-4 ? '0' : (+x.toFixed(3)).toString());
  function line(name, a) {
    return `- ${name}: V=${a.V} T=${a.T} WT=${a.WT ? 'ok' : 'NO'}${a.NM ? ' NM=' + a.NM : ''}${a.B ? ' B=' + a.B : ''} shells=${a.shells} g=${a.g} vol=${(+a.vol.toPrecision(3))} size=[${a.bbox.size.map(f3).join(',')}] mats=${a.mats}`;
  }

  /* ================= language: tokenizer + parser ================= */
  function tokenize(src) {
    const toks = []; let i = 0, ln = 1, depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { if (depth === 0) toks.push({ k: 'nl', ln }); ln++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let j = i; while (j < src.length && (/[0-9.]/.test(src[j]) || (/[eE]/.test(src[j]) && /[0-9+-]/.test(src[j + 1] || '')))) { if (/[eE]/.test(src[j]) && /[+-]/.test(src[j + 1])) j++; j++; }
        toks.push({ k: 'num', v: parseFloat(src.slice(i, j)), ln }); i = j; continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1; while (j < src.length && src[j] !== c) j++;
        if (j >= src.length) throw err(ln, 'unterminated string');
        toks.push({ k: 'str', v: src.slice(i + 1, j), ln }); i = j + 1; continue;
      }
      if (/[A-Za-z_]/.test(c)) { let j = i; while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++; toks.push({ k: 'id', v: src.slice(i, j), ln }); i = j; continue; }
      if ('([{'.includes(c)) depth++;
      if (')]}'.includes(c)) depth = Math.max(0, depth - 1);
      if ('=|()[],+-*/'.includes(c)) { toks.push({ k: c, ln }); i++; continue; }
      throw err(ln, `unexpected "${c}"`);
    }
    toks.push({ k: 'nl', ln }); toks.push({ k: 'eof', ln });
    // a line that starts with "|" continues the previous statement
    return toks.filter((tk, j) => !(tk.k === 'nl' && toks[j + 1] && toks[j + 1].k === '|'));
  }
  function err(ln, msg) { const e = new Error(`line ${ln}: ${msg}`); e.line = ln; return e; }
  function parse(src) {
    const T = tokenize(src); let p = 0;
    const peek = () => T[p], next = () => T[p++];
    const expect = (k) => { const tk = next(); if (tk.k !== k) throw err(tk.ln, `expected "${k}" but found "${tk.v !== undefined ? tk.v : tk.k}"`); return tk; };
    const stmts = [];
    while (peek().k !== 'eof') {
      if (peek().k === 'nl') { p++; continue; }
      const ln = peek().ln;
      if (peek().k === 'id' && T[p + 1].k === '=') { const name = next().v; p++; stmts.push({ set: name, expr: expr(), ln }); }
      else stmts.push({ expr: expr(), ln });
      if (peek().k !== 'nl' && peek().k !== 'eof') throw err(peek().ln, 'expected end of line');
    }
    return stmts;
    function expr() {
      let left = add();
      while (peek().k === '|') {
        p++;
        const tk = expect('id');
        let args = { pos: [], kw: {} };
        if (peek().k === '(') args = callArgs();
        left = { op: tk.v, target: left, args, ln: tk.ln };
      }
      return left;
    }
    function add() { let l = mul(); while (peek().k === '+' || peek().k === '-') { const o = next().k; l = { bin: o, l, r: mul() }; } return l; }
    function mul() { let l = unary(); while (peek().k === '*' || peek().k === '/') { const o = next().k; l = { bin: o, l, r: unary() }; } return l; }
    function unary() { if (peek().k === '-') { p++; return { bin: '*', l: { num: -1 }, r: unary() }; } return primary(); }
    function primary() {
      const tk = next();
      if (tk.k === 'num') return { num: tk.v };
      if (tk.k === 'str') return { str: tk.v };
      if (tk.k === 'id') { if (peek().k === '(') return { call: tk.v, args: callArgs(), ln: tk.ln }; return { ref: tk.v, ln: tk.ln }; }
      if (tk.k === '(' || tk.k === '[') {
        const close = tk.k === '(' ? ')' : ']', items = [];
        while (peek().k !== close) { items.push(expr()); if (peek().k === ',') p++; else break; }
        expect(close);
        if (tk.k === '(' && items.length === 1) return items[0];
        return { list: items };
      }
      throw err(tk.ln, `unexpected "${tk.v !== undefined ? tk.v : tk.k}"`);
    }
    function callArgs() {
      expect('('); const pos = [], kw = {};
      while (peek().k !== ')') {
        if (peek().k === 'id' && T[p + 1].k === '=') { const k = next().v; p++; kw[k] = expr(); } else pos.push(expr());
        if (peek().k === ',') p++; else break;
      }
      expect(')');
      return { pos, kw };
    }
  }
  // JSON ops -> the same statements. Agents that prefer structured output can send:
  // [{"set":"h","value":0.9}, {"name":"post","prim":["cyl",0.03,0.9,{"segs":10}],"ops":[["mat","brass"],["move",0,0,0]]}]
  function fromJSON(ops) {
    const val = (x) => (Array.isArray(x) ? { list: x.map(val) } : typeof x === 'number' ? { num: x } : typeof x === 'string' ? { str: x } : x && x.ref ? { ref: x.ref } : x && x.prim ? chain(x) : (() => { throw new Error('json: bad value ' + JSON.stringify(x)); })());
    const callOf = (arr) => {
      const a = arr.slice(1), kw = {};
      if (a.length && a[a.length - 1] && typeof a[a.length - 1] === 'object' && !Array.isArray(a[a.length - 1]) && !a[a.length - 1].ref && !a[a.length - 1].prim) Object.entries(a.pop()).forEach(([k, x]) => (kw[k] = val(x)));
      return { name: arr[0], args: { pos: a.map(val), kw } };
    };
    function chain(s) {
      const c = callOf(s.prim);
      let e = { call: c.name, args: c.args };
      for (const o of s.ops || []) { const oc = callOf(o); e = { op: oc.name, target: e, args: oc.args }; }
      return e;
    }
    return ops.map((s, i) => (s.value !== undefined ? { set: s.set, expr: val(s.value), ln: i + 1 } : s.del ? { expr: { call: 'del', args: { pos: [{ str: s.del }], kw: {} } }, ln: i + 1 } : { set: s.name, expr: chain(s), ln: i + 1 }));
  }

  /* ================= built-ins ================= */
  const num = (x, d) => (x === undefined ? d : +x);
  const isMesh = (x) => x instanceof Mesh;
  const asMesh = (x, what) => {
    if (isMesh(x)) return x;
    if (Array.isArray(x) && x.every(isMesh)) return union(x);
    throw new Error(`${what}: expected a mesh`);
  };
  const vec3 = (a, kw, d) => (Array.isArray(a[0]) ? a[0].map(Number) : [num(a[0], num(kw.x, d)), num(a[1], num(kw.y, d)), num(a[2], num(kw.z, d))]);

  const PRIMS = {
    box: (a, kw) => { const sx = num(a[0], 1), sy = num(a[1], sx), sz = num(a[2], sx), y0 = num(kw.y0, 0); return prism([[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]], sy, y0); },
    cyl: (a, kw) => { const r = num(a[0], 0.5), h = num(a[1], 1), y0 = num(kw.y0, 0); return lathe([[r, y0], [r, y0 + h]], num(kw.segs, 12)); },
    cone: (a, kw) => { const r0 = num(a[0], 0.5), r1 = num(a[1], 0), h = num(a[2], 1), y0 = num(kw.y0, 0); return lathe([[r0, y0], [r1, y0 + h]], num(kw.segs, 12)); },
    sphere: (a, kw) => {
      const r = num(a[0], 0.5), y0 = num(kw.y0, 0), segs = num(kw.segs, 12), rings = Math.max(2, Math.round(num(kw.rings, Math.max(4, segs / 2)))), prof = [];
      for (let i = 0; i <= rings; i++) { const ph = (Math.PI * i) / rings; prof.push([r * Math.sin(ph), y0 + r - r * Math.cos(ph)]); }
      prof[0][0] = 0; prof[rings][0] = 0;
      return lathe(prof, segs);
    },
    torus: (a, kw) => {
      const R = num(a[0], 0.4), r = num(a[1], 0.1), y0 = num(kw.y0, 0), n = Math.max(3, Math.round(num(kw.tsegs, 8))), prof = [];
      for (let i = 0; i < n; i++) { const ph = (2 * Math.PI * i) / n; prof.push([R + r * Math.cos(ph), y0 + r + r * Math.sin(ph)]); }
      return lathe(prof, num(kw.segs, 16), true);
    },
    revolve: (a, kw) => lathe(a[0], num(kw.segs, 16)),
    extrude: (a, kw) => prism(a[0], num(a[1], 0.1), num(kw.y0, 0)),
    tube: (a, kw) => tube(a[0], num(a[1], num(kw.r, 0.03)), num(kw.segs, 8)),
    // game-aware: a sagging rope between two posts len apart, centred on x=0, hanging from y=0
    rope: (a, kw) => {
      const len = num(a[0], 2), sag = num(a[1], 0.15), r = num(a[2], 0.03), n = Math.max(2, Math.round(num(kw.n, 12))), path = [];
      for (let i = 0; i <= n; i++) { const x = -len / 2 + (len * i) / n, u = (2 * x) / len; path.push([x, -sag * (1 - u * u), 0]); }
      return tube(path, r, num(kw.segs, 8));
    },
  };
  const OPS = {
    move: (m, a, kw) => { const [x, y, z] = vec3(a, kw, 0); return affine(m, [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); },
    rot: (m, a, kw) => { const [x, y, z] = vec3(a, kw, 0); return affine(m, rotMatrix(x, y, z)); },
    scale: (m, a, kw) => { const sx = num(a[0], 1), sy = num(a[1], sx), sz = num(a[2], sx); if (Math.abs(sx * sy * sz) < EPS) throw new Error('scale: zero'); return affine(m, [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0]); },
    mirror: (m, a) => { const ax = String(a[0] || 'x'); const s = [ax === 'x' ? -1 : 1, ax === 'y' ? -1 : 1, ax === 'z' ? -1 : 1]; return affine(m, [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0]); },
    sym: (m, a) => union([m, OPS.mirror(m, a)]),
    add: (m, a) => union([m, ...a.map((x) => asMesh(x, 'add'))]),
    array: (m, a, kw) => { const n = Math.max(1, Math.round(num(a[0], 2))); const [dx, dy, dz] = [num(a[1], num(kw.dx, 0)), num(a[2], num(kw.dy, 0)), num(a[3], num(kw.dz, 0))]; const L = []; for (let i = 0; i < n; i++) L.push(OPS.move(m, [dx * i, dy * i, dz * i], {})); return union(L); },
    radial: (m, a, kw) => { const n = Math.max(1, Math.round(num(a[0], 4))), r = num(kw.r, num(a[1], 0)); const L = []; for (let i = 0; i < n; i++) L.push(OPS.rot(OPS.move(m, [r, 0, 0], {}), [0, (360 * i) / n, 0], {})); return union(L); },
    taper: (m, a) => {
      const k = num(a[0], 0.5), bb = bbox(m), h = bb.size[1] || 1, v = m.v.slice();
      for (let i = 0; i < v.length; i += 3) { const s = 1 + (k - 1) * ((v[i + 1] - bb.lo[1]) / h); v[i] *= s; v[i + 2] *= s; }
      return new Mesh(v, m.t, m.m);
    },
    on: (m, a) => { const base = bbox(asMesh(a[0], 'on')), me = bbox(m); return OPS.move(m, [0, base.hi[1] - me.lo[1], 0], {}); },
    center: (m) => { const bb = bbox(m); return OPS.move(m, [-(bb.lo[0] + bb.hi[0]) / 2, -bb.lo[1], -(bb.lo[2] + bb.hi[2]) / 2], {}); },
    mat: (m, a, kw) => {
      const key = matKey(a[0] !== undefined ? a[0] : kw.color, kw.em);
      const faces = kw.faces, mm = m.m.slice();
      for (let i = 0; i < m.nt; i++) {
        if (faces && faces !== 'all' && tagOf(triNormal(m.v, m.t[i * 3], m.t[i * 3 + 1], m.t[i * 3 + 2])[1]) !== faces) continue;
        mm[i] = key;
      }
      return new Mesh(m.v, m.t, mm);
    },
  };
  const MATH = { sin: (x) => Math.sin(x * D2R), cos: (x) => Math.cos(x * D2R), sqrt: Math.sqrt, abs: Math.abs, min: Math.min, max: Math.max, floor: Math.floor, round: Math.round, pow: Math.pow };

  /* ================= session (the 4 agent tools) ================= */
  function create(opts = {}) {
    let state = { vars: {}, parts: {}, order: [] };
    const history = [], checkpoints = {};
    const budget = opts.triBudget || 1500;
    let rev = 0;

    function evaluate(node, S) {
      if (node.num !== undefined) return node.num;
      if (node.str !== undefined) return node.str;
      if (node.list) return node.list.map((x) => evaluate(x, S));
      if (node.ref !== undefined) {
        if (node.ref in S.vars) return S.vars[node.ref];
        if (node.ref in S.parts) return S.parts[node.ref];
        if (node.ref === 'pi') return Math.PI;
        throw err(node.ln, `unknown name "${node.ref}"`);
      }
      if (node.bin) {
        const l = evaluate(node.l, S), r = evaluate(node.r, S);
        if (typeof l !== 'number' || typeof r !== 'number') throw new Error('arithmetic needs numbers');
        return node.bin === '+' ? l + r : node.bin === '-' ? l - r : node.bin === '*' ? l * r : l / r;
      }
      const ev = (args) => { const pos = args.pos.map((x) => evaluate(x, S)), kw = {}; for (const k in args.kw) kw[k] = evaluate(args.kw[k], S); return [pos, kw]; };
      if (node.call) {
        const [pos, kw] = ev(node.args);
        try {
          if (PRIMS[node.call]) return PRIMS[node.call](pos, kw);
          if (MATH[node.call]) return MATH[node.call](...pos);
          if (node.call === 'del') { for (const n of pos) { delete S.parts[n]; S.order = S.order.filter((x) => x !== n); } return null; }
          if (node.call === 'union') return union(pos.flat().map((x) => asMesh(x, 'union')));
        } catch (e) { throw node.ln && !e.line ? err(node.ln, e.message) : e; }
        throw err(node.ln, `unknown function "${node.call}". Primitives: ${Object.keys(PRIMS).join(', ')}`);
      }
      if (node.op) {
        const target = asMesh(evaluate(node.target, S), node.op);
        if (!OPS[node.op]) throw err(node.ln, `unknown op "${node.op}". Ops: ${Object.keys(OPS).join(', ')}`);
        const [pos, kw] = ev(node.args);
        try { return OPS[node.op](target, pos, kw); } catch (e) { throw node.ln && !e.line ? err(node.ln, e.message) : e; }
      }
      throw new Error('bad node');
    }
    function snapshot() { return { vars: Object.assign({}, state.vars), parts: Object.assign({}, state.parts), order: state.order.slice() }; }

    // eval(code | jsonOps, {strict}) -> { ok, text, parts, ms }
    function evalTool(code, o = {}) {
      const strict = o.strict !== false, t0 = now();
      const before = snapshot(), S = snapshot(), touched = [];
      try {
        const stmts = typeof code === 'string' ? parse(code) : fromJSON(code);
        for (const s of stmts) {
          const val = evaluate(s.expr, S);
          if (!s.set) continue;
          if (isMesh(val) || (Array.isArray(val) && val.length && val.every(isMesh))) {
            const me = asMesh(val, s.set);
            if (s.set[0] === '_') { S.vars[s.set] = me; continue; }
            if (strict) {
              const a = analyze(me);
              if (!a.WT) throw err(s.ln, `${s.set} is not watertight (B=${a.B} NM=${a.NM}); rolled back`);
            }
            if (!(s.set in S.parts)) S.order.push(s.set);
            S.parts[s.set] = me; touched.push(s.set);
          } else S.vars[s.set] = val;
        }
      } catch (e) {
        const ms = now() - t0;
        if (!strict) state = S;
        return { ok: false, error: e.message, line: e.line || null, text: `ERR [${ms.toFixed(2)}ms] ${e.message}${strict ? '\n(state unchanged)' : ''}`, ms };
      }
      history.push(before); state = S; rev++;
      const ms = now() - t0;
      return Object.assign({ ok: true, ms }, report(before, touched, ms));
    }
    function report(before, touched, ms) {
      const lines = [], warn = [];
      let tris = 0;
      for (const n of state.order) {
        const a = analyze(state.parts[n]); tris += a.T;
        if (touched.includes(n) || state.order.length <= 6) lines.push(line(n, a));
        if (a.degenerate) warn.push(`${n}: ${a.degenerate} zero-area triangles`);
      }
      const diff = [];
      for (const n of state.order) if (!(n in before.parts)) diff.push('+' + n); else if (before.parts[n] !== state.parts[n]) diff.push('~' + n);
      for (const n of before.order) if (!(n in state.parts)) diff.push('-' + n);
      if (tris > budget) warn.push(`triangle budget: ${tris} > ${budget}`);
      const text = [`OK [${ms.toFixed(2)}ms] rev=${rev} parts=${state.order.length} tris=${tris}`, ...lines, diff.length ? 'diff: ' + diff.join(' ') : 'diff: none', ...warn.map((w) => 'warn: ' + w)].join('\n');
      return { text, parts: state.order.slice(), tris, warnings: warn };
    }
    // inspect({part, lint, fit:[w,h,d]})
    function inspectTool(o = {}) {
      if (o.part) {
        const me = state.parts[o.part];
        if (!me) return { ok: false, text: `no part "${o.part}". Parts: ${state.order.join(', ') || '(none)'}` };
        const a = analyze(me), tags = { top: 0, bottom: 0, side: 0 };
        for (let i = 0; i < me.nt; i++) tags[tagOf(triNormal(me.v, me.t[i * 3], me.t[i * 3 + 1], me.t[i * 3 + 2])[1])]++;
        const mats = {};
        for (const k of me.m) mats[k] = (mats[k] || 0) + 1;
        return { ok: true, analysis: a, text: line(o.part, a) + `\n  bbox=[${a.bbox.lo.map(f3)}]..[${a.bbox.hi.map(f3)}] tags: top(${tags.top}) bottom(${tags.bottom}) side(${tags.side})\n  mats: ` + Object.entries(mats).map(([k, c]) => `${k.replace('|0', '')}(${c})`).join(' ') };
      }
      const out = [], all = state.order.map((n) => [n, analyze(state.parts[n])]);
      if (o.lint || o.fit) {
        // floating: a part whose box touches neither the ground (y=0) nor any other part's box
        const gap = 0.002;
        for (const [n, a] of all) {
          const grounded = a.bbox.lo[1] <= gap;
          const touching = all.some(([m, b]) => m !== n && a.bbox.lo.every((lo, k) => lo <= b.bbox.hi[k] + gap) && a.bbox.hi.every((hi, k) => hi >= b.bbox.lo[k] - gap));
          if (!grounded && !touching) out.push(`FLOATING ${n} (lowest point y=${f3(a.bbox.lo[1])})`);
          if (Math.min(...a.bbox.size) < 0.003) out.push(`THIN ${n} (min size ${f3(Math.min(...a.bbox.size))} m)`);
          if (!a.WT) out.push(`OPEN ${n} B=${a.B} NM=${a.NM}`);
          if (a.vol < 0) out.push(`INSIDE_OUT ${n}`);
        }
        const tris = all.reduce((s, [, a]) => s + a.T, 0);
        if (tris > budget) out.push(`OVER_BUDGET ${tris} > ${budget} tris`);
        if (o.fit && all.length) {
          const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
          for (const [, a] of all) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a.bbox.lo[k]); hi[k] = Math.max(hi[k], a.bbox.hi[k]); }
          const size = hi.map((h, k) => h - lo[k]), lim = o.fit;
          if (size[0] > lim[0] + 1e-6 || size[1] > lim[1] + 1e-6 || size[2] > lim[2] + 1e-6) out.push(`NO_FIT size=[${size.map(f3)}] > fit=[${lim.map(f3)}]`);
          else out.push(`FITS size=[${size.map(f3)}] within [${lim.map(f3)}]`);
        }
        return { ok: !out.some((l) => !l.startsWith('FITS')), issues: out, text: out.length ? out.join('\n') : 'lint: clean' };
      }
      return { ok: true, text: [`rev=${rev} parts=${all.length}`, ...all.map(([n, a]) => line(n, a))].join('\n'), parts: all.map(([n, a]) => ({ name: n, ...a })) };
    }
    // tx({action:'checkpoint'|'rollback'|'undo'|'reset', tag})
    function txTool(o = {}) {
      const a = o.action;
      if (a === 'checkpoint') { checkpoints[o.tag || 'default'] = snapshot(); return { ok: true, text: `checkpoint ${o.tag || 'default'} at rev=${rev}` }; }
      if (a === 'rollback') { const c = checkpoints[o.tag || 'default']; if (!c) return { ok: false, text: `no checkpoint "${o.tag || 'default'}"` }; history.push(snapshot()); state = { vars: Object.assign({}, c.vars), parts: Object.assign({}, c.parts), order: c.order.slice() }; rev++; return { ok: true, text: `rolled back to ${o.tag || 'default'}; parts=${state.order.length}` }; }
      if (a === 'undo') { if (!history.length) return { ok: false, text: 'nothing to undo' }; state = history.pop(); rev++; return { ok: true, text: `undone; parts=${state.order.length}` }; }
      if (a === 'reset') { history.push(snapshot()); state = { vars: {}, parts: {}, order: [] }; rev++; return { ok: true, text: 'reset' }; }
      return { ok: false, text: 'tx action must be checkpoint, rollback, undo or reset' };
    }
    // export({format:'glb'|'obj'|'json', parts:[...]})
    function exportTool(o = {}) {
      const names = (o.parts || state.order).filter((n) => state.parts[n]);
      const list = names.map((n) => [n, state.parts[n]]);
      const fmt = o.format || 'glb';
      if (fmt === 'glb') return { ok: true, bytes: toGLB(list), text: `glb parts=${names.length}` };
      if (fmt === 'obj') return { ok: true, string: toOBJ(list), text: `obj parts=${names.length}` };
      if (fmt === 'json') return { ok: true, json: list.map(([n, m]) => ({ name: n, v: m.v, t: m.t, m: m.m })), text: `json parts=${names.length}` };
      return { ok: false, text: 'format must be glb, obj or json' };
    }
    return {
      eval: evalTool, inspect: inspectTool, tx: txTool, export: exportTool,
      get parts() { return state.parts; }, get order() { return state.order.slice(); }, get rev() { return rev; },
    };
  }
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  /* ================= exporters ================= */
  function flatTris(me) {
    // non-indexed, face normals, grouped by material
    const groups = new Map();
    for (let i = 0; i < me.nt; i++) {
      const a = me.t[i * 3], b = me.t[i * 3 + 1], c = me.t[i * 3 + 2];
      const n = triNormal(me.v, a, b, c);
      if (n[3] < 1e-12) continue;
      let g = groups.get(me.m[i]);
      if (!g) groups.set(me.m[i], (g = { p: [], n: [] }));
      for (const k of [a, b, c]) { g.p.push(me.v[k * 3], me.v[k * 3 + 1], me.v[k * 3 + 2]); g.n.push(n[0], n[1], n[2]); }
    }
    return groups;
  }
  function toOBJ(list) {
    const out = ['# Prop Forge OBJ (Y-up, metres)'];
    let base = 1;
    for (const [name, me] of list) {
      out.push('o ' + name);
      for (let i = 0; i < me.v.length; i += 3) out.push(`v ${me.v[i]} ${me.v[i + 1]} ${me.v[i + 2]}`);
      for (let i = 0; i < me.t.length; i += 3) out.push(`f ${me.t[i] + base} ${me.t[i + 1] + base} ${me.t[i + 2] + base}`);
      base += me.nv;
    }
    return out.join('\n') + '\n';
  }
  function toGLB(list) {
    const bufs = [], bufferViews = [], accessors = [], meshes = [], nodes = [], materials = [], matIndex = new Map();
    let off = 0;
    const pushF32 = (arr, target, minmax) => {
      const f = new Float32Array(arr), bytes = new Uint8Array(f.buffer);
      bufs.push(bytes); bufferViews.push({ buffer: 0, byteOffset: off, byteLength: bytes.length, target }); off += bytes.length;
      const acc = { bufferView: bufferViews.length - 1, componentType: 5126, count: arr.length / 3, type: 'VEC3' };
      if (minmax) {
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], f[i + k]); hi[k] = Math.max(hi[k], f[i + k]); }
        acc.min = lo; acc.max = hi;
      }
      accessors.push(acc); return accessors.length - 1;
    };
    let usesStrength = false;
    const matFor = (key) => {
      if (matIndex.has(key)) return matIndex.get(key);
      const m = parseMat(key), c = m.rgb.map(lin);
      const mat = { name: m.hex + (m.em ? '_glow' : ''), pbrMetallicRoughness: { baseColorFactor: [...c, 1], metallicFactor: 0, roughnessFactor: 0.7 } };
      if (m.em > 0) {
        mat.emissiveFactor = c;
        if (m.em > 1) { mat.extensions = { KHR_materials_emissive_strength: { emissiveStrength: m.em } }; usesStrength = true; }
      }
      materials.push(mat); matIndex.set(key, materials.length - 1); return materials.length - 1;
    };
    for (const [name, me] of list) {
      const prims = [];
      for (const [key, g] of flatTris(me)) prims.push({ attributes: { POSITION: pushF32(g.p, 34962, true), NORMAL: pushF32(g.n, 34962) }, material: matFor(key), mode: 4 });
      meshes.push({ name, primitives: prims }); nodes.push({ name, mesh: meshes.length - 1 });
    }
    const gltf = { asset: { version: '2.0', generator: 'Prop Forge (Last Call)' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors, bufferViews, buffers: [{ byteLength: off }] };
    if (usesStrength) gltf.extensionsUsed = ['KHR_materials_emissive_strength'];
    const enc = new TextEncoder();
    let json = enc.encode(JSON.stringify(gltf));
    const jpad = (4 - (json.length % 4)) % 4, bpad = (4 - (off % 4)) % 4;
    const total = 12 + 8 + json.length + jpad + 8 + off + bpad;
    const out = new Uint8Array(total), dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, json.length + jpad, true); dv.setUint32(16, 0x4e4f534a, true);
    out.set(json, 20); for (let i = 0; i < jpad; i++) out[20 + json.length + i] = 0x20;
    let p = 20 + json.length + jpad;
    dv.setUint32(p, off + bpad, true); dv.setUint32(p + 4, 0x004e4942, true); p += 8;
    for (const b of bufs) { out.set(b, p); p += b.length; }
    return out;
  }

  /* ================= game adapter ================= */
  // Write a compiled prop into Last Call's static geometry builders (R3.GB): lit triangles into
  // `lit`, glowing triangles into `glow`. `e` is a THREE.Matrix4 elements array (column-major),
  // `col(hex)` returns a linear {r,g,b}. Positions and face normals go in pre-transformed.
  function toBuilders(parts, lit, glow, e, room, col) {
    let n = 0;
    const P = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const cache = {};
    for (const me of parts) {
      for (let i = 0; i < me.nt; i++) {
        for (let k = 0; k < 3; k++) {
          const j = me.t[i * 3 + k] * 3, x = me.v[j], y = me.v[j + 1], z = me.v[j + 2];
          P[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
          P[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          P[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], wx = P[6] - P[0], wy = P[7] - P[1], wz = P[8] - P[2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const l = Math.hypot(nx, ny, nz);
        if (l < 1e-12) continue;
        nx /= l; ny /= l; nz /= l;
        const key = me.m[i], m = cache[key] || (cache[key] = parseMat(key));
        const c = col(m.hex), gb = m.em > 0 ? glow : lit, k2 = m.em > 0 ? m.em : 1;
        for (let k = 0; k < 3; k++) {
          gb.p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); gb.n.push(nx, ny, nz);
          gb.c.push(c.r * k2, c.g * k2, c.b * k2); gb.r.push(room);
          if (gb.uv) gb.u.push(0, 0);
        }
        n++;
      }
    }
    return n;
  }

  // compile a script once into its named parts (used by the game at boot)
  function compile(code, opts) {
    const s = create(opts), r = s.eval(code);
    if (!r.ok) throw new Error('Prop Forge: ' + r.error);
    return { parts: s.order.map((n) => s.parts[n]), names: s.order, tris: r.tris, ms: r.ms, text: r.text, session: s };
  }

  const SPEC = `Prop Forge pipe language (Y-up, metres, props stand on y=0, x/z centred)
name = prim(args) | op(args) | op ...      lines starting with | continue; # comments; _name = temp (not exported)
scalars: h = 0.9  then use h, + - * /, sin/cos (degrees), sqrt, min, max
prims: box(sx,sy,sz) cyl(r,h,segs=12) cone(r0,r1,h) sphere(r,segs=12,rings=6) torus(R,r,segs=16,tsegs=8)
       revolve([(r,y),...],segs=16) extrude([(x,z),...],h) tube([(x,y,z),...],r) rope(len,sag,r)   all take y0=
ops:   move(x,y,z) rot(rx,ry,rz) scale(s|sx,sy,sz) mirror("x") sym("x") add(mesh,...) array(n,dx,dy,dz)
       radial(n,r=) taper(k) on(part) center() mat("#rrggbb"|swatch, em=glow, faces="top"|"bottom"|"side")
swatches: ${Object.keys(SWATCH).join(' ')}
misc:  del("name") union([a,b])   strict eval rolls back any part that is not watertight`;

  return { create, compile, toBuilders, toGLB, toOBJ, analyze, parse, SPEC, SWATCH, version: '0.1.0' };
});
