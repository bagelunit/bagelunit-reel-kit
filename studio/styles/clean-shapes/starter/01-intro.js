// Body of scene(V, S, root). Narration: "How volcanoes work. Let us go from deep magma all the way up to brand new mountains."
// One hero (the volcano), one headline, one host, and a beat on each key word: volcanoes, magma, mountains.
const ctx = S.scene(root, { world: "dusk" });     // sunset world with a ground line; the camera drifts on its own
const sa = ctx.safe, box = ctx.inner;              // safe: for text; inner: for world things (room for the camera drift)

// cue times: S.when("word") is when the word is spoken, minus 0.15 s (it reports a word that is not spoken here)
const tVolc = S.when("volcanoes"), tMagma = S.when("magma"), tMount = S.when("mountains");

// the hero stands on the ground, centred on the safe area. It is there from frame 0, so the first frame is never empty.
// An illustration's base is at 0.47 x size below its centre, so y = ground - 0.47 x size stands it on the ground.
const size = 700, x = sa.cx, gy = ctx.groundY(x), y = gy - 0.47 * size + 12;
const volcano = S.illus("volcano", { x, y, size, erupt: tMagma + 0.1 });

// headline at the top of the safe area, its key word in yellow (text sits on the ui layer: no camera drift)
S.say(ctx, "How *volcanoes* work", { x: sa.cx, y: sa.y + 95, size: 116, at: tVolc - 0.1 });

// the eruption beat: a burst at the crater, a small camera punch-in, then a label under the headline
const craterY = y - 0.25 * size;
S.burst(ctx, x, craterY, tMagma + 0.1, { radius: 300, count: 16 });
ctx.cam.to(tMagma, { y: ctx.cy + 70, z: 1.07 }, 0.9, "outBack");
S.tag(ctx, "deep *magma* rises", { x: sa.cx, y: sa.y + 330, at: tMagma + 0.35, size: 58 });

// the payoff beat: new land pops up on both flanks, a solid label lands, the camera settles back
S.illus("mountain", { x: box.x + 150, y: ctx.groundY(box.x + 150) - 0.47 * 280 + 14, size: 280, color: "teal", float: false }).pop(tMount);
S.illus("mountain", { x: box.r - 130, y: ctx.groundY(box.r - 130) - 0.47 * 240 + 14, size: 240, color: "pink", float: false }).pop(tMount + 0.2);
S.tag(ctx, "brand *new* land", { x: sa.cx, y: sa.b - 110, at: tMount + 0.1, size: 60, tone: "solid", color: "sun" });
ctx.cam.to(tMount, { y: ctx.cy, z: 1 }, 1.0);

// the host flies in the open sky on the left, watching the crater; it talks by itself while the voice plays
const pip = S.creature("pip", { x: box.x + 120, y: sa.y + 560, size: 190, look: [0.9, 0.6] });
pip.enter(0.15, "drop").float(14, 3.2, 3).feel("wow", tMagma + 0.2).feel("excited", tMount);
