// Technique: one map for the whole scene, laid out for a tall frame: the map card in the top two thirds,
// a narrator in a corner inset (its own camera, so it never moves when the map zooms), fronts, arrows,
// a zoom on the key place, a target, and a counter that lands on the number word.
const tFront = V.at("front"), tThen = V.at("Then"), tBel = V.at("Belgium");
const tSix = V.at("six"), tCh = V.at("Channel");

const sh = S.scene("plain", { color: "#E6D8B6" });          // paper backdrop for the whole scene
const Ww = sh.Ww;                                             // 562 units wide in a tall frame
// map card: x, y, w, h in world units (the frame is 1000 tall); names fit the window to those places
const M = sh.map({ x: 22, y: 150, w: Ww - 44, h: 470, names: ["belgium", "france", "germany", "channel"] });
M.region("france", "france", 0.4).region("germany", "germany", 0.9);
M.front([{ lon: 8.2, lat: 49.4 }, { lon: 7.7, lat: 48.3 }, { lon: 7.4, lat: 47.6 }], tFront, { color: "#2B2A33" });
M.label("The line", tFront + 0.5, { at: { lon: 4.6, lat: 47.6 }, size: 34 });
M.region("belgium", "belgium", tBel - 0.3);
M.arrow("germany", "belgium", tThen + 0.2, { curve: -0.25 });
M.arrow("belgium", "channel", tBel + 0.6, { curve: 0.3 });
M.zoomTo("belgium", tBel, 1.2, 1.2, 0.6);
M.target("channel", tCh, { label: "The Channel" });

// narrator: an inset view in the lower left; groundY 500 puts the feet in the middle of the inset
const nar = sh.inset({ x: 0, y: 0.63, w: 0.5, h: 0.37 }, { groundY: 500 });
const gen = nar.character({ role: "general", nation: "germany" },
  { x: nar.Ww * 0.5, y: 500 - 278 * 1.4, scale: 1.4, facing: 0.6, expression: "serious", prop: "pointer", gesture: "hold" });
S.narrate(gen);
gen.beats([
  { word: "still", expression: "tired", gesture: "cross" },
  { word: "Then", expression: "determined", gesture: "point-up", hop: 24 },
  { word: "around", gesture: "point" },
  { word: "Channel", expression: "excited", gesture: "fist-up", hop: 30 },
]);
S.dateTag("Spring 1940", 0.15, { x: 0.3, y: 0.15 });
S.stat(6, tSix, { suffix: " weeks", x: 0.72, y: 0.7, size: 104, dur: 0.7, color: "#D7263D" });
