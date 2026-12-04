// Two shots in one scene: a talking officer in the war room, then a hard cut to the map on "Why".
// Every time comes from a spoken word (V.at), never typed seconds.
const tPlan = V.at("plan"), tWhy = V.at("Why");

// Shot 1: the war room. frame() places a character for this aspect (portrait: centred, a bit bigger).
const s1 = S.shot("war-room", 0, tWhy, { nation: "germany" });
const f1 = s1.frame("medium", "center");
const officer = s1.character({ role: "officer", nation: "germany" },
  { x: f1.x, y: s1.groundY - 278 * f1.scale, scale: f1.scale, facing: "front", expression: "thinking", prop: "map" });
S.narrate(officer, 0, tWhy);                                   // lip-sync every word until the cut
officer.beats([                                                // acting on the words
  { word: "map", gesture: "hold-up", expression: "proud" },
  { word: "everyone", gesture: "present", expression: "smug", face: "right" },
  { word: "awkward", gesture: "think", expression: "nervous", hop: 28, face: "front", prop: null },
]);
s1.cam.push(1.12, 0, tWhy);                                    // a slow push for the whole shot
S.dateTag("Summer 1940", 0.15, { x: 0.3, y: 0.15 });
S.thumb("A plan for *everyone*", tPlan, { y: 0.27, size: "md", until: tWhy });

// Shot 2: the map, fitted to the places in the story (names), zooming in on the answer.
const s2 = S.shot("map", tWhy, 1e9, { enter: "zoom", names: ["germany", "switzerland"] });
const M = s2.map0;
M.region("germany", "germany", tWhy + 0.1)
  .region("switzerland", "switzerland", V.at("Switzerland"))
  .arrow("berlin", "switzerland", V.at("Switzerland") + 0.2)
  .qmarks("switzerland", V.at("Switzerland") + 0.5, 1e9)
  .zoomTo("switzerland", V.at("Switzerland"), 1.6, 1.18);
S.thumb("Why *not*?", tWhy + 0.15, { y: 0.18, size: "xl" });
