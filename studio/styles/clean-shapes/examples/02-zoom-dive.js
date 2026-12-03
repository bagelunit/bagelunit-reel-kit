// Body of scene(V, S, root). Technique: S.zoomThrough, a dive through three nested worlds (body, cell, DNA),
// each level landing on its spoken word, with a label per level that swaps as the camera passes through.
// Narration: "Zoom into your body. Inside are trillions of tiny cells, and inside every cell is a twisted strand of DNA."
const ctx = S.scene(root, { world: "none" });    // zoomThrough paints its own worlds, one per level
const sa = ctx.safe;

const tBody = S.when("body"), tCells = S.when("cells"), tDna = S.when("DNA");
const dur = 1.5;                                  // length of one dive; start it a second early so it lands on the word
const times = [tCells - 1.0, tDna - 1.0];

S.zoomThrough(ctx, [
  { illus: "body", world: "body", size: 0.62, focus: [0, -10] },   // focus: where in the hero (200-unit box) the dive goes
  { illus: "cell", world: "micro", size: 0.6, focus: [-20, 10] },
  { illus: "dna", world: "micro", size: 0.66, color: "pink" },
], { times, dur });

// one label per level: in when its level arrives, out as the next dive starts
const y = sa.b - 120;
S.tag(ctx, "your *body*", { y, at: tBody, size: 60 }).exit(times[0] + 0.2);
S.tag(ctx, "trillions of *cells*", { y, at: times[0] + dur * 0.75, size: 60 }).exit(times[1] + 0.2);
S.tag(ctx, "a strand of *DNA*", { y, at: times[1] + dur * 0.75, size: 60, tone: "solid", color: "sun" });

// a headline that stays put while the worlds change under it, its words popping as they are spoken
S.say(ctx, "Zoom *inside*", { y: sa.y + 80, size: 118, at: 0.2, sync: true });

// the micro-world guide rides along on the world layer (the zoom is painted under it) and reacts on the last word
const zib = S.creature("zib", { x: ctx.inner.x + 110, y: sa.b - 330, size: 170, look: [0.8, -0.4] });
zib.enter(0.3, "pop").float(12, 3, 3).feel("wow", tDna);
