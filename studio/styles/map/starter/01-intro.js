// Body of scene(V, S, root). Places are anchor names of the region (S.places("australia")) or "lon,lat" strings.
// Cue everything on spoken words with V.at("word", after); never type seconds.
const m = S.map(root, { region: "australia" });   // relief map, clouds, living sea, a camera that always drifts
const tWest = V.at("north-west"), tP = V.at("Pilbara", tWest), tRock = V.at("rocks", tP), tB = V.at("billion", tRock);

// the hook: the whole country in view, a kicker and a headline while the camera creeps in
S.kicker("FACT #1", { at: 0.2 });
S.headline("EARTH'S *OLDEST* GROUND", { at: 0.35, pos: "top", end: tP - 0.15 });
S.camera.push(1.12, 0, tP);

// the place: fly in (landing it a little above centre, clear of the bottom headline), then zone, ring, arrow, label
S.camera.fly("pilbara", 2.3, tP - 0.7, 1.6, { screen: [0.46, 0.42] });
S.zone("pilbara", { at: tP - 0.4, r: 0.12, color: "red" });
S.ring("pilbara", { at: tP - 0.2, r: 0.06 });
S.arrow("auto", "pilbara", { at: tP - 0.3 });
S.label("pilbara", "The Pilbara", { at: tP + 0.1, box: true, sub: "Western Australia" });

// the payoff: the ancient outcrops light up one by one, then the number lands
S.dots({ n: 16, around: "pilbara", r: 0.09, seed: 4 }, { at: tRock, color: "yellow" });
S.headline("HIDDEN FOR *3 BILLION* YEARS", { at: tB - 0.1, pos: "bottom" });
