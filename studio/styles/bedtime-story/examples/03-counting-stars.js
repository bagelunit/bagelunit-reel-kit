// Example: one striking number. Technique: "inset" layout (an oval night painting in the middle of the page), a
// painted title above it, S.bigNumber counting up on its word in moonlight colours, twinkles and fireflies over the whole page, and the owl's thought
// told in a painted bubble whose tail points at her head. Type stays steady while the picture floats.
// Script: examples/03-counting-stars.txt
const b = S.book(root);
const L = S.layout("inset");
const pt = S.painting({ location: "night-sky", time: "night", ...L.art, edge: "oval", groundTop: 0.86, horizon: 0.72 });
S.twinkles({ x: L.art.x + 80, y: L.art.y + 60, w: L.art.w - 160, h: L.art.h * 0.55, n: 28 });

S.paintedText("How many *stars*?", { ...L.title, size: V.s(96), at: 0.3, dur: 0.9 });

const owl = S.character("sage", { x: V.width * 0.3, y: L.feet, height: L.castHeight });
owl.enter(0.3).talk().look(0.4, 0.4, -1);                     // looks up at the sky
owl.gesture(S.cue("counted"), "think", 1.4);

// the number lands as it is said, painted in moonlight colours over the dark sky, and keeps breathing
const tN = S.cue("thousand") - 0.4;
S.bigNumber(2000, { x: L.art.x + L.art.w * 0.3, y: L.art.y + V.s(170), w: L.art.w * 0.6, size: V.s(200), suffix: "+", at: tN, dur: 1.1, colors: ["butter", "honey", "cream"] });
S.fireflies({ x: 80, y: 300, w: 900, h: 1300, n: 22, from: 0.2 });   // motes drift over the whole page, paper too
const bub = S.bubble("Every one of them!", { cx: V.width * 0.62, bottom: L.feet - V.s(300), maxW: V.s(520), kind: "thought", tail: owl.headCenter(1), from: S.cue("every") - 0.2 });
const txt = S.pageText("*Sage* counted the stars. More than two thousand, every clear night.", { ...L.text, size: V.s(56), align: "center" });
txt.show(0.2).speak(0.25);
