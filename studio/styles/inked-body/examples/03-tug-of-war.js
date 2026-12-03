// Inked Body example: the contrast scene. Brick flexes on "big arms", Rook's grip lights on "strong hands", then a
// tug of war: a rope that follows both pairs of hands, a red force arrow, Brick losing his footing on "lets go" with an
// impact frame, and a check and a cross to judge it. Techniques: S.fitPair (one shared scale), exercise loops with
// different periods, the rope prop tied to two figures, stage.forceArrow, stage.impact, S.mark on screen points.
// Narration: "Big arms are not the same as strong hands. In a tug of war, the lean climber holds on, and the bigger
// lifter lets go first."
const st = S.scene({ bg: "white" });
const B = S.bands({ top: 210, bottom: 120 });
const tBig = S.cue("big", 0.05), tHands = S.cue("hands", 0.3), tTug = S.cue("tug", 0.45);
const tHolds = S.cue("holds", 0.65), tLets = S.cue("lets", 0.85);

S.thumbText("Grip beats *size*", 0, { pos: "top", size: "lg" });

// Two boxes side by side, one shared scale: Rook on the left facing right, Brick on the right facing left.
const g = B.stage.w * 0.06;
const bL = S.box(B.stage.x0, B.stage.y0 + 60, B.stage.cx - g, B.stage.y1);
const bR = S.box(B.stage.cx + g, B.stage.y0 + 60, B.stage.x1, B.stage.y1);
// alignBottom puts both pairs of feet on the bottom of the stage; the space above the heads holds the verdict.
const [fl, fr] = S.fitPair("rook", "tug", "brick", "tug", bL, bR, { facingA: "right", facingB: "left", alignBottom: true });
const rook = S.figure("rook", { x: fl.x, y: fl.y, scale: fl.scale, facing: "right", pose: "crossed", expression: "calm" });
const brick = S.figure("brick", { x: fr.x, y: fr.y, scale: fr.scale, facing: "left", pose: "flex", expression: "smirk" });
S.floor((fl.x + fr.x) / 2, fl.y, B.stage.w * 1.05);

// "big arms": Brick's arms go red. "strong hands": the red moves to Rook's grip (one red subject at a time).
brick.highlight("arms", tBig, { until: tHands - 0.05 });
rook.highlight("grip", tHands).pose("strain", tHands);

// "tug": the rope appears (at) and both grab it and pull (different periods so they never move in lockstep).
rook.exercise("tug", tTug).expression("focus", tTug);
brick.exercise("tug", tTug, { period: 1.5 }).expression("strain", tTug).sweat(tTug + 0.4);
S.prop("rope", { at: tTug, a: { fig: rook, joint: "wristF" }, b: { fig: brick, joint: "wristF" }, sag: 10, extendA: 30 * fl.scale, extendB: 30 * fr.scale });

// "holds on": the force arrow under the rope, pointing to the winner.
const ay = fl.y - 40;
st.forceArrow(fr.x - 40, ay, fl.x + 40, ay, { at: tHolds, label: "grip" });

// "lets go": Brick loses his footing, an impact frame, then the verdict marks over each head (screen px).
brick.pose("tug-lose", tLets, 0.22).moveTo(fr.x - 30 * fr.scale, fr.y, tLets, 0.45).expression("shock", tLets).shake(tLets, 0.5, 6);
rook.pose("tug-b", tLets, 0.25).expression("smirk", tLets + 0.3).pulse(tLets, 1.2);
st.impact(tLets, { x: (fl.x + fr.x) / 2, y: fl.y - 250 * fl.scale, shake: 12, size: 0.14, life: 0.28 });
const markY = (fl.top + B.stage.y0) / 2 * S.K;
S.mark("check", tLets + 0.35, { x: fl.x * S.K, y: markY, size: S.u(150) });
S.mark("cross", tLets + 0.5, { x: fr.x * S.K, y: markY, size: S.u(150) });
