# Nanosheet Fab

A 3D semiconductor process simulator in the browser. Press Start and watch a gate-all-around
nanosheet transistor get built from bare silicon, then switch it on, or change the recipe and see what breaks.

## What is simulated

The device is a repeating block of 192 × 256 × 192 cells, 0.5 nm each (9.4 million cells). Nothing is
drawn by hand: every step is a rule that acts on the material, run as WebGPU compute.

| Step | How it works |
| --- | --- |
| Growth, coating, atomic layer deposition | A front advances into empty cells that touch the right material |
| EUV printing | Abbe imaging of the periodic mask at 13.5 nm and NA 0.55 with defocus, photon counting, acid blur, then a threshold (`js/optics.js`) |
| Plasma etch | Ions fall straight down each column, with a removal rate per material |
| Wet etch and sheet release | Cells of the target material dissolve where they touch empty space |
| Polishing | Everything above a plane is removed |
| Electrical test | The finished cells are read back. Metal is traced for shorts and opens; gate length, wrap and insulator thickness are measured and fed to a compact transistor model (`js/device.js`) |

It is a teaching model. Chemistry, heat, stress and quantum effects are left out, the outer side wall step is
simplified, only n-type devices are made, and the current is a formula, not a transport simulation.
It is not a manufacturing recipe.

## Run it

```sh
python3 -m http.server 8772     # from the repo root
# open http://localhost:8772/nanosheet-fab/
```

Needs WebGPU: Chrome or Edge 113+, Safari 26+, or Firefox 141+ on Windows. No build step and no dependencies.

## Files

- `index.html`: page and styles
- `js/shaders.js`: all WGSL (process passes, voxel renderer, EUV scanner scene)
- `js/recipe.js`: the process flow as data; edit this to change or add steps
- `js/optics.js`: EUV imaging and photon noise
- `js/device.js`: electrical test
- `js/engine.js`: GPU setup, snapshots, drawing
- `js/scanner.js`, `js/ui.js`: light path, story player, camera, experiments
- `test/smoke.mjs`: headless check that the default recipe works and a misaligned one shorts
