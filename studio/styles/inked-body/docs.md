# Inked Body engine: the drawing API for shot code (`S`)

Every scene is custom shot code: the body of `function scene(V, S, root)`. This page is the whole API. Read `SKILL.md`
first for the look, start from `starter/01-intro.js`, and borrow techniques from `examples/` (`examples/README.md`).

A scene is one **stage**: an SVG world **1000 units tall** and `stage.Ww = 1000 * width / height` units wide (562 in
portrait, 1000 square, 1778 landscape), x right, y **down**, plus screen-space lettering on top. One world unit is
`S.K` screen px (1.92 on 1080 x 1920); `S.wu(px)` turns px into world units, and world `x * S.K` is the screen px of a
world point while the camera rests. Figures stand on their **ground point** (feet); a standing figure is about
`640 * scale` units tall. Everything is a pure function of time, so frames can be drawn in any order.

## The portrait page (1080 x 1920)

The safe zone is x 60..960, y 250..1620 (the right 120 px and the bottom 300 px are under the platform's buttons and
caption bar). `S.safe()` is that box in screen px; `S.safeWorld()` is the **layout box** in world units: the safe zone
shrunk by the idle camera, so anything laid out inside it stays inside the safe zone for the whole scene.

`S.bands({ top, bottom })` splits the layout box into three world boxes: `title` (the top `top` px, default 230),
`foot` (the bottom `bottom` px, default 170) and `stage` (the rest), plus `safe`. Put the thumbnail title in the title
band, the figure / cut-away / chart in the stage, and a progress bar, counter or note in the foot. `S.box(x0, y0, x1,
y1)` makes the box objects the fit helpers take.

**Nothing is ever still.** `S.scene` gives the camera idle life: a linear push-in (`push`, default 0.04) about the safe
centre and a constant-speed elliptical drift (`drift`, default 13 px, one turn about every 3 s). A held pose breathes (hips and chest rise, a
weight shift, the head drifts) and a looping exercise gets a smaller breath over its top and bottom holds.
`S.scene({ push: 0, drift: 0, idle: false })` turns it off; `fig.idle(false)` for one figure.

```js
// Body of scene(V, S, root)
const st = S.scene({ bg: "white" });
const B = S.bands({ top: 200, bottom: 160 });
const tKey = S.cue("tendons", 0.35);
S.thumbText("Train your *tendons*", 0, { pos: "top", size: "md", kicker: "Pull-up science" });
const fit = S.fitFigure("rook", "pullup", S.box(B.stage.x0, B.stage.y0, B.stage.x0 + B.stage.w * 0.62, B.stage.y1));
const rook = S.figure("rook", { x: fit.x, y: fit.y, scale: fit.scale, facing: "right" });
rook.exercise("pullup", 0);
const hand = rook.world("handN", 0);
S.prop("bar", { x: hand.x, y: hand.y, w: fit.w * 1.6, posts: false });
rook.highlight("elbow-tendon", tKey).expression("strain", tKey);
const mp = S.musclePoint(rook, "elbow-tendon", tKey);
st.annotate("Not muscle. *Tendon*.", { x: mp.x, y: mp.y, track: { fig: rook, joint: "elbowN" },
  lx: B.stage.x1 - 5, ly: mp.y + 120, at: tKey, align: "end", width: B.stage.w * 0.42 });
```

## Timing: cue on the words

- `V.at("word")` is the start of a spoken word; a word that is neither spoken nor in the narration returns **0**.
  Prefer **`S.cue("word", fallback, after)`**: the same lookup, but a missing word lands at `fallback` (a 0..1 share
  of the scene, default 0.5, or seconds if > 1.5) and the cue is kept between 0.2 s and 1 s before the end.
- `S.syncTimes(["muscle", "weeks", ...])`: times for words in narration order, missing ones spread between their
  neighbours (use it for chart points and list rows). `S.wordTime(word, label, fraction)`: a word, else the label's
  longest word, else that share of the scene.
- Every drawing call takes its time as `at` (seconds). Build everything synchronously; never timers,
  `Math.random` or `Date` (use `V.rand` / `V.makeRand(seed)`).

## Stage and layout

- `S.scene({ bg: "white" | "black", push, drift, idle })` -> stage (once per scene; `S.currentStage()` returns it;
  `S.stage` is an alias). Fields: `Ww`, `portrait`, `square`, `landscape`, `ink`, `paper`, `cam`, `ui`, `wfx`
  (world group, over the figures), `topSvg` (screen group).
- `S.fitFigure(character, poseOrExercise, box, { facing, maxScale = 1.25, build, alignBottom })` -> `{ x, y, scale,
  w, h, top, bottom, left, right }`: fits the WHOLE loop of an exercise (or one pose) into a world box. Use it for
  every figure; a hand-picked scale is how figures end up off the frame (a pull-up loop is about 830 units tall).
  `stage.fit(...)` is the same.
- `S.fitPair(whoA, exA, whoB, exB, boxA, boxB, { facingA, facingB, buildB, maxScale, keepY, alignBottom })` ->
  `[fitA, fitB]`: two figures at one shared scale on one ground line (a size difference is then the build, not the
  framing).
