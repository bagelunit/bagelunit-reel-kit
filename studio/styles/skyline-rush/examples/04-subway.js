// Example: a custom drawable. W.fxFn draws after the buildings every frame, so a route can be painted onto the
// 3D city with S.city.proj: the line grows from its cue word, stations pop as it reaches them, trains run on it.
const C = S.city;
const W = C.world(root, { city: "New Harbor", preset: "island", style: "american", seed: 7, yearFrom: 1904, yearTo: 1930 });
const tOpen = C.cue("opened", 0.25), tNorth = C.cue("north", 0.7);
W.yearSchedule([[0.2, 1904], [tNorth - 0.3, 1910], [V.duration - 0.4, 1930]]);
const names = ["Old Town", "Midtown", "Uptown"];
const stops = names.map((n) => C.district(W.M, n)).filter(Boolean).map((d) => [d.cx, d.cy]);
// open framed on the route, then turn slowly while the city spreads along it
const route = [];
stops.forEach((q) => { for (let a = 0; a < 8; a++) route.push([q[0] + Math.cos(a * 0.785) * 3, q[1] + Math.sin(a * 0.785) * 3, 0.5]); });
if (route.length) W.camera.frameOn(route, 0, 0, { pitch: 52 }).to({ yaw: -14 }, 0, V.duration - 0.3, "linear");
const seg = [], cum = [0];
for (let i = 1; i < stops.length; i++) { seg.push(Math.hypot(stops[i][0] - stops[i - 1][0], stops[i][1] - stops[i - 1][1])); cum.push(cum[i - 1] + seg[i - 1]); }
const total = cum[cum.length - 1] || 1;
const at = (u) => {                                                     // point at distance u along the route
  for (let i = 1; i < stops.length; i++) if (u <= cum[i] || i === stops.length - 1) {
    const f = Math.min(1, Math.max(0, (u - cum[i - 1]) / (seg[i - 1] || 1)));
    return [stops[i - 1][0] + (stops[i][0] - stops[i - 1][0]) * f, stops[i - 1][1] + (stops[i][1] - stops[i - 1][1]) * f];
  }
  return stops[0];
};
const grow = (t) => total * V.progress(t, tOpen, tOpen + 2.2, "inOutSine");
W.fxFn = (W2, ctx, t) => {
  if (stops.length < 2) return;
  const len = grow(t), P = W2.P, z = 0.35;
  if (len <= 0.01) return;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  [[18, "rgba(242,163,58,0.25)"], [8, "#F2A33A"]].forEach(([w, col]) => {
    ctx.beginPath();
    for (let u = 0; u <= len; u += 0.25) { const q = at(u), s = C.proj(P, q[0], q[1], z); u ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); }
    const e = at(len), se = C.proj(P, e[0], e[1], z); ctx.lineTo(se[0], se[1]);
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  });
  stops.forEach((q, i) => {                                             // stations pop when the line reaches them
    const pop = V.progress(len, cum[i] - 0.01, cum[i] + 1.2, "outBack");
    if (pop <= 0) return;
    const s = C.proj(P, q[0], q[1], z);
    ctx.beginPath(); ctx.arc(s[0], s[1], 13 * pop, 0, Math.PI * 2); ctx.fillStyle = "#FFFFFF"; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = "#F2A33A"; ctx.stroke();
  });
  for (let k = 0; k < 2; k++) {                                         // two trains shuttle along the open part
    const ph = ((t * 0.12 + k * 0.5) % 1), u = (ph < 0.5 ? ph * 2 : 2 - ph * 2) * len;
    const q = at(u), s = C.proj(P, q[0], q[1], z + 0.05);
    ctx.beginPath(); ctx.arc(s[0], s[1], 9, 0, Math.PI * 2); ctx.fillStyle = "#FFF4D6"; ctx.fill();
  }
};
C.vignette(root);
C.yearCounter(root, W, { population: true });
C.lowerThird(root, [
  { at: tOpen + 0.2, title: "The first subway", sub: "Old Town to Uptown in one line" },
  { at: tNorth - 0.1, title: "The city follows the line" },
]);
