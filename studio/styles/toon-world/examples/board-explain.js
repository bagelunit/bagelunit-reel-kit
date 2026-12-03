// Example: a question, then an expert explains on a board. Techniques: S.dialogue (karaoke bubbles + lip sync from the
// narration), a board list whose rows pop on their words, B.target() so the explainer points and looks at each row,
// cam.frame for the two-shot, cam.focus for the answer. One location, no cuts: the camera does the editing.
const tWhy = S.at("why"), tThree = S.at("three"), tScreen = S.at("screen", tThree), tApps = S.at("apps", tScreen);
const tSignal = S.at("signal", tApps), tFix = S.at("fix", tSignal), tDay = S.at("day", tFix);

const sc = S.scene("lab", { noBoard: true });                 // our own board stands in front, so no wall screens
const [lx, px] = sc.slots(2);
const leo = S.character("leo", { x: lx, facing: "right", pose: "phone", expression: "worried" });
const priya = S.character("priya", { x: px, facing: "left", expression: "smile" });

// the question: Leo's bubble lights up word by word as it is spoken; Priya listens
S.dialogue([leo, priya], [{ speaker: 0, text: "Why does my phone die so fast?", mark: "question" }]);
S.narrate(priya, tThree - 0.05, V.duration);

// the board drops in above them on "three"; each row pops on its own word
// portrait: the board fits between the top of the safe area (y 130 in world units, plus room for the camera drift)
// and the heads (about y 370);
// no title, so each row gets the room to stay at readable size
const B = S.board({ kind: "screen", at: tThree - 0.2, y: 268, h: 220, legs: false });
B.list(["Bright *screen*", "Background *apps*", "Weak *signal*"], [tScreen, tApps, tSignal]);
priya.pose("explain", tThree - 0.1).expression("determined", tThree);
[tScreen, tApps, tSignal].forEach((t, i) => { priya.pose(i % 2 ? "point" : "point-up", t - 0.1).lookAt(B.target(i), t - 0.1); });
leo.lookAt(B.target(0), tScreen).lookAt(B.target(2), tSignal).expression("thinking", tScreen);

// the fix: Priya turns to camera, Leo cheers
priya.lookAt("camera", tFix - 0.1).pose("point-viewer", tFix).expression("happy", tFix);
leo.pose("celebrate", tDay - 0.2).expression("excited", tDay - 0.2).emote("sparkle", tDay);
// the payoff card covers the board (a sticker is screen space, the board is world space behind it)
S.sticker("Lasts *all day*", tFix + 0.3, { size: "xl", y: 0.25, maxWidth: 880, sub: "fix those three", icon: "battery", rot: -2 });

const cam = sc.cam;
cam.frame([leo, priya], 0, 0.01, { pad: 60 });
cam.to({ zoom: 1.0, y: 500 }, tThree - 0.3, 0.6);             // pull back to show the board, and stay wide: it never leaves
cam.shake(tFix, 7, 0.3);
S.captions();
