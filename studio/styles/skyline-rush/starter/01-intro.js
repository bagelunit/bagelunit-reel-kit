// Body of scene(V, S, root): one city grows from a fort to a skyline, every change cued on a spoken word.
const C = S.city;
const tGrid = C.cue("grid", 0.35), tSteam = C.cue("steam", 0.55), tSky = C.cue("sky", 0.85);
const W = C.world(root, { city: "New Harbor", preset: "island", style: "american", seed: 7, yearFrom: 1609, yearTo: 2024, viewport: C.layout() });
W.yearSchedule([[0.2, 1609], [tGrid, 1811], [tSteam, 1870], [tSky, 1931], [V.duration - 0.5, 2024]]);
W.camera.grow({ tight: 0.85 });   // opens on the fort, pulls back as the city spreads (owns the distance)
W.camera.orbit(16);               // a slow turn on top; the constant drift keeps every frame moving
C.vignette(root);
C.tag(root, "New Harbor", "an island between two rivers");          // the top stack: tag, then the counter
C.yearCounter(root, W, { population: true, now: 2024, pulse: [tGrid, tSky] });
C.lowerThird(root, [
  { at: tGrid - 0.2, title: "The grid", sub: "Straight avenues across the island" },
  { at: tSteam - 0.1, title: "Steam and steel", sub: "Factories, rail and the first bridge" },
  { at: tSky - 0.1, title: "The race to the sky" },
]);
const fort = W.M.origin;
W.marker(fort[0], fort[1], { at: 0.5, until: tGrid, r: 1.4 });
W.label(fort[0], fort[1], 0.3, "The old fort", { at: 0.7, until: tGrid });
