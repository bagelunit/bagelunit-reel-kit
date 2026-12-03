// Portrait depth: the attacking columns big in the foreground, the defending line small on the ridge above them.
const w = S.scene(root, { sky: "golden", terrain: "hills" });   // painted sky, hills and field; clouds and cloud shadows drift
S.haze({ n: 4, opacity: 0.22 });
const f = S.field({ far: 0.16 });             // near / far ground lines with perspective-matched soldier sizes
const W = w.ww;
const tCols = S.at("columns"), tCharge = S.at("charged", tCols), tStraight = S.at("straight", tCharge), tFire = S.at("British", tStraight);

// the defenders: a thin line on the ridge, a gun on its flank, smoke from the guns beyond
const brit = S.army({ faction: "redcoat", x: W * 0.6, y: f.far.y, size: f.far.size, count: 56, ranks: 2, facing: -1, flags: 2 });
const gun = S.cannon({ faction: "redcoat", x: W * 0.92, y: f.far.y + 6, size: f.far.size * 0.9, facing: -1 });
S.smoke({ layer: "far", x: W * 0.15, y: w.horizon, size: 70, life: 7, n: 10, dir: [0.25, -1], opacity: 0.4 });

// the attackers: two deep columns, 5 abreast; the second, nearer and bigger, marches in on "columns"
const c1 = S.army({ faction: "bluecoat", formation: "column", files: 5, count: 30, rankGap: f.near.size * 0.13, x: W * 0.36, y: f.near.y, size: f.near.size, facing: 1, drummer: true });
const y2 = S.groundY(0.7), c2 = S.army({ faction: "bluecoat", formation: "column", files: 5, count: 25, rankGap: S.sizeAt(y2) * 0.13, x: -W * 0.12, y: y2, size: S.sizeAt(y2), facing: 1, flags: 1 });
c1.march(0, tCharge, W * 0.05, -f.near.size * 0.25);
c2.march(tCols - 0.8, tCharge - tCols + 0.8, W * 0.3, 0);
[c1, c2].forEach((c, i) => c.charge(tCharge + i * 0.25, V.duration - tCharge, W * 0.2, -(f.near.y - f.far.y) * 0.3));

brit.volley(tFire); gun.fire(tFire + 0.35);
S.smoke({ x: W * 0.6, y: f.far.y - f.far.size * 0.6, burst: true, n: 10, at: tFire + 0.15, size: f.far.size * 1.8, life: 3, dir: [-1, -0.25], opacity: 0.75 });

// camera: low and close on the leading column, then up the slope toward the ridge as the charge starts
S.camera.to(W * 0.42, f.near.y - 300, 1.65, 0, 0, { cut: true });
S.camera.to(W * 0.55, f.far.y + 40, 1.5, tCharge - 0.3, 3);
S.camera.to(W * 0.6, f.far.y + 60, 2.1, tFire - 0.6, 1.4);   // punch in on the ridge as the line fires

S.lowerThird("Waterloo", { sub: "18 June 1815, 4 pm", pos: "top", at: 0.3, end: tStraight - 0.5 });
S.banner("Into the line", { at: tStraight });
