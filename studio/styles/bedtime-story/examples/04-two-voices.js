// Example: a two-voice exchange. Technique: "full" layout (the painting fills the frame), a cream S.card for the
// book text, S.lineWindows to split the narration into lines, one talk() window per speaker, listener reactions,
// and camera moves (b.camera.to) that settle on whoever is speaking.
// Script: examples/04-two-voices.txt
const b = S.book(root);
const L = S.layout("full");
const pt = S.painting({ location: "cottage", time: "dusk", ...L.art, edge: "none", groundTop: L.groundTop, horizon: L.horizon });
const nana = S.character("nana", { x: V.width * 0.3, y: L.feet, height: L.castHeight });
const oli = S.character("oli", { x: V.width * 0.72, y: L.feet, height: L.castHeight, face: -1 });
nana.enter(0.2);
oli.enter(0.4);

// one window per spoken line (found in the voice's word times, spread evenly when a line is missing)
const [q, a] = S.lineWindows(["Are you lost, asked Nana.", "Not lost, said Oli, just looking for the way home."]);
nana.talk(q.start, q.end).gesture(q.start + 0.1, "open");
oli.look(q.start, -1).gesture(q.end - 0.3, "shrug");
oli.talk(a.start, a.end).gesture(a.start + 0.6, "point", 1.4);
nana.look(a.start, 1).gesture(S.cue("home") , "nod");

// the camera leans toward whoever speaks
b.camera.to(q.start, 0.9, { focus: nana.headCenter(0), zoom: 1.1 }).to(a.start, 1.0, { focus: oli.headCenter(0), zoom: 1.12 });

S.fireflies({ x: 100, y: 500, w: 880, h: 600, n: 10, color: "#F6D27A", dim: 0.6 });

S.card({ ...L.card, at: 0.2 });
const txt = S.pageText("\"Are you lost?\" asked Nana. \"Not lost,\" said *Oli*, \"just looking for the way home.\"", { ...L.text, size: V.s(52) });
txt.show(0.3).speak(0.3);
