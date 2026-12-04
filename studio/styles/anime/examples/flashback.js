// Example: a memory told in four cuts, then a stripe wipe back to the present.
// Techniques: S.memory (sepia + flicker) over several cuts, a speech bubble for a quoted line with the
// subtitles paused around it, a chibi run with speed lines and a follow pan, S.stripes as the wipe that
// hides the cut, petals and a slammed word for the payoff.
const tMy = S.at("My"), tSo = S.at("So", tMy), tThen = S.at("then", tSo), tLast = S.at("Last", tThen);
const tMarathon = S.at("marathon", tLast);
const wipeAt = tLast - 0.3, covered = S.stripes(wipeAt, 0.6);   // the screen is fully covered at `covered`

const [back, coach, run, now] = S.cuts([
  { location: "train" },
  { location: "sunset-city", word: "My", enter: "whip-left" },
  { location: "sunset-city", word: "So", enter: "whip-right" },
  { location: "shrine", at: covered },
]);
S.memory(0, covered);

// Cut 1: then. Hikari slumped on the evening train.
const past = back.character("hikari", { ...back.frame("medium", "center"), y: 620, facing: "left", expression: "sad", gesture: "rest" });
S.narrate(past, 0, tMy);
past.beats([{ word: "mile", expression: "sweat-drop", look: "down" }]);
back.cam.push(1.1, 0, tMy);
S.titleCard("3 years ago", 0.2, { kicker: "Flashback", size: "md", pos: "top", style: "slide", until: tMy - 0.1, color: "#6C6A9C" });

// Cut 2: Ren, the coach, says the line. The bubble carries it, so the subtitles step aside.
const ren = coach.character("ren", { ...coach.frame("close", "right"), y: 640, facing: "left", expression: "smile", gesture: "point-left" });
S.narrate(ren, tMy, tSo);
ren.glint(S.at("reach", tMy));
S.bubble("Just reach the next *lamp post*.", S.at("just", tMy) - 0.1, tSo - 0.05, { y: 0.26, tail: "down", tailX: 0.62 });

// Cut 3: chibi Hikari runs on a speed-line backdrop; the camera pans with her.
const runner = run.character("hikari", { ...run.frame("chibi", 0.2), facing: "right", expression: "determined", gesture: "punch", chibi: true });
runner.moveTo(run.Ww * 0.5, null, tSo + 0.1, 0.9, "soft").moveTo(run.Ww * 0.8, null, tThen, 0.9, "soft");
runner.hop(tSo + 0.3, 30).hop(tThen + 0.2, 30);
run.speedLines(tSo, tLast, { dir: "h", bg: "#FFB870", layer: "under" });
run.cam.set({ x: run.Ww * 0.35, zoom: 1.15 }).to({ x: run.Ww * 0.65 }, tSo, tLast - tSo, "inOutSine");

// Cut 4: now. Shrine in spring, petals, the word slams in.
const hero = now.character("hikari", { ...now.frame("close", "center"), y: 640, facing: "front", expression: "excited", gesture: "peace", wind: 0.6 });
S.narrate(hero, covered, V.duration);
hero.beats([{ word: "marathon", expression: "sparkle", gesture: "cheer" }]);
now.petals(covered, V.duration, { count: 16 });
S.bigWord("*Marathon*!", tMarathon, { y: 0.24 });

S.subtitles({ to: S.at("just", tMy) - 0.1, y: 0.79 });
S.subtitles({ from: tSo - 0.05, y: 0.79 });
