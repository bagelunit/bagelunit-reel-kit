// Example: deep time. Technique: S.yearCounter racing to a huge number (log steps) on its words, the world
// changing under it (S.tint heat, S.weather ash), a thermometer S.indicator that rises with setLevel, a panicking
// character and a deadpan one, and a camera push plus shake on the punchline.
// Script: examples/02-deep-time.txt
const sc = S.scene("dying-sun");
const [xa, xb] = sc.slots(2);
const zed = S.character("zed", { x: xa, facing: "right", expression: "neutral" });
const og = S.character("og", { x: xb, facing: "left", expression: "deadpan", outfit: "future" });
S.narrate(zed, 0, S.cue("worry") - 0.2);
S.narrate(og, S.cue("worry") - 0.1);

const tYears = S.cue("billion"), tSwell = S.cue("swell"), tSwallow = S.cue("swallow"), tWorry = S.cue("worry");
S.yearCounter({ from: 2026, to: 5000000000, at: tYears - 0.6, dur: 1.8, format: "plain", label: "years from now", y: 0.2 });
const th = S.indicator("hot", tSwell, { x: 0.76, y: 0.34, label: "too hot", level: 0.5 });
th.setLevel(1, tSwallow, 0.8);

S.tint("#FF5A1A", 0.35, tSwell, 1.2);
S.weather("ash", { count: 24, at: tSwell });
zed.expression("scared", tSwell).pose("panic", tSwell).sweatOn(tSwell, V.duration).mark("!!", tSwallow, 1.2);
og.lookAt(zed, tSwallow).pose("shrug", tWorry, 0.4).expression("smug", tWorry);
S.headline("WE HAVE *TIME*", S.cue("time") - 0.15, { y: 0.36, size: "lg", color: "white" });

const cam = S.camera();
cam.set({ zoom: 1.02 }).push(1.12, tSwell, 1.6).shake(tSwallow, 10, 0.4).to({ zoom: 1.05 }, tWorry, 0.8);
