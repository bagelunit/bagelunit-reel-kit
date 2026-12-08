# Toon World engine: the drawing API for shot code

A shot file is the body of `function scene(V, S, root)`. Everything below lives on `S`. Read `SKILL.md` first (the
look, the cast, the rules), start from `starter/01-intro.js`, and borrow techniques from `examples/` (see
`examples/README.md`).

**World coordinates.** The frame is **1000 units tall** and `sc.Ww = 1000 x width / height` units wide (1778
landscape, 1000 square, **562 portrait**). x grows right, y grows **down**. Characters stand with their feet on
`sc.G`, the ground line: **752 in portrait**, 850 square, 880 landscape. On the 1080x1920 canvas one world unit is
1.92 px at zoom 1. The safe area (x 60..960, y 250..1580 px) is about **x 31..500, y 130..823** in world units at
zoom 1; `S.safe()` gives it in screen px.

**Times** are seconds on the scene's clock. Take every one from a spoken word with `S.at("word")`, never a typed
number (a typed offset from a word, like `tAuto - 0.9`, is fine).

```js
const tWhy = S.at("why"), tCache = S.at("cache", tWhy);      // S.at reports a word that is not in the narration
const sc = S.scene("office");
const [x1, x2] = sc.slots(2);                                 // portrait slots stay inside the safe area
const leo = S.character("leo", { x: x1, facing: "right", expression: "worried" });
const priya = S.character("priya", { x: x2, facing: "left" });
S.bubble(leo, "Why is my code so slow?", tWhy - 0.2, tCache - 0.4);    // the speaker lip-syncs by itself
S.bubble(priya, "Add a *cache*!", tCache - 0.1, tCache + 1.6);
priya.pose("point-up", tCache).expression("excited", tCache).emote("idea", tCache + 0.1);
leo.pose("facepalm", tCache + 0.4).emote("sweat", tCache + 0.5);
sc.cam.frame([leo, priya], 0, 0.01).focus(priya, tCache - 0.3, 0.6, 1.3);
S.captions();
```

## Cues: `S.at`
- `S.at(word, after?, fallback?)`: when the word (or phrase) is spoken, searching from `after`. A word that is in the
  narration but not in the word times gets a narration estimate. A word that is **not in the narration at all** is
  an authoring mistake: it is reported through `V.error` (so `kit scene check` lists it) and `fallback` is used
  (default `after`, else 0). `V.at` would silently return 0, so prefer `S.at`.
- `S.find(word, after?)`: the same lookup, returning `null` when the word is missing (no report).
- `S.lines(["line", ...])` gives `[{ start, end, found, times }]` windows for whole lines in the narration.

## Shots and cuts
- `S.scene(location, opts?)` makes the one set for the whole scene file (a second plain `S.scene` call replaces it).
- `S.shot(location, from, to, opts?)` makes a **shot** drawn only during `[from, to)`. Several shots in one file are
  cuts: each has its own set, cast, bubbles, stickers and camera. Build them in time order; `S.character`,
  `S.bubble`, `S.sticker`, `S.board` and `S.prop` go into the shot made last. Use `1e9` as `to` for "until the end".
  `S.captions()` sits above every shot, so call it once.
- `opts.enter` (shots after the first): `"cut"` (default), `"whip-left"`, `"whip-right"`, `"zoom"` (crash zoom),
  `"drop"`, `"flash"` (a white flash on the cut).
