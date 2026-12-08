#!/usr/bin/env node
// Prop Forge CLI: the shell route for agents.
//   node tools/forge.mjs spec
//   node tools/forge.mjs eval <file.forge|-> [--out prop.glb] [--obj prop.obj] [--fit w,h,d] [--loose]
//   node tools/forge.mjs prop <name> [--out prop.glb]        (a prop from js/forge/props.js)
//   node tools/forge.mjs list
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PF = require(join(here, '../js/forge/forge.js'));
const PROPS = require(join(here, '../js/forge/props.js'));

const [cmd, arg, ...rest] = process.argv.slice(2);
const flag = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
const has = (k) => rest.includes(k);

function run(src, fit) {
  const s = PF.create();
  const r = s.eval(src, { strict: !has('--loose') });
  console.log(r.text);
  if (!r.ok) process.exit(1);
  console.log(s.inspect({ lint: true, fit }).text);
  const out = flag('--out'), obj = flag('--obj');
  if (out) { const b = s.export({ format: 'glb' }).bytes; writeFileSync(out, b); console.log(`wrote ${out} (${b.length} bytes)`); }
  if (obj) { writeFileSync(obj, s.export({ format: 'obj' }).string); console.log(`wrote ${obj}`); }
}

if (cmd === 'spec') console.log(PF.SPEC);
else if (cmd === 'list') for (const [k, p] of Object.entries(PROPS)) console.log(`${k.padEnd(12)} ${p.about}`);
else if (cmd === 'prop') {
  const p = PROPS[arg];
  if (!p) { console.error(`no prop "${arg}". Try: ${Object.keys(PROPS).join(', ')}`); process.exit(2); }
  run(p.src, p.fit);
} else if (cmd === 'eval') {
  const src = !arg || arg === '-' ? readFileSync(0, 'utf8') : readFileSync(arg, 'utf8');
  const fit = flag('--fit') ? flag('--fit').split(',').map(Number) : undefined;
  run(src, fit);
} else {
  console.log('usage: forge.mjs spec | list | prop <name> [--out f.glb] | eval <file|-> [--out f.glb] [--obj f.obj] [--fit w,h,d] [--loose]');
  process.exit(cmd ? 2 : 0);
}
