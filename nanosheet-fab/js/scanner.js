/* The EUV scanner: where its parts sit, how the light travels, and the camera that follows it. */
(() => {
const P = [                                           // the path of the light, x y z
  [-6.4, -2.0, 0], [-7.75, -2.75, 0], [-3.5, -0.4, 0], [-1.75, 0.1, 0], [-2.7, 2.15, 0], [-1.05, 1.5, 0], [0.55, 4.15, 0],
  [2.15, 2.3, 0], [0.45, 1.55, 0], [2.3, 0.75, 0], [0.35, -0.05, 0], [2.45, -0.95, 0], [0.75, -1.75, 0], [1.75, -3.55, 0],
];
const R = [.02, 1.35, .05, .5, .62, .55, .6, .52, .5, .56, .6, .66, .8, .16];
const LOSS = [1, .95, .95, .67, .47, .33, .23, .16, .11, .078, .055, .038, .027, .02];
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a), nrm = (a) => { const l = len(a) || 1; return a.map((v) => v / l); }, add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const data = new Float32Array(160);
P.forEach((p, i) => data.set([...p, LOSS[i]], i * 4));
P.forEach((p, i) => { let n = [0, 1, 0]; if (i > 1 && i < 13) n = nrm(add(nrm(sub(P[i - 1], p)), nrm(sub(P[i + 1], p)))); data.set([...n, R[i]], (16 + i) * 4); });
data.set([...nrm(sub(P[2], P[0])), 0], 33 * 4);
const SAY = [
  [0, 'Make the light', 'A laser hits a droplet of molten tin, 50,000 times a second. Each hit makes a flash of plasma many times hotter than the surface of the Sun, and it glows in extreme ultraviolet.'],
  [.25, 'Bounce it off mirrors', 'Nearly everything absorbs this light, even air. So the machine is a vacuum, and it uses mirrors where a camera would use lenses. Each mirror swallows about 30 percent.'],
  [.5, 'Pick up the pattern', 'The mask carries the design for one layer. It reflects light where the pattern is open and absorbs it everywhere else.'],
  [.72, 'Shrink it onto the wafer', 'Six more mirrors shrink the picture and focus it on the wafer, which slides underneath. Only about 2 percent of the light survives the trip.'],
];
const TAGS = [['Tin droplets', [-6.4, -0.6, 0], 0, .3], ['Laser', [-9.2, -3.6, 0], .03, .27], ['Collector mirror', [-7.9, -1.4, 0], .1, .32], ['Mirror', P[3], .3, .5], ['Mask', [.1, 4.3, .4], .46, 1], ['Mirror', P[8], .76, 1], ['Wafer', [2.7, -3.5, .7], .82, 1]];
const at = (u) => { const i = Math.min(12, Math.floor(u)); return mix(P[i], P[i + 1], u - i); };
// when the light reaches each part, timed to the narration: it lingers at the mask
const KEY = [[0, 0], [.07, .9], [.25, 2], [.48, 5.95], [.7, 6.12], [.9, 13], [.92, 14], [1, 14]];
const along = (p) => { let i = 0; while (i < KEY.length - 2 && p > KEY[i + 1][0]) i++; const [a, u] = KEY[i], [b, v] = KEY[i + 1]; return u + (v - u) * Math.min(1, Math.max(0, (p - a) / (b - a))); };
function pose(p, time) {
  const front = along(p);
  const f = at(Math.min(front, 13)), w = ss(.8, .94, p), k0 = 1 - ss(.02, .22, p);
  let tg = add(mix(f, P[0], k0), [0, .1, 0]), dist = 7.2 - .4 * k0;
  tg = mix(tg, [-2.9, .2, 0], w); dist = dist + (25 - dist) * w;
  const scan = Math.sin(time * .8);
  data.set([scan * .5, -scan * .16, Math.floor(time * .1) % 2 * .2, front], 32 * 4); data.set([1, 0, 0, 0], 34 * 4);
  const yaw = .5 - .75 * p + .1 * Math.sin(time * .2);
  const seg = Math.min(12, Math.floor(front)), e = Math.min(1, front - seg);
  return { data, tg, dist, yaw, pitch: .16 + .1 * Math.sin(p * 5), left: LOSS[seg] + (LOSS[Math.min(13, seg + 1)] - LOSS[seg]) * (e > .85 ? (e - .85) / .15 : 0) };
}
Object.assign(NF, { scanner: { pose, SAY, TAGS } });
})();
