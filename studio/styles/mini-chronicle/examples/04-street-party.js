// Technique: a crowd that cheers on its own (shot.crowd), planes passing overhead, a banner on the
// key phrase, then a gag cut: a close-up with focus lines, a reaction on the word, smoke and a cartoon burst.
const tBells = V.at("bells"), tCrowd = V.at("crowds"), tHug = V.at("hugged"), tThen = V.at("Then");
const tOven = V.at("oven");

// Shot 1: the parade street. crowd() builds rows of small characters (back rows smaller).
const s1 = S.shot("parade", 0, tThen, { nation: "france" });
const crowd = s1.crowd(14, { nation: "france", y: s1.groundY, w: s1.Ww * 0.52, cheer: true, roles: ["civilian", "nurse", "soldier", "civilian"] });
crowd.forEach((a, i) => a.hide(0).show(tCrowd + (i % 7) * 0.08));   // they pour in on "crowds"
s1.planes(0, 1e9, { count: 3, y: 330, kind: "fighter", formation: true });
s1.cam.push(1.06, 0, tCrowd).to({ zoom: 1.2, y: 600 }, tCrowd, 1.6);   // creep in, then move in on the crowd as it arrives
S.dateTag("Aug 1944", 0.15, { x: 0.3, y: 0.15, until: tThen });
S.banner("Paris is *free*", tCrowd + 0.3, { y: 0.24, until: tThen });
S.tag("Strangers hug", tHug, { x: 0.5, y: 0.36, color: "#F5B82E", until: tThen });

// Shot 2: the gag. A close-up baker with focus lines behind him reacts on "remembered" and "oven".
const s2 = S.shot("plain", tThen, 1e9, { enter: "zoom", color: "#F3EAD6", rays: false });
s2.focusLines(tThen, 1e9, { x: s2.Ww / 2, y: 560, bg: "#FFE9A8" });
const fc = s2.frame("close", "center");
const baker = s2.character({ role: "civilian", nation: "france" },
  { x: fc.x, y: fc.y, scale: fc.scale, facing: "front", expression: "happy" });
S.narrate(baker, tThen, V.duration);
baker.beats([
  { word: "remembered", expression: "surprised", gesture: "point-up" },
  { word: "oven", expression: "shocked", gesture: "hands-head", hop: 34 },
]);
s2.smoke(s2.Ww * 0.78, 760, tOven, 1e9, { count: 6 });
S.boom(tOven + 0.1, { x: 0.72, y: 0.3, r: 150, text: "OOPS", until: 1e9 });
