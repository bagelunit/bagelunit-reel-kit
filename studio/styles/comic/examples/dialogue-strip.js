// Example: a conversation on a vertical strip of three full-width panels (shot, reverse shot, two-shot).
// Technique: the page IS the shot. Full-width panels read at camera zoom 1, so the camera does not hop:
// panels ink in one by one, balloons fill as the words are spoken, the backdrops drift and the camera
// floats. The punchline gets a flash and a shake instead of a camera move.
const tWait = S.at("wait"), tBecause = S.at("because", tWait), tTurn = S.at("turn", tBecause);
const tDown = S.at("down", tTurn), tHours = S.at("hours", tDown);

const pg = S.page("strip", { slant: 1.4, weights: [0.9, 0.9, 1.6] });   // portrait: three rows, the last one taller
const [A, B, C] = pg.panels;
S.scene(A, "interior", { mood: "night" });
S.scene(B, "lab", { mood: "night" });
S.scene(C, "focus", { palette: "yellow" });
S.revealPanel(A, 0, "none");
S.revealPanel(B, tBecause - 0.35, "wipe");
S.revealPanel(C, tTurn - 0.35, "drop");

// Shot: Sam on the left, looking right, asks. The balloon's text is the narration, word for word,
// so each word appears as it is spoken and Sam's mouth moves (talk is automatic for a speaker).
const sam = S.character("sam", { panel: A, shot: "mid", x: 0.27, facing: "right", pose: "shrug", expression: "sad" });
S.balloon("Wait, why does my phone die so fast?", { speaker: sam, at: tWait });

// Reverse shot: Nova on the right, looking left, answers. The tail finds her mouth.
const nova = S.character("nova", { panel: B, shot: "mid", x: 0.72, facing: "left", pose: "explain", expression: "smirk" });
S.balloon("Because the screen is the *hungriest* part.", { speaker: nova, at: tBecause });
nova.pose("point", S.at("screen", tBecause));

// Two-shot: both in mid shot, the balloon placed between them at the top (x, y are fractions of the panel)
const sam2 = S.character("sam", { panel: C, shot: "mid", x: 0.2, scale: 0.78, facing: "right", pose: "think", expression: "think" });
const nova2 = S.character("nova", { panel: C, shot: "mid", x: 0.8, scale: 0.78, facing: "left", pose: "present", expression: "happy" });
S.balloon("Turn the brightness down, and it lasts for *hours!*", { speaker: nova2, at: tTurn, x: 0.5, y: 0.2, maxWidth: 560 });
S.sfx("CLICK!", { panel: C, x: 0.5, y: 0.62, at: tDown, palette: "zap", size: 70, rotate: -12 });
sam2.pose("cheer", tHours).expr("grin", tHours);

// The punchline lands with a flash and a shake. Full-width panels are read at zoom 1, so energy comes from
// the acting, the lettering and these hits, not from camera hops.
S.camera.flash(tHours, 0.5);
S.camera.shake(tHours + 0.05, 12, 0.45);
