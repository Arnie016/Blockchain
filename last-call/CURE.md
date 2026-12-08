# Night Cure

Print Prop Forge's door kit on the Flamingo's back-room resin printer, before the doors open. Open `night-cure.html`.

A masked resin (MSLA) printer is photolithography stacked a few hundred times. Each layer is a photomask on an LCD. The screen's diffusion blurs it into an aerial image. The resin gels wherever the dose passes a threshold, and the light keeps going into the layers already printed. Night Cure runs that chain on the props Prop Forge writes, so the game is about photons, not modelling:

| Setting | What it trades |
|---|---|
| Exposure per layer | Too little and the cure depth never crosses the layer, so layers peel apart. Too much and the underside of every overhang collects dose from the layers printed after it (bleed). |
| Bottom exposure | The first layer must cure two layer heights deep to grip the plate. The printer ships with grey-resin settings, so the first print is a pink pancake on the film. |
| Layer height | Thinner layers follow the model better but take longer, and their exposure window is narrower. |
| Orientation | Lying a prop on its back halves the layer count, and creates overhangs that start in mid-air. |
| Supports | Auto pillars under every island. They cost nothing in time and are clipped off before scoring. |

Each ticket needs a grade (match to the model on a 0.05 mm reference) within a time limit. QC colours show bleed in gold and missing material in cyan.

## Physics

- Cure depth `Cd = Dp · ln(E / Ec)` (the Jacobs working curve). Dose at depth `d` is `E · I(x,y) · exp(-d / Dp)`.
- `I` is the layer mask through a Gaussian (σ 0.6 px), the same aerial-image step as the chip sim.
- A layer bonds upward only where its cure depth reaches across it. Cured pixels with no bonded path to the plate fall into the vat.
- Game scale: 0.25 mm pixels, minis 24 mm on their longest side, `Dp` 0.3 mm and `Ec` 2 mJ/cm² at 3 mW/cm². That is roughly 2x coarser than a real printer so a mini fits a ~100 px screen.
- The voxeliser counts signed crossings along each pixel column, so Prop Forge's overlapping shells union correctly. (FORGE.md says its exports are "for rendering, not 3D printing"; this is the printing.)

## Files

| Path | What |
|---|---|
| `js/cure/cure.js` | Voxeliser, supports, optics, print steps, scoring, printed-part mesh. Browser and Node, no dependencies. |
| `js/cure/ui.js` | Page: tickets, settings, three.js vat, mask and cure-depth screens, QC receipt, `.glb` export of what actually printed. |
| `night-cure.html` | The page. |
| `tools/cure.test.mjs` | `node --test last-call/tools/cure.test.mjs` |

`window.nightCure` exposes `order(i)`, `set({...})`, `printNow()`, `view({qc, sup})` and `state()` for headless checks and agents.

## Limits

- Not tested on a real GPU, a phone or by a human player. Checked headlessly in Chrome with SwiftShader.
- No peel forces, resin flow, suction cups or shrinkage. Light does not spread sideways with depth.
- Exported `.glb` is a voxel skin at the prop's own scale. It is not merged into Last Call yet.
