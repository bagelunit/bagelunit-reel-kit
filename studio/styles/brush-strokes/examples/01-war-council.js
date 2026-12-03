// Interior shot: a candle-lit council in a tent. Technique: S.interior + S.table + S.general, lip-synced speech,
// a point at the map on the cue word, and three camera beats (the man, the map, the man) with creep between them.
const w = S.scene(root, { bare: true, drift: 0.8 });
S.interior({ kind: "tent" });                       // canvas walls, lantern light; no sky drift, no cloud shadows
const W = w.ww, H = w.wh;
const tMap = S.at("map"), tChoice = S.at("choice", tMap), tNot = S.at("not", tChoice), tHold = S.at("hold", tNot);

const tb = S.table({ x: W / 2, y: H * 0.68, w: W * 0.98, candles: 3, faction: "redcoat" });
const duke = S.general({ faction: "redcoat", x: W * 0.3, y: tb.top.y + 20, size: H * 0.3, facing: 1, name: "The Duke" });
const aide = S.general({ faction: "redcoat", x: W * 0.84, y: tb.top.y - 10, size: H * 0.24, facing: -1, name: "The Aide", hat: "bicorne" });   // a step behind: smaller, higher
duke.speak(0.2, V.duration).point(tMap - 0.2, tChoice + 0.8);
aide.nod(tChoice + 0.3).nod(tHold + 0.2);

// camera: medium on the Duke, down to the map as he points, back up to his face for the decision
S.camera.to(W * 0.52, duke.y - duke.size * 0.4, 1.2, 0, 0, { cut: true });
S.camera.to(tb.map.x + tb.map.w * 0.5, tb.map.y - duke.size * 0.2, 1.45, tMap - 0.1, 1.2);   // map and hands, heads still in frame
S.camera.to(duke.x + 60, duke.y - duke.size * 0.55, 1.8, tNot - 0.3, 1.4);

S.lowerThird("Mont-Saint-Jean", { sub: "17 June 1815, near midnight", pos: "top", at: 0.3, end: tNot - 0.4 });
S.banner("Hold the ridge", { at: tHold, pos: "top" });
S.caption("No retreat.", { at: tNot, end: tHold - 0.2, size: 64 });
