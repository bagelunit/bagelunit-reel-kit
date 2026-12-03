// Toon World starter: two shots cut on a spoken word, a host who acts on the words, one sticker per beat, captions.
// Every time comes from S.at("word"): a word that is not in the narration is reported by the scene check.
const tRule = S.at("rule"), tTen = S.at("ten", tRule), tBefore = S.at("before", tTen);
const tAuto = S.at("automatic", tBefore), tMiss = S.at("miss", tAuto);
const tCut = Math.max(0.8, tAuto - 0.9);          // cut a beat before "automatic"

// Shot 1: the rule, in the living room. Maya alone, centred, so the sticker above her has room.
const s1 = S.shot("living-room", 0, tCut);
const [mx] = s1.slots(1);
const maya = S.character("maya", { x: mx, facing: "front", expression: "happy", pose: "wave" });
S.narrate(maya, 0.05, tCut);
maya.beats([
  { word: "rule", pose: "point-up", expression: "excited" },
  { word: "ten", pose: "hold-up", expression: "determined", mark: "sparkle" },
  { word: "before", pose: "point-viewer", expression: "smug" },
]);
maya.hold("piggy-bank", tTen, tCut);
S.sticker("Rule *#1*", tRule - 0.2, { size: "md", y: 0.17, until: tTen - 0.1, icon: "money" });
const save = S.sticker("Save *10%*", tTen, { size: "lg", y: 0.2, sub: "of every paycheck", icon: "piggy-bank", until: tCut });
save.bump(tBefore);
s1.cam.set({ zoom: 1.05 }).push(1.18, 0.3, Math.max(1, tTen - 0.3)).shake(tTen, 9, 0.35);

// Shot 2: the trick, at the office. Sam sets it up on his phone; Maya reacts from the side.
const s2 = S.shot("office", tCut, 1e9, { enter: "whip-left" });
const [ax, bx] = s2.slots(2);
const sam = S.character("sam", { x: ax, facing: "right", pose: "phone", expression: "thinking" });
const maya2 = S.character("maya", { x: bx, facing: "left", expression: "smile" });
S.narrate(maya2, tCut, V.duration);
sam.beats([
  { word: "automatic", pose: "fist-pump", expression: "excited", mark: "idea" },
  { word: "miss", pose: "shrug", expression: "laughing" },
]);
maya2.lookAt(sam, tCut + 0.1).beats([{ word: "miss", pose: "celebrate", expression: "happy" }]);
S.sticker("Make it *automatic*", tAuto, { size: "lg", y: 0.18, icon: "calendar", kicker: "the trick" }).bump(tMiss);
S.burst(ax, sam.topAt(tAuto) - 40, tAuto, { r: 90 });
// cam.frame keeps both of them inside the safe area; framing again with less padding is a slow push that stays safe
s2.cam.frame([sam, maya2], tCut, 0.01, { pad: 70 }).frame([sam, maya2], tCut + 0.2, Math.max(1, tMiss - tCut), { pad: 20 }).shake(tAuto, 8, 0.3);

S.captions();
