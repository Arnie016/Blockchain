// node --test last-call/tools/forge.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PF = require(join(here, '../js/forge/forge.js'));
const PROPS = require(join(here, '../js/forge/props.js'));

test('every kit prop compiles watertight, inside its footprint and the triangle budget', () => {
  for (const [name, p] of Object.entries(PROPS)) {
    const s = PF.create();
    const r = s.eval(p.src);
    assert.ok(r.ok, `${name}: ${r.text}`);
    for (const n of s.order) {
      const a = PF.analyze(s.parts[n]);
      assert.ok(a.WT, `${name}.${n} not watertight`);
      assert.ok(a.vol > 0, `${name}.${n} inside out`);
      assert.equal(a.degenerate, 0, `${name}.${n} has zero-area triangles`);
    }
    const lint = s.inspect({ lint: true, fit: p.fit });
    assert.ok(lint.ok, `${name}: ${lint.text}`);
    assert.match(lint.text, /FITS/);
  }
});

test('primitives: volume and topology match the maths', () => {
  const s = PF.create();
  assert.ok(s.eval('b = box(2, 3, 4)\nc = cyl(1, 2, segs=64)\nt = torus(1, 0.2, segs=48, tsegs=24)\ns = sphere(1, segs=48, rings=24)').ok);
  const A = (n) => PF.analyze(s.parts[n]);
  assert.ok(Math.abs(A('b').vol - 24) < 1e-9);
  assert.ok(Math.abs(A('c').vol - 2 * Math.PI) / (2 * Math.PI) < 0.01);
  assert.ok(Math.abs(A('s').vol - (4 / 3) * Math.PI) / ((4 / 3) * Math.PI) < 0.02);
  assert.equal(A('t').g, 1);
  assert.equal(A('b').g, 0);
  assert.deepEqual(A('b').bbox.lo.map((x) => +x.toFixed(6)), [-1, 0, -2]);
});

test('mirror keeps outward winding; extrude handles concave outlines', () => {
  const s = PF.create();
  const r = s.eval('a = box(1, 1, 1) | move(2, 0, 0) | mirror("x")\nl = extrude([(0,0), (2,0), (2,0.5), (0.5,0.5), (0.5,2), (0,2)], 0.3)');
  assert.ok(r.ok, r.text);
  assert.ok(PF.analyze(s.parts.a).vol > 0);
  const L = PF.analyze(s.parts.l);
  assert.ok(L.WT);
  assert.ok(Math.abs(L.vol - 0.3 * (2 * 0.5 + 0.5 * 1.5)) < 1e-9);
});

test('strict eval is all-or-nothing and reports the line', () => {
  const s = PF.create();
  assert.ok(s.eval('a = box(1)').ok);
  const r = s.eval('b = box(1)\nc = bogus(2)');
  assert.equal(r.ok, false);
  assert.equal(r.line, 2);
  assert.deepEqual(s.order, ['a']);
  const r2 = s.eval('d = box(1) | mat("not-a-colour")');
  assert.equal(r2.ok, false);
  assert.match(r2.error, /line 1/);
});

test('tx: checkpoint, rollback, undo, reset', () => {
  const s = PF.create();
  s.eval('a = box(1)');
  s.tx({ action: 'checkpoint', tag: 'v1' });
  s.eval('b = cyl(0.2, 1)');
  assert.deepEqual(s.order, ['a', 'b']);
  s.tx({ action: 'rollback', tag: 'v1' });
  assert.deepEqual(s.order, ['a']);
  s.tx({ action: 'undo' });
  assert.deepEqual(s.order, ['a', 'b']);
  s.tx({ action: 'reset' });
  assert.deepEqual(s.order, []);
});

test('JSON ops give the same geometry as the pipe language', () => {
  const a = PF.create(), b = PF.create();
  a.eval('h = 0.9\npost = cyl(0.03, h, segs=10) | mat("brass") | move(1, 0, 0)');
  const r = b.eval([{ set: 'h', value: 0.9 }, { name: 'post', prim: ['cyl', 0.03, { ref: 'h' }, { segs: 10 }], ops: [['mat', 'brass'], ['move', 1, 0, 0]] }]);
  assert.ok(r.ok, r.text);
  assert.deepEqual(a.parts.post.v, b.parts.post.v);
  assert.deepEqual(a.parts.post.m, b.parts.post.m);
});

test('lint catches floating parts and the triangle budget', () => {
  const s = PF.create({ triBudget: 50 });
  s.eval('ground = box(1, 0.1, 1)\nballoon = sphere(0.1) | move(0, 2, 0)');
  const l = s.inspect({ lint: true });
  assert.equal(l.ok, false);
  assert.match(l.text, /FLOATING balloon/);
  assert.match(l.text, /OVER_BUDGET/);
});

test('GLB export has a valid header, chunks and one node per part', () => {
  const s = PF.create();
  s.eval(PROPS.id_scanner.src);
  const glb = s.export({ format: 'glb' }).bytes;
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  assert.equal(dv.getUint32(0, true), 0x46546c67);
  assert.equal(dv.getUint32(8, true), glb.length);
  const jlen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + jlen)));
  assert.deepEqual(json.nodes.map((n) => n.name), s.order);
  assert.ok(json.extensionsUsed.includes('KHR_materials_emissive_strength'));
  assert.equal(glb.length % 4, 0);
});

test('MCP server answers initialize, tools/list and a tools/call round trip', async () => {
  const p = spawn(process.execPath, [join(here, 'forge-mcp.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = [];
  p.stdout.on('data', (d) => lines.push(...d.toString().trim().split('\n')));
  const msgs = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'eval', arguments: { prop: 'stanchion' } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'inspect', arguments: { lint: true, fit: [0.4, 1, 0.4] } } },
  ];
  for (const m of msgs) p.stdin.write(JSON.stringify(m) + '\n');
  await new Promise((r) => setTimeout(r, 600));
  p.kill();
  const res = lines.map((l) => JSON.parse(l));
  assert.equal(res.find((r) => r.id === 1).result.serverInfo.name, 'prop-forge');
  assert.deepEqual(res.find((r) => r.id === 2).result.tools.map((t) => t.name), ['eval', 'inspect', 'tx', 'export']);
  assert.match(res.find((r) => r.id === 3).result.content[0].text, /^OK .*parts=4/);
  assert.match(res.find((r) => r.id === 4).result.content[0].text, /FITS/);
});
