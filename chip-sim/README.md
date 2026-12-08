# Yellow Room Lithography (chip-sim)

A single-file WebGPU simulation of semiconductor lithography: mask, EUV exposure, develop, etch and inspect. It has a one-button **Watch** mode, a **How it works** guide and a **Lab** game.

Source: copied from the published artifact "Yellow Room Lithography" (version `1790400076-2581`), with two changes:

- When WebGPU is missing, the no-GPU panel now also checks for WebGL and explains that WebGL can't run the compute steps, with what to do next.
- The no-GPU panel now sits above the Start card instead of overlapping it.

## Run it

It must be served over HTTP (WebGPU needs a secure context; `localhost` counts):

```sh
python3 -m http.server 8000
# open http://localhost:8000/chip-sim/
```

Needs Chrome or Edge 113+, Safari 26+, or Firefox 141+ on Windows, with hardware acceleration on. The only network request is Google Fonts.

## Smoke test

`test/smoke.js` loads the page in headless Chrome on SwiftShader (software WebGPU), runs the real compute and readback, and checks that fidelity is finite and drops when dose or focus moves off nominal.

```sh
python3 -m http.server 8765 &                       # from the repo root
npm i -g playwright                                 # once
NODE_PATH=$(npm root -g) CHROME=/usr/bin/google-chrome node chip-sim/test/smoke.js
```

It takes about 1 to 2 minutes on a CPU. `test/canvas-shim.js` is test-only: headless SwiftShader can't present a WebGPU canvas, and Chrome destroys the device when it tries, so the shim draws to an offscreen texture instead. It doesn't test how the canvas looks.