- `stage.frame(side, kind)` -> `{ x, y, scale }`: a quick spot for a standing figure (`side` `"left" | "center" |
  "right"` or 0..1; `kind` `hero | default | pair | small | low`); `y` is the ground near the layout box bottom.
  It is sized for standing poses: fit exercises with `S.fitFigure` instead.
- `S.floor(x, y, w, { shadow, thin, shadowW, shadowX })` / `stage.floor(...)`: the hatched ground line.
- `S.prop(kind, opts)` / `stage.prop(...)`: `"bar" { x, y, w, posts, postH }`, `"dipbars" { x, y, ground, w }`,
  `"rope" { a, b, sag, extendA, extendB, at, until }` (ends may be `{ fig, joint }` and follow the hands),
  `"boulder" { fig, r }`, `"dumbbell" { fig, side }`, `"kettlebell" { fig }` (carried objects follow the hands).
- `stage.onFrame(fn)`: your own per-frame hook, `fn(t)`, a pure function of `t`.

## Figures (`S.figure(name, opts)`)

Names: `rook`, `brick` (`S.castInfo()`); an unknown name draws Rook. `opts: { x, y, scale, facing: "left" | "right",
pose, exercise, at, expression, highlight, build: "lean" | "big" | "soft", shorts: "orange" | "dark" | "white" }`.
Every method chains and takes seconds.

- `.pose(name, at, dur = 0.35)`: `S.poses` stand, idle-b, flex, flex-b, point, cheer, slouch, crossed, hips, kneel,
  fall, strain, pushup-up, pushup-down, plank, planche, handstand, hang, pullup-up, pullup-down, pullup-half,
  squat-up, squat-down, lift-a, lift-b, curl-a, curl-b, dip-up, dip-down, run-a, run-b, lunge-a, lunge-b, tug-a,
  tug-b, tug-lose (plus the `-bad` keys). An unknown name falls back to `stand`.
- `.exercise(name, at, { period, until, endPose, blend })`: loops `S.exercises` pushup, pullup, squat, plank, planche,
  sprint, tug, lift, curl, dip, hang, handstand, flex, lunge, idle; `name + "-bad"` is the wrong-form loop. Aliases
  work (`push-ups`, `deadhang`, `running`...).
- `.highlight(part, at, { until, pulse })`: red striations on `S.parts` biceps, triceps, forearms, grip, shoulders,
  chest, abs, lats, back, glutes, quads, hamstrings, calves, achilles, patellar, elbow-tendon, tendons, bones, arms,
  legs, core, full, none. Use `until` to hand the red to the next part. `.pulse(at, strength)` re-pulses it.
- `.expression(name, at)`: neutral, focus, strain, shout, smirk, proud, shock, scowl, tired, calm.
- `.say(from, to)` / `.narrate(from, to)` (mouth on the words), `.sweat(from, to)`, `.shake(at, dur, amp)` (accepted and ignored: the kit never makes a shaking picture),
  `.moveTo(x, y, at, dur)`, `.face(dir, at)`, `.show(at)`, `.hide(at)`, `.idle(false)`.
- `.beats([{ word, at, expression, pose, exercise, highlight, pulse, shake }])`: acting on words in one call.
- Read back: `.world(joint, t)` -> `{ x, y }` for `hip, chest, neck, head, shN, elbowN, wristN, handN, kneeN, ankleN,
  toeN` (+ `F` far side; aliases `hand`, `elbow`, `knee`, `foot`...), `S.musclePoint(fig, part, t)` -> where a part
  is, `.worldBox(t)`, `.info()`.

## Camera (`stage.cam`, chainable)

`set({ x, y, zoom })`, `to({ x, y, zoom }, at, dur, ease)`, `push(zoom, at, dur)` (relative), `punch(at, zoom, x, y,
dur = 0.14)` (snap zoom that returns after about 1.3 s), `shake(at, amp, dur)` and `rumble(from, to, amp)` (both accepted and ignored: the kit never makes a shaking picture). While the
camera moves or punches, the kit's safe-area check does not judge the frame; a zoom that stays (`to` / `push`) is
judged when it rests, so keep it small or keep the subject inside `S.safeWorld()` at that zoom.

## Lettering and notes

- `S.thumbText(text, at, { pos, size, kicker, sub, until, maxWidth, maxLines, x, y, anchor })`: thumbnail lettering,
  white with a thick black outline, `*word*` red. `pos`: `top bottom center left right top-left top-right`; `size`:
  `xxl xl lg md sm` (portrait 168 / 112 / 96 / 76 / 58 px). Returns `{ box, title, kicker, sub }` (`box` in screen
  px: `S.wu(res.box.y1)` is the world y under the title).
- `stage.annotate(text, { x, y, track, lx, ly, at, until, color, size, align, bend, flip, width, maxLines, arrow,
  arrowW, gap, ink })`: a handwritten note at `(lx, ly)` (world) with a curved red arrow to `(x, y)`, or to `track`
  (a function of `t`, or `{ fig, joint }`) so the arrow follows a moving body. Portrait default 50 px type; use
  `size: S.wu(60)` for a note that must read at a glance.
