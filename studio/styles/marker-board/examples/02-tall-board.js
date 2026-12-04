// Body of scene(V, S, root). Technique: a process told down a TALL board. The board is endless, so the scene is laid
// out as frame-sized pages (S.page) and the camera travels down from one page to the next while the hand draws the
// connecting arrow. Each page is one step: a numbered line on top, one big doodle under it.
// Narration: see 02-tall-board.txt.
S.board(root, { hand: "tan", paper: "grid" });
const p0 = S.page(0), p1 = S.page(1), p2 = S.page(2);
const big = S.u(86);

// page 0: the seed
S.write("1. plant a *seed*", { x: p0.cx, y: p0.y0 + S.u(40), anchor: "top", size: big, at: 0.15 });
const seed = S.doodle("seedling", { x: p0.cx, y: p0.cy + S.u(90), size: S.u(560), at: S.cue("seed", 1.0), dur: 1.3 });

// travel to page 1: the pan and the arrow start together, so the hand draws the arrow down into the new page
const go1 = p1.go({ at: Math.max(seed.t1 + 0.1, S.cue("water", 1.7)), dur: 1.0 });
S.arrow(seed, { x: p1.cx, y: p1.y0 + S.u(20) }, { at: go1.t0, dur: 0.9, bend: -0.25, color: "blue" });
S.write("2. *water* and sun", { x: p1.cx, y: p1.y0 + S.u(70), anchor: "top", size: big });
const drop = S.doodle("water-drop", { x: p1.x0 + p1.w * 0.28, y: p1.cy + S.u(120), size: S.u(380), dur: 0.9 });
const sun = S.doodle("sun", { x: p1.x0 + p1.w * 0.74, y: p1.cy - S.u(40), size: S.u(360), at: S.cue("sunlight", 0.7), dur: 0.9 });

// travel to page 2: the result, drawn biggest
const go2 = p2.go({ at: Math.max(sun.t1 + 0.1, S.cue("wait", 0.5)), dur: 1.0 });
S.arrow(drop, { x: p2.cx, y: p2.y0 + S.u(20) }, { at: go2.t0, dur: 0.9, bend: 0.3, color: "blue" });
S.write("3. *wait*", { x: p2.cx, y: p2.y0 + S.u(70), anchor: "top", size: S.u(100) });
const tree = S.doodle("tree", { x: p2.cx, y: p2.cy + S.u(120), size: S.u(640), at: S.cue("tree", 1.4), dur: 1.4, color: "green" });
