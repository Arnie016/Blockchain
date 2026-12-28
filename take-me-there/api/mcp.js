// The site as a connector for Claude, ChatGPT and other assistants (Model Context Protocol over HTTP).
// It speaks the 2026-07-28 version, where every request stands alone, and the older ones that start with "initialize".
// Open to everyone and read only: no account, no keys, nothing kept between two requests.
const M = require('../lib/mcp.js');
const NEW = '2026-07-28', OLD = ['2025-11-25', '2025-06-18', '2025-03-26'], K = 'io.modelcontextprotocol/', SERVER = { name: 'take-me-there', title: 'Take me there', version: '1.1.0', websiteUrl: M.HOST };
const CAN = { tools: {}, resources: {}, extensions: { [K + 'ui']: { mimeTypes: ['text/html;profile=mcp-app'] } } };
let from = 0, n = 0; const busy = () => { const t = Date.now(); if (t - from > 6e4) { from = t; n = 0; } return ++n > 600; }; // a brake for one machine, far above normal use
// A header may carry a value that is not plain text as =?base64?…?=
const plain = v => { const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v || ''); return m ? Buffer.from(m[1], 'base64').toString('utf8') : v; };

module.exports = async (req, res) => {
  const H = (k, v) => res.setHeader(k, v), send = (code, o) => { res.statusCode = code; if (o === undefined) return res.end(); H('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  H('Access-Control-Allow-Origin', '*'); H('Access-Control-Allow-Methods', 'POST, GET, OPTIONS'); H('Access-Control-Allow-Headers', 'content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, last-event-id'); H('Access-Control-Max-Age', '86400'); H('Cache-Control', 'no-store');
  if (req.method == 'OPTIONS') return send(204);
  if (req.method == 'GET' && /text\/html/.test(req.headers.accept || '')) { H('Location', '/connect'); return send(302); } // a person opened the address in a browser
  if (req.method != 'POST') { H('Allow', 'POST, OPTIONS'); return send(405, { jsonrpc: '2.0', error: { code: -32000, message: 'Send a POST request. This server keeps no stream open.' } }); }
  let b; try { b = req.body; if (typeof b == 'string') b = JSON.parse(b); } catch { return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'This is not valid JSON.' } }); }
  const id = b?.id, bad = (code, num, message, data) => send(code, { jsonrpc: '2.0', id: id ?? null, error: { code: num, message, ...(data ? { data } : {}) } });
  if (!b || typeof b != 'object' || Array.isArray(b) || b.jsonrpc != '2.0' || typeof b.method != 'string' || (id !== undefined && typeof id != 'string' && typeof id != 'number')) return bad(400, -32600, 'Send one JSON-RPC 2.0 request.');
  if (JSON.stringify(b).length > 20000) return bad(413, -32600, 'That request is too long.');
  const set = new URL(req.url, 'http://x').searchParams.get('set') || (/\/mcp\/(\w+)/.exec(req.url) || [])[1] || ''; if (set && !Object.hasOwn(M.SETS, set)) return bad(404, -32600, `There is no such server. There is ${Object.keys(M.SETS).join(', ')}, or /mcp for everything.`);
  const p = b.params && typeof b.params == 'object' ? b.params : {}, meta = p._meta && typeof p._meta == 'object' ? p._meta : {}, head = req.headers['mcp-protocol-version'], ver = meta[K + 'protocolVersion'], modern = ver !== undefined || (head && !OLD.includes(head)) || b.method == 'server/discover';
  if (id === undefined) return send(202); // a note, not a question
  if (modern) {
    const v = ver ?? head; if (v !== undefined && v != NEW) return bad(400, -32022, 'Unsupported protocol version', { supported: [NEW, ...OLD], requested: String(v).slice(0, 40) });
    const need = [['MCP-Protocol-Version', head, ver], ['Mcp-Method', req.headers['mcp-method'], b.method], ...(b.method == 'tools/call' ? [['Mcp-Name', plain(req.headers['mcp-name']), p.name]] : b.method == 'resources/read' ? [['Mcp-Name', plain(req.headers['mcp-name']), p.uri]] : [])];
    for (const [k, h, want] of need) if (h === undefined || h !== want) return bad(400, -32020, h === undefined ? `Header mismatch: ${k} is missing` : `Header mismatch: ${k} header value '${String(h).slice(0, 80)}' does not match body value '${String(want).slice(0, 80)}'`);
  }
  const done = (r, keep) => send(200, { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...r, ...(keep ? { ttlMs: 36e5, cacheScope: 'public' } : {}), _meta: { ...(r._meta || {}), [K + 'serverInfo']: SERVER } } : r });
  if (busy()) return bad(429, -32000, 'Too many requests just now. Try again in a minute.');
  switch (b.method) {
    case 'server/discover': return done({ supportedVersions: [NEW, ...OLD], capabilities: CAN, instructions: M.INSTRUCTIONS }, true);
    case 'initialize': if (modern) break; return done({ protocolVersion: OLD.includes(p.protocolVersion) ? p.protocolVersion : OLD[0], capabilities: CAN, serverInfo: SERVER, instructions: M.INSTRUCTIONS });
    case 'ping': if (modern) break; return done({});
    case 'tools/list': return done({ tools: M.list(set) }, true);
    case 'resources/list': return done({ resources: M.RESOURCES }, true);
    case 'resources/templates/list': return done({ resourceTemplates: [] }, true);
    case 'resources/read': { const r = M.read(p.uri); return r ? done(r, true) : bad(modern ? 400 : 200, modern ? -32602 : -32002, 'There is no such resource.'); }
    case 'tools/call': { const r = await M.call(p.name, p.arguments, set); return r ? done(r) : bad(modern ? 400 : 200, -32602, `Unknown tool: ${String(p.name).slice(0, 60)}`); }
  }
  return bad(modern ? 404 : 200, -32601, 'Method not found');
};
