// b30 · a 3D bar chart on a seamless stage, no host. Fits "Sales tripled in three months, and June was the best month yet."
// A bar chart (k.charts.bars) stands on the stage's plinth. On "tripled" the four months rise one after another with a
// springy landing while their value tags count up and turn to the lens; on "June" the June bar lights in the accent, the
// rest fade to grey, and a callout pins to its top. The camera orbits the chart on a spline the whole shot, so the bars
// show their depth. Techniques: k.rooms.stage, k.charts.bars (hot bar, billboard tags), an orbit spline, k.label on a 3D top.
// Cue words: tripled · June (fallbacks 20 %, 65 %). Swap MONTHS (value in thousands) and the callout text.
const MONTHS = [['MAR', 18], ['APR', 31], ['MAY', 44], ['JUN', 57]];

export default {
  build(k, shot) {
    const S = (shot.s = {});
    shot.set = k.rooms.stage(shot.root, { tone: 'warm', spin: 0 });
    S.tUp = shot.at('tripled', 0.2); S.tHot = shot.at('June', 0.65);
    S.chart = k.charts.bars(shot.root, MONTHS, { at: S.tUp - 0.1, stagger: 0.16, w: 0.2, gap: 0.08, height: 0.85, unit: 'k', hot: 3, hotAt: S.tHot, accent: k.swatch.accent });
    S.chart.g.position.copy(shot.set.centre);
    k.label('best', S.chart.tops[3], 'Best month', { at: S.tHot + 0.12, sub: '3x March', side: 'left', dy: -150 });
    MONTHS.forEach((_, i) => k.sound(S.tUp - 0.1 + i * 0.16 + 0.12, 'pop', -10));
    k.sound(S.tHot, 'shimmer', -8);
    k.punch(S.tHot, 0.6);
  },

  frame(k, t, shot) {
    shot.set.frame(t);
    shot.s.chart.frame(t);
  },

  // an orbit from front-right to front-left, looking at the chart's middle (bars face +z, the tags turn to the lens)
  // (look y 0.86: the label plates on the plinth stay above the caption tiles, the tallest tag below the taped title)
  view: () => ({ path: [[1.7, 1.2, 4.0], [0.55, 1.12, 4.4], [-0.6, 1.12, 4.35], [-1.6, 1.2, 3.95]], look: [0, 0.86, 0], fov: 36, ap: 0.0014, roll: [1.5, -1.5] }),
};
