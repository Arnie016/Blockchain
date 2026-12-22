/* GPU engine: runs recipe passes on the voxel block, keeps snapshots for scrubbing, renders. */
(() => {
const { NX, NY, NZ, WGSL } = NF;
const BYTES = NX * NY * NZ, SLICE = NX * NZ, MAXSUB = 96;

// colour (linear-ish sRGB picked by eye), metalness, extinction per voxel (999 = solid), roughness, glow
const PAL = {
  1: ['#7c8494', 0, 999, .6], 2: ['#e0708f', 0, 999, .65], 3: ['#d3ecff', 0, .015, .1], 4: ['#17877a', 0, 999, .55],
  5: ['#d8c39a', 0, 999, .7], 6: ['#ef6f34', 0, 999, .35], 7: ['#8757f0', 0, 999, .35], 8: ['#35a853', 0, 999, .4],
  9: ['#d6249f', 0, 999, .45], 10: ['#e0a52e', .8, 999, .34], 11: ['#a7abb4', .9, 999, .3], 12: ['#d8662c', .85, 999, .26],
  13: ['#2f7fe6', 0, 999, .35], 14: ['#3d4358', 0, 999, .6],
};
const lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));

class Engine {
  async init(canvas) {
    if (!navigator.gpu) throw new Error('This browser has no WebGPU.');
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) throw new Error('No graphics adapter was offered. Hardware acceleration may be off.');
    const d = this.d = await ad.requestDevice();
    this.info = [ad.info && ad.info.vendor, ad.info && ad.info.architecture].filter(Boolean).join(' ');
    d.lost.then((i) => { if (i.reason !== 'destroyed') this.onlost && this.onlost(i.message); });
    d.addEventListener('uncapturederror', (e) => console.error('GPU: ' + e.error.message));
    this.canvas = canvas; this.ctx = canvas.getContext('webgpu'); this.fmt = navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({ device: d, format: this.fmt, alphaMode: 'opaque' });
    const U = GPUBufferUsage, buf = (size, usage) => d.createBuffer({ size, usage });
    this.b = {
      A: buf(BYTES, U.STORAGE | U.COPY_SRC | U.COPY_DST), T: buf(BYTES, U.STORAGE | U.COPY_SRC), H: buf(SLICE * 8, U.STORAGE),
      aer: buf(SLICE * 4 * 4, U.STORAGE | U.COPY_DST), op: buf(256 * MAXSUB, U.UNIFORM | U.COPY_DST), brick: buf((NX / 8) * (NY / 8) * (NZ / 8) * 4, U.STORAGE),
      pal: buf(512, U.UNIFORM | U.COPY_DST), view: buf(192, U.UNIFORM | U.COPY_DST), scan: buf(640, U.UNIFORM | U.COPY_DST), post: buf(16, U.UNIFORM | U.COPY_DST),
    };
    d.pushErrorScope('validation');
    const mod = (code, label) => d.createShaderModule({ code, label });
    const C = GPUShaderStage.COMPUTE;
    const opL = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: C, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 112 } }, ...[1, 2, 3].map((binding) => ({ binding, visibility: C, buffer: { type: 'storage' } })), { binding: 4, visibility: C, buffer: { type: 'read-only-storage' } }] });
    const opPL = d.createPipelineLayout({ bindGroupLayouts: [opL] }), ops = mod(WGSL.OPS, 'ops');
    this.p = {};
    for (const e of ['grow', 'iso', 'slab', 'expose', 'dirInit', 'dirStep']) this.p[e] = d.createComputePipeline({ label: e, layout: opPL, compute: { module: ops, entryPoint: e } });
    this.opBG = d.createBindGroup({ layout: opL, entries: [{ binding: 0, resource: { buffer: this.b.op, size: 112 } }, ...['A', 'T', 'H', 'aer'].map((k, i) => ({ binding: i + 1, resource: { buffer: this.b[k] } }))] });
    const auto = (code, label) => d.createComputePipeline({ label, layout: 'auto', compute: { module: mod(code, label), entryPoint: 'main' } });
    const bg = (pipe, res) => d.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: res.map((r, binding) => ({ binding, resource: r })) });
    this.p.brick = auto(WGSL.BRICK, 'brick'); this.p.dens = auto(WGSL.DENS, 'dens'); this.p.mip = auto(WGSL.MIP, 'mip');
    this.dens = d.createTexture({ size: [NX / 2, NY / 2, NZ / 2], dimension: '3d', format: 'rgba8unorm', mipLevelCount: 6, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    const mv = (m) => this.dens.createView({ baseMipLevel: m, mipLevelCount: 1 });
    this.smp = d.createSampler({ addressModeU: 'repeat', addressModeV: 'clamp-to-edge', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.lsmp = d.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.brickBG = bg(this.p.brick, [{ buffer: this.b.A }, { buffer: this.b.brick }]);
    this.densBG = bg(this.p.dens, [{ buffer: this.b.A }, { buffer: this.b.pal }, mv(0)]);
    this.mipBG = [1, 2, 3, 4, 5].map((m) => bg(this.p.mip, [mv(m - 1), mv(m)]));
    const rp = (code, label, format) => { const m = mod(code, label); return d.createRenderPipeline({ label, layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' } }); };
    this.p.voxel = rp(WGSL.VOXEL, 'voxel', 'rgba16float'); this.p.scan = rp(WGSL.SCANNER, 'scanner', 'rgba16float'); this.p.post = rp(WGSL.POST, 'post', this.fmt);
    const err = await d.popErrorScope(); if (err) throw new Error('Shader setup failed: ' + err.message);
    const pal = new Float32Array(128);
    for (const k in PAL) { const [c, metal, ext, rough] = PAL[k]; pal.set([...lin(c), metal], k * 4); pal.set([ext, rough, 0, 0], 64 + k * 4); }
    this.pal = pal; this.xray({});
    this.snaps = new Map(); this.dirty = true; this.frame = 0; this.seq = 0; this.scale = 1; this.F = [0, 0, 0, 0];
    return this;
  }
  // materials to see through: { id: extinction }
  xray(map) {
    const key = JSON.stringify(map); if (key === this.xkey) return; this.xkey = key;
    for (const k in PAL) this.pal[64 + k * 4] = map[k] !== undefined ? map[k] : PAL[k][2];
    this.d.queue.writeBuffer(this.b.pal, 0, this.pal); this.dirty = true;
  }
  aerial(i, map) { this.d.queue.writeBuffer(this.b.aer, i * SLICE * 4, map); }
  clear() { const e = this.d.createCommandEncoder(); e.clearBuffer(this.b.A); this.d.queue.submit([e.finish()]); this.dirty = true; }

  // Run a list of passes, in order, in one submission (at most MAXSUB).
  run(subs) {
    if (!subs.length) return; const { d, b } = this, ab = new ArrayBuffer(256 * subs.length), u = new Uint32Array(ab), i32 = new Int32Array(ab), f = new Float32Array(ab);
    subs.forEach((s, i) => { const o = i * 64, q = s.u; u[o] = q.mat || 0; u[o + 1] = q.tmask || 0; u[o + 2] = q.smask || 0; u[o + 3] = q.parity || 0; i32[o + 4] = q.y0 || 0; i32[o + 5] = q.y1 || 0; u[o + 7] = q.layer || 0; if (q.f) f.set(q.f, o + 8); if (q.rates) f.set(q.rates, o + 12); });
    d.queue.writeBuffer(b.op, 0, ab);
    const e = d.createCommandEncoder(); let pass = null;
    subs.forEach((s, i) => {
      if (!pass) pass = e.beginComputePass();
      pass.setPipeline(this.p[s.pipe]); pass.setBindGroup(0, this.opBG, [i * 256]); pass.dispatchWorkgroups(Math.ceil(s.d[0]), Math.ceil(s.d[1]), Math.ceil(s.d[2]));
      if (s.copy) { pass.end(); pass = null; e.copyBufferToBuffer(b.T, s.copy[0] * SLICE, b.A, s.copy[0] * SLICE, (s.copy[1] - s.copy[0]) * SLICE); }
    });
    if (pass) pass.end(); d.queue.submit([e.finish()]); this.dirty = true;
  }
  snap(k) { let s = this.snaps.get(k); if (!s) { s = this.d.createBuffer({ size: BYTES, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }); this.snaps.set(k, s); } const e = this.d.createCommandEncoder(); e.copyBufferToBuffer(this.b.A, 0, s, 0, BYTES); this.d.queue.submit([e.finish()]); }
  restore(k) { const e = this.d.createCommandEncoder(); e.copyBufferToBuffer(this.snaps.get(k), 0, this.b.A, 0, BYTES); this.d.queue.submit([e.finish()]); this.dirty = true; }
  async read() {
    const st = this.d.createBuffer({ size: BYTES, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), e = this.d.createCommandEncoder();
    e.copyBufferToBuffer(this.b.A, 0, st, 0, BYTES); this.d.queue.submit([e.finish()]); await st.mapAsync(GPUMapMode.READ);
    const v = new Uint8Array(st.getMappedRange().slice(0)); st.destroy(); return v;
  }
  rebuild(e) {
    const p = e.beginComputePass();
    p.setPipeline(this.p.brick); p.setBindGroup(0, this.brickBG); p.dispatchWorkgroups(NX / 32, NY / 32, NZ / 32);
    p.setPipeline(this.p.dens); p.setBindGroup(0, this.densBG); p.dispatchWorkgroups(NX / 8, NY / 8, NZ / 8);
    p.setPipeline(this.p.mip); this.mipBG.forEach((g, i) => { p.setBindGroup(0, g); const s = 2 << (i + 1); p.dispatchWorkgroups(Math.ceil(NX / s / 4), Math.ceil(NY / s / 4), Math.ceil(NZ / s / 4)); });
    p.end();
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(16, Math.round(r.width * dpr)), ch = Math.max(16, Math.round(r.height * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    const w = Math.max(16, Math.round(cw * this.scale)), h = Math.max(16, Math.round(ch * this.scale));
    if (this.acc && this.w === w && this.h === h) return false;
    if (this.acc) this.acc.forEach((t) => t.destroy());
    this.w = w; this.h = h;
    this.acc = [0, 1].map(() => this.d.createTexture({ size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }));
    const G = (pipe, res) => this.d.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: res.map((x, binding) => ({ binding, resource: x })) });
    const B = (k) => ({ buffer: this.b[k] });
    this.vBG = this.acc.map((t) => G(this.p.voxel, [B('view'), B('pal'), B('A'), B('brick'), B('aer'), this.dens.createView(), this.smp, t.createView()]));
    this.sBG = this.acc.map((t) => G(this.p.scan, [B('view'), B('scan'), t.createView()]));
    this.pBG = this.acc.map((t) => G(this.p.post, [t.createView(), this.lsmp, B('post')]));
    this.accN = 0; return true;
  }
  // v: camera and scene description from the UI. Returns false once a still image has converged.
  draw(v) {
    const changed = this.resize() || this.dirty || v.moving; const { d } = this;
    if (changed || v.live) this.accN = 0; else if (this.accN > 40 && !v.fading) return false;
    const blend = changed ? (v.cut || !this.warm ? 1 : v.moving ? 0.75 : 0.45) : v.live ? 0.5 : 1 / (Math.min(this.accN, 39) + 1.6);
    this.accN++; this.warm = true; this.seq++;
    const a = v.aspect = this.w / this.h, t = Math.tan(v.fov / 2), still = !changed && !v.live;
    const j = still || !v.moving ? [(this.halton(this.seq, 2) - .5) * 2 / this.w, (this.halton(this.seq, 3) - .5) * 2 / this.h] : [0, 0];
    const f = new Float32Array(48);
    f.set([...v.eye, 0, ...v.right, t * a, ...v.up, t, ...v.fwd, 0, ...v.r0, v.fog || 4000, ...v.r1, 0, ...v.sun, v.key, ...v.bg, v.dark, ...v.bg2, 0, v.slit || 0, v.uv || 0, v.charge || 0, v.time || 0, ...j, blend, this.seq % 4096, still ? .07 : 0, v.layer || 0, v.far ? 1 : 0, v.resTop || 1e4]);
    d.queue.writeBuffer(this.b.view, 0, f);
    if (v.scan) d.queue.writeBuffer(this.b.scan, 0, v.scan);
    d.queue.writeBuffer(this.b.post, 0, new Float32Array(v.fade || [0, 0, 0, 0]));
    const e = d.createCommandEncoder(); if (this.dirty && !v.scan) { this.rebuild(e); this.dirty = false; } else if (v.scan) this.dirtyLater = true;
    const src = this.F0 = (this.F0 || 0) ^ 1, dst = src ^ 1;
    let p = e.beginRenderPass({ colorAttachments: [{ view: this.acc[dst].createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    if (v.scan) { p.setPipeline(this.p.scan); p.setBindGroup(0, this.sBG[src]); } else { p.setPipeline(this.p.voxel); p.setBindGroup(0, this.vBG[src]); }
    p.draw(3); p.end();
    p = e.beginRenderPass({ colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    p.setPipeline(this.p.post); p.setBindGroup(0, this.pBG[dst]); p.draw(3); p.end();
    d.queue.submit([e.finish()]); return true;
  }
  halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
}
Object.assign(NF, { Engine, PAL, MAXSUB });
})();
