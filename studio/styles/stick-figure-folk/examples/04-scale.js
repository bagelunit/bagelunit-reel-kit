// Body of scene(V, S, root). Technique: a zoom-out scale comparison. Things are drawn at their real
// relative sizes in world pixels and the camera pulls back on each spoken word with S.zoomTo (a true log
// zoom about a fixed point, so it never whips past empty paper). Two tricks keep it readable: each thing's
// line weight `ws` is about 1 / (the zoom it is shown at), so its lines look the same on screen; and the
// captions sit on the "hud" layer, fixed to the screen, so they stay big while the world shrinks.
S.paper(root);                               // the slow push-in composes with the camera moves below
const Z = S.zones(), sa = Z.safe;
const F = 1500;                              // the floor line, in world pixels
const zoomOf = (w) => sa.w / (w * 1.16);     // the zoom a framing of width w gets (frameRect's default margin)
// a framing `w` world pixels wide with the tall frame's shape, so the floor sits low (at 85 % of the safe height)
const view = (w) => ({ x: 150, y: F - w * (sa.h / sa.w) * 0.85, w, h: w * (sa.h / sa.w) });

// captions in the title band, one per beat, each until the next one
const cap = (text, word, until) => S.write(text, { x: Z.title.cx, y: Z.title.cy, size: S.u(74), maxWidth: Z.title.w, layer: "hud", at: S.at(word, 0.1), until });

// 1. an ant, seen close up, drawn from the first frame (the scene opens on its subject); it keeps walking,
// so the opening is never still
S.frameRect(view(220), 0, 0);
S.ground(60, 560, F, { at: 0, dur: 0.4, ws: 0.4 });
const ant = S.doodle("ant", { x: 200, y: F - 70 * 0.31, size: 70, ws: 0.8, at: 0.05, dur: 0.4 });
ant.piece.to({ x: 340 }, 0.15, 3.4, "linear");
cap("an ant", "ant", S.at("you"));

// 2. you: the camera pulls back while Pip draws himself in next to the ant
const tYou = S.at("you", 0.3);
S.zoomTo(view(700), tYou, 1.3);
S.ground(-300, 1400, F, { at: tYou + 0.3, ws: 1.2 });
const pip = S.figure("pip", { x: 640, y: F, h: 560, facing: "left", at: tYou + 0.4 });
pip.talk(tYou, V.duration).pointAt(ant, S.at("taller", 0.2));
cap("you: 300 ants tall", "three hundred", S.at("whale"));

// 3. a blue whale, fifteen of you long: a big pull-back, heavy lines, and it wobbles (it is a whale on land)
const tWhale = S.at("whale", 0.5), zW = zoomOf(9600);
S.zoomTo(view(9600), tWhale - 1, 1.8);
S.ground(-1000, 11000, F, { at: tWhale - 0.5, ws: 0.5 / zW });
S.wiggle(S.doodle("whale", { x: 5400, y: F - 8400 * 0.32 - 1500, size: 8400, ws: 1 / zW, at: tWhale - 0.3, dur: 1.1 }), { amp: 320, rot: 3, period: 1.8, at: tWhale - 0.3 });
// count it out: fifteen little people along the whale, one after another (continuous drawing keeps the beat alive)
for (let i = 0; i < 15; i++) S.doodle("person", { x: 980 + i * 540, y: F - 560 * 0.42, size: 560, ws: 0.45 / zW, at: S.at("long", 0.2) + i * 0.1, dur: 0.25 });
pip.pose("shrug", S.at("fifteen", 0.1));
S.zoomTo(view(8400), tWhale + 1, Math.max(0.5, S.at("mountain", 0.5) - tWhale - 1.1), { ease: "linear" });   // creep in while the beat holds
cap("a whale: 15 of you", "fifteen", S.at("mountain"));

// 4. a mountain: the biggest pull-back, then the camera keeps drifting back while "you are here" lands
const tMtn = S.at("mountain", 0.5), zM = zoomOf(84000);
S.zoomTo(view(84000), tMtn - 0.5, 1.6);
S.ground(-20000, 120000, F, { at: tMtn, ws: 0.5 / zM });
S.doodle("mountain", { x: 45000, y: F - 76000 * 0.36, size: 76000, ws: 1 / zM, at: tMtn + 0.3, dur: 1.2, accent: true });
S.zoomTo(view(135000), tMtn + 1.1, Math.max(1, V.duration - tMtn - 1.2), { ease: "linear" });
cap("a mountain: rude", "mountain", null);

// "you are here", in world pixels sized for the far zoom (ws), pointing at where tiny Pip ended up
const wsH = 1 / zoomOf(135000);            // sized for the last, farthest framing, so it never gets smaller than 44 px
S.youAreHere(640, F - 280, { at: S.at("ants again", 0.3, tMtn), ws: wsH, textX: 640 + 170 * wsH, textY: F - 430 * wsH, bend: 0.3 });
