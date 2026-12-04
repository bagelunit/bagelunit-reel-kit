// Wide world + tracking shot: a long column crosses a snowfield while the camera travels with it. Technique: a world
// wider than the screen (width), army.march over the whole scene, S.camera.track following the column, weather,
// a campfire and crows for life, wreckage for the cost (never gore), then a dim and a centred banner for the number.
const W = V.width, H = V.height;
const w = S.scene(root, { sky: "winter", terrain: "snow", width: W * 2.4, horizon: H * 0.34 });   // a high horizon: more snowfield
S.weather("snow");
S.haze({ n: 3, opacity: 0.3 });
const tSnow = S.at("snow"), tSix = S.at("six"), tHome = S.at("home", tSix);

const y = S.groundY(0.42), size = S.sizeAt(y);
const col = S.army({ faction: "bluecoat", x: w.ww * 0.3, y, size, count: 42, ranks: 3, spacing: size * 0.42, facing: 1, flags: 1, drummer: true });
col.march(0, V.duration + 0.5, size * 0.55 * V.duration, 0);              // slow, beaten pace for the whole shot
S.wagon({ x: w.ww * 0.3 - col.w * 0.75, y: y + 4, size, facing: 1, parent: col, cover: "#CFC6B0" });
const ny = S.groundY(0.66), ns = S.sizeAt(ny);
S.fire({ x: w.ww * 0.6, y: ny, size: ns * 0.45, smoke: false });                  // a dying campfire in the foreground...
S.smoke({ x: w.ww * 0.6, y: ny - ns * 0.3, size: ns * 0.5, life: 5, n: 8, opacity: 0.35, color: "#B8B4AC" });   // ...with pale smoke
S.figure({ faction: "bluecoat", x: w.ww * 0.6 - ns * 0.5, y: ny, size: ns, facing: 1 });
S.wreckage(w.ww * 0.48, S.groundY(0.56), S.sizeAt(S.groundY(0.56)) * 0.5, "drum");
S.crows({ n: 5 });

// the camera travels with the column (track is a pure function of t), a little ahead of it
S.camera.track((t) => { const p = col.at(t); return { x: col.x + p.x + size * 2, y: y - size * 1.4, zoom: 1.5 }; }, 0, 0.01);

S.lowerThird("Russia", { sub: "December 1812", pos: "top", at: 0.3, end: tSix - 0.5 });
S.dim(tSix - 0.2, 0.45, 0.8);
S.banner("One in six came home", { at: tHome - 0.6, pos: "center" });
