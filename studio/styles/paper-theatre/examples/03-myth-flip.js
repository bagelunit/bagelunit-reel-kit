// Example: myth versus fact with a card that flips over on its word. Technique: two stacked paper cards with
// cut-paper text; on "actually" the front squashes to its edge (.flip on the x axis), is hidden at the half-way
// step (.set { o: 0 }), and the back unfolds ("flip" entrance) with a FACT stamp. Underwater set life, a paper fish
// swimming with .move and a cat puppet reacting.
// Script: examples/03-myth-flip.txt
const sc = S.scene(root, { set: "underwater" });
const L = S.layout("talk");
const W = V.width, cx = W / 2, cy = L.bubble.y + L.bubble.h / 2 + V.s(20);
const tFlip = S.cue("actually") - 0.1, half = 0.25;

// the front: MYTH
const front = [
  S.paper("round", { parent: sc.top, x: cx, y: cy, w: V.s(800), h: V.s(400), color: "cream", tex: "card", kind: "card", label: "myth" }),
];
const fTag = S.cutText("MYTH", { mode: "stencil", size: V.s(56), x: cx, y: cy - V.s(120) });
const fTxt = S.cutText("Goldfish forget in *3 seconds*", { mode: "strip", size: V.s(64), x: cx, y: cy + V.s(40), maxWidth: V.s(700), maxLines: 2 });
front[0].place(0.2, "hand");
fTag.place(0.5, { how: "stamp" });
fTxt.place(0.5, { sync: true });
[front[0], ...fTag.pieces, ...fTxt.pieces].forEach((p) => p.flip(tFlip, half * 2, "x").set(tFlip + half, { o: 0 }));

// the back: FACT
S.paper("round", { parent: sc.top, x: cx, y: cy, w: V.s(800), h: V.s(400), color: "lime", tex: "card", kind: "card", label: "fact" }).place(tFlip + half, "flip");
S.cutText("FACT", { mode: "stencil", size: V.s(56), x: cx, y: cy - V.s(120), paper: "tomato" }).place(tFlip + half + 0.2, { how: "stamp" });
S.cutText("They remember for *months*", { mode: "strip", size: V.s(64), x: cx, y: cy + V.s(40), maxWidth: V.s(700), maxLines: 2 }).place(tFlip + half + 0.1, { sync: true });

// a fish swims across below the card; the cat watches it, then is shocked by the fact
const fish = S.prop("fish", { parent: sc.mid, x: W * 0.25, y: L.feet - V.s(400), size: V.s(150) });
fish.place(0.3, "slide-right").move(1.0, Math.max(1, tFlip - 1.2), { x: W * 0.45 }, { ease: "linear" }).wiggle(tFlip, 1.2, 8);
const cat = S.puppet("mittens", { x: W * 0.36, y: L.feet, size: L.puppetSize * 0.55 });
cat.enter(0.2, "left").talk().look(1.0, 1).gesture(S.cue("months"), "shock");
S.puppet("ada", { x: L.right, y: L.feet, size: L.puppetSize, face: -1 }).enter(0.4, "right").gesture(tFlip, "present").look(0.6, -1);
