/* The process flow, as data. Heights are voxels (2 per nm).
   Every step compiles to a list of small GPU passes, so playing, scrubbing and
   fast-forwarding all run exactly the same simulation.                              */
(() => {
const { NX, NY, NZ } = NF;
const M = { VAC: 0, SI: 1, SIGE: 2, OX: 3, SIN: 4, POLY: 5, RES: 6, EXP: 7, EPI: 8, HFO: 9, GATE: 10, W: 11, CU: 12, CH: 13, HM: 14 };
const bit = (...m) => m.reduce((a, v) => a | (1 << v), 0) >>> 0;
const ALL = 0xFFFE;

const DEFAULTS = { sheets: 3, gate: 16, dose: 100, focus: 0, shift: 0, release: 100, hk: 1.5, seed: 7 };

const LAYERS = (p) => [
  { id: 'sheets', bright: false, rects: [{ x: 48, z: 24, w: 96, h: 26 }, { x: 48, z: 72, w: 96, h: 26 }] },
  { id: 'gates', bright: false, rects: [{ x: 24, z: 48, w: p.gate, h: 96 }, { x: 72, z: 48, w: p.gate, h: 96 }] },
  { id: 'contacts', bright: true, rects: [{ x: 0, z: 24, w: 17, h: 26 }, { x: 0, z: 72, w: 17, h: 26 }, { x: 48, z: 24, w: 17, h: 26 }, { x: 48, z: 72, w: 17, h: 26 }, { x: 24, z: 48, w: 15, h: 15 }, { x: 72, z: 48, w: 15, h: 15 }] },
  { id: 'metal', bright: true, rects: [{ x: 0, z: 48, w: 20, h: 96 }, { x: 48, z: 48, w: 20, h: 96 }] },
];

const TSIGE = 16, TSI = 10, YS = 56, STI = 52;

function build(p) {
  const yT = YS + p.sheets * (TSIGE + TSI);           // top of the top sheet
  const yG = yT + 36, G0 = yG - 10;                   // dummy gate top, final gate top
  const Y1 = G0 + 24, Y2 = Y1 + 28;                   // contact level, copper level
  const steps = []; let top = YS;
  const S = (id, ch, title, text, o, fn) => {
    const subs = []; const st = { id, ch, title, text, subs, ...o, y0: top };
    const push = (pipe, u, d, copy, t) => { if (t !== undefined) top = Math.min(t, NY); subs.push({ pipe, u, d, copy, top }); };
    const slabs = (y0, y1) => [NX / 4 / 4, NZ / 8, Math.ceil((y1 - y0) / 4)];
    const lo = (v) => Math.max(0, v | 0), hi = (v) => Math.min(NY, Math.ceil(v));
    const k = {
      // planar film or fill, rising
      rise(mat, y0, y1, dy = 1) { for (let y = y0; y < y1; y += dy) { const e = Math.min(y + dy, y1); push('slab', { mat, y0: y, y1: e }, slabs(y, e), null, Math.max(top, e)); } },
      fill(mat, y0, y1) { push('slab', { mat, y0, y1 }, slabs(y0, y1), null, Math.max(top, y1)); },
      // polish or strip, falling
      polish(from, to, mask = ALL, dy = 1) { for (let y = from; y > to; y -= dy) { const b = Math.max(y - dy, to); push('slab', { mat: 0, tmask: mask, y0: b, y1: y }, slabs(b, y), null, mask === ALL ? b : top); } if (mask !== ALL && to < top) subs[subs.length - 1].top = top; },
      grow(mat, seeds, n, y0, y1, o2 = {}) { for (let i = 0; i < n; i++) { const a = lo(y0), b = hi(y1); push('grow', { mat, smask: seeds, parity: o2.facet ? 0 : i & 1, y0: a, y1: b }, slabs(a, b), [a, b], o2.noTop ? top : Math.min(top + 1, b)); } },
      iso(mask, n, y0, y1, t) { for (let i = 0; i < n; i++) { const a = lo(y0), b = hi(y1); push('iso', { tmask: mask, parity: i & 1, y0: a, y1: b }, slabs(a, b), [a, b], t); } },
      dir(rates, energy, y1, n) { push('dirInit', { y1: hi(y1) }, [NX / 8, NZ / 8, 1]); const r = new Float32Array(16); for (const m in rates) r[m] = rates[m]; for (let i = 0; i < n; i++) push('dirStep', { rates: r, f: [energy / n, 0, 0, 0] }, [NX / 4 / 6, NZ / 8, 1]); },
      expose(layer, y0, y1) { for (let i = 0; i < 48; i++) push('expose', { layer, y0, y1, f: [i * 4, i * 4 + 4, 0.0035, 0] }, slabs(y0, y1)); st.slit = subs.length; st.layer = layer; st.resTop = y1; },
      top(v) { top = v; if (subs.length) subs[subs.length - 1].top = v; },
    };
    fn(k); st.top = top; steps.push(st); return st;
  };

  S('wafer', 'Layers', 'Start with silicon', 'This is a sliver of a silicon wafer, 96 nanometres wide. A human hair is about a thousand times wider.', { dur: 3.2, bay: 'white', cam: 'wide', view: 'whole' }, (k) => { k.fill(M.SI, 0, YS); k.top(YS); });
  S('stack', 'Layers', 'Grow a layer cake', `Hot gas lays down perfect crystal, one atomic layer at a time. Blue is silicon, pink is silicon-germanium. The ${p.sheets} blue layers will carry the current. The pink ones are only there to be removed later.`, { dur: 6.5, bay: 'white', cam: 'wide', view: 'whole', labels: [['Silicon', 168, yT - 5, 96], ['Silicon-germanium', 60, YS + 8, 192]] }, (k) => {
    for (let i = 0; i < p.sheets; i++) { const y = YS + i * (TSIGE + TSI); k.rise(M.SIGE, y, y + TSIGE); k.rise(M.CH, y + TSIGE, y + TSIGE + TSI); }
  });
  S('coat', 'Print', 'Coat it for printing', 'A hard protective film goes on, then a coat of photoresist: a liquid that changes wherever light touches it. This happens under yellow lamps, because ordinary light would ruin it.', { dur: 3.6, bay: 'yellow', cam: 'wide', view: 'whole', labels: [['Photoresist', 168, yT + 34, 96]] }, (k) => { k.rise(M.HM, yT, yT + 12); k.rise(M.RES, yT + 12, yT + 48, 2); });
  S('scanner', 'Print', 'Make the light', '', { dur: 19, bay: 'vacuum', scene: 'scanner' }, () => {});
  S('expose1', 'Print', 'Print the first pattern', 'The light sweeps across as a thin slit, carrying the shadow of the mask. Where it is bright enough, the resist changes (violet). The edges are slightly rough because light arrives as individual photons.', { dur: 5, bay: 'yellow', cam: 'top', view: 'whole', labels: [['Exposed', 120, yT + 48, 96], ['Shadow', 120, yT + 48, 48]] }, (k) => k.expose(0, yT + 12, yT + 48));
  S('develop1', 'Print', 'Wash away the light', 'A developer rinses off the exposed resist. What is left is a stencil.', { dur: 3.4, bay: 'yellow', cam: 'wide', view: 'whole' }, (k) => k.iso(bit(M.EXP), 44, yT + 10, yT + 49));
  S('etch1', 'Carve', 'Carve with plasma', 'Charged atoms rain straight down and dig out everything the stencil does not cover. Two walls of layer cake are left standing.', { dur: 5, bay: 'rose', cam: 'wide', view: 'whole' }, (k) => {
    k.dir({ [M.HM]: 1, [M.RES]: 0.05 }, 13, yT + 50, 8);
    k.dir({ [M.CH]: 1, [M.SIGE]: 1, [M.SI]: 1, [M.HM]: 0.03, [M.RES]: 0.12 }, yT - 36, yT + 50, 60);
  });
  S('sti', 'Carve', 'Fill the gaps with glass', 'The leftover resist is stripped and the trenches are filled with silicon dioxide, which is glass. It is polished flat, then sunk back down so the walls stick out. Glass keeps neighbours from leaking into each other.', { dur: 6, bay: 'aqua', cam: 'wide', view: 'whole', labels: [['Glass', 60, STI, 184]] }, (k) => {
    k.polish(yT + 48, yT + 12, bit(M.RES, M.EXP), 3); k.top(yT + 12);
    k.rise(M.OX, 30, yT + 24, 3); k.polish(yT + 24, yT + 11, ALL, 1);
    k.dir({ [M.OX]: 1 }, yT + 11 - STI, yT + 14, 34);
    k.dir({ [M.HM]: 1 }, 14, yT + 14, 6); k.top(yT);
  });
  S('dummy', 'Placeholder', 'Build a placeholder gate', 'The gate is the switch of the transistor. The real one would not survive the hot steps ahead, so a stand-in made of plain silicon holds its place.', { dur: 4, bay: 'white', cam: 'wide', view: 'whole', labels: [['Stand-in gate', 168, yT + 14, 96]] }, (k) => {
    k.grow(M.OX, ALL, 2, STI - 4, yT + 4); k.rise(M.POLY, STI - 2, yG, 2); k.rise(M.HM, yG, yG + 16, 2);
  });
  S('print2', 'Placeholder', 'Print again, crosswise', 'Coat, expose, develop. The same printing trick, turned ninety degrees. A modern chip goes through printing machines 80 to 100 times.', { dur: 6, bay: 'yellow', cam: 'top', view: 'whole' }, (k) => {
    k.rise(M.RES, yG + 16, yG + 50, 3); k.expose(1, yG + 16, yG + 50); k.iso(bit(M.EXP), 42, yG + 14, yG + 51);
  });
  S('etch2', 'Placeholder', 'Carve the gate lines', 'Plasma again. It eats the stand-in gate but stops on the thin glass skin covering the layer cake.', { dur: 5, bay: 'rose', cam: 'wide', view: 'whole', labels: [['Stand-in gate', 48, yG, 96], ['Layer cake', 96, yT, 48]] }, (k) => {
    k.dir({ [M.HM]: 1, [M.RES]: 0.05 }, 17, yG + 52, 8);
    k.dir({ [M.POLY]: 1, [M.HM]: 0.03, [M.RES]: 0.12, [M.OX]: 0.012 }, yG - STI + 14, yG + 52, 60);
    k.polish(yG + 50, yG + 16, bit(M.RES, M.EXP), 4); k.top(yG + 16);
    k.iso(bit(M.OX), 3, STI - 8, yT + 4);
  });
  S('spacer', 'Source & drain', 'Add side walls', 'A thin insulating wall grows on both sides of each gate line. It will keep the gate from touching its neighbours.', { dur: 3.2, bay: 'white', cam: 'one', view: 'one', labels: [['Side wall', 32, yT + 26, 92]] }, (k) => k.grow(M.SIN, bit(M.POLY, M.HM, M.SIN), 12, STI - 6, yG + 18, { noTop: true }));
  S('recess', 'Source & drain', 'Cut between the gates', 'Everything not hidden under a gate is removed. Look at the cut face: the ends of the blue sheets are now exposed.', { dur: 3.6, bay: 'rose', cam: 'one', view: 'long', labels: [['Sheet ends', 72, yT - 5, 48]] }, (k) => k.dir({ [M.CH]: 1, [M.SIGE]: 1, [M.SI]: 1, [M.OX]: 0.03, [M.SIN]: 0.03, [M.HM]: 0.03 }, yT - 48, yG + 20, 56));
  S('inner', 'Source & drain', 'Plug the soft layers', 'An acid nibbles back only the pink layers, and the small notches are plugged with insulator. This step is one reason nanosheet chips are so hard to make.', { dur: 5, bay: 'aqua', cam: 'near', view: 'long', labels: [['Plug', 66, YS + 2 * TSIGE + TSI - 8, 48]] }, (k) => {
    k.iso(bit(M.SIGE), 10, YS - 2, yT + 2); k.grow(M.SIN, ALL, 9, 40, yG + 26, { noTop: true }); k.iso(bit(M.SIN), 10, 40, yG + 28);
  });
  S('epi', 'Source & drain', 'Grow the source and drain', 'New crystal sprouts from the bare sheet ends until it joins up. These green blocks are the source, where electrons enter, and the drain, where they leave.', { dur: 5.4, bay: 'white', cam: 'one', view: 'long', labels: [['Source', 2, yT - 30, 48], ['Drain', 94, yT - 30, 48]] }, (k) => k.grow(M.EPI, bit(M.SI, M.CH, M.EPI), 24, 40, yT + 24, { facet: true, noTop: true }));
  S('bury', 'Source & drain', 'Bury and polish', 'More glass fills every gap. Polishing stops when the top of the stand-in gate shows.', { dur: 3.4, bay: 'aqua', cam: 'one', view: 'one' }, (k) => { k.rise(M.OX, 40, yG + 24, 4); k.polish(yG + 24, yG - 2, ALL, 1); });
  S('pull', 'Free the sheets', 'Pull out the stand-in', 'The placeholder has done its job. Removing it leaves an empty trench with the layer cake running through it.', { dur: 4, bay: 'rose', cam: 'one', view: 'gate', labels: [['Empty trench', 48, yT + 20, 92]] }, (k) => { k.dir({ [M.POLY]: 1 }, yG - STI + 6, yG + 1, 60); k.iso(bit(M.OX), 3, STI - 8, yG + 1); });
  S('release', 'Free the sheets', 'Set the sheets free', 'The pink layers dissolve and nothing else does. The silicon sheets now hang in empty space, held only at their ends. Each one is about 40 atoms thick.', { dur: 7, bay: 'aqua', cam: 'near', view: 'gate', labels: [['Floating sheet', 48, yT - 5, 48], ['Gap', 48, yT - TSI - 8, 48]] }, (k) => k.iso(bit(M.SIGE), Math.max(1, Math.round(30 * p.release / 100)), YS - 4, yT + 2));
  S('highk', 'Wrap the gate', 'Wrap them in insulator', 'A skin of hafnium oxide coats every surface, over, under and around the sheets. It is ' + p.hk + ' nanometres thick.', { dur: 4, bay: 'white', cam: 'near', view: 'gate', labels: [['Hafnium oxide', 48, yT + 2, 48]] }, (k) => k.grow(M.HFO, ALL, Math.max(1, Math.round(p.hk * 2)), STI - 10, yG + 8));
  S('metal', 'Wrap the gate', 'Pour in the real gate', 'Metal fills every gap that is left. The gate now grips each sheet from all four sides, which is why engineers call it gate-all-around.', { dur: 5, bay: 'white', place: 'Metal bay', cam: 'near', view: 'gate', labels: [['Metal gate', 48, yT + 20, 92], ['Sheet', 48, yT - 5, 48]] }, (k) => { k.grow(M.GATE, ALL, 18, STI - 10, yG + 26); k.fill(M.GATE, yG - 10, yG + 20); });
  S('cmp', 'Wrap the gate', 'Polish it flat', 'The extra metal is ground away until only the gates remain.', { dur: 3, bay: 'aqua', cam: 'one', view: 'one' }, (k) => k.polish(yG + 26, G0, ALL, 1));
  S('contact', 'Wire it up', 'Open holes to the transistor', 'Another layer of glass and another print. This time the pattern is a set of tiny holes that must land exactly on the source, the drain and the gate.', { dur: 7, bay: 'yellow', cam: 'top', view: 'whole' }, (k) => {
    k.rise(M.OX, G0, Y1, 2); k.rise(M.RES, Y1, Y1 + 36, 3); k.expose(2, Y1, Y1 + 36); k.iso(bit(M.EXP), 44, Y1 - 2, Y1 + 37);
  });
  S('tungsten', 'Wire it up', 'Fill them with tungsten', 'The holes are cut down to the crystal and filled with metal, making a solid plug to each terminal.', { dur: 5, bay: 'white', place: 'Metal bay', cam: 'one', view: 'long', labels: [['Tungsten plug', 2, Y1, 48]] }, (k) => {
    k.dir({ [M.OX]: 1, [M.RES]: 0.08, [M.HFO]: 0.03, [M.SIN]: 0.03 }, 66, Y1 + 38, 40); k.polish(Y1 + 36, Y1, bit(M.RES, M.EXP), 4); k.top(Y1);
    k.rise(M.W, G0 - 50, Y1 + 6, 3); k.polish(Y1 + 6, Y1, ALL, 1);
  });
  S('copper', 'Wire it up', 'Lay the copper wires', 'One last print, cut and fill adds copper lines. A finished chip stacks more than ten levels of wiring on top of this.', { dur: 7, bay: 'white', place: 'Metal bay', cam: 'wide', view: 'whole', labels: [['Copper wire', 96, Y2, 150]] }, (k) => {
    k.rise(M.OX, Y1, Y2, 2); k.rise(M.RES, Y2, Math.min(Y2 + 24, NY), 3); k.expose(3, Y2, Math.min(Y2 + 24, NY)); k.iso(bit(M.EXP), 30, Y2 - 2, Math.min(Y2 + 25, NY));
    k.dir({ [M.OX]: 1, [M.RES]: 0.05 }, Y2 - Y1 + 3, Math.min(Y2 + 25, NY), 20); k.polish(Math.min(Y2 + 24, NY), Y2, bit(M.RES, M.EXP), 4); k.top(Y2);
    k.rise(M.CU, Y1 - 4, Y2 + 6, 3); k.polish(Y2 + 6, Y2, ALL, 1);
  });
  S('power', 'Switch it on', 'Switch it on', '', { dur: 12, bay: 'dark', cam: 'power', view: 'long', power: true }, () => {});
  S('field', 'Switch it on', 'Now copy it billions of times', 'The block you built repeats in every direction. The newest chips pack roughly 200 to 300 million transistors into each square millimetre.', { dur: 10, bay: 'white', place: 'Gate level, with the wiring lifted off', cam: 'field', view: 'field' }, () => {});
  return { steps, h: { yT, yG, G0, Y1, Y2, YS, STI, TSI, TSIGE } };
}
Object.assign(NF, { M, DEFAULTS, LAYERS, build });
})();
