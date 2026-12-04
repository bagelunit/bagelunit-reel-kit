// Map shot: odds first, then the manoeuvre on a parchment map. Technique: S.desk backdrop, S.versus counting up on the
// numbers, S.battleMap sized to the portrait action band, units and arrows cued word by word, a clash, a camera push.
const w = S.scene(root, { bare: true, drift: 0.5 });
S.desk();                                           // dark wood desk behind the map (as the battle-map template uses)
const z = S.zones();
const tFifty = S.at("fifty"), tEighty = S.at("eighty", tFifty), tBend = S.at("bend"), tClosed = S.at("closed", tBend), tTrap = S.at("trap", tClosed);

// the odds, counting up in the title band, gone before the map needs the room
const vs = S.versus({ count: 50000, label: "Carthage", faction: "Carthaginian" }, { count: 86000, label: "Rome", faction: "roman" }, { at: tFifty - 0.1, end: tBend - 0.6 });

// the map fills the action band (world px = screen px at zoom 1 on the default world)
// on screen from the first frame (a blank desk is a dead opening), just below the versus plaques (vs.bottom)
const top = vs.bottom + 30;
const map = S.battleMap({ x: z.x0, y: top, w: z.w, h: z.safe.y1 - top, title: "Cannae", at: 0,
  terrain: { river: true, hills: true, towns: [{ name: "Canusium", fx: 0.3, fy: 0.84 }] } });
const rome = map.unit({ faction: "roman", fx: 0.5, fy: 0.28, label: "Legions", at: tEighty + 0.3 });
const centre = map.unit({ faction: "Carthaginian", fx: 0.5, fy: 0.62, label: "Centre", at: tEighty + 0.6 });
const left = map.unit({ faction: "Carthaginian", fx: 0.18, fy: 0.62, kind: "cavalry", at: tEighty + 0.8 });
const right = map.unit({ faction: "Carthaginian", fx: 0.82, fy: 0.62, kind: "cavalry", at: tEighty + 0.9 });
rome.move(tBend, 1.4, 0, 0.18);                    // the legions push in...
centre.move(tBend, 1.4, 0, 0.12);                  // ...and the centre bends back
map.arrow({ faction: "Carthaginian", from: [0.18, 0.6], via: [0.08, 0.36], to: [0.4, 0.42], at: tClosed, dur: 1.2, unit: left });
map.arrow({ faction: "Carthaginian", from: [0.82, 0.6], via: [0.92, 0.36], to: [0.6, 0.42], at: tClosed + 0.1, dur: 1.2, unit: right });
map.clash(0.5, 0.44, tTrap, "Carthaginian");

S.camera.to(V.width / 2, V.height / 2, 1, 0, 0, { cut: true });
S.camera.to(map.x + map.w * 0.5, map.y + map.h * 0.4, 1.18, tBend - 0.3, 2.2);   // lean in as the trap closes (arrows stay in frame)
S.banner("The perfect trap", { at: tTrap, pos: "top" });
