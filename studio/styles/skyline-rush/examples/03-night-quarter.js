// Example: one district changes character. Focus dims the rest of the city, the camera closes in on it, and the
// light crossfades from day to night on the cue word (lightFn + mixLight), so the quarter "wakes up".
const C = S.city;
const tEmpty = C.cue("empty", 0.15), tArt = C.cue("artists", 0.45), tSleep = C.cue("sleeps", 0.85);
const W = C.world(root, { city: "New Harbor", preset: "island", style: "american", seed: 7, yearFrom: 1950, yearTo: 1995, light: "day" });
W.yearSchedule([[0.2, 1950], [tArt, 1962], [V.duration - 0.4, 1995]]);
const d = W.M.districts[4] || W.M.districts[1];                         // index 4 is the industrial quarter
const k = (t) => V.progress(t, tArt - 0.3, tArt + 0.7, "inOutSine");
W.focus = { key: d.key, kFn: k, color: "#F2A33A" };
W.labelAlpha = (t) => 1 - k(t);                                         // the other district names step back
W.lightFn = (L, t, p) => C.mixLight(L, C.lightAt(p, "night"), V.progress(t, tSleep - 0.9, tSleep + 0.6, "inOutSine"));
const core = W.M.cores[0], wide = [];                                    // open on the quarter AND downtown
for (let a = 0; a < 12; a++) wide.push([d.cx + Math.cos(a * 0.5236) * 5, d.cy + Math.sin(a * 0.5236) * 5, 0], [core[0] + Math.cos(a * 0.5236) * 3, core[1] + Math.sin(a * 0.5236) * 3, 3]);
W.camera.frameOn(wide, 0, 0);
W.camera.to({ yaw: -10 }, 0, V.duration);                              // a turn from the first frame
W.camera.frameOn({ x: d.cx, y: d.cy, r: 4.5, h: 1.5 }, tArt - 0.4, V.duration - tArt, { yaw: 8, pitch: 52, minDist: 0.45, maxDist: 0.95 });
W.marker(d.cx, d.cy, { at: tEmpty, until: tArt + 0.4, r: 2.4, color: "#C9D3E6" });
W.label(d.cx, d.cy, 1.2, d.name, { at: tArt + 0.3, big: true, sub: "empty mills, then studios" });
C.yearCounter(root, W, { small: true });
C.lowerThird(root, [
  { at: tEmpty - 0.1, title: "Empty mills", sub: "The factories moved out of town" },
  { at: tSleep - 0.2, title: "The city never sleeps" },
]);
C.vignette(root);
