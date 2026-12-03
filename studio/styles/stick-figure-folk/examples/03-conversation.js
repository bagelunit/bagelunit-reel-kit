// Body of scene(V, S, root). Technique: a two-figure exchange. Each spoken line gets a speech text with a
// tail to the speaker, timed by S.lineWindows (the window in which that line is spoken), and only the
// speaker talks. The listener's reaction is the joke. A small diagram in the middle carries the fact.
S.paper(root);
const Z = S.zones(), sa = Z.safe;

// the cast keeps fixed roles: Juno asks, Ada explains
const juno = S.figure("juno", { x: sa.x0 + sa.w * 0.22, y: Z.floor, h: Z.figH * 0.92, facing: "right", at: 0, drawDur: 0.45 });
const ada = S.figure("ada", { x: sa.x1, y: Z.floor, h: Z.figH, facing: "left", at: 0.05 });
ada.walkTo(sa.x0 + sa.w * 0.78, 0, 1.4);           // she walks in from the edge while Juno asks

// the four lines as they appear in the narration; each window is when that line is spoken
const lines = ["Why can't I see the air?", "Because air is mostly empty space,", "So I'm breathing nothing?", "Basically, yes."];
const win = S.lineWindows(lines);
const who = [juno, ada, juno, ada];
const shown = ["Why can't I see the air?", "it's mostly *empty space*", "so I breathe... nothing?", "basically, yes."];
win.forEach((w, i) => {
  who[i].talk(w.start, w.end + 0.2);
  const next = win[i + 1] ? win[i + 1].start : V.duration;
  who[i].say(shown[i], { at: Math.max(0, w.start - 0.15), until: i < 3 ? next + 0.6 : null, size: S.u(50), maxWidth: sa.w * 0.55 });
});
juno.pose("think", win[0].start).mark("question", win[0].start + 0.3);
ada.pose("explain", win[1].start);

// the fact, drawn above them while Ada explains: far-apart molecules (they jiggle, as molecules do),
// a dimension arrow and its label, all in the top of the stage so the speech below stays clear
const top = Z.title.y + Z.title.h * 0.3;
const mol = [[0.1, 0.55], [0.46, 0.15], [0.9, 0.45], [0.66, 0.95]].map(([fx, fy], i) => {
  const x = sa.x0 + sa.w * fx, y = top + Z.stage.h * 0.38 * fy, r = S.u(30);
  const m = S.scribble([[x - r, y], [x, y - r], [x + r, y], [x, y + r]], { closed: true, hatch: "accent", at: S.at("molecules", 0.4) + i * 0.12, dur: 0.25 });
  return S.wiggle(m, { amp: S.u(10), period: 0.9 + i * 0.2 });
});
S.arrow(mol[0], mol[1], { at: S.at("far apart", 0.3), bend: -0.25 });
S.write("very far apart", { x: sa.x0 + sa.w * 0.3, y: top + Z.stage.h * 0.5, size: S.u(54), at: S.at("apart", 0.1) });

// the reaction: Juno's mind is blown by "nothing", Ada answers smugly
juno.pose("mind-blown", S.at("nothing", 0.1)).expr("surprised", S.at("nothing", 0.1));
ada.pose("smug", S.at("basically", 0.1));
