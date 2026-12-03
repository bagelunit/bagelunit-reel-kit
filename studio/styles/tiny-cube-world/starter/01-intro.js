// Body of scene(V, S, root). Every cue is a word spoken in this scene's narration (V.at("word")).
// Portrait tip: the island's left and right corners can run off the frame, so the story sits on the
// top-to-bottom diagonal (x close to y): the plant at the top, the homes at the bottom.
const tPlant = V.at("plant"), tElec = V.at("electricity", tPlant), tHomes = V.at("homes", tElec), tBus = V.at("buses", tHomes);

S.iso.head(root, { title: "How a *city* breathes", kicker: "Chapter 3", at: 0.1 });
const w = S.iso.world(root, { cols: 9, rows: 9, theme: "day", viewport: S.iso.layout(true) });

// frame 0 is already a living block: two crossing roads, an office and a shop, traffic and people
const main = w.road([[0, 4], [8, 4]]);
const side = w.road([[4, 0], [4, 8]]);
w.area(5, 1, 6, 2, "plaza");
w.building("office", 5.2, 1.1, { w: 1.6, d: 1.6, floors: 5 });
w.building("shop", 1.2, 5.3, { w: 1.6, d: 1.4 });
w.car(main, { phase: 0.1 }); w.car(side, { kind: "van", phase: 0.6 });
w.walker([[0.3, 4.91], [8.7, 4.91]]); w.walker([[4.91, 0.3], [4.91, 8.7]], { phase: 0.4 });
w.crowd(5.6, 2.4, 3);

// the loop, one piece per spoken word
const plant = w.building("factory", 0.4, 0.6, { w: 3, d: 2, at: tPlant - 0.3 });
w.label(plant, "Power plant", { at: tPlant + 0.2 });
w.flow([[3.4, 2, 0.05], [3.6, 2, 0.05], [3.6, 5.5, 0.05], [5.4, 5.5, 0.05]], { at: tElec, color: "#FFB020", reveal: 0.9 });
const homes = [
  w.building("house", 5.4, 5.3, { at: tHomes - 0.25, anim: "drop", floors: 2 }),
  w.building("house", 7, 5.6, { at: tHomes - 0.1, anim: "drop" }),
  w.building("cottage", 5.8, 7, { at: tHomes + 0.05, anim: "drop" }),
];
w.label(homes[0], "Homes", { at: tHomes + 0.3, color: "#4C8DF6" });
w.ping(6.4, 6.4, { at: tHomes + 0.4, loop: true, color: "#FFB020" });
w.car(main, { kind: "bus", phase: 0.55, at: tBus - 0.1 }); w.car(side, { kind: "bus", phase: 0.2, at: tBus + 0.2 });

S.iso.scatter(w, { density: 0.3, houses: false, avoid: [[0, 0, 4, 3], [5, 5, 9, 9]] });
w.clouds(2);

// camera: the whole block, push in on the plant as it rises, glide down to the homes, pull back for the buses.
// Between the moves the world keeps drifting by itself (slow turn and push-in), so no stretch is still.
w.camera.focus(plant, 1.45, tPlant - 0.7, 1.0, "inOutSine");
w.camera.focus(homes[0], 1.45, tHomes - 0.6, 1.1, "inOutSine");
w.camera.home(tBus - 0.3, 1.3);
