/* P23 · KINETIC HOOK. A no-face hook where the spoken words ARE the picture: each stressed word slams in as a line of big condensed
   type, older lines ride up and shrink, the key line lands on an accent block, and under the stack three "calls" crawl along on
   their spinners until "fix" snaps them all to done. Rings keep growing out of the stack on the tone layer, and the camera drifts and
   leans to each new line, so no frame holds still (playbook/explainer.md).
   Technique: wordStack + driftCam + ambientBackdrop({kind: 'rings'}) from parts/explain.js and parts/mockwindow.js; a small custom
   prop (the three call bars) that has a crawl (idle life) and one reaction (the snap). The cue words come from this example's
   script ("Your app waits on three slow calls. Here is the fix."); use words from yours (wordAt), never typed seconds.
   reel.json for this look: "presenter": false, "captions": { "style": "pill", "y": 1500 }. */
(() => {
  const S0 = 0;
  const T_FIX = wordAt('fix', S0, 1, 2.4);
  const S1 = sentenceAfter(T_FIX) - 0.1;   // the hook is the first two sentences
  const T_THREE = wordAt('three', S0, 1, 1.0), T_SLOW = wordAt('slow', S0, 1, 1.3);
  const LINES = [
    { text: 'your app', t: 0 },                                 // frame 0 is already moving
    { text: 'waits on', t: wordAt('waits', S0, 1, 0.5) },
    { text: '3 slow calls', t: T_THREE, hot: true },
    { text: 'here is the fix', t: wordAt('here', T_SLOW, 1, T_FIX - 0.3) },
  ];
  kick(T_THREE + 0.03, 0.8, 0.8);
  cue(0, 'whoosh', -4);
  cue(T_THREE, 'stamp', -2);
  cue(T_FIX, 'pop', -2);

  // the prop: three calls crawling along (each at its own slow speed), snapping to done one after another from "fix"
  const BARS = { x: 150, y: 1120, w: 780, row: 92 };
  function p23Calls(T, K, t) {
    const grown = clamp(pop(t - T_SLOW, 2.4, 0.5), 0, 1.2);
    if (grown <= 0) return;
    X([T, K], 540, BARS.y + BARS.row, lerp(0.7, 1, grown), 0, () => {
      uiCard(T, K, -BARS.w / 2 - 30, -BARS.row * 1.5 - 30, BARS.w + 60, BARS.row * 3 + 60, { r: 28 });
      for (let i = 0; i < 3; i++) {
        const ry = -BARS.row + i * BARS.row;
        const crawl = 0.18 + 0.1 * i + (t - T_SLOW) * (0.05 + 0.02 * i);              // slow, and never quite done
        const done = springTo(t, [[0, 0], [T_FIX + i * 0.12, 1]], 2.6, 0.5);
        const fill = clamp(lerp(Math.min(0.72, crawl), 1, done), 0, 1.05);
        text(K, 'call ' + (i + 1), -BARS.w / 2 + 10, ry + 12, { font: F.mono, weight: 700, size: 26, color: '#8a8780', align: 'left', texture: true });
        progress(K, -BARS.w / 2 + 150, ry - 12, BARS.w - 230, fill, { h: 26, fill: done > 0.5 ? C.red : C.ink });
        if (done < 0.5) spinner(K, BARS.w / 2 - 34, ry + 1, 15, t + i * 0.3);
        else check(K, BARS.w / 2 - 34, ry + 1, 30, clamp((t - T_FIX - i * 0.12) / 0.2), C.red, 6);
      }
    });
  }

  SC.kinetic = {
    label: '// 01 - the hook',
    back: (T, K, t) => ambientBackdrop(T, K, t, { kind: 'rings', y: 760, speed: 120 }),
    cam: t => driftCam(t, S0, S1, { push: 0.05, lean: LINES.map(l => [l.t, 540, 760]) }),
    draw: (T, K, t) => {
      wordStack(T, K, t, LINES, { y: 760, size: 170 });
      p23Calls(T, K, t);
    },
  };
})();
