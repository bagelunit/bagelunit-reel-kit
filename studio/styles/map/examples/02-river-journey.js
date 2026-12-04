// Example: a journey. A ship rides the river stop by stop on the spoken names while the camera follows it, then the
// camera pulls back and a measured line counts the straight distance. Technique: S.route with times (legs follow the
// river by themselves), S.camera.track with an "until", S.camera.wide, S.measure, labels that end before the pull-back.
const m = S.map(root, { region: "egypt-nile" });
const tA = V.at("Aswan"), tL = V.at("Luxor", tA), tC = V.at("Cairo", tL), tK = V.at("seven", tC);
const stops = ["aswan", "luxor", "cairo"], names = ["Aswan", "Luxor", "Cairo"], at = [tA, tL, tC];

S.kicker("THE FLOOD", { at: 0.2 });
S.headline("A RIVER *ON THE MOVE*", { at: 0.3, pos: "top", end: tL });
S.camera.fly("aswan", 2.4, 0, Math.max(0.6, tA - 0.2), { screen: [0.5, 0.6] });
const r = S.route(stops, { at: tA, times: at, head: "ship", color: "cyan", style: "solid" });

// follow the ship, a little ahead of it, and stop following once it reaches Cairo
S.camera.track((t) => { const h = r.head(t); return { x: h.x + 40, y: h.y - 60, zoom: 2.4 }; }, tA, 0.8, tC + 0.3);
stops.forEach((p, i) => {
  S.pin(p, { at: at[i] - 0.1, color: "cyan" });
  // the middle stop's label leaves before the pull-back, so the wide view is not crowded
  S.label(p, names[i], { at: at[i] + 0.1, box: true, color: "cyan", end: i === 1 ? tC + 0.4 : undefined });
});

// pull back and measure the whole run
S.camera.wide(tC + 0.4, 1.4, { fill: 1.15 });
S.measure("aswan", "cairo", { at: tK - 0.6, dur: 1.0, label: "In a straight line", color: "yellow" });
