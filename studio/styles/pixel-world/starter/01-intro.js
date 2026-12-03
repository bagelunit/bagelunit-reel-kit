// Body of scene(V, S, root). Pixel World draws on ONE low-res canvas: 180 x 320 logical pixels in 9:16, so every
// number here is a logical pixel (one is 6 screen pixels). g.safe is where text and the hero belong, g.groundY the floor.
const g = S.game(root, { world: "castle", intro: "iris" });   // night sky, moon, bats and embers keep it alive
const sa = g.safe, gy = g.groundY;
g.hud({ level: "WORLD 1-1 SLEEP", hearts: 3 });

// beats on spoken words (S.cue reports a word that is not in the narration instead of guessing silently)
const tHello = S.cue("welcome"), tStart = S.cue("start"), tGrab = S.cue("screens"), tBed = S.cue("bed");

// the title is the hook: it drops in with the first word (its letters keep bobbing) and clears the top before the
// item toast needs it. The first scene of a reel opens on its built picture, so frame 0 already shows it.
const t0 = Math.max(0, tHello - 0.3);
g.banner("SLEEP QUEST", t0, { scale: 3, dur: tGrab - t0 - 0.1 });

// PRESS START blinks until the word is said, then a white flash starts the game
g.overlay((ctx, t) => {
  if (t < tStart && Math.floor(t * 4) % 2 === 0) S.pixel.text(ctx, "PRESS START", sa.cx, 150, { align: "center", scale: 2, outline: true });
});
g.flash(tStart, "white", 0.12);

// the hero notices, walks to the power-up and jumps for it exactly on "screens"
const itemX = sa.cx + 38;
const kit = g.actor("kit", { x: sa.x0 + 22 });
kit.emote("!", tStart - 0.15, 0.9);
kit.walkTo(itemX - 2, tStart + 0.25, Math.max(0.6, tGrab - tStart - 0.7));
kit.jump(tGrab - 0.28, { h: 16, dur: 0.5 });
kit.cheer(tGrab + 0.35, 4);
g.item("clock", { x: itemX, y: gy - 36, at: tGrab, label: "No screens 1 hour before bed", title: "POWER-UP!" });

// the payoff fills a stat bar in the free ground area below the floor (still inside the safe zone)
g.meter(sa.x0, gy + 18, sa.w, { label: "SLEEP", from: 0.35, to: 0.9, at: tBed - 0.2, dur: 0.9, open: tGrab + 0.2, color: "lime", scale: 2 });
