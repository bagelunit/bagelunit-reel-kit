// Body of scene(V, S, root). Narration: "Every great invention starts with a simple idea, and that idea starts with one good question."
// A tall board read top to bottom: a hand-lettered line, the hero doodle, an arrow down, the payoff line.
// One hand draws everything, one stroke at a time, so plan the drawing to fit the voice (about 7.9 s here).
const sa = S.safe();                        // x 60..960, y 250..1594 on 1080x1920: keep everything readable inside it
S.board(root, { hand: "medium" });          // with nothing to draw the hand rests below the safe area and keeps moving

S.write("Every great *invention*", {
  x: sa.cx, y: sa.y0 + S.u(30), anchor: "top", size: S.u(84), maxWidth: sa.w,
  at: 0.15,                                 // start at once: frame 0 should never be an empty board
});
const bulb = S.doodle("lightbulb", {
  x: sa.cx, y: sa.y0 + sa.h * 0.42, size: sa.h * 0.5,
  at: S.cue("idea", 1.6), dur: 1.6,         // start before its word so it is finished as "idea" is heard
});
// measure the payoff line first, so the arrow can be drawn to where it will be written
const askSize = S.u(92), ask = { x: sa.cx, y: sa.y1 - S.u(130) };
const box = S.measureBlock("one good *question*", { size: askSize, maxWidth: sa.w });
const arrow = S.arrow(bulb, { x: ask.x, y: ask.y - box.h / 2 }, { bend: 0.35, color: "blue", at: bulb.t1 + 0.1 });
const line = S.write("one good *question*", { x: ask.x, y: ask.y, size: askSize, maxWidth: sa.w, at: arrow.t1 + 0.1 });
S.underline(line, { double: true, at: S.cue("question", 0.5) });   // the last mark lands on the last word
