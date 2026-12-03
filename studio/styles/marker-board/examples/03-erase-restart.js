// Body of scene(V, S, root). Technique: BEFORE and AFTER on one board with S.erase. The "before" is a crowded mess
// (a worried figure under a thought bubble full of scribbles), the hand wipes the board clean on "wipe", and the
// "after" is a short numbered list whose first line gets ticked on "first". Also shows S.figure poses and S.path.
// Narration: see 03-erase-restart.txt.
const sa = S.safe();
S.board(root, { hand: "brown" });

// BEFORE: a figure buried in thoughts
const who = S.figure("worried", { x: sa.cx - S.u(150), y: sa.y1 - S.u(330), size: S.u(520), at: 0.15, dur: 1.1 });
const cloud = S.doodle("thought-bubble", { x: sa.cx + S.u(90), y: sa.y0 + S.u(330), size: S.u(640), at: S.cue("head", 0.9), dur: 1.0, fill: false });
// a scribble of tangled lines inside the bubble: S.path draws any SVG path by hand (here a messy zig-zag loop)
let d = "", r = V.makeRand(7);
for (let i = 0; i < 3; i++) {
  const y = cloud.y + cloud.h * (0.32 + i * 0.13);
  d += "M" + (cloud.x + cloud.w * 0.25) + " " + y;
  for (let k = 1; k <= 6; k++) d += " L" + (cloud.x + cloud.w * (0.25 + k * 0.085)) + " " + (y + (r() - 0.5) * S.u(60));
}
S.path(d, { color: "red", width: S.u(6), at: S.cue("busy", 0.8), dur: 1.0 });
S.write("too much!", { x: who.cx, y: who.y - S.u(20), anchor: "bottom", size: S.u(64), color: "red", dur: 0.7 });

// the hand picks up the eraser and wipes everything visible
const wipe = S.erase({ at: S.cue("wipe", 0.3), dur: 1.1 });

// AFTER: three short lines, the first one ticked
const rows = ["1. *one* call", "2. one email", "3. one page"];
const items = rows.map((txt, i) => S.write(txt, {
  x: sa.x0 + S.u(60), y: sa.y0 + S.u(260) + i * S.u(230), anchor: "left", size: S.u(84),
  at: i === 0 ? Math.max(wipe.t1 + 0.1, S.cue("three", 0.6)) : undefined, dur: 0.8,
}));
S.doodle("check", { x: sa.x1 - S.u(150), y: items[0].cy, size: S.u(170), at: S.cue("first", 0.6), dur: 0.6, color: "green" });
S.box(items[0], { pad: S.u(22), color: "green" });
