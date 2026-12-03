// Icon Signal example: a clock that ticks to the minute, a phone that rings in the room, then the call screen slams in
// over everything, a red X lands on the answer button, and a label points at the door the real Mom sleeps behind.
// Techniques: S.countdown, S.action("phone-rings"), S.phoneUI with acceptRect, S.mark on a screen rect, S.label on a
// room object, overlays that hand over to each other with `until`.
// Narration: "At one fifty nine, your phone will ring. The screen will say Mom. Do not answer it. Mom is asleep in the
// next room."
const sc = S.pictogram(root, { mode: "dark" });
const room = S.setting("bedroom");
const tFifty = S.cue("fifty", 0.1), tRing = S.cue("ring", 0.25), tScreen = S.cue("screen", 0.4);
const tAnswer = S.cue("answer", 0.6), tAsleep = S.cue("asleep", 0.8), tNext = S.cue("next", 0.9);

// You, asleep on the bed. Seated / lying poses keep the bed under the figure.
const bed = room.objs.bed.box(0);
const you = S.figure("you", { x: bed.x + bed.w * 0.5, y: bed.y + bed.h * 0.55, pose: "sleep", at: 0.1 });

// Top band: the clock ticks 1:59 to 2:00 between "fifty" and "ring", then turns red.
S.countdown("1:59 AM", "2:00 AM", tFifty, Math.max(0.6, tRing - tFifty), { pos: "top-left", until: tScreen - 0.1 });

// "ring": the phone on the floor by the bed rings and shakes; you sit up.
S.action("phone-rings", tRing, { dur: 3 });
you.pose("sit-bed", tRing + 0.3).pose("look", tRing + 0.6);

// "screen": the call screen slams in over the room (overlays are screen space, so they ignore the camera).
const phone = S.phoneUI({ kind: "call", from: "MOM", time: "2:00 AM", avatar: "mom", at: tScreen - 0.15, ringAt: tScreen, until: tAsleep - 0.15 });

// "answer": a red X on the answer button (acceptRect is a screen rect) and the rule as a stamp in the top band.
S.mark("x", phone.acceptRect, tAnswer, { place: "center", size: phone.acceptRect.w * 1.4, until: tAsleep - 0.15 });
S.stamp("DO NOT ANSWER", tAnswer - 0.1, { pos: "top", size: "lg", color: "ink", until: tAsleep - 0.15 });

// "asleep in the next room": back to the room; a label on the door says who is really there; a shiver.
// x / y (0-1 of the frame) put the label in the empty band above the room; its leader line still finds the door.
S.label("MOM IS HERE", room.objs.door, tAsleep, { size: 64, x: 0.6, y: 0.36 });
you.pose("scared", tNext);
S.flicker(tNext + 0.2, 0.6, 0.35);
