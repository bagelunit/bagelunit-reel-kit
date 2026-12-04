// Example: a three-item list on a cork pinboard. Technique: S.layout("board"), paper cards pressed on by hand on
// their words (S.cue), a push pin and washi tape that land after each card, sticker props stamped on the card,
// typewriter labels, and a small puppet in the corner pointing at each item as it lands.
// Script: examples/02-pinboard-list.txt
const sc = S.scene(root, { set: "cork", push: 0.04 });
const L = S.layout("board");
const W = V.width;

const title = S.cutText("A bee *needs*", { mode: "strip", size: V.s(100), y: L.title.y });
title.place(0.15);                                          // lands at once: the hook frame is never empty
S.tape({ x: W / 2 - title.w / 2 + V.s(10), y: L.title.y + V.s(8), w: V.s(130), r: -24, kind: "pink" }).place(0.6, "stamp");

const items = [
  { word: "flowers", prop: "flower", label: "flowers", color: "yellow" },
  { word: "water", prop: "drop", label: "water", color: "sky" },
  { word: "home", prop: "house", label: "a warm home", color: "tomato" },
];
const otto = S.puppet("otto", { x: L.right - V.s(40), y: L.feet, size: L.puppetSize, face: -1 });
otto.enter(0.2, "right").talk();
items.forEach((it, i) => {
  const t = S.cue(it.word) - 0.25;
  const y = L.board.y + V.s(90) + i * V.s(180), x = W * 0.47, r = (i % 2 ? 1.6 : -1.8);
  S.paper("rect", { parent: sc.mid, x, y, w: V.s(720), h: V.s(170), color: it.color, tex: "card", r, kind: "card", label: it.label }).place(t, "hand");
  S.pin({ parent: sc.mid, x: x - V.s(320), y: y - V.s(58), color: i === 1 ? "yellow" : "red" }).place(t + 0.35, "stamp");
  S.prop(it.prop, { parent: sc.mid, x: x - V.s(230), y, size: V.s(130) }).place(t + 0.15, "stamp");
  S.cutText(it.label, { mode: "label", size: V.s(64), x: x + V.s(70), y, maxWidth: V.s(440) }).place(t + 0.2, { how: "stamp" });
  otto.gesture(t + 0.1, "point", 0.9);
});
