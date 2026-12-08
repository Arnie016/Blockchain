# Prop Forge

A small, dependency-free low-poly prop modeler that an agent (or a person) drives with a few lines of text. It makes Last Call's queue posts, velvet ropes, door ID scanner, bar cocktails and A-frame sign, and it exports glTF for anything else.

```
# brass queue post
h = 0.95
base = revolve([(0,0), (0.17,0), (0.17,0.022), (0.13,0.04), (0.04,0.065), (0,0.065)], segs=16) | mat("brass")
post = cyl(0.024, h - 0.1, segs=10, y0=0.06) | mat("brass")
finial = sphere(0.045, segs=10, rings=6, y0=h - 0.06) | mat("brass")
```

```
OK [3.01ms] rev=1 parts=3 tris=268
- base: V=66 T=128 WT=ok shells=1 g=0 vol=0.0038 size=[0.34,0.065,0.34] mats=1
...
FITS size=[0.34,0.98,0.34] within [0.4,1,0.4]
```

## Where it lives

| Path | What |
|---|---|
| `js/forge/forge.js` | The engine: parser, generators, watertight/genus analysis, lint, tx, GLB/OBJ export, game adapter. Browser and Node. |
| `js/forge/props.js` | The prop kit as editable scripts, each with a footprint (`fit`). |
| `forge.html` | Editor: script on the left, preview at bouncer scale on the right, lint, `.glb` export. `window.forge` is the same session API for browser agents. |
| `tools/forge.mjs` | CLI: `spec`, `list`, `prop <name>`, `eval <file\|->` with `--out x.glb --obj x.obj --fit w,h,d`. |
| `tools/forge-mcp.mjs` | MCP server over stdio with four tools: `eval`, `inspect`, `tx`, `export`. |
| `tools/forge.test.mjs` | `node --test last-call/tools/forge.test.mjs` |

In the game, `js/r3d-world.js` compiles each kit prop once at load and merges it into the same static geometry builders as the hand-made furniture. Add `?forge=0` to the game URL to see the old primitive props for comparison. `LC.Forge.stats` reports what was placed.

MCP client config:

```json
{ "mcpServers": { "prop-forge": { "command": "node", "args": ["<repo>/last-call/tools/forge-mcp.mjs"] } } }
```

## How an agent should use it

1. Read the spec once (`node tools/forge.mjs spec`, or the `eval` tool description).
2. Write the whole prop in one `eval`. Strict mode rolls the entire call back if anything fails or any part is not watertight, and the error names the line.
3. Read the diff: `WT=ok`, `size=[...]`, `shells`, `g` (genus: a torus is 1).
4. `inspect({lint: true, fit: [w,h,d]})` checks floating parts, paper-thin parts, the triangle budget (1,500 by default) and the footprint the game reserves.
5. Export `.glb`, or add the script to `props.js` and place it in `r3d-world.js` with `placeForged(name, x, y, z, yaw, room)`.

## Where the ideas came from

The design borrows ideas, not code, from **Sculta** (previously named Forma), a Rust headless modeler for agents by wrong-nebula: <https://github.com/wrong-nebula/sculta>. Borrowed: the `name = prim | op | op` pipe style, the four-tool agent surface, strict transactional eval with rollback, compact per-part diagnostics, normal-based face selectors, and a lint pass. The research doc that picked this project listed Forma as MIT; the repository is now GPL-3.0-or-later, so nothing from it is copied or bundled here and its WASM build is not used.

Deliberate differences from Sculta:

- Y-up metres (three.js, glTF and Last Call all use it); props stand on y=0 and are centred on x/z.
- No CSG booleans, bevels or subdivision. A part is a union of closed shells, which is what a game prop needs and keeps the engine at about 700 lines.
- Game-aware pieces: `rope(len, sag, r)`, a triangle budget, a footprint check, and a direct adapter into Last Call's merged static geometry.
- A JSON op list is accepted as well as the text language, for agents that prefer structured output.

## Limits

- Overlapping shells are allowed and not detected, so exports are for rendering, not 3D printing.
- Flat shading only; no UVs or textures.
- Arithmetic covers `+ - * /` and a few math functions; there are no loops or macros (use `array`, `radial`, `sym`).
