// Icon Signal example: a RULE card in the top band, the lights die on their word, a flashlight cone sweeps a dark
// room, and two eyes answer from the dark. Techniques: S.ruleCard placed by band, S.lightsOut, S.cone + cone.sweep,
// eyes in the dark (S.action), a red flash frame and the scene's one red key word on the last stamp.
// Narration: "Rule three. If the power goes out, do not use your phone. Take the flashlight and sweep the room once.
// If you see two eyes, it has already seen you."
const sc = S.pictogram(root, { mode: "light" });
const bands = S.bands();
const room = S.setting("bedroom");
const tOut = S.cue("out", 0.2), tPhone = S.cue("phone", 0.35), tSweep = S.cue("sweep", 0.55);
const tEyes = S.cue("eyes", 0.75), tSeen = S.cue("seen", 0.88);

// Top band: the rule card, centred in the band (y in px). It gives way to the stamp at the end.
const topMid = (bands.top.y0 + bands.top.y1) / 2;
S.ruleCard(3, "IF THE POWER GOES OUT", 0.15, { y: topMid, until: tSeen - 0.15 });

// The protagonist on the right, in the front layer so the cone never hides them.
const you = S.figure("you", { x: sc.rx0 + sc.rw * 0.78, pose: "stand", facing: "left", at: 0.1, layer: "front" });

// "out": a flicker, then black; everyone's eyes show white in the dark.
S.action("lights-out", tOut);
you.pose("scared", tOut + 0.1);

// "phone": the wrong tool. A caption under the floor names it (captions live in the bottom band).
you.pose("phone", tPhone).pose("stand", tPhone + 0.9);
S.caption("NOT YOUR PHONE", tPhone - 0.1, { pos: "bottom", size: 60, until: tSweep });

// "flashlight / sweep": the hand holds a flashlight and the cone sweeps the room once, right to left and back.
you.hold("flashlight");
you.pose("flashlight", tSweep - 0.5);
const cone = S.cone(you, { at: tSweep - 0.4, angle: 200, spread: 30, ambient: 0.06 });
// Angles in degrees on screen: 0 right, 90 down, 180 left, 200 left and a little up.
cone.sweep(200, 160, tSweep - 0.3, 1.6).aim(150, tEyes - 0.3, 0.5);

// "eyes": two pairs of eyes open high on the left, where the beam is NOT.
S.action("eyes-in-the-dark", tEyes, { x: sc.rx0 + sc.rw * 0.2, y: sc.floor - sc.fh * 1.05 });

// "seen": hard red flash, a shake, and the line that ends it, red on its key word.
S.flashFrame(tSeen - 0.05, 0.08);
S.shake(tSeen, 0.4);
S.stamp("IT HAS ALREADY *SEEN* YOU", tSeen - 0.05, { pos: "top", size: "lg" });
