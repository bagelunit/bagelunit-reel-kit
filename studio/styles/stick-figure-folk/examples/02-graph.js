// Body of scene(V, S, root). Technique: a hand-drawn line graph whose points land one by one on their
// spoken words (S.graph `lands`), a sarcastic annotation, the accent on the one point that matters,
// and a figure who acts the data out literally (he falls over when the line falls off a cliff).
S.paper(root, { paper: "grid" });
const Z = S.zones(), sa = Z.safe;

S.write("My energy: *a study*", { x: Z.title.cx, y: Z.title.cy, size: S.u(80), maxWidth: Z.title.w, at: S.at("energy", 0.4) });

// the graph fills the stage; every point is cued on its own word, in order
const after = (w, a) => S.at(w, 0, S.at(a));
const g = S.graph({
  x: sa.x0 + sa.w * 0.04, y: Z.stage.y - S.u(10), w: sa.w * 0.92, h: Z.stage.h * 0.8 + S.u(30),
  values: [3, 6, 9, 7, 1.5, 2.5], labels: ["8am", "10", "noon", "1pm", "3pm", "5pm"], yLabel: "energy",
  highlight: 4, at: S.at("energy", 0.1), width: S.u(6), size: S.u(52),   // heavier pen and bigger labels, for a phone
  lands: [S.at("climbs"), S.at("morning"), S.at("peaks"), S.at("lunch"), after("cliff", "lunch"), after("three", "cliff")],
  annotations: [{ index: 2, text: "peak me (brief)", keyword: "peaks" }],
});

// Hank narrates under the graph and follows his own line: he walks in, walks to the peak, walks on as it
// drops and falls over at the cliff (a walk is the biggest movement a figure has, so no beat sits still)
const hank = S.figure("hank", { x: sa.x0 + sa.w * 0.75, y: Z.floor, h: Z.figH * 0.85, facing: "left", at: 0.02, drawDur: 0.35 });
hank.talk(0, V.duration).walkTo(sa.x0 + sa.w * 0.2, 0.1, 3.4).face("right", 3.55).pose("explain", 3.6);
hank.walkTo(g.pts[2].x - S.u(40), S.at("climbs", 0.1), 1.6).pointAt(g.pts[2], S.at("peaks", 0.2)).pose("shrug", S.at("lunch", 0.1));
hank.walkTo(g.pts[3].x, S.at("lunch", -0.3), 1.8).fall(S.at("cliff", 0.1));
S.write("send help", { x: g.pts[4].x, y: Z.caption.y + S.u(70), size: S.u(56), maxWidth: sa.w * 0.4, safe: true, at: S.at("o'clock", 0.3) });
