/* Last Call prop kit, written in Prop Forge's pipe language (see js/forge/forge.js, SPEC).
 * Each entry is plain text an agent can read, edit and re-run through PropForge.eval or
 * tools/forge.mjs. `fit` is the footprint the game reserves for it: [width, height, depth] in metres.
 */
(function (root) {
  const PROPS = {
    stanchion: {
      about: 'Brass queue post with a weighted base and ball finial',
      fit: [0.4, 1.0, 0.4],
      src: `# brass queue post
h = 0.95
base = revolve([(0,0), (0.17,0), (0.17,0.022), (0.13,0.04), (0.04,0.065), (0,0.065)], segs=16) | mat("brass")
post = cyl(0.024, h - 0.1, segs=10, y0=0.06) | mat("brass")
collar = cyl(0.036, 0.035, segs=10, y0=h - 0.09) | mat("brass_dark")
finial = sphere(0.045, segs=10, rings=6, y0=h - 0.06) | mat("brass")
`,
    },
    velvet_rope: {
      about: 'Sagging velvet rope with brass end clips, 2.2 m between posts, hung from y=0.82',
      fit: [2.3, 1.0, 0.2],
      src: `# rope between two posts 2.2 m apart
span = 2.2
rope = rope(span - 0.08, 0.14, 0.028, n=14, segs=7) | move(0, 0.82, 0) | mat("velvet")
_clip = cyl(0.03, 0.05, segs=8, y0=-0.025) | rot(0, 0, 90) | mat("brass")
clips = _clip | move(span / 2 - 0.045, 0.82, 0) | sym("x")
`,
    },
    id_scanner: {
      about: 'Door ID scanner on a short stand, screen tilted toward the bouncer, green status light',
      fit: [0.3, 0.3, 0.3],
      src: `# ID scanner that sits on the podium top
foot = box(0.22, 0.02, 0.16) | mat("gunmetal")
neck = cyl(0.014, 0.12, segs=8, y0=0.02) | mat("chrome")
head = box(0.2, 0.14, 0.03, y0=-0.07) | mat("gunmetal")
  | add(box(0.17, 0.105, 0.006, y0=-0.055) | move(0, 0, 0.016) | mat("neon_cyan", em=2.2))
  | add(box(0.12, 0.012, 0.012, y0=-0.07) | move(0, -0.012, 0.016) | mat("black"))
  | rot(-38, 0, 0) | move(0, 0.17, 0)
led = sphere(0.011, segs=8, rings=4) | move(0.085, 0.215, -0.05) | mat("#3cff7a", em=3)
`,
    },
    cocktail: {
      about: 'Flamingo-pink martini with an olive',
      fit: [0.12, 0.15, 0.12],
      src: `# martini glass
glass = revolve([(0,0), (0.035,0), (0.035,0.004), (0.006,0.01), (0.004,0.075), (0.056,0.13), (0.051,0.13), (0.002,0.08), (0,0.08)], segs=14)
  | mat("glass")
drink = cone(0.004, 0.04, 0.04, segs=14, y0=0.083) | mat("flamingo", em=0.9)
olive = sphere(0.009, segs=8, rings=5, y0=0.113) | move(0.012, 0, 0) | mat("#7a9a2a")
pick = cyl(0.0016, 0.07, segs=4, y0=0.09) | rot(0, 0, 25) | move(0.03, 0, 0) | mat("white")
`,
    },
    aframe_sign: {
      about: 'A-frame pavement sign with three neon stripes on both faces',
      fit: [0.7, 0.95, 0.5],
      src: `# A-frame sign for the street
lean = 12
_board = box(0.6, 0.9, 0.03) | mat("chalk")
  | add(box(0.5, 0.05, 0.006, y0=0.66) | move(0, 0, 0.018) | mat("flamingo", em=2))
  | add(box(0.42, 0.04, 0.006, y0=0.54) | move(0, 0, 0.018) | mat("neon_cyan", em=1.8))
  | add(box(0.3, 0.03, 0.006, y0=0.44) | move(0, 0, 0.018) | mat("neon_gold", em=1.5))
  | add(box(0.62, 0.05, 0.04, y0=0.86) | mat("wood"))
front = _board | rot(-lean, 0, 0) | move(0, 0, 0.9 * sin(lean) + 0.01)
back = front | mirror("z")
`,
    },
    bar_stool: {
      about: 'Chrome bar stool with a velvet seat and foot ring (editor only for now)',
      fit: [0.45, 0.8, 0.45],
      src: `# bar stool
base = cyl(0.2, 0.025, segs=14) | mat("chrome")
pole = cyl(0.025, 0.7, segs=8, y0=0.02) | mat("chrome")
ring = torus(0.16, 0.012, segs=14, tsegs=5, y0=0.26) | mat("chrome")
_spoke = box(0.32, 0.015, 0.015, y0=0.265)
spokes = _spoke | add(_spoke | rot(0, 90, 0)) | mat("chrome")
seat = cyl(0.19, 0.07, segs=14, y0=0.72) | taper(0.9) | mat("velvet")
`,
    },
  };
  if (typeof module === 'object' && module.exports) module.exports = PROPS;
  else root.LC_PROPS = PROPS;
})(typeof self !== 'undefined' ? self : this);
