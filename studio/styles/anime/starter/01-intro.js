// Starter shot: a three-cut anime open (hook, rule, payoff). Every cue is a word the voice says:
// S.at() reports a word that is not in the narration, so a typo never silently lands at 0 s.
const tSecret = S.at("secret"), tSmall = S.at("Small"), tEvery = S.at("every", tSmall);
const tBeat = S.at("beat", tSmall), tGiant = S.at("giant", tBeat), tNever = S.at("never", tGiant);

// One call makes the cuts: each shot starts on its word and ends where the next begins.
const [roof, field, sky] = S.cuts([
  { location: "rooftop" },
  { location: "meadow", word: "Small", enter: "whip-left" },
  { location: "sky", word: "beat", enter: "zoom" },
]);

// Cut 1, the hook: Hikari on the school roof, hair in the wind, the camera creeping in.
const hikari = roof.character("hikari", { ...roof.frame("medium", "center"), facing: "front", expression: "serious", wind: 0.7 });
S.narrate(hikari, 0, tSmall);
hikari.beats([
  { word: "secret", expression: "smug", gesture: "point-up" },
  { word: "nobody", expression: "surprised", look: "left" },
]);
roof.cam.push(1.12, 0.1, tSmall - 0.1);
roof.sparkles(tSecret, tSmall, { count: 10, area: [0.12, 0.16, 0.76, 0.3] });
S.titleCard("The *secret*", tSecret, { kicker: "Episode 1", size: "lg", pos: "top", until: tSmall });

// Cut 2, the rule: chibi Hikari marches across the meadow, one hop on every beat word.
const chibi = field.character("hikari", { ...field.frame("chibi", 0.3), facing: "right", expression: "determined", chibi: true, gesture: "fist-up" });
["steps", "taken", "every", "single", "day"].forEach((w, i) => {
  const t = S.at(w, tSmall);
  chibi.hop(t, 46, 0.3).moveTo(field.Ww * (0.32 + 0.08 * (i + 1)), null, t, 0.3, "soft");
});
chibi.beats([{ word: "day", expression: "happy", gesture: "cheer" }]);
field.cam.set({ zoom: 1.05 }).to({ x: field.Ww * 0.6 }, tSmall, tBeat - tSmall, "inOutSine");
S.callout("Small steps, *every day*", tEvery, { kicker: "The rule", icon: "clock", y: 0.24, until: tBeat });

// Cut 3, the payoff: crash zoom, impact frame, power-up aura and a slammed headline.
const hero = sky.character("hikari", { ...sky.frame("close", "center"), facing: "front", expression: "determined", gesture: "fist", wind: 1 });
S.narrate(hero, tBeat, V.duration);
hero.beats([{ word: "finish", expression: "excited", gesture: "peace" }]);
sky.speedLines(tBeat, V.duration, { dir: "up", bg: "#5B8CFF", layer: "under" });
sky.aura(hero, tBeat + 0.1, V.duration, { color: "pink" });
sky.cam.shake(tBeat, 14, 0.4);
S.impact(tBeat);
S.bigWord("Small *beats* giant!", tGiant, { y: 0.22, width: 0.8 });
S.cutIn("hikari", tNever - 0.05, tNever + 0.5, { expression: "determined", y: 0.47 });

S.subtitles({});
