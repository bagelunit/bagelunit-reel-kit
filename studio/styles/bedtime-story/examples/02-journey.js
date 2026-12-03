// Example: a journey told stop by stop. Technique: "art-bottom" layout (text on top, a tall painting below),
// S.trail with one time per stop so the walker arrives on each spoken word, landmarks painting on just before she
// reaches them (the bridge sits ON the road, under the cast), and a camera move (b.camera.to) up the road.
// Script: examples/02-journey.txt
const b = S.book(root);
const L = S.layout("art-bottom");
S.painting({ location: "meadow", time: "day", ...L.art, edge: "t", groundTop: 0.3, horizon: 0.16, sun: [0.82, 0.06] });

// four points on a winding road (feet stay inside the safe zone, the head never reaches the text)
const W = V.width;
const stops = [[W * 0.22, 1540], [W * 0.68, 1440], [W * 0.32, 1330], [W * 0.62, 1220]];
const times = [S.cue("went") - 0.2, S.cue("bridge"), S.cue("mill"), S.cue("hill")];
const road = S.trail(stops, { times, width: V.s(74), roadAt: 0.3 });
const pippin = road.walker("pippin", { height: L.castHeight * 0.7 });
pippin.enter(0.2).talk();

// landmarks paint on just before she reaches each one
S.object("bridge", { x: stops[1][0], y: stops[1][1] - V.s(40), size: V.s(230), parent: b.mid }).paintOn(times[1] - 0.7, 1);
S.object("windmill", { x: W * 0.24, y: 1120, size: V.s(200) }).paintOn(times[2] - 0.7, 1);
S.object("tree", { x: W * 0.7, y: 1100, size: V.s(190) }).paintOn(times[3] - 0.7, 1);
S.leaves({ ...L.art, n: 18, kind: "petal" });                 // drifting petals: life from the first frame

// the camera drifts up the road with her
b.camera.to(times[1], times[3] - times[1] + 0.6, { focus: [W * 0.5, 1280], zoom: 1.09 });

const txt = S.pageText("Then off went *Pippin*, over the bridge, past the mill and up the hill.", { ...L.text, size: V.s(62), dropCap: true, valign: "top" });
txt.show(0.15).speak(0.2);
