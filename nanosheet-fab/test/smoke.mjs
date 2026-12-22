// Builds the transistor in headless Chromium on a software GPU and checks the electrical result.
//   python3 -m http.server 8772              (from the repo root)
//   NODE_PATH=$(npm root -g) node nanosheet-fab/test/smoke.mjs
// Takes about a minute per run: every process step really runs.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const url = process.env.URL || 'http://localhost:8772/nanosheet-fab/index.html';
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,SkiaGraphite', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--disable-gpu-watchdog'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } }), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && /GPU|shader/i.test(m.text())) errors.push(m.text()); });
await page.goto(url);
await page.waitForFunction(() => !document.getElementById('start').disabled || !document.getElementById('none').hidden, null, { timeout: 240000 });
const test = (want) => page.evaluate(async (w) => { if (w) { NF.app.want = { ...NF.DEFAULTS, ...w }; await NF.app.rebuild(); } const r = NF.app.result; return r && { ok: r.ok, short: r.short, ion: r.ion, ioff: r.ioff, Lg: r.Lg, tHk: r.tHk, wrap: r.wrap, sheets: r.sheets }; }, want);
const fail = []; const check = (n, c) => { console.log((c ? 'ok    ' : 'FAIL  ') + n); if (!c) fail.push(n); };
const good = await test(); console.log(good);
check('the default recipe builds a working transistor', good && good.ok);
check('three sheets, each wrapped on every side', good && good.sheets === 3 && good.wrap > .97);
check('gate length lands near the 16 nm that was drawn', good && Math.abs(good.Lg - 16) < 2);
check('insulator is 1.5 nm thick', good && Math.abs(good.tHk - 1.5) < .2);
const miss = await test({ shift: 11 }); console.log(miss);
check('contacts printed 11 nm off target cause a short', miss && miss.short && !miss.ok);
check('no page or GPU errors', !errors.length); errors.slice(0, 3).forEach((e) => console.log('  ', e.slice(0, 300)));
await browser.close(); process.exit(fail.length ? 1 : 0);