- `stage.handText(text, x, y, opts)`: a handwritten line in world space without an arrow.
- `stage.forceArrow(x1, y1, x2, y2, { at, until, label, color, width })`: a thick red force arrow (world).
- `S.handNote(text, at, { x, y, width, size, color, until })`, `S.tag(text, at, { x, y, color, px, rot, until })`:
  screen px.
- `S.repCounter(at, { period, start, max, label, x, y, until })` (counts one rep per period: give the exercise's
  period), `S.setsBadge("3 x 12", at, { x, y })`, `S.weekCounter(from, to, { start, end, label, x, y })`,
  `S.bigStat(value, at, { prefix, suffix, decimals, label, x, y, px, from })`, `S.progressBar(from, to, { x, y,
  width, label, labelPx, value, until })`, `S.mark("check" | "cross" | "strike", at, { x, y, size, w, world, until })`,
  `S.caption({ from, to, y, size })` (the last few spoken words, handwritten). All screen px unless `world`.
- `S.measureBlock(text, { font: "impact" | "hand", px, maxW, maxLines })` -> `{ w, h, px, lines }` to plan space.

## Manga grammar

- `stage.focusLines(from, to, { x, y, inner, bg, layer: "over" | "under", opacity })`: concentration lines.
- `stage.speedLines(from, to, { dir: "h" | "v" | "diag" | "left" | "right", bg, layer, clear })`.
- `stage.impact(at, { x, y, shake, invert, invertDur, flash, size, life, big })`: inverted frame + burst (the `shake` option is accepted and ignored).
- `stage.splash(at, { x, y, color, dur })` -> `{ covered, end }`: an ink-splash wipe; show the new content at
  `covered`. `stage.shake(at, amp, dur)` (accepted and ignored), `stage.flash(at, dur)`, `stage.splatter(parent, x, y, r, seed, color)`.

## Anatomy and charts

- `stage.anatomyLimb({ limb: "arm" | "leg" | "forearm", x, y, scale, rot, focus, focusAt, instant, revealSkin,
  revealMuscle, revealBone, revealTendon, until })`: an x-ray cut-away. Each layer wipes in at its reveal time.
  Returns `{ focus(layer, at, until), reveal(layer, at), anchor(layer) -> { x, y }, point(lx, ly), bounds(), hide(at),
  show(at), g }`; `layer` is `skin muscle tendon bone` (or `all` for focus). `S.fitLimb(limb, box, rot)` -> `{ x, y,
  scale }`; `rot: 90` stands the limb upright, which suits portrait.
- `stage.inkChart({ x, y, w, h, type: "line" | "bars", series: [{ label, values }], xLabels, yLabel, max, at,
  labelSize, until }, times)`: a hand-drawn chart revealed point by point at `times` (one per point; missing ones are
  spread). Series 0 draws red (make it the thing the narration is about), the others in ink. Returns `{ point(series,
  i) -> { x, y }, times, box, n, hide(at), show(at), g }`. Up to 3 series and 12 points.

## Internal scenes

`S.render(id, root, props)` draws one of the engine's own internal scenes (`S.templates`). The kit does not plan reels
from them (a `scenes.json` that names a template is refused); read one only to study a technique.

## Rules

- Black and white; red only for the anatomy the narration names, the arrows, the ticks and one word per title.
- Fit every figure, limb and chart into a band box; text never covers a face or the highlighted part.
- Keep text short; let the body, the hatching and the red pulse carry the scene.
- Check with `kit scene <reel> check` and LOOK at the sheet.

## What the drawing system can draw (and how rough it is)

**Not medical advice.** Every body in this style is a simplified, stylised illustration for general education about
exercise. It is not a medical reference, not anatomically exact and not advice about injury, pain or treatment. Keep
scripts general; send medical questions to a professional.

- Figures: one 2D side-view rig for both cast members (Rook: lean, spiky white hair, orange shorts; Brick: wide build,
  buzz cut, stubble, hatched shorts; `build: "soft"` gives a soft, slouched body for "before" shots). Body = torso,
  neck, head, two arms, two legs, muscular contours from a width profile. Hands are mitten, fist, flat, point, open and
  grip shapes; feet are wedges. One profile head per character, 10 expressions, talk flaps.
- Red highlight regions are rough and region-level (near and far side). Tendon cords: achilles, patellar, elbow, wrist
  (`tendons` = all of them). `bones` draws simple x-ray bones, a dotted spine and three rib arcs. `arms`, `legs`,
  `core`, `full` are drawn lighter so the ink still shows.
- Cut-aways are diagrams of the idea (muscle pulls a tendon that pulls a bone), not textbook anatomy. No organs, no
  injuries, no nudity: the figure always wears shorts.

## Opening (`enter`, every style)

A scene option, not a template prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows
the subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows the scene
as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands still,
and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s lands up to 1 s
early). A number sets that start point in seconds (0 to 3). The kit gives the first scene of a reel `"enter": "none"`
unless it sets its own. In custom code `V.enter` is the hold in seconds (0 for a normal build-in).
