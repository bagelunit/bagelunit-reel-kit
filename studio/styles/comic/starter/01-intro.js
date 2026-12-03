// Comic starter: one page of four panels, read one by one on the spoken words, then a pull-back to the page.
// Cue every beat with S.at("word") (it reports a word that is not in the narration), never typed seconds.
const tBattery = S.at("battery"), tTiny = S.at("tiny", tBattery), tThumb = S.at("thumb", tTiny);
const tChanged = S.at("changed", tThumb), tWorld = S.at("world", tChanged);

// Four tall panels in a 2 x 2 grid: each one fills the screen when the camera reads it.
// (The page sits in the safe area, x 60..960 and y 250..1620, so the pull-back is safe too.)
const pg = S.page("quad", { slant: 1.2 });
const [A, B, C, D] = pg.panels;
S.scene(A, "city", { mood: "dusk" });
S.scene(B, "lab");
S.scene(C, "action", { palette: "yellow" });
S.scene(D, "space", { palette: "blue" });

// Panel A: the narrator and the title of the story (S.read at 0 cuts straight to the panel)
S.read(A, 0);
const sam = S.character("sam", { panel: A, shot: "mid", x: 0.5, scale: 0.82, pose: "present", expression: "grin" });
S.caption("This is the story of the...", { panel: A, pos: "top", at: 0.15, label: "CHAPTER ONE" });
const title = S.logo("Battery Wars", { panel: A, x: A.bbox.x + A.bbox.w * 0.5, y: A.bbox.y + A.bbox.h * 0.34, maxW: A.bbox.w * 0.84, maxH: A.bbox.h * 0.24, at: tBattery, palette: "fire" });
sam.pose("fist", title.land).expr("grin", title.land);

// Panel B: the expert in a close shot; the balloon's words appear as they are spoken
S.read(B, tTiny);
const nova = S.character("nova", { panel: B, shot: "close", x: 0.5, pose: "explain", expression: "smirk" });
S.balloon("A *tiny* cell, smaller than your thumb...", { speaker: nova, at: tTiny - 0.05, end: tChanged });
nova.expr("grin", tThumb);

// Panel C: the payoff, an SFX on the word with a burst and a camera shake
S.read(C, tChanged, { style: "pop", lead: 0.3 });
const pip = S.character("pip", { panel: C, shot: "full", x: 0.5, pose: "shock", expression: "shock" });
pip.pose("cheer", tChanged + 0.35).expr("grin", tChanged + 0.35);
S.sfx("KA-BOOM!", { panel: C, y: 0.3, at: tChanged, burst: true, palette: "pow", cameraShake: true });

// Panel D: the hero over the planet
S.read(D, tWorld, { lead: 0.35 });
S.character("ace", { panel: D, shot: "mid", x: 0.45, pose: "cheer", expression: "happy" });
S.caption("...changed the whole *world*.", { panel: D, pos: "bottom", at: tWorld - 0.2, tone: "white" });
// Pull back to the whole page when there is time after the last cue (a scene ends on a hard cut).
// Small-panel lettering hides itself while the whole page shows (it would read under 44 px); the title and the SFX stay.
if (V.duration - tWorld > 1.8) S.camera.page(tWorld + 0.7, 0.8);
