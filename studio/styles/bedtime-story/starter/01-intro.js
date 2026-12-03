// Bedtime Story starter: one picture-book page in 9:16. Painting on top, book text below, the cast on the
// painting's floor, every beat cued on a spoken word with S.cue (never typed seconds). The camera floats by itself.
const b = S.book(root);                                     // paper, page turn at 0, slow camera float + push-in
const L = S.layout("art-top");                              // art (top 2/3), text (below), feet, castHeight
const pt = S.painting({ location: "forest", time: "dusk", ...L.art, edge: "b", groundTop: L.groundTop, horizon: L.horizon });
const H = L.castHeight;

const wren = S.character("wren", { x: V.width * 0.3, y: pt.ground(0.3), height: H });
wren.enter(0.2).talk();                                     // fades in, lip-syncs to every spoken word
const fox = S.character("rusty", { x: V.width * 0.72, y: pt.ground(0.72), height: H, face: -1 });
fox.enter(S.cue("fox") - 0.5, "walk-right", 1.2);           // walks in from the right as "fox" is said
wren.gesture(S.cue("met"), "wave").look(S.cue("fox"), 1, -0.2);

// the path he knows: a dotted trail draws itself across the forest floor on "path"
S.trail([[V.width * 0.1, L.feet + 25], [V.width * 0.46, L.feet - 5], [V.width * 0.6, L.feet - 100], [V.width * 0.86, L.feet - 190]], { at: S.cue("path") - 0.2, dur: 1.3, width: V.s(56) });
fox.gesture(S.cue("path"), "present");
S.object("lantern", { x: V.width * 0.52, y: L.feet - V.s(60), size: V.s(130) }).paintOn(S.cue("knew") - 0.1);   // set down on the path
S.fireflies({ ...L.art, n: 14, from: 0.6 });

const txt = S.pageText("Deep in the old wood, *Wren* met a fox who knew every path by heart.", { ...L.text, size: V.s(60), dropCap: true });
txt.show(0.2).speak(0.25);                                  // words ink in as they are spoken
S.ornament("fleuron", { x: V.width / 2, y: L.text.y + L.text.h + V.s(2), w: V.s(200) }).paintOn(0.6);
