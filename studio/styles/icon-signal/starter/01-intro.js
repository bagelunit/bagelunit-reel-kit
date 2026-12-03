// Body of scene(V, S, root). Icon Signal: one rule per scene, stamped on its spoken word, in a room that never
// stands still (the camera pushes in and drifts by itself; figures and pets breathe). Portrait: stamps in the top
// band, the room in the middle (S.bands() gives the three bands; captions go under the floor). Read docs.md for the whole API.
const sc = S.pictogram(root, { mode: "light" });
const room = S.setting("bedroom");                 // room.objs.bed / door / window / clock, all world boxes via .box(t)
const bed = room.objs.bed.box(0);

// Cue every beat on its word. S.cue falls back to a share of the scene if a word is ever missing (never frame 0).
const tHide = S.cue("hides", 0.2), tCall = S.cue("call", 0.4), tGet = S.cue("get", 0.55), tWhy = S.cue("why", 0.85);

const you = S.figure("you", { x: sc.rx0 + sc.rw * 0.66, pose: "stand", at: 0.15 });   // default height: sc.fh
const dog = S.figure("dog", { x: sc.rx0 + sc.rw * 0.9, pose: "stand", facing: "left", at: 0.3 });
S.clockStamp("2:00 AM", 0.25, { pos: "top-left" });

// "hides": the dog bolts under the bed; you turn to look.
dog.runTo(bed.x + bed.w * 0.62, tHide - 0.5, 0.5).pose("hide", tHide);
you.face("left", tHide).pose("look", tHide + 0.1);

// "call": the first rule, ink only (red is kept for the key word of the scene).
S.stamp("DON'T CALL FOR IT", tCall - 0.1, { pos: "top", size: "lg", until: tGet - 0.12 });
you.pose("hush", tCall);

// "get under there with it": the hero stamp, the red key word, the arrow, and you go down by the bed.
S.stamp("GET UNDER THERE *WITH* IT", tGet - 0.1, { pos: "top", size: "lg", until: tWhy - 0.15 });
you.walkTo(bed.x + bed.w * 0.98, tGet + 0.05, 0.55).pose("crouch", tGet + 0.62);
S.arrowTo(room.objs.bed, tGet + 0.4, { ringIfBlocked: true });
// The camera leans in on the bed (a zoomed camera crops on purpose; the safe-area check allows it).
S.cameraTo({ cx: bed.x + bed.w * 0.75, cy: sc.floor - sc.fh * 0.95, z: 1.28 }, tGet + 0.2, 1.1);

// "why": the lights stutter and the last rule takes the stamp's place.
S.flicker(tWhy - 0.25, 0.9);
S.stamp("AND DON'T ASK WHY", tWhy - 0.1, { pos: "top", size: "lg" });
