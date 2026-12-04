// Inked Body example: an x-ray cut-away of the arm, stood upright to fill a portrait frame. Each layer (skin, muscle,
// tendon, bone) is revealed and lit red on its own word, with a handwritten note and a red arrow to that layer.
// Techniques: S.fitLimb with rot 90, stage.anatomyLimb reveals and focus windows, limb.anchor() as an arrow target,
// notes alternating left and right of the limb, a thumbnail title with a kicker.
// Narration: "Under the skin, the muscle is the engine. The tendon is the cable. And the bone is the lever it pulls."
const st = S.scene({ bg: "white" });
const B = S.bands({ top: 200, bottom: 60 });
const tSkin = S.cue("skin", 0.1), tMuscle = S.cue("muscle", 0.25), tTendon = S.cue("tendon", 0.5), tBone = S.cue("bone", 0.75);

S.thumbText("Inside your *arm*", 0, { pos: "top", size: "md", kicker: "x-ray" });

// The limb fills the middle of the stage, rotated upright (rot 90); notes take the strips on both sides.
const lb = S.box(B.stage.cx - B.stage.w * 0.2, B.stage.y0, B.stage.cx + B.stage.w * 0.2, B.stage.y1);
const fit = S.fitLimb("arm", lb, 90);
const arm = st.anatomyLimb({ limb: "arm", x: fit.x, y: fit.y, scale: fit.scale, rot: 90,
  revealSkin: 0.05, revealMuscle: tMuscle - 0.2, revealTendon: tTendon - 0.2, revealBone: tBone - 0.2 });

// One focus window per word: the layer the narration names is the only red thing on screen.
arm.focus("skin", tSkin, tMuscle - 0.1).focus("muscle", tMuscle, tTendon - 0.1).focus("tendon", tTendon, tBone - 0.1).focus("bone", tBone);

// Notes: world units. Each sits in its own height slot (so two notes never stack), alternating sides, 62 px type,
// and its arrow lands on that layer's anchor point. A note leaves when the next layer takes the word.
const note = (text, layer, at, side, slot, until) => {
  const a = arm.anchor(layer);
  const lx = side < 0 ? B.stage.x0 + 4 : B.stage.x1 - 4, ly = B.stage.y0 + B.stage.h * slot;
  return st.annotate(text, { x: a.x, y: a.y, lx, ly, at, until, size: S.wu(62),
    align: side < 0 ? "start" : "end", width: B.stage.w * 0.34, bend: 0.25, flip: side > 0 });
};
note("the *engine*", "muscle", tMuscle + 0.15, -1, 0.18, tTendon);
note("the *cable*", "tendon", tTendon + 0.15, 1, 0.5, tBone);
note("the *lever*", "bone", tBone + 0.15, -1, 0.8);

// A small punch on the last word, the payoff.
st.cam.punch(tBone + 0.1, 1.12, arm.anchor("bone").x, arm.anchor("bone").y);
