// Body of scene(V, S, root). Technique: two cast members in a dialogue (S.bubble, each one talking only in its own
// window) around a shape that liquid-morphs on the key words (S.morph): the sun becomes scattered light becomes sky.
// Narration: "Why is the sky blue? Sunlight hits the air, and blue light scatters the most, so blue fills the whole sky."
const ctx = S.scene(root, { world: "sky" });
const sa = ctx.safe, box = ctx.inner;

const tWhy = S.when("Why"), tSun = S.when("Sunlight"), tScat = S.when("scatters"), tFills = S.when("fills");

// the two speakers stand on the hill, facing each other. A creature's feet are 1.05 x size / 2 below its centre.
const size = 230, xl = box.x + 120, xr = box.r - 120;
const nova = S.creature("nova", { x: xl, y: ctx.groundY(xl) - 0.52 * size, size, look: [0.9, -0.2], talk: [0, tSun - 0.1] });
const momo = S.creature("momo", { x: xr, y: ctx.groundY(xr) - 0.52 * size, size, look: [-0.9, -0.2], talk: [tSun - 0.1, V.duration] });
nova.enter(0.1, "pop").feel("think", tWhy + 0.2).feel("wow", tScat);
momo.enter(0.35, "pop").feel("happy", tSun).wave(tSun, 1.4);

// the question and the answer, each in its speaker's bubble (the tail points at the speaker)
S.bubble(ctx, "Why is the sky *blue*?", { from: nova, x: sa.cx - 90, y: sa.b - 560, at: tWhy, until: tSun - 0.2 });
S.bubble(ctx, "*Blue* light scatters the most", { from: momo, x: sa.cx + 60, y: sa.b - 560, at: tSun + 0.1, maxWidth: 640 });

// the hero shape: a sun that turns into scattered light on "scatters", then into a blue drop of sky on "fills"
const shape = S.morph([
  { shape: "circle", color: "sun", at: 0 },
  { shape: "sparkle", color: "sky", at: tScat - 0.2 },
  { shape: "drop", color: "blue", at: tFills - 0.2 },
], { x: sa.cx, y: sa.y + 360, size: 470 });
shape.pop(0.05);
S.burst(ctx, sa.cx, sa.y + 360, tScat, { radius: 300, colors: ["sky", "aqua", "white"] });
S.particles(ctx, { kind: "sparks", count: 18, colors: ["sky", "aqua", "white"], area: { x: box.x, y: sa.y, w: box.w, h: 700 } });
