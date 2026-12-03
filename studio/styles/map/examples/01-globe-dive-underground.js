// Example: a globe intro that dives into the region, a dashed polygon zone, an underground cross-section and a
// counting stat card. Technique: S.globe -> S.camera.fly after gl.done, S.zone(null, { pts }), S.crossSection, S.stat.
const m = S.map(root, { region: "africa" });
const tS = V.at("Sahara"), tH = V.at("hidden", tS), tA = V.at("aquifer", tH), tN = V.at("thousand", tA);

// the globe spins past "Sahara", then dives in; nothing else shows until gl.done. A first scene opens V.enter (1 s)
// into itself, so give the spin at least 2.4 s or the opening frame already shows the globe at rest.
const gl = S.globe(root, { target: "26,23", at: 0, spinDur: Math.max(2.4, tS + 0.4), holdDur: 0.3, zoomDur: 1.0 });
S.camera.fly("26,22", 2.1, gl.done - 0.4, 1.6, { screen: [0.5, 0.36] });

// the hidden sea: a dashed glowing outline over four countries, then its name
S.zone(null, { pts: ["21,28", "30,28.5", "33,22", "29,15.5", "21.5,16.5"], at: Math.max(tH, gl.done - 0.2), color: "cyan", dashed: true });
S.label("26,22", "Nubian aquifer", { at: Math.max(tA, gl.done + 0.2), box: true, color: "cyan", sub: "Under 4 countries" });

// below the dunes: the cross-section fills the lower half, the stat card counts up top-left
S.crossSection({ at: tA + 0.4, kind: "water", title: "Below the dunes", depth: "-500 M", label: "Ancient water", pos: "bottom" });
S.stat({ at: tN - 0.3, value: 150000, caption: "Cubic km of water", color: "cyan", pos: "tl" });
