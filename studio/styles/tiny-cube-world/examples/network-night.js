// Body of scene(V, S, root). Technique: the night theme and elevated data arcs. A message hops phone -> tower ->
// data center -> phone along w.arc paths that appear on their words, each stop flashes a ping, the camera swings
// (w.camera.rotate takes fractions of a quarter turn) on "races", and plain halo labels name each stop without
// boxing the dark scene.
// Script: "Every message leaves your phone, jumps to a tower, races through a data center and lands on a friend's screen."
const tPhone = V.at("phone"), tTower = V.at("tower", tPhone), tRace = V.at("races", tTower), tDc = V.at("data", tRace), tLand = V.at("lands", tDc);

S.iso.head(root, { title: "Where a message *goes*", kicker: "Under a second", at: 0.1 });
const w = S.iso.world(root, { cols: 9, rows: 9, theme: "night", viewport: S.iso.layout(true) });

const you = w.building("phone", 0.6, 0.6, { w: 1.4, d: 1.4, at: 0.2 });
const tower = w.building("tower", 3.6, 2.2, { w: 1.2, d: 1.2, floors: 7, style: "glass", at: tTower - 0.3 });
const dc = w.building("datacenter", 5.2, 4.6, { w: 2.2, d: 2, at: tDc - 0.3 });
const friend = w.building("phone", 6.8, 7, { w: 1.4, d: 1.4, at: tLand - 0.4 });

w.label(you, "You", { at: tPhone, plain: true });
w.label(tower, "Cell tower", { at: tTower + 0.1, plain: true });
w.label(dc, "Data center", { at: tDc + 0.1, plain: true });
w.label(friend, "Your friend", { at: tLand + 0.1, plain: true });

// the hops: elevated arcs glow and march on their word, data packets ride them
w.arc(you, tower, { at: tTower - 0.2, color: "#46E0FF" });
w.arc(tower, dc, { at: tRace, color: "#46E0FF" });
w.arc(dc, friend, { at: tLand - 0.3, color: "#FF6BB5" });
[[1.3, 1.3, tPhone], [4.2, 2.8, tTower], [6.3, 5.6, tDc], [7.5, 7.7, tLand]].forEach((p) => w.ping(p[0], p[1], { at: p[2], color: "#46E0FF" }));

// the town at night: lit windows, a road with headlights, a few walkers
const road = w.road([[0, 4], [8, 4]]);
w.car(road); w.car(road, { kind: "van", phase: 0.5 });
w.building("house", 1, 6, { floors: 2 }); w.building("office", 6.4, 1, { floors: 4 });
w.walker([[0.3, 4.91], [8.7, 4.91]]);
S.iso.scatter(w, { density: 0.22, houses: false });

w.camera.start(you, 1.35);
w.camera.focus(tower, 1.25, tTower - 0.5, 1.0, "inOutSine");
w.camera.rotate(0.15, tRace - 0.2, 1.6);                    // swing the view while the data races...
w.camera.rotate(0, tDc - 0.2, 1.4);                         // ...and back to the classic angle for the wide shot
w.camera.home(tDc - 0.2, 1.4);
