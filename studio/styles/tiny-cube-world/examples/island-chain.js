// Body of scene(V, S, root). Technique: no single island. Each step of a supply chain is its own floating slab
// (w.slabAdd with an S.iso.blob shape); the stops build on their words and the last island rises out of the sky on
// its word, crates ride a goods conveyor between them (w.flow goods), a cargo plane
// circles overhead, and numbered badge labels mark the order. The camera follows the chain top to bottom.
// Script: "A farm grows the beans. A factory roasts them. A port ships them over the sea, and a cafe pours your cup."
const keys = ["farm", "factory", "port", "cafe"];
const t = []; keys.forEach((k, i) => t.push(V.at(k, i ? t[i - 1] : 0)));

S.iso.head(root, { title: "The journey of *coffee*", kicker: "Supply chain", at: 0.1 });
const w = S.iso.world(root, { cols: 10, rows: 10, island: false, theme: "day", headroom: 2, viewport: S.iso.layout(true) });

// four small islands down the diagonal: three float there from frame 0 (so the picture is never empty sky),
// the last one rises on its word
const spots = [[0, 0], [3, 3], [5.5, 5.5], [8, 8]].map((p) => ({ x: p[0], y: p[1] }));
spots.forEach((s, i) => w.slabAdd({ shape: S.iso.blob(s.x + 1, s.y + 1, 1.45, 14, i + 3), at: i === 3 ? t[3] - 0.7 : null, thick: 0.7 }));
const stops = [
  S.iso.fillLot(w, { x: 0, y: 0, w: 2, d: 2 }, "farm", { at: t[0] - 0.2 }),
  [w.building("factory", 3, 3, { w: 2, d: 2, at: t[1] - 0.2 })],
  S.iso.fillLot(w, { x: 5.5, y: 5.5, w: 2, d: 2 }, "portyard", { at: t[2] - 0.2 }),
  [w.building("shop", 8.2, 8.2, { w: 1.6, d: 1.6, at: t[3] - 0.2, accent: "#FF6F59" })],
];
const names = ["Farm", "Roastery", "Port", "Cafe"];
stops.forEach((g, i) => w.label(g[0], names[i], { at: t[i] + 0.2, badge: String(i + 1), color: w.pal.accents[i] }));

// goods move between the islands once both ends exist
w.flow([[2, 1.5, 0.35], [3.2, 3.6, 0.35]], { at: t[1] + 0.3, goods: true, pipe: true, speed: 1.1 });
w.flow([[5, 4.5, 0.35], [5.8, 6, 0.35]], { at: t[2] + 0.3, goods: true, pipe: true, speed: 1.1 });
w.plane([[5, 9, 3], [9, 5, 3], [5, 1, 3.4], [1, 5, 3.2]], { at: t[2] + 0.4, speed: 2.2 });
w.crowd(9.3, 9.2, 3, { at: t[3] });
w.clouds(2);

// the camera travels down the chain with the words, then shows the whole route
S.iso.follow(w, spots.map((s) => [s.x + 1, s.y + 1, 0.6]), t, 1.45);
