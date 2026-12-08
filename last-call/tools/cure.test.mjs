// node --test last-call/tools/cure.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PF = require(join(here, '../js/forge/forge.js'));
const PROPS = require(join(here, '../js/forge/props.js'));
const NC = require(join(here, '../js/cure/cure.js'));

const cache = new Map();
function model(name, orient = 'up') {
  const key = name + orient;
  if (!cache.has(key)) {
    const s = PF.create();
    const r = s.eval(PROPS[name].src);
    assert.ok(r.ok, r.text);
    cache.set(key, { M: NC.prepare(s.order.map((n) => s.parts[n]), orient), parts: s.order.map((n) => s.parts[n]) });
  }
  return cache.get(key);
}
const print = (name, st) => { const J = NC.run(NC.job(model(name, st.orient).M, st)); return { J, r: NC.score(J) }; };
const tuned = { exp: 2.0, bottomExp: 12 };
const G = ['F', 'C', 'B', 'A', 'S'];

test('voxelised volume matches the mesh volume', () => {
  for (const name of ['stanchion', 'bar_stool']) {
    const { M, parts } = model(name);
    const { N, g } = NC.fill(M, 0.1);
    const vox = g.reduce((a, b) => a + b, 0) * NC.PX * NC.PX * 0.1;
    // parts do not overlap much in these two props, so the sum of part volumes is close to the union
    const mesh = parts.reduce((s, p) => s + PF.analyze(p).vol, 0) * M.S ** 3;
    assert.ok(Math.abs(vox - mesh) / mesh < 0.12, `${name}: voxels ${vox.toFixed(1)} mm3 vs mesh ${mesh.toFixed(1)} mm3 (N=${N})`);
  }
});

test('cure depth follows the working curve', () => {
  const { Dp, Ec, P } = NC.RESIN;
  assert.equal(NC.cureDepth(Ec / P * 0.9), 0);
  assert.ok(Math.abs(NC.cureDepth(Ec / P * Math.E) - Dp) < 1e-9);
});

test('the grey-resin defaults peel off the plate', () => {
  const { r } = print('stanchion', {});
  assert.equal(r.plateOk, false);
  assert.equal(r.grade, 'F');
});

test('tuned exposure prints the stanchion cleanly', () => {
  const { r } = print('stanchion', tuned);
  assert.ok(r.plateOk);
  assert.ok(r.iou > 0.88, 'iou ' + r.iou);
  assert.equal(r.islands, 0);
});

test('under-exposed layers do not bond', () => {
  const { r } = print('stanchion', { ...tuned, exp: 1.1 });
  assert.ok(NC.cureDepth(1.1) < 0.25);
  assert.ok(r.missPct > 0.4, 'missing ' + r.missPct);
});

test('over-exposure grows bleed monotonically', () => {
  let prev = -1;
  for (const exp of [1.8, 2.6, 3.6, 5]) {
    const { r } = print('cocktail', { ...tuned, exp });
    assert.ok(r.extraPct > prev, `exp ${exp}: extra ${r.extraPct} <= ${prev}`);
    prev = r.extraPct;
  }
});

test('islands fall off without supports and are held with them', () => {
  const bare = print('id_scanner', { ...tuned, orient: 'side' }).r;
  const held = print('id_scanner', { ...tuned, orient: 'side', supports: true }).r;
  assert.ok(bare.islandPx > 1000, 'bare islands ' + bare.islandPx);
  assert.ok(held.islandPx < bare.islandPx / 10, 'held islands ' + held.islandPx);
  assert.ok(held.iou > bare.iou + 0.1);
});

test('every ticket has a winning setup within its time limit', () => {
  const wins = {
    stanchion: { ...tuned },
    cocktail: { ...tuned, exp: 1.7 },
    id_scanner: { ...tuned, orient: 'side', supports: true },
    bar_stool: { ...tuned, orient: 'side', supports: true },
  };
  for (const o of NC.ORDERS) {
    const { r } = print(o.prop, wins[o.prop]);
    assert.ok(G.indexOf(r.grade) >= G.indexOf(o.pass), `${o.prop}: grade ${r.grade} < ${o.pass}`);
    assert.ok(r.time / 60 <= o.limit, `${o.prop}: ${(r.time / 60).toFixed(1)} min > ${o.limit}`);
  }
});

test('the defaults do not already pass any ticket', () => {
  for (const o of NC.ORDERS) assert.equal(print(o.prop, {}).r.grade, 'F', o.prop);
});

test('printed part exports as GLB at prop scale', () => {
  const { J } = print('stanchion', tuned);
  const me = NC.printedMesh(J);
  assert.ok(me.nt > 1000);
  const ys = me.v.filter((_, i) => i % 3 === 1);
  const h = Math.max(...ys) - Math.min(...ys);
  assert.ok(Math.abs(h - 0.95) < 0.05, 'height ' + h); // the forge stanchion is ~0.95 m tall
  const glb = PF.toGLB([['printed', me]]);
  assert.equal(new TextDecoder().decode(glb.slice(0, 4)), 'glTF');
});
