// Body of scene(V, S, root). Technique: a 3D bar chart made of the world itself. Each bar is a block that rises on
// its spoken number while a label counts up, the camera glides from bar to bar and pulls back (camera.home) to show
// the trend, and a turbine field, a road and cars keep the diorama alive around the data.
// Script: "Ten years ago this town used ten megawatts. Then it used thirty. Today it needs sixty."
const keys = ["ten megawatts", "thirty", "sixty"];
const t = keys.map((k, i) => V.at(k, i ? V.at(keys[i - 1]) : 0));
const data = [
  { year: "2014", value: 10, h: 1.1, color: "#4C8DF6" },
  { year: "2019", value: 30, h: 2.6, color: "#FFB020" },
  { year: "Today", value: 60, h: 4.6, color: "#FF6F59" },
];

S.iso.head(root, { title: "Power use *keeps climbing*", kicker: "Energy", at: 0.1 });
// crop 1.05: a chart must show every bar, so the island corners stay in the frame (the portrait default 1.4 lets them run off)
const w = S.iso.world(root, { cols: 8, rows: 8, theme: "mint", headroom: 4.4, crop: 1.05, viewport: S.iso.layout(true) });

// the bars stand side by side on screen: along x + y = constant, so none hides another (screen x follows x - y)
const bars = data.map((d, i) => {
  const x = 1.0 + i * 1.9, y = 4.4 - i * 1.9;
  w.area(Math.round(x), Math.round(y), Math.round(x) + 1, Math.round(y) + 1, "plaza", t[i] - 0.4);
  w.groundText(x + 1, y + 2.05, d.year, { size: 0.55, at: t[i] - 0.3 });
  const b = w.block(x + 0.2, y + 0.2, { w: 1.5, d: 1.5, h: d.h, color: d.color, at: t[i] - 0.35, dur: 0.7, win: { rows: Math.round(d.h * 2), cols: 2, lit: 0.3 } });
  // the count starts with the rise and lands within half a second of the word (the last word can be the scene's last)
  w.label(b, "", { at: t[i] - 0.25, value: { from: 0, to: d.value, suffix: " MW", dur: 0.7 }, color: d.color, lift: 30 });
  w.ping(x + 1, y + 1, { at: t[i] - 0.1, color: d.color });
  return b;
});

// a living edge: a road with traffic in front, turbines turning behind, cottages and trees
const road = w.road([[0, 7], [7, 7]]);
w.car(road); w.car(road, { kind: "truck", phase: 0.5 });
S.iso.fillLot(w, { x: 0, y: 0, w: 2, d: 2 }, "turbines");
S.iso.fillLot(w, { x: 6, y: 4, w: 2, d: 2 }, "cottages");
S.iso.scatter(w, { density: 0.25, houses: false });
w.clouds(1);

// camera: close on the first bar, glide to the second, pull back to the whole chart as the last one rises
w.camera.start(bars[0], 1.3);
w.camera.focus(bars[1], 1.3, t[1] - 0.6, 1.0, "inOutSine");
w.camera.home(t[2] - 0.5, 1.2);
