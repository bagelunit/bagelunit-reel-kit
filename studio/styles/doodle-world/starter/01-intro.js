// Doodle World starter: one painted-world shot in 9:16. World units: the frame is 1000 tall and sc.Ww (562)
// wide; feet stand on sc.G (inside the safe zone). Every beat is cued on its spoken word with S.cue, never typed
// seconds. Headline on top, two characters acting the sentence, one animal running gag, a deadpan ending.
const sc = S.scene("cave");                                   // painted cave with its own fire; the camera drifts by itself
const [xa, xb] = sc.slots(2);                                 // two good x positions that never overlap
const og = S.character("og", { x: xa, facing: "right", pose: "idle", expression: "deadpan" });
const ug = S.character("ug", { x: xb, facing: "left", pose: "sit", expression: "hungry" });
S.narrate(og);                                                // og's mouth flaps on every narration phrase

const tJobs = S.cue("jobs"), tHunt = S.cue("hunted"), tAte = S.cue("ate"), tNothing = S.cue("nothing");
og.pose("shrug", S.cue("what"), 0.4).pose("idle", S.cue("there"));
S.headline("NO *JOBS*", tJobs - 0.1, { pos: "top", color: "yellow", kicker: "stone age", size: "xl" });
ug.mark("?", tJobs, 1.2);

// hunted: og grabs a spear, a wolf runs past behind them
og.hold("spear", tHunt - 0.1, tAte).pose("point", tHunt, 0.35);
S.animal("wolf", { x: -120, facing: "right", layer: "rear" }).runTo(sc.Ww + 140, tHunt, 1.4);
S.callout("the plan", og, tHunt + 0.2, { anchor: "handR", until: tAte - 0.2 });

// ate: ug eats, happy
ug.hold("meat", tAte - 0.1).pose("eat", tAte).expression("happy", tAte);
// nothing: both lie down, zzz, the camera pushes in on og's deadpan face
og.pose("sleep", tNothing - 0.2).expression("sleepy", tNothing - 0.2).mark("zzz", tNothing + 0.2, 1.6);
ug.pose("sleep", tNothing).mark("zzz", tNothing + 0.4, 1.4);
S.camera().set({ zoom: 1.04 }).to({ zoom: 1.18, x: (xa + xb) / 2, y: sc.G - 260 }, tNothing - 0.3, 1.4, "inOutSine");
S.weather("embers", { count: 14 });
