// Technique: a split screen (S.half) with one side per country, a letter that leaves one half and lands in
// the other, the listener half dimmed, then a cut to a close-up with a counter and a rubber stamp.
const tBern = V.at("Bern"), tEight = V.at("Eight"), tNo = V.at("No", tEight);

// Shot 1: two halves. In a tall frame S.half splits top ("left") and bottom ("right"); each half has its
// own world, 1000 units tall, and is wide like a landscape shot, so frame() puts people side by side.
const base = S.shot("plain", 0, tEight, { color: "#E9DCBD", rays: false });
const top = S.half(base, "left"), bot = S.half(base, "right");
S.LOCATIONS.office(top, { nation: "britain" });
S.LOCATIONS.office(bot, { nation: "switzerland" });
const ft = top.frame("medium", 0.3), fb = bot.frame("medium", 0.66);
const brit = top.character({ role: "diplomat", nation: "britain" },
  { x: ft.x - 260, y: top.groundY - 278 * ft.scale, scale: ft.scale, facing: "right", expression: "determined", prop: "letter" });
const swiss = bot.character({ role: "diplomat", nation: "switzerland" },
  { x: fb.x, y: bot.groundY - 278 * fb.scale, scale: fb.scale, facing: "left", expression: "calm", prop: "mug" });
// he walks in from the left, so the opening moves. Start it at V.enter: on a reel's first scene the kit opens on
// the picture at V.enter seconds (1 s), and anything before that is never seen.
brit.walkTo(ft.x, top.groundY - 278 * ft.scale, V.enter, 1.3);
S.narrate(brit, 0, tBern);
S.narrate(swiss, tBern, tEight);
brit.beats([
  { word: "wrote", gesture: "hold-up" },
  { word: "letter", gesture: "point", expression: "serious" },
  { word: "letter", after: V.at("after"), gesture: "hold-up", expression: "determined", hop: 22 },
]);
swiss.beats([{ word: "read", gesture: "hold", expression: "smug" }, { word: "none", gesture: "shrug", expression: "calm" }]);
// letters: each one flies off the bottom of the top half, then drops into the bottom half
[V.at("letter"), V.at("letter", V.at("after")), V.at("every")].forEach((t, i) => {
  top.letter({ x: ft.x + 120, y: 520 }, { x: top.Ww * 0.6 + i * 40, y: 1150 }, t, { dur: 0.6, until: t + 0.6 });
  // ...and lands on a growing pile at the minister's feet
  bot.letter({ x: bot.Ww * 0.45 + i * 40, y: -120 }, { x: fb.x - 190 + i * 22, y: bot.groundY - 24 - i * 16 }, t + 0.55, { dur: 0.5, rot: -10 + i * 9, spin: false });
});
top.dimTo(0.45, tBern, 0.3);                     // the side that is not speaking steps back
bot.dimTo(0.45, 0, 0).dimTo(0, tBern, 0.3);
top.cam.push(1.06, 0, tBern);
bot.cam.push(1.08, tBern, tEight - tBern);
S.dateTag("London", 0.2, { x: 0.25, y: 0.15, size: "sm", until: tEight });
S.dateTag("Bern", tBern, { x: 0.25, y: 0.53, size: "sm", reserve: false, until: tEight });

// Shot 2: a close-up of the minister, the pile of letters, a counter and the stamp.
const s2 = S.shot("office", tEight, 1e9, { enter: "slide-left", nation: "switzerland" });
const fc = s2.frame("close", "center");
const m2 = s2.character({ role: "diplomat", nation: "switzerland" },
  { x: fc.x, y: fc.y, scale: fc.scale, facing: "front", expression: "smug", prop: "mug" });
S.narrate(m2, tEight, V.duration);
m2.beats([{ word: "reply", after: tEight, expression: "happy", gesture: "hold-up", hop: 22 }]);
S.stat(8, tEight + 0.05, { suffix: " letters", x: 0.5, y: 0.2, size: 120, dur: 0.8, color: "#D7263D" });
S.stamp("No reply", tNo, { y: 0.74, rotate: -10, size: 120 });
s2.sparkles(tNo + 0.2, 1e9, { count: 6, area: { x: 60, y: 120, w: s2.Ww - 120, h: 300 } });
