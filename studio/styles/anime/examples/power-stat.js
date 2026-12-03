// Example: a number as a power-up. Low point at night, crash zoom into a speed-line power-up where the
// stat counts up, then a bright payoff with the mascot.
// Techniques: S.stat counting on its word, camera rumble, aura + rings + shake on the turn, an eye
// cut-in strip, a chibi + mascot two-shot, a slide-in title card.
const tTwo = S.at("two"), tPush = S.at("Push", tTwo), tTwenty = S.at("twenty", tPush), tAuto = S.at("autopilot", tTwenty);

const [low, power, win] = S.cuts([
  { location: "night-city" },
  { location: "plain", word: "Push", enter: "zoom", color: "#2B3567" },
  { location: "sky", word: "autopilot", enter: "rise" },
]);

// Cut 1: Kaito running out of steam under the neon. The stat lands on "two".
const tired = low.character("kaito", { ...low.frame("medium", "center"), y: 640, facing: "front", expression: "sweat-drop", gesture: "rest" });
S.narrate(tired, 0, tPush);
tired.beats([{ word: "quit", expression: "sad", look: "down" }]);
low.cam.rumble(0, tPush, 2);
S.stat(2, tTwo, { suffix: " weeks", label: "when most people *quit*", y: 0.27, color: "#7FE3FF", until: tPush });

// Cut 2: the power-up. Speed lines replace the backdrop, the aura flares, day 21 counts up.
const hype = power.character("kaito", { ...power.frame("close", "center"), y: 640, facing: "front", expression: "determined", gesture: "fist-up", wind: 1 });
S.narrate(hype, tPush, tAuto);
hype.beats([{ word: "twenty", expression: "angry", gesture: "punch" }]);
power.speedLines(tPush, tAuto, { dir: "up", bg: "#2B3567", layer: "under" });
power.aura(hype, tPush + 0.05, tAuto, { color: "#FFC93C" });
power.rings(tTwenty, { x: 0.47, y: 0.62 });
power.cam.shake(tTwenty, 16, 0.5);
S.cutIn("kaito", tPush, tPush + 0.45, { expression: "determined", y: 0.3 });
S.stat(21, tTwenty, { prefix: "Day ", label: "push *past* it", y: 0.24, until: tAuto });

// Cut 3: the payoff. Bright sky, chibi Kaito cheers next to Mochi, the title slides in.
const cheer = win.character("kaito", { ...win.frame("chibi", 0.34), facing: "right", expression: "excited", gesture: "cheer", chibi: true });
const mochi = win.character("mochi", { ...win.frame("chibi", 0.66), facing: "left", expression: "happy", gesture: "cheer" });
S.narrate(cheer, tAuto, V.duration);
cheer.hop(tAuto + 0.2, 50);
mochi.hop(tAuto + 0.35, 60);
win.sparkles(tAuto, V.duration, { count: 12, area: [0.1, 0.2, 0.8, 0.35] });
S.titleCard("*Autopilot*", tAuto + 0.05, { kicker: "Day 21+", size: "lg", pos: "top", style: "slide" });

S.subtitles({ y: 0.79 });
