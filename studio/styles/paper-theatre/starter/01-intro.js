// Paper Theatre starter: one cut-paper stage in 9:16. Everything is PLACED by hand on its spoken word (S.cue),
// moves on the stop-motion step clock and boils while it rests. A title at the top, a paper speech bubble that is
// lifted away to make room, two puppets on the floor line, and props that drop, slide and rise as they are named.
const sc = S.scene(root, { set: "countryside" });        // the diorama: layers bg/back/mid/front/top, ground line
const L = S.layout("stage");                              // title, bubble, feet, puppetSize, left/right/centre
const W = V.width;

const pip = S.puppet("pip", { x: L.left, y: L.feet, size: L.puppetSize * 0.85 });
const ada = S.puppet("ada", { x: L.right - V.s(60), y: L.feet, size: L.puppetSize, face: -1 });
const tAns = S.cue("the");                                // Ada answers from "The sun..."
pip.enter(0.1, "left").talk(0, tAns - 0.1).gesture(S.cue("rain"), "shrug");
ada.enter(0.3, "right").talk(tAns).look(0.4, -1);

S.cutText("*Rain*", { mode: "ransom", size: V.s(150), y: L.title.y }).place(0.2);   // centred at the top of the safe zone
S.bubble("Where does *rain* come from?", { from: pip, y: L.bubble.y + L.bubble.h * 0.5, maxW: V.s(720), until: tAns - 0.3 });

// the water cycle, piece by piece on its words (x, y: the piece's centre)
const tSun = S.cue("sun"), tSea = S.cue("sea"), tUp = S.cue("rises"), tCloud = S.cue("cloud"), tFall = S.cue("falls");
S.prop("sun", { parent: sc.mid, x: W * 0.24, y: L.bubble.y + V.s(120), size: V.s(210) }).place(tSun - 0.15, "drop");
ada.gesture(tSun, "point");
S.paper("wave", { parent: sc.front, x: W / 2, y: L.feet + V.s(130), w: W * 1.08, h: V.s(190), color: "sky", edge: "torn" }).place(tSea - 0.15, "slide-up");
const cloud = S.prop("cloud", { parent: sc.mid, x: W * 0.64, y: L.bubble.y + V.s(110), size: V.s(220) }).place(tCloud - 0.15, "slide-left");
ada.gesture(tCloud, "present");
// three drops rise out of the sea on "rises", then fall from the cloud on "falls"
const rise = L.feet + V.s(100) - (L.bubble.y + V.s(220));
[0, 1, 2].forEach((i) => {
  const d = S.prop("drop", { parent: sc.mid, x: W * (0.56 + i * 0.08), y: L.feet + V.s(100), size: V.s(100) });
  d.place(tUp - 0.1 + i * 0.1, "pop").move(tUp + 0.2 + i * 0.1, 0.9, { y: -rise });
  d.move(tFall + i * 0.12, 0.6, { y: 0 }, { ease: "inQuad" });
});
cloud.wiggle(tFall - 0.3, 0.8, 6);
ada.gesture(tFall, "cheer");