- Locations: `living-room | office | classroom | city-street | park | lab | space | market | stage`.
- Other `opts`: `span` (world width in screens, 1..12, for walks), `color` (stage only, hex), `charScale` (default
  0.86 portrait, 0.9 square, 1 landscape), `ground` (y), `noBoard: true` (no wall chalkboard or screens in
  `classroom` / `lab`, when your own board stands in front), `drift` (0..4, the idle camera orbit, default 1),
  `ambient` (`false` turns the location's own motion off; a number 0..2 scales it).
- Shot fields: `Ww`, `Wt` (full width, `Ww * span`), `G`, `from`, `to`, `portrait`, `square`, `charScale`,
  `cam`, `slots(n, spread?)`, `toScreen(x, y, t?)` (world to screen px), `onFrame(t => ...)`, `html` (world-space
  HTML layer), `overlay` (screen-space HTML layer). `S.currentScene()` is the shot made last, `S.shots()` all of them.

**Constant motion is built in.** Every location moves by itself (clouds and birds outside, a passing car on the
street, dust in the light indoors, bubbles in the lab, twinkling stars and a comet in space, bokeh on the stage) and
the camera makes a slow handheld orbit whose speed never drops to zero, plus a 1% breathing zoom. A held shot
therefore passes the kit's motion check. Keep `drift` at 1 or more; at `drift: 0` you must keep something moving
yourself.

## Characters
`S.character(name, opts?)` gives an Actor. Names: `maya, leo, priya, sam, bolt` (robot), `kai` (kid), plus any
`S.defineCharacter` id. An unknown name, pose, expression or prop is reported and drawn with a safe default.
`opts`: `{ x, y, scale, facing: "right"|"left"|"front", pose, expression, gestures: true }`.

All actor methods return the actor (chainable). `at` is a start time in seconds.
- `.pose(name, at, dur = 0.45, ease = "pose")`: eased change with anticipation and overshoot. Poses: `idle, talk,
  explain, wave, point, point-up, point-down, point-viewer, think, shrug, celebrate, jump, facepalm, present,
  open-arms, arms-crossed, hands-hips, hold, hold-up, phone, type, sad, scared, surprised, fist-pump, sit` (adds a
  stool), `nod, headshake, bow, lean-in, dance, walk, run`. `point` points the way the character faces;
  `point-viewer` foreshortens the forearm toward the camera.
- `.expression(name, at, dur = 0.25)`: `neutral, happy, excited, sad, surprised, angry, worried, skeptical, thinking,
  smug, laughing, determined, love, sleepy, disgusted`.
- `.say(from, to, text?)`: lip-sync window; visemes follow the syllables of `V.words`, with head bobs and beat
  gestures. `S.narrate(actor, from?, to?)` makes the actor speak every narration phrase in the range (the mouth rests
  in pauses). Never make two characters talk at the same time.
- `.moveTo(x, at, dur = 1.2, { gait: "walk"|"run"|"hop", ease })`, `.walkTo / .runTo / .hopTo(x, at, dur)`: walk
  cycle, turning toward the destination. `.enter("left"|"right", at, dur = 1.4, x?)`, `.exit("left"|"right", at, dur = 1.3)`.
- `.face("left"|"right"|"front", at)`, `.lookAt(target, at)` (another actor, `{x, y}`, a world x, a board target, or
  `"camera"|"up"|"down"|"left"|"right"|"auto"`).
- `.hold(prop, at, until?, { hand: "R"|"L", size: 0.78 })`: a prop in the hand.
- `.emote(mark, at, dur = 1.6)`: `sweat, sparkle, question, exclaim, anger, heart, idea, dizzy, music, tears, zzz,
  shock` (at most two per scene).
- `.beats([{ word, at?, pose?, expression?, mark?, look?, face? }], { after })`: acting on words; a beat word that is
  not in the narration is reported and skipped.
- `.hop(at, height = 10, dur = 0.42)`, `.nod(at)`, `.show(at)`, `.hide(at)`, `.fadeTo(opacity, at, dur)`,
  `.dimTo(k, at, dur)` (fade toward the background colour, stays opaque).
- Lookups: `.xAt(t)`, `.topAt(t)` (world y of the hair top), `.box(t, full)` (world box of head and body),
  `.anchorAt(t)` (`head, top, mouth, handL, handR, feet`), fields `.x0`, `.scale`.
  `.lockFace = true` stops poses from turning the actor; `.pointSide = 1 | -1` picks the side for pointing poses.

## Your own characters
`S.defineCharacter(id, cd)` registers a character from scene code; `S.character(id, ...)` then works like the cast.
`id`: lowercase letters, digits or `-`; built-in ids cannot be replaced. `cd` fields: `skin, hair, shirt, pants, shoe`
(colours), `hairStyle` (`bun|quiff|long|flattop|spiky|curly|messy`), `top` (`tee|hoodie|blouse|polo|stripe`), `sleeve`
(`short|long`), `beard`, `beardColor`, `beardFade` (a beard that fades in from the cheeks, like stubble), `thickBrows`,
`glasses` (`true`/`"round"` or `"square"`), `broad`, `kid`, `shorts`, `hairTop`. Missing fields come from maya. Call it
before `S.character`.
- `logo`: an image (a data URI) drawn across the chest, for a brand mascot in its own shirt; `logoRatio` is its
  height divided by its width (default 0.224).
- `hairPath`: a hair shape of your own, used instead of `hairStyle`. One SVG path string in head-radius units (`"-0.5r"`
  is half the head radius), or a list: the filled shape first, then light highlight strokes. Keep a brand's own shapes in
  its brand folder (for example `brand/library/mascot/toon-world/`), never in the engine.

## Lettering (all text the viewer must read is 44 px or more on the 1080 canvas)
- `S.bubble(actor, text, from, to, { kind: "speech"|"thought"|"shout", side, size, maxWidth, maxLines, icon, karaoke,
  talk })`: pops above the speaker (or beside the head when there is no room), keeps clear of other heads and of
  stickers on screen, and lights up word by word as spoken. Speech and shout bubbles make the actor talk (`talk:
  false` stops that). Default size 50 px in portrait. `S.thought(...)` and `S.shout(...)` are shortcuts.
- `S.dialogue([actorA, actorB], [{ speaker: 0|1|name, text, expression?, pose?, mark?, kind?, until? }])`: finds each
  line in the words, adds bubbles, lip sync, listener nods and looks; returns the windows. The last line holds 1.5 s
  after it is spoken (give `until` to hold longer). A line that is not in the narration is reported.
- `S.sticker(text, at, { x: 0.5, y: 0.2, size: "sm"|"md"|"lg"|"xl", kicker, sub, points, icon, color, rot, until,
  maxWidth, maxLines, scale })`: a chunky tilted card in screen space (x, y are 0..1 of the frame, clamped into the
  safe area). Sizes 48 / 60 / 78 / 108 px; `sub` and `points` (up to 4 bullet rows) never go under 44 px. Returns
  a sticker with `.dim(at, opacity)`, `.bump(at)` and `.pointsAt([times])`. `text` may be `""` for an icon badge.
- `S.captions({ text?, top?, chunk = 5, size = 52 })`: kinetic captions from `V.words`, on a layer above every shot;
  in portrait they sit just under the cast's feet (`top` 0.765 of the height).
- `*word*` in any text colours that word.

## Props, boards and effects
- `S.prop(name, { x, y, size = 1.2, at, until, float, spin, front })` (world): pops in; returns `{ moveTo(x, y, at, dur) }`.
  Names (`S.propNames`): `laptop, phone, coffee, book, money, coin, lightbulb, globe, rocket, clock, trophy, magnifier,
  briefcase, megaphone, gift, heart, star, pizza, plant, calendar, piggy-bank, key, chart, target, warning, house,
  car, brain, flag, battery, water, fire, question, check, cross, lock, robot, map, shield`. `S.propIcon(name, px)`
  is an inline `<svg>` string.
- `S.board({ x, y, w, h, kind: "whiteboard"|"screen"|"chalk", title, at, legs })` (world, `x, y` = centre). In
  portrait the default is as wide as the safe area allows. Fill it with `B.list(items, times?)`,
  `B.bars([{ label, value, display?, color? }], times?)`, `B.line(points, at, caption?)`, `B.big(text, at, sub?)`
  (counts up for a single number like `72%`), `B.icon(prop, caption, at)`. `B.target(i)` is the world point of item
  i (for `lookAt`). Portrait tip: between the safe top (y 130) and the heads (about y 370) there is room for a board
  about 220 high; leave out the title so the rows stay large (`examples/board-explain.js`).
- `S.burst(x, y, at, { r, count, color, width })` (world) impact lines; `S.motionLines(actor, from, to)`;
  `S.confetti(at, { count })` (screen).

## Camera (`sc.cam`, or `S.camera()` for the shot made last; chainable)
- `set({ x, y, zoom })`: the starting framing (centre, zoom 1 by default).
- `to({ x, y, zoom } | { actor, zoom, dx, dy, focusY }, at, dur = 1, ease = "inOutCubic")`, `cut(target, at)`.
- `push(zoom, at, dur = 1.6)`: slow push toward the frame centre (in portrait the centre is a little right of the
  safe centre, so prefer `frame` when people stand near the edges).
- `frame(actors, at, dur = 0.9, { pad = 40, zoom, maxZoom = 1.6, focusY = 0.28 })`: fits a group (or one actor)
  inside the safe area, allowing for the drift. Framing the same group again with a smaller `pad` is a safe push-in.
- `focus(actor, at, dur = 0.9, zoom = 1.35, { dx, dy, focusY })`, `follow(actor, from, to, { zoom, lead })`,
  `drift(k)` (the idle orbit, 0..4). `shake(at, amp, dur)` is accepted and ignored: the kit never makes a shaking picture.
- Parallax is automatic. `S.cartoonEase.pose / .snap / .soft`; any `V.ease` name also works.

## Rules
- Build everything synchronously and schedule with times; never timers, `Math.random` or `Date` (use `V.rand()`).
- Keep text short and let the characters carry the scene; every beat lands on a spoken word.
- Check the shot: `kit scene <reel> check` lists errors (including the reports above) and boxes outside the safe area.

## Lookups and helpers
`S.cast`, `S.poses`, `S.expressions`, `S.marks`, `S.locations`, `S.propNames`, `S.safe()` (`{ x0, y0, x1, y1, w,
h, cx, cy }` in px), `S.u(px)`, `S.inspect(t)` (screen boxes of stickers, bubbles, boards, captions and on-screen
characters, for the tester). `S.render` and `S.templates` are the engine's own scenes and are not used by the kit.

## Opening (`enter`, every style)
A scene option, not a template prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already
shows the subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows
the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never
stands still, and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s
lands up to 1 s early). A number sets that start point in seconds (0 to 3). Give it to `core/build-scene.mjs --enter
none`, or as `"enter"` in a scene's props. In custom code `V.enter` is the hold in seconds (0 for a normal
build-in). Use it on the first scene of a reel; later scenes keep their build-in, which reads as the cut.
