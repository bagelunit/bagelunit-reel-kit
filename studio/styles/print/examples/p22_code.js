/* P22 · CODE ON SCREEN. A no-face code beat: the function types in, an accent band slides to "line three", a pen loop circles each
   await in turn, a network waterfall under the editor shows the three calls running one after another, then on "wrap" the editor
   flips edge-on and comes back as the fixed code, the waterfall bars spring to run side by side on "together", and the total rolls
   from 10.0 s down to 2.0 s on "two".
   Technique: codeEditor (parts/explain.js) with band and mark; a flip that swaps one object for another (scale y through zero);
   a custom prop (the waterfall) whose bars spring between two layouts with springTo; odometer for the total; driftCam.
   Code is read at 40 px mono or more (about 46 px on screen): keep lines under ~30 characters and show 4 to 7 of them.
   The cue words come from this example's script ("Look at line three. One await per call, so they run in a row. Wrap them in one
   promise and they run together. Ten seconds becomes two."); use words from yours. */
(() => {
  const S0 = wordAt('look', 0, 1, 7) - 0.12;
  const T_TWO = wordAt('two', wordAt('becomes', S0, 1, S0 + 6), 1, S0 + 7);
  const S1 = sentenceAfter(T_TWO) - 0.1;
  const T_LINE = wordAt('line', S0, 1, S0 + 0.4), T_AWAIT = wordAt('await', S0, 1, S0 + 1.3), T_ROW = wordAt('row', S0, 1, S0 + 2.3);
  const T_WRAP = wordAt('wrap', S0, 1, S0 + 3), T_TOGETHER = wordAt('together', T_WRAP, 1, S0 + 4.4), T_TEN = wordAt('ten', T_TOGETHER, 1, S0 + 5);
  const BEFORE = ['async function load() {', '  const a = await user()', '  const b = await posts()', '  const c = await stats()', '}'];
  const AFTER = ['async function load() {', '  const [a, b, c] =', '    await Promise.all([', '      user(), posts(), stats()', '    ])', '}'];
  const typed = (rows, at) => rows.map((text, i) => ({ text, t0: at + i * 0.16, t1: at + i * 0.16 + Math.min(0.5, text.length / 40) }));
  const ED = { x: 40, y: 250, w: 1000, h: 520 };
  cue(S0 + 0.05, 'type', -6);
  cue(T_LINE, 'swoosh', -6);
  cue(T_WRAP, 'whoosh', -3);
  cue(T_TOGETHER, 'pop', -2);
  kick(T_TWO + 0.03, 0.8, 0.8);
  cue(T_TWO, 'cash', -2);

  // the editor flips on "wrap": scale y runs 1 -> 0 -> 1 and the content swaps at the edge-on moment
  const FLIP = 0.32;
  function p22Editor(T, K, t) {
    const u = clamp((t - T_WRAP) / FLIP), after = u >= 0.5;
    const sy = t < T_WRAP ? 1 : Math.abs(Math.cos(u * Math.PI)) + (u >= 1 ? ring(t - T_WRAP - FLIP, 3, 8) * 0.06 : 0);
    X([T, K], ED.x + ED.w / 2, ED.y + ED.h / 2, 1, 0, () => {
      T.scale(1, Math.max(0.02, sy));
      K.scale(1, Math.max(0.02, sy));
      const o = after
        ? { t, title: 'load.js', lines: AFTER.map(text => ({ text, t0: T_WRAP })), band: [[T_WRAP + FLIP, 2]], mark: [[T_TOGETHER, 2, 'Promise.all']] }
        : { t, title: 'load.js', lines: typed(BEFORE, S0 + 0.05), band: [[T_LINE, 2]], mark: [[T_AWAIT, 1, 'await'], [T_AWAIT + 0.25, 2, 'await'], [T_AWAIT + 0.5, 3, 'await']] };
      codeEditor(T, K, -ED.w / 2, -ED.h / 2, ED.w, ED.h, o);
    });
  }

  // the waterfall: three calls as bars on a time axis; one after another (serial) until "together", then side by side
  const WF = { x: 60, y: 830, w: 960, h: 420, row: 74 };
  const total = t => springTo(t, [[0, 10], [T_TWO, 2]], 1.4, 0.7);
  function p22Waterfall(T, K, t) {
    const grown = clamp(pop(t - T_ROW + 0.25, 2.2, 0.55), 0, 1.2);
    if (grown <= 0) return;
    X([T, K], WF.x + WF.w / 2, WF.y + WF.h / 2 + (1 - Math.min(1, grown)) * 160, 1, 0, () => {
      const left = -WF.w / 2, top = -WF.h / 2;
      uiCard(T, K, left, top, WF.w, WF.h, { r: 28 });
      uiLabel(K, 'network', left + 34, top + 54);
      const v = total(t), vel = (total(t + 0.02) - total(t - 0.02)) / 0.04;
      odometer(K, v, left + WF.w - 220, top + 96, { size: 84, suffix: ' s', digits: 2, color: t >= T_TWO ? C.red : C.ink, vel });
      const axis = { x: left + 150, w: WF.w - 200, y: top + 160 };
      const par = springTo(t, [[0, 0], [T_TOGETHER, 1]], 2.0, 0.5);
      ['user', 'posts', 'stats'].forEach((name, i) => {
        const ry = axis.y + i * WF.row + 30;
        const start = Math.max(0, lerp(i / 3, 0, par)), len = lerp(1 / 3, 0.36 + i * 0.06, par);
        const grow = clamp((t - (T_ROW - 0.2) - i * 0.35) / 0.4);   // the serial bars grow one after the other
        text(K, name, axis.x - 20, ry + 16, { font: F.mono, weight: 700, size: 40, color: C.ink, align: 'right' });
        fillRR(K, axis.x, ry - 18, axis.w, 36, 18, '#EFEBE2');
        fillRR(K, axis.x + start * axis.w, ry - 18, Math.max(36, len * axis.w * Math.max(grow, par)), 36, 18, par > 0.5 ? C.red : C.ink);
      });
      // a playhead sweeps the axis forever (the waterfall's idle life)
      const sweep = ((t - S0) * 0.45) % 1;
      line(K, axis.x + sweep * axis.w, axis.y - 10, axis.x + sweep * axis.w, axis.y + WF.row * 3 + 10, C.red, 3, 'butt');
    });
  }

  SC.code = {
    s0: S0,
    label: '// 03 - the fix',
    readout: t => ({ k: 'CALLS', v: t >= T_TOGETHER ? 'PARALLEL' : 'SERIAL', hot: t >= T_TOGETHER }),
    back: (T, K, t) => ambientBackdrop(T, K, t, { kind: 'dots', speed: 50 }),
    cam: t => driftCam(t, S0, S1, { lean: [[T_LINE, 540, 500], [T_ROW, 540, 1000], [T_WRAP, 540, 500], [T_TEN, 540, 1000]], k: 0.06 }),
    draw: (T, K, t) => {
      p22Waterfall(T, K, t);
      p22Editor(T, K, t);
    },
  };
})();
