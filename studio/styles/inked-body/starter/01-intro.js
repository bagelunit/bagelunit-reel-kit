// Body of scene(V, S, root). Inked Body: a manga ink figure DOING the exercise, the one body part the narration
// names glowing red on its word, a handwritten note with a red arrow, and thumbnail lettering at the top.
// Portrait layout: S.bands() splits the safe area into title / stage / foot boxes in world units (1000 tall).
// The camera pushes in and drifts by itself and a held pose breathes, so nothing is ever still. See docs.md.
const st = S.scene({ bg: "white" });
const B = S.bands({ top: 200, bottom: 160 });          // px heights of the title and foot bands

// Cue every beat on its word; S.cue falls back to a share of the scene if the word is missing (never frame 0).
const tKey = S.cue("tendons", 0.35), tSlow = S.cue("slowly", 0.55), tHold = S.cue("hold", 0.8);

// Title band: the hook is on screen from the first frame.
S.thumbText("Train your *tendons*", 0, { pos: "top", size: "md", kicker: "Pull-up science" });

// Stage band: fit Rook's WHOLE pull-up loop (bar to toes) into the left part of the stage; notes go on the right.
const box = S.box(B.stage.x0, B.stage.y0, B.stage.x0 + B.stage.w * 0.62, B.stage.y1);
const fit = S.fitFigure("rook", "pullup", box, { facing: "right" });
const rook = S.figure("rook", { x: fit.x, y: fit.y, scale: fit.scale, facing: "right" });
rook.exercise("pullup", 0);                                      // loops from t = 0
const hand = rook.world("handN", 0);
S.prop("bar", { x: hand.x, y: hand.y, w: fit.w * 1.6, posts: false });
S.repCounter(0.4, { period: 2.2, x: (B.stage.x1 - 70) * S.K, y: B.stage.y0 * S.K, until: tHold });   // one rep per pull-up period

// "tendons": the red tendon cords pulse on the word, the face strains, a note points at the elbow.
rook.highlight("elbow-tendon", tKey).expression("strain", tKey).sweat(tKey + 0.5);
const mp = S.musclePoint(rook, "elbow-tendon", tKey);
st.annotate("Not muscle. *Tendon*.", { x: mp.x, y: mp.y, track: { fig: rook, joint: "elbowN" },   // the arrow follows the elbow
  lx: B.stage.x1 - 5, ly: mp.y + 120, at: tKey + 0.05, align: "end", width: B.stage.w * 0.42 });

// "slowly": a bar in the foot band fills slowly, the way tendons adapt (screen px = world units * S.K).
S.progressBar(tSlow, tHold, { x: B.foot.x0 * S.K, y: (B.foot.y0 + 40) * S.K, width: B.foot.w * S.K, label: "tendon strength", value: 0.9, until: tHold + 0.1 });

// "hold": a dead hang, a manga punch-in on the elbow and concentration lines.
rook.exercise("hang", tHold).expression("focus", tHold);
st.cam.punch(tHold, 1.22, mp.x, mp.y);
st.focusLines(tHold, V.duration, { x: mp.x, y: mp.y, layer: "under", opacity: 0.5 });
