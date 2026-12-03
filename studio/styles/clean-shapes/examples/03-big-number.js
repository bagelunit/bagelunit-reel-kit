// Body of scene(V, S, root). Technique: a data beat. A counting S.bigNumber lands on its words, swaps for a second
// number, and a crowd of small hearts (S.grid) fills in one by one to make the total feel big.
// Narration: "Your heart beats about one hundred thousand times a day. That adds up to over thirty five million beats every year."
const ctx = S.scene(root, { world: "body" });
const sa = ctx.safe, box = ctx.inner;

const tHeart = S.when("heart"), tHundred = S.when("hundred"), tAdds = S.when("adds"), tThirty = S.when("thirty"), tYear = S.when("year");

// the hero: a big heart at the top that beats (a quick pulse). It pops in as the shot opens (a later shot's
// first half second is its build-in) and gets a burst on its word.
S.illus("heart", { x: sa.cx, y: sa.y + 260, size: 380 }).pop(0.05).pulse(0.06, 0.8);
S.burst(ctx, sa.cx, sa.y + 260, tHeart, { radius: 240, colors: ["pink", "white", "sun"] });

// number one counts up while the words are spoken, then shrinks away for number two
const n1 = S.bigNumber(ctx, { value: 100000, suffix: " a day", at: tHundred - 0.3, dur: 1.4, size: 210, y: sa.y + 620 });
n1.exit(tAdds);
S.bigNumber(ctx, { value: 35, suffix: " million", at: tThirty - 0.2, dur: 1.2, size: 260, y: sa.y + 620, color: "white" });

// the crowd: 15 small hearts in a 5 x 3 grid under the number, one popping every 0.1 s from "adds"
const cells = S.grid({ x: box.x, y: sa.y + 800, w: box.w, h: 430 }, 15, 5);
cells.forEach((c, i) => {
  S.illus("heart", { x: c.x, y: c.y, size: 110, color: i % 4 === 0 ? "pink" : null, seed: i }).pop(tAdds + i * 0.1).pulse(0.08, 0.8);
});

S.tag(ctx, "every *year*", { y: sa.b - 90, at: tYear - 0.1, size: 60, tone: "solid", color: "sun" });
S.burst(ctx, sa.cx, sa.y + 620, tThirty, { radius: 280 });
