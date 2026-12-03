// Inked Body example: data, drawn by hand. A two-line ink chart builds point by point on the words (muscle races up,
// the red tendon line crawls), a week counter rolls in the corner, and Rook squats under the chart, adding load as the
// counter climbs. Techniques: stage.inkChart with per-point times from S.syncTimes, chart.point() as an arrow target,
// S.weekCounter, a small figure fitted into the foot area with alignBottom, a camera punch on the payoff.
// Narration: "Muscle adapts in weeks. Tendons need months. So add load slowly, a little more every week, and the curve
// keeps climbing."
const st = S.scene({ bg: "white" });
const B = S.bands({ top: 190, bottom: 420 });          // a tall foot band: the figure lives there
const tMuscle = S.cue("muscle", 0.05), tTendon = S.cue("tendons", 0.3), tSlow = S.cue("slowly", 0.5), tClimb = S.cue("climbing", 0.9);

S.thumbText("Tendons are *slow*", 0, { pos: "top", size: "md" });

// The chart fills the stage band. Six points, landed on the spoken words (missing words are spread evenly).
const times = S.syncTimes(["muscle", "weeks", "tendons", "months", "slowly", "climbing"]);
const cw = B.stage.w * 0.86, cx0 = B.stage.x0 + B.stage.w * 0.1;
const chart = st.inkChart({
  x: cx0, y: B.stage.y0 + 50, w: cw, h: B.stage.h - 120, type: "line", at: tMuscle - 0.3, max: 100,
  series: [
    { label: "tendon", values: [5, 9, 15, 24, 36, 52] },   // series 0 draws red: it is the part the narration is about
    { label: "muscle", values: [5, 40, 62, 72, 78, 81] },  // the others draw in dashed ink
  ],
  xLabels: ["0", "4", "8", "12", "16", "20"], yLabel: "strength",
}, times);

// "slowly": a note with a red arrow onto the tendon line's middle point.
const p = chart.point(0, 3);
st.annotate("slow, but it *lasts*", { x: p.x, y: p.y, lx: p.x - 20, ly: p.y + 95, at: tSlow, align: "middle", width: B.stage.w * 0.6 });

// Foot band: Rook squats, small, the whole loop fitted into the band; the counter rolls weeks beside him.
const fb = S.box(B.foot.x0, B.foot.y0 + 10, B.foot.x0 + B.foot.w * 0.55, B.foot.y1);
const fit = S.fitFigure("rook", "squat", fb, { facing: "right", alignBottom: true });
const rook = S.figure("rook", { x: fit.x, y: fit.y, scale: fit.scale, facing: "right" });
rook.exercise("squat", 0.2, { period: 2.2 }).highlight("patellar", tTendon);
S.prop("kettlebell", { fig: rook });
S.floor(fit.x, fit.y, fit.w * 1.6);
S.weekCounter(tSlow - 0.4, tClimb, { start: 0, end: 20, label: "week", x: (B.foot.x0 + B.foot.w * 0.8) * S.K, y: (B.foot.y0 + 40) * S.K });

// "climbing": a punch-in on the end of the red line, and Rook looks pleased with himself.
const end = chart.point(0, 5);
st.cam.punch(tClimb, 1.08, end.x, end.y);
rook.expression("proud", tClimb).sweat(tClimb);
