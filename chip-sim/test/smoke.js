// Headless smoke test for chip-sim: checks that the WebGPU compute + readback path
// produces finite, physically sensible numbers. Uses SwiftShader (software WebGPU).
//
//   python3 -m http.server 8765        # from the repo root
//   NODE_PATH=$(npm root -g) node chip-sim/test/smoke.js
//
// Env: URL (default http://127.0.0.1:8765/chip-sim/), CHROME (path to Chrome).
// Headless SwiftShader can't back a WebGPU canvas swapchain (Chrome destroys the
// device), so canvas-shim.js renders to an offscreen texture instead. The shim is
// test-only; the page itself is unchanged.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.env.URL || 'http://127.0.0.1:8765/chip-sim/';
const fail = (m) => { console.error('FAIL', m); process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || undefined,
    headless: true,
    args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text().split('\n')[0]); });
  await page.addInitScript({ content: fs.readFileSync(path.join(__dirname, 'canvas-shim.js'), 'utf8') });
  await page.goto(URL);
  await page.waitForFunction(() => window.__litho, null, { timeout: 15000 });

  const gpu = await page.textContent('#gpuText');
  if (!/^WebGPU/.test(gpu) || /unavailable/.test(gpu)) { fail('WebGPU did not start: ' + gpu); await browser.close(); return; }

  // Stay in plan view so the 3D renderer doesn't dominate software-GPU time.
  const probe = (o) => page.evaluate(async (o) => {
    const L = window.__litho; L.S.view = 'plan'; L.set(o); await L.idle();
    const v = L.S.live; return v ? { fid: v.fid, defects: v.def.total, cd: v.cd } : null;
  }, o);

  const base = await page.evaluate(() => ({ dose: window.__litho.S.dose, focus: window.__litho.S.focus, level: window.__litho.S.level }));
  const rows = [];
  for (const [label, o] of [
    ['nominal', { dose: base.dose, focus: 0 }],
    ['underdose', { dose: base.dose * 0.4, focus: 0 }],
    ['overdose', { dose: base.dose * 2.5, focus: 0 }],
    ['defocus', { dose: base.dose, focus: 120 }],
  ]) {
    const r = await probe(o);
    rows.push({ label, ...o, ...r });
    console.log(label.padEnd(10), JSON.stringify({ dose: +o.dose.toFixed(1), focus: o.focus, fid: r && +r.fid.toFixed(1), defects: r && r.defects, cd: r && r.cd }));
    if (!r || !Number.isFinite(r.fid)) fail(label + ': no finite fidelity from GPU readback');
  }
  const [nom, under, over, defo] = rows;
  if (nom.fid != null) {
    if (!(nom.fid > under.fid)) fail('nominal dose should beat 0.4x dose');
    if (!(nom.fid > over.fid)) fail('nominal dose should beat 2.5x dose');
    if (!(nom.fid >= defo.fid)) fail('in-focus should be at least as good as 120 nm defocus');
  }
  if (errors.length) fail('page errors: ' + [...new Set(errors)].slice(0, 3).join(' | '));
  if (!process.exitCode) console.log('PASS');
  await browser.close();
})();
