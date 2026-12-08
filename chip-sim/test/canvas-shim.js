// Test-only shim: headless SwiftShader can't back a WebGPU canvas swapchain, which kills the device.
// Render into an offscreen texture instead so compute + readback can be verified.
(() => {
  const st = new WeakMap();
  GPUCanvasContext.prototype.configure = function (cfg) { st.set(this, { cfg, tex: null }); };
  GPUCanvasContext.prototype.unconfigure = function () {};
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    const s = st.get(this); const c = this.canvas; const w = Math.max(1, c.width), h = Math.max(1, c.height);
    if (!s.tex || s.tex.width !== w || s.tex.height !== h) { if (s.tex) s.tex.destroy(); s.tex = s.cfg.device.createTexture({ size: [w, h], format: s.cfg.format, usage: (s.cfg.usage || GPUTextureUsage.RENDER_ATTACHMENT) | GPUTextureUsage.RENDER_ATTACHMENT }); }
    return s.tex;
  };
})();
