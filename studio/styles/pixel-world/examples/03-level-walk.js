// Worked example: a side-scrolling level. The camera follows the hero through the level, each fact is a power-up
// grabbed exactly on its word, an enemy labelled with the problem is stomped on its word, and a counter tallies the run.
// Technique: g.follow, a hero path built from the cue times (walk or run so it always arrives in time), g.item with
// short toasts, g.enemy with a label and a defeat time, g.counter.
const g = S.game(root, { world: "grassland", intro: "iris" });
const sa = g.safe, gy = g.groundY;
g.hud({ level: "WORLD 1-2 MORNING", hearts: 3 });

const beats = [
  { icon: "potion", label: "Water first", t: S.cue("water") },
  { icon: "star", label: "Sunlight", t: S.cue("sunlight") },
  { icon: "heart", label: "Protein", t: S.cue("protein") },
];
const tStomp = S.cue("crash");

const kit = g.actor("kit", { x: 40 });
g.follow(kit, { at: 0.32 });                  // the hero stays about a third in from the left while the world scrolls

// each item sits on the path 70 px apart; the hero leaves the last one 0.3 s after grabbing it and arrives 0.3 s
// before the next word (running when the gap is short), then jumps so the grab lands on the word
let x = 40, free = 0.2;
beats.forEach((b, i) => {
  const ix = 40 + 70 * (i + 1), dur = Math.max(0.25, b.t - 0.3 - free);
  (Math.abs(ix - x) / dur > 80 ? kit.runTo(ix, free, dur) : kit.walkTo(ix, free, dur));
  kit.jump(b.t - 0.25, { h: 14, dur: 0.45 });
  g.item(b.icon, { x: ix, y: gy - 34, at: b.t, label: b.label, toastDur: 1.1 });
  x = ix; free = b.t + 0.3;
});

// the problem is an enemy with a red tag; the hero lands on it on "crash"
const ex = x + 70;
g.enemy("slime", { x: ex, appear: 0, label: "Sugar crash", labelAt: beats[2].t + 0.3, defeat: tStomp, value: 500 });
kit.walkTo(ex - 22, free, Math.max(0.3, tStomp - 0.45 - free));
kit.jump(tStomp - 0.42, { h: 22, dur: 0.42, dx: 22 });
kit.cheer(tStomp + 0.2, 3);

// the run's total counts up in the open ground area under the floor
g.counter(sa.cx, gy + 30, { from: 0, to: 800, at: tStomp + 0.1, dur: 0.9, suffix: " PTS", scale: 3, show: tStomp - 0.1 });
