// Example: one landmark rises on its cue word while the camera flies in from the whole city to the tower.
const C = S.city;
const W = C.world(root, { city: "New Harbor", preset: "island", style: "american", seed: 7, year: 1931, districtLabels: false });
const M = W.M, core = M.cores[0];
const tRise = C.cue("tower", 0.3), dur = Math.max(1, Math.min(3, V.duration - tRise - 1.2));
const T = C.addLandmark(M, "supertall", "Harbor Tower", { x: core[0], y: core[1], p: 0, h: 12, clearLot: true, bornMax: W.clock.p(1931) });
C.vignette(root);
C.yearCounter(root, W, { small: true, era: false });
if (T) {
  T.qFn = (t) => V.ease.inOutSine(V.progress(t, tRise, tRise + dur));   // build-up 0..1, driven by time
  // one long fly-in from the whole city to a frame around the finished tower (and a 10 degree turn)
  W.camera.frameOn({ x: T.x, y: T.y, r: 3.5, h: T.z0 + T.h }, 0.2, V.duration - 0.4, { yaw: 10, maxDist: 1 });
  W.marker(T.x, T.y, { at: tRise - 0.6, until: tRise + 0.8, r: 1.3 });   // where it will stand
  W.label(T.x, T.y, T.z0 + T.h, "Harbor Tower", { at: tRise + dur * 0.5, big: true, follow: (W2, t) => T.z0 + T.h * T.qFn(t) + 0.1 });
  C.stat(root, { value: (t) => 400 * T.qFn(t), unit: " m", label: "height", max: 400, at: tRise });
}
C.lowerThird(root, [{ at: C.cue("taller", 0.7) - 0.1, title: "Taller than anything", sub: "Four hundred metres of steel" }]);
