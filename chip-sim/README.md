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
