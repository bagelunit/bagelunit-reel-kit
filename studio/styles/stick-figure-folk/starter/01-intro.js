// Body of scene(V, S, root). A first shot for a tall frame: the question as a title, a big sun top left,
// two deadpan labels, blue light scattering out of the sun and Pip on the floor, acting every line.
// Every beat is cued on a word the voice says (S.at reports a cue word that is not in the narration).
S.paper(root);                               // plain paper; a slow push-in keeps the frame alive
const Z = S.zones();                         // layout boxes inside the safe area: title, stage, caption, floor, figH
const sa = Z.safe;

// the question, written as it is asked
S.write("Why is the sky *blue*?", { x: Z.title.cx, y: Z.title.cy, size: S.u(84), maxWidth: Z.title.w, at: S.at("why", 0.1) });

// the narrator: on screen from the first frame, walks to his spot bottom right, then waves while the question
// is asked (a walk is the cheapest way to keep an opening alive while the first words are written)
const spot = sa.x1 - Z.figH * 0.32;
const pip = S.figure("pip", { x: sa.cx, y: Z.floor, h: Z.figH, facing: "right", at: 0, drawDur: 0.5 });
pip.talk(0, V.duration).walkTo(spot, 0.3, 1.3).face("left", 1.65).pose("wave", 1.7).expr("smile", 1.7);

// the sun lands on "sunlight", top left; Pip points at it; the label says what the eye thinks
const sun = S.doodle("sun", { x: sa.x0 + sa.w * 0.3, y: Z.stage.y + Z.stage.h * 0.22, size: sa.w * 0.5, at: S.at("sunlight", 0.5), accent: true });
pip.pointAt(sun, S.at("sunlight", 0.1));
S.label("looks white", sun, { x: sa.x0 + sa.w * 0.74, y: sun.y + sun.h * 0.12, at: S.at("white", 0.4) });

// "every colour": the dry aside, and a shrug
S.write("(every colour. at once.)", { x: sa.x0 + sa.w * 0.74, y: sun.cy + sun.h * 0.22, size: S.u(50), maxWidth: sa.w * 0.42, at: S.at("every colour", 0.2) });
pip.pose("shrug", S.at("mixed", 0.2)).expr("flat", S.at("mixed", 0.2));

// "scatters": three zig-zags shoot out of the sun towards the empty paper, one after another
const zig = [[-0.55, 1], [0, 1], [0.6, 0.85]].map(([dx, dy], i) => {
  const x0 = sun.cx + dx * sun.w * 0.3, y0 = sun.y + sun.h * 0.92, pts = [];
  for (let k = 0; k <= 7; k++) pts.push([x0 + dx * k * S.u(24) + (k % 2 ? S.u(16) : -S.u(16)), y0 + dy * k * S.u(34)]);
  return S.scribble(pts, { at: S.at("scatters", 0.5) + i * 0.15, dur: 0.4, color: "accent", width: S.u(6.5), sharp: true });
});
pip.pointAt(zig[1], S.at("blue", 0.2, S.at("air"))).expr("o", S.at("blue", 0, S.at("air")));

// the joke lands on the second "blue"; the last word gets a nod of the head (talk) and a reaction mark
S.write("blue: zero chill", { x: sun.cx - S.u(30), y: zig[1].y + zig[1].h + S.u(80), size: S.u(60), maxWidth: sa.w * 0.5, at: S.at("blue", 0.1, S.at("air")) });
pip.mark("sweat", S.at("most", 0.1));
