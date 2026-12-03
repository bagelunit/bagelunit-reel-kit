// Body of scene(V, S, root). Technique: a hand-drawn CHART built from free strokes (S.line, S.path, S.fill), its bars
// landing on the spoken numbers, then a BIG NUMBER written over it and circled. Everything is placed from S.safe(), so
// it holds on any frame shape. Narration: see 04-chart-number.txt.
const sa = S.safe();
S.board(root, { hand: "light", paper: "cream" });

// axes in the lower half of the safe area
const ox = sa.x0 + S.u(70), oy = sa.y0 + sa.h * 0.9, ax = sa.x1 - S.u(40), ay = sa.y0 + sa.h * 0.42;
S.line(ox, oy, ax, oy, { at: 0.15, dur: 0.5, width: S.u(6) });
S.line(ox, oy, ox, ay, { dur: 0.4, width: S.u(6) });

// two bars: a closed path outlined by the hand, then scribbled in with S.fill
const bw = (ax - ox) * 0.26, unit = (oy - ay) * 0.9 / 70;
function bar(cx, value, word, color) {
  const top = oy - value * unit;
  const d = `M${cx - bw / 2} ${oy} L${cx - bw / 2} ${top} L${cx + bw / 2} ${top} L${cx + bw / 2} ${oy}`;
  const outline = S.path(d, { at: S.cue(word, 0.7), dur: 0.5, width: S.u(6) });
  S.fill(d + " Z", color, { dur: 0.45 });
  S.write(String(value), { x: cx, y: top - S.u(20), anchor: "bottom", size: S.u(76) });
  return outline;
}
const b1 = bar(ox + (ax - ox) * 0.3, 50, "fifty", "sky");
const b2 = bar(ox + (ax - ox) * 0.72, 70, "seventy", "green");
S.arrow({ x: b1.cx, y: b1.y - S.u(110) }, { x: b2.cx - bw * 0.7, y: b2.y - S.u(80) }, { bend: -0.35, color: "red" });

// the big number over the chart, then one circle around it
const num = S.write("*+40%*", { x: sa.cx, y: sa.y0 + S.u(190), size: S.u(180), at: S.cue("forty", 0.5), dur: 0.9 });
S.circle(num, { color: "red" });
S.write("word of mouth", { x: sa.cx, y: num.y + num.h + S.u(110), size: S.u(64), color: "blue", at: S.cue("word", 0.3), dur: 0.9 });
