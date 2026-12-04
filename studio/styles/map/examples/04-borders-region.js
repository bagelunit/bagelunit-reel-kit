// Example: borders and a highlighted region from the author's own outline data, pasted into the shot file as GeoJSON.
// Technique: S.borders (every frontier draws itself, feature after feature, then the dashes march), S.region with
// pick (one country fills on its spoken name, the camera frames it with fit, its label comes from the data), a polygon
// with a hole (the enclave stays empty) and a second S.region for the enclave itself.
//
// INVENTED DATA, NOT A REAL PLACE. "Veloria" and "Ostra" are made up for this example. Their coordinates sit on the
// generic "continent" map (its own pretend lon/lat, x -20..20, y -13..13), so the example runs with no dataset. For
// real borders paste your own GeoJSON (docs.md, "Borders and regions": where to get it, rights, how to simplify it).
const LANDS = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: { name: "Veloria", invented: true }, geometry: { type: "Polygon", coordinates: [
      [[-7, 6], [-1, 7.5], [4, 6], [6, 2], [4, -2.5], [-1, -3.5], [-6, -2], [-8.5, 2], [-7, 6]],
      [[1, 1], [3, 1.6], [3.6, -0.4], [1.8, -1.3], [0.4, -0.2], [1, 1]],            // a hole: the enclave
    ] } },
    { type: "Feature", properties: { name: "Ostra", invented: true }, geometry: { type: "Polygon", coordinates: [
      [[1, 1], [3, 1.6], [3.6, -0.4], [1.8, -1.3], [0.4, -0.2], [1, 1]],
    ] } },
    { type: "Feature", properties: { name: "Frontiers", invented: true }, geometry: { type: "MultiLineString", coordinates: [
      [[-8.4, 7.3], [-7.6, 6.6], [-7, 6]],
      [[-6, -2], [-7.5, -4.5], [-9.5, -7.2]],
      [[6, 2], [10, 2.6], [13.2, 3]],
      [[4, 6], [5.5, 8.4], [6.5, 10.2]],
      [[-1, -3.5], [0.2, -6], [1, -8.2]],
    ] } },
  ],
};
const m = S.map(root, { region: "continent" });
const tI = V.at("invented"), tN = V.at("nations", tI), tV = V.at("Veloria", tN), tIn = V.at("Inside", tV), tC = V.at("city", tIn);

S.kicker("MADE-UP MAP", { at: 0.2 });
S.headline("AN *INVENTED* CONTINENT", { at: 0.35, pos: "top", end: tV - 0.2 });
S.camera.push(1.08, 0, tV);

// every frontier draws itself as the nations are named: the ink style is thin white dashes that keep marching
S.borders(LANDS, { at: tN - 0.4, dur: 1.2, stagger: 0.25, style: "ink" });

// the hero: one country fills red on its name and the camera frames it; its hole (the enclave) stays empty
// (labelPlace keeps the label on the open west side, clear of the enclave)
S.region(LANDS, { pick: "Veloria", at: tV - 0.15, color: "red", label: true, sub: "No coast", fit: true, labelPlace: "-7.2,0.6", labelEnd: tIn + 0.2 });

// the payoff: the enclave lights up yellow inside it, then the line that names the idea
S.region(LANDS, { pick: "Ostra", at: tIn, color: "yellow", label: "Free city" });
S.headline("A COUNTRY *INSIDE* A COUNTRY", { at: tC + 0.2, pos: "bottom" });
