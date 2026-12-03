// b29 · the one-line fix, no host. Fits "Line four had the bug. One change, and every test passes."
// A floating editor (k.ui.panel) hovers over a dark seamless stage. The code types itself in from the cut and finishes before
// the first cue; on "bug" line 4 lights red and a callout pins to that line in 3D (panel.spot); on "change" the line is
// rewritten and turns green; on "passes" the terminal half runs the tests and prints them one by one (no badge: it would
// cover the code; the terminal's count is the payoff).
// The editor turns slowly toward the lens the whole time. No Bix: the screen is the actor (a no-face reel can use it as is).
// Techniques: k.ui.window / code / terminal on one canvas, k.ui.paint, panel.spot + k.label, a typing speed fitted to the cue.
// Cue words: bug · change · passes (fallbacks 30 %, 55 %, 75 %). Swap SRC, FIX, BUG_LINE and TESTS.
const SRC = ['function total(cart) {', '  let sum = 0;', '  for (const item of cart)', '    sum = item.price;', '  return sum;', '}'];
const BUG_LINE = 4, FIX = '    sum += item.price;';
const TESTS = ['empty cart', 'one item', 'three items', 'big order'];

export default {
  build(k, shot) {
    const S = (shot.s = {});
    shot.set = k.rooms.stage(shot.root, { tone: 'dark', plinth: false });
    S.tBug = shot.at('bug', 0.3); S.tFix = shot.at('change', 0.55); S.tPass = shot.at('passes', 0.75);
    // type the whole file in before the first cue: characters / the time we have
    S.cps = SRC.join('\n').length / Math.max(0.6, S.tBug - shot.t0 - 0.15);
    S.p = k.ui.panel(shot.root, { w: 0.84, h: 0.9, px: 840 });
    S.p.g.position.set(0, 1.08, 0);
    S.runs = TESTS.map((_, i) => S.tPass + 0.3 + i * 0.2);
    // the callout sits on the bug line (canvas y of line 4 is about 345 of 900: header 86, code top, 3 lines of 63 px) and its
    // card hangs below it, over the empty terminal, so no code is covered
    k.label('bug', S.p.spot(0.42, 0.385), 'The bug', { at: S.tBug + 0.08, until: S.tFix + 0.05, sub: '= should be +=', side: 'right', dy: 190 });
    k.sound(S.tBug, 'thud', -8); k.sound(S.tFix, 'type', -8); S.runs.forEach((x) => k.sound(x, 'tick', -12)); k.sound(S.runs.at(-1) + 0.1, 'shimmer', -8);
    k.punch(S.tPass, 0.5);
  },

  frame(k, t, shot) {
    const S = shot.s, fixed = t >= S.tFix;
    shot.set.frame(t); S.p.frame(t);
    S.p.g.rotation.y = -0.16 + 0.16 * k.ease.both(shot.u(t));          // turns toward the lens across the shot
    k.ui.paint(S.p.screen, t, (g, w, h) => {
      const r = k.ui.window(g, w, h, { title: 'cart.js', dark: true, head: 86, titleSize: 44 });
      const src = SRC.map((l, i) => (i === BUG_LINE - 1 && fixed ? FIX : l)).join('\n');
      k.ui.code(g, { x: r.x, y: r.y - 8, w: r.w, h: 460 }, src, t, { at: shot.t0, cps: S.cps, size: 42, mark: [{ line: BUG_LINE, at: S.tBug, color: fixed ? '#3fb950' : '#ff5f56' }] });
      const lines = [{ text: 'ready', kind: 'dim', at: shot.t0 }, { text: 'run-tests', kind: 'cmd', at: S.tPass - 0.32 }];
      TESTS.forEach((name, i) => lines.push({ text: `✓ ${name}`, kind: 'ok', at: S.runs[i] }));
      lines.push({ text: `${TESTS.length} passed`, kind: 'out', at: S.runs.at(-1) + 0.25 });
      k.ui.terminal(g, { x: r.x, y: r.y + 470, w: r.w, h: r.h - 462 }, lines, t, { size: 40 });
    });
  },

  // dead on, a slow push: the panel sits between the taped title and the caption tiles
  view: () => ({ from: [0.3, 1.06, 3.1], to: [0.12, 1.02, 2.78], look0: [0, 0.99, 0], look1: [0, 0.99, 0], fov: 34, ap: 0.0016, focus: [0, 1.08, 0] }),
};
