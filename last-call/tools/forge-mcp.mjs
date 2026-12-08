#!/usr/bin/env node
// Prop Forge MCP server (stdio, JSON-RPC 2.0, no dependencies). Four tools, like Sculta's:
// eval, inspect, tx, export. Add to an MCP client:
//   { "mcpServers": { "prop-forge": { "command": "node", "args": ["<repo>/last-call/tools/forge-mcp.mjs"] } } }
// Exports are written under ./forge-out/ (relative to the server's working directory) unless a
// path is given; paths are kept inside that folder.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, basename } from 'node:path';
import { createInterface } from 'node:readline';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PF = require(join(here, '../js/forge/forge.js'));
const PROPS = require(join(here, '../js/forge/props.js'));
const OUT = resolve(process.env.PROP_FORGE_OUT || 'forge-out');
const session = PF.create();

const TOOLS = [
  { name: 'eval', description: 'Run Prop Forge pipe code (or a JSON op list) against the session. strict (default true) rolls back the whole call if any part is not watertight. Returns a compact per-part diff.\n' + PF.SPEC,
    inputSchema: { type: 'object', properties: { code: { type: 'string' }, ops: { type: 'array' }, strict: { type: 'boolean' }, prop: { type: 'string', description: 'load a kit prop by name instead: ' + Object.keys(PROPS).join(', ') } } } },
  { name: 'inspect', description: 'Read the scene without changing it: all parts, one part (part), lint for floating/thin/open parts and the triangle budget (lint), or a footprint check (fit: [w,h,d] metres).',
    inputSchema: { type: 'object', properties: { part: { type: 'string' }, lint: { type: 'boolean' }, fit: { type: 'array', items: { type: 'number' } } } } },
  { name: 'tx', description: 'State control: checkpoint (tag), rollback (tag), undo, reset.',
    inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['checkpoint', 'rollback', 'undo', 'reset'] }, tag: { type: 'string' } }, required: ['action'] } },
  { name: 'export', description: 'Write the scene (or listed parts) as .glb (glTF 2.0, Y-up metres) or .obj under the forge-out folder.',
    inputSchema: { type: 'object', properties: { path: { type: 'string' }, parts: { type: 'array', items: { type: 'string' } } }, required: ['path'] } },
];

function call(name, a = {}) {
  if (name === 'eval') {
    if (a.prop) { if (!PROPS[a.prop]) return `no prop "${a.prop}"`; return session.eval(PROPS[a.prop].src, a).text; }
    return session.eval(a.ops || a.code || '', a).text;
  }
  if (name === 'inspect') return session.inspect(a).text;
  if (name === 'tx') return session.tx(a).text;
  if (name === 'export') {
    const file = basename(a.path || 'scene.glb'), fmt = file.endsWith('.obj') ? 'obj' : 'glb';
    mkdirSync(OUT, { recursive: true });
    const r = session.export({ format: fmt, parts: a.parts });
    const p = join(OUT, file);
    writeFileSync(p, fmt === 'glb' ? r.bytes : r.string);
    return `${r.text} -> ${p}`;
  }
  throw new Error('unknown tool ' + name);
}

const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');
createInterface({ input: process.stdin }).on('line', (l) => {
  if (!l.trim()) return;
  let msg;
  try { msg = JSON.parse(l); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
  const { id, method, params } = msg;
  if (id === undefined) return; // notification
  try {
    if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'prop-forge', version: PF.version } } });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      const text = call(params.name, params.arguments);
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: /^ERR/.test(text) } });
    }
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'method not found' } });
  } catch (e) { send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'ERR ' + e.message }], isError: true } }); }
});
