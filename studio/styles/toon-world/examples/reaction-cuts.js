// Example: editing with cuts inside one scene file. Techniques: S.shot(location, from, to, { enter }) for three shots
// (a two-shot, a reaction close-up that crash-zooms in, a number on the stage that whips in), cut points taken from
// the words, a thought bubble, B.big counting up to the number, and a final shot that returns to the first set.
const tGuess = S.at("guess"), tSleep = S.at("sleep"), tAlmost = S.at("almost", tSleep), tLitre = S.at("litre", tAlmost);
const tDrink = S.at("drink", tLitre), tWake = S.at("wake", tDrink);
const cut1 = tAlmost - 0.15, cut2 = tDrink - 0.25;

// shot 1: the question, a two-shot in the living room
const a = S.shot("living-room", 0, cut1);
const [x1, x2] = a.slots(2);
const maya = S.character("maya", { x: x1, facing: "right", pose: "point-up", expression: "smug" });
const kai = S.character("kai", { x: x2, facing: "left", expression: "thinking", pose: "think" });
S.narrate(maya, 0.05, cut1);
S.thought(kai, "A glass?", tSleep - 0.4, cut1, { size: 52 });
kai.emote("question", tGuess + 0.3);
a.cam.frame([maya, kai], 0, 0.01).frame([maya, kai], 0.2, cut1 - 0.2, { pad: 10 });

// shot 2: the reveal, on a plain stage: a big number counts up, Kai's shocked close-up below it
const b = S.shot("stage", cut1, cut2, { enter: "zoom", color: "#9FD8FF" });
const kai2 = S.character("kai", { x: b.slots(1)[0], scale: 1.15, facing: "front", expression: "surprised", pose: "surprised" });
kai2.expression("worried", tLitre + 0.4).pose("facepalm", tLitre + 0.5);   // no emote: it would sit on the number
// world units: the board spans y 180..400, Kai's hair starts near 405, the safe top is about 130 at zoom 1
const B = S.board({ kind: "whiteboard", at: cut1 + 0.05, y: 290, h: 220, legs: false });
B.big("1 litre", tAlmost, "every night");
b.cam.push(1.08, cut1, cut2 - cut1).shake(tLitre, 12, 0.4);

// shot 3: the fix, back in the living room; the whip reads as a turn of the head
const c = S.shot("living-room", cut2, 1e9, { enter: "whip-right" });
const maya3 = S.character("maya", { x: c.slots(1)[0], facing: "front", expression: "happy", pose: "hold-up" });
S.narrate(maya3, cut2, V.duration);
maya3.hold("water", cut2, V.duration).beats([{ word: "wake", pose: "celebrate", expression: "excited", mark: "sparkle" }]);
S.sticker("Drink a glass on *waking*", tDrink, { size: "lg", y: 0.19, icon: "water" }).bump(tWake);
c.cam.set({ zoom: 1.1 }).push(1.22, cut2, V.duration - cut2);
S.captions();
