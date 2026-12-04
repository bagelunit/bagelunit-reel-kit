# Anime engine: the drawing API for shot code

A shot file is the body of `function scene(V, S, root)`. Everything below lives on `S`. Read `SKILL.md`
first (the look and the cast), then copy the closest of `starter/01-intro.js` and `examples/*.js`.

A scene is a **film**: a list of **shots** (cuts) on one time line. Each shot has its own painted location,
characters and camera; only the active shot is drawn. World units per shot: the frame is **1000 units
tall** and `shot.Ww = 1000 x width / height` wide (562 on the tall 1080x1920 frame, 1000 square, 1778
wide); x grows right, y grows **down**. A character's position is the **centre of its head**; busts run
off the bottom of the frame. Times are seconds and always come from spoken words.

```js
const tHit = S.at("answer");                          // a word the voice says (reported if it is not)
const [ask, reply] = S.cuts([
  { location: "classroom" },                          // cut 1 starts at 0
  { location: "classroom", word: "answer", enter: "zoom" },
]);
const yuki = ask.character("yuki", { ...ask.frame("medium", "center"), facing: "front", expression: "thinking" });
S.narrate(yuki, 0, tHit);                             // lip-sync every phrase in the range
S.bubble("So what is the *answer*?", 0.2, tHit, { y: 0.24 });
const ren = reply.character("ren", { ...reply.frame("close", "center"), expression: "smug", gesture: "glasses" });
ren.glint(tHit + 0.1);
S.narrate(ren, tHit, V.duration);
reply.focusLines(tHit, tHit + 1.2, { layer: "under", bg: "#FFFFFF" });
S.impact(tHit);
S.bigWord("Gravity!", tHit + 0.05, { y: 0.24 });
S.subtitles({});
```

## The tall frame (read this before placing anything)

- **Safe zone.** On 1080x1920 the platform's buttons and caption cover the bottom ~300 px and the right
  ~120 px. Everything the viewer must read stays inside x 60..960, y 250..1620. `S.safe()` returns it in
  px: `{ x0, y0, x1, y1, w, h, cx, cy, minText }`. Its centre is x 510, not 540.
- **Lettering is placed for you.** Every lettering call below (`titleCard`, `bigWord`, `callout`, `bubble`,
  `stat`, `stepCard`, `iconPop`, `nameTag`, `subtitles`) keeps its box, kicker, tail and slant inside the
  safe zone whatever `x`, `y` or `width` you pass, and never shrinks text below 44 px on the tall frame.
- **Characters.** `shot.frame(kind, side)` keeps the head inside the safe zone in portrait ("center" is
  the safe centre). Numeric sides (0..1) are taken as given. A bust's body may run off the bottom.
- **Bands that work** (fractions of the height): lettering on top at `y: 0.2..0.3`; a face at world
  `y: 560..640` (screen 1075..1230); subtitles at `0.725` (default) or `0.79` when the face sits low.
- **Constant motion.** Every shot has idle life built in: the camera drifts in a slow hand-held orbit
  and pushes in a few percent over the shot, and each location keeps moving (clouds and birds outdoors,
  twinkling windows and stars at night, dust indoors, drifting dots on `plain`, the train's view, the
  shrine's petals). Characters breathe and blink. So a held frame never freezes; you still give the
  shot its own beats. `S.shot(..., { idle: 0, ambient: false })` turns them off (rarely right).

## Word cues

- `S.at(word, after?, fallback?)` the spoken time of a word or phrase, the first one after `after`. A word
  that is not in the narration is **reported** (`kit scene check` lists it) and falls back to `fallback`,
  else to `after + 0.5`. Use it for every cue. `V.at` also works but silently returns 0 for a missing word.
- `S.find(word, after?)` the same lookup without the report (null when missing).
- `S.phrases(from, to)` the narration phrases `[{ text, start, end }]` in a range.
- `actor.beats([{ word, ... }])` reports missing words too.

## Film and shots

- `S.cuts([{ location, word?, at?, enter?, color?, board?, idle?, ambient? }, ...], { lead })` makes a run
  of shots in one call: the first starts at 0, each next one starts on its `word` (minus `lead`, default
  0.06 s, so the cut lands just before the word) or at `at`, and each ends where the next begins. Returns
  the shots in order. A string item is just a location.
- `S.shot(location, from, to, opts?)` one shot visible during `[from, to)` (`0` / `1e9` for the whole
  scene). `S.scene(location, opts?)` one shot for the whole scene. `S.stage(opts)` a whole-scene `plain`
  shot. `S.currentShot()` the last shot made. `S.film()` `{ shots, el }`.
- Locations (`S.locations`): `rooftop, sunset-city, classroom, train, night-city, shrine, space, sky,
  meadow, plain` (`plain` is a pastel polka-dot studio; `opts.color` sets its colour). Unknown names map to
  the nearest (`city` is `night-city`, `school` is `classroom`), else `sky`.
- `opts.enter`: `"cut"` (default), `"whip-left"`, `"whip-right"` (whip pan with streaks), `"zoom"` (crash
  zoom), `"drop"`, `"rise"`.
- `opts.board: { x, y, w, h, clean }` the classroom chalkboard rectangle in world units (portrait default
  sits in the top third); `clean: true` paints it without chalk doodles (pair with `S.boardText`).
- `opts.idle` (0..3, default 1) the strength of the idle camera drift; `opts.ambient: false` stops the
  location's own movement.
- Shot fields: `Ww`, `portrait`, `square`, `landscape`, `board`, `from`, `to`, `cam`, `html` (world-space
  HTML layer), `onFrame(fn(t))`, `toScreen(x, y, t?)` (world to px).
- `shot.frame(kind, side)` returns `{ x, y, scale }`. kind: `wide | medium | close | extreme | low |
  chibi`; side: `"left" | "center" | "right"` or a 0..1 fraction of the width. Spread it into
  `character()` and override what you need (`{ ...f, y: 640 }`).

## Characters

`shot.character(name, opts)` returns an Actor. Names (`S.cast`, `S.castInfo()`): `hikari, ren, kaito,
yuki, mochi`; anything else becomes `hikari`. `opts`: `{ x, y, scale, facing: "left" | "right" | "front"
| -1..1, expression, gesture, chibi: true, wind: 0..1, hidden: true, noArms: true, clip }`. `chibi: true`
draws the super-deformed full body (mochi is always the mascot). `clip` is a polygon in world units
(`"x,y x,y ..."`) that masks the actor and its aura (split screens). `hidden: true` pairs with `.show(at)`.

All methods are chainable; `at` is the start time in seconds.
- `.expression(name, at)` instant anime switch with a tiny pop (`S.expressions`): `neutral, smile, happy,
  excited, sparkle, shocked, surprised, determined, serious, sweat-drop, panic, flustered, sad, angry,
  smug, calm, thinking, embarrassed, sleepy`. Each brings its own eyes (^ ^, stars, spirals, > <, tiny
  pupils), brows, mouth and marks (sweat drop, vein, gloom lines, tears, blush hatching, sparkles).
- `.gesture(name, at, dur = 0.18)` arm pose with overshoot (`S.gestures`): `rest, fist, fist-up, point,
  point-left, point-up, think, wave, peace, thumbs, cheer, panic, glasses, explain, present, cross, clasp,
  ready, punch, punch-left`. A gesture holds until the next one: follow `glasses` or `think` (a hand in
  front of the face) with another gesture within a second or two.
- `.say(from, to)` lip-sync window (mouth flaps on the syllables of `V.words`). `S.narrate(actor, from?,
  to?)` makes the actor speak every narration word in the range. Only one actor speaks at a time.
- `.face(dir, at)` turn the head (3/4 view). `.look(x, y, at)` (-1..1) and `.lookAt(target | "left" |
  "right" | "up" | "down", at)`.
- `.moveTo(x, y, at, dur = 0.35, ease = "smear")` (null keeps an axis), `.slideIn("left" | "right" |
  "bottom", at, dur)`, `.hop(at, height = 40, dur = 0.32)`, `.show(at)`,
  `.hide(at)`. (`.shake(at, dur, amp)` is accepted and ignored: the kit never makes a shaking picture.)
- `.glint(at)` glasses flash (ren). `.wind(amount, at)` hair and headband flutter.
- `.beats([{ word | at, expression?, gesture?, look?, face?, hop? }])` acting beats on words.
- `.box(t)` world box of the head (busts) or the whole body (chibi, mascot); `.pos(t)` `{ x, y }`.

## Camera (`shot.cam`, chainable)

`set({ x, y, zoom })`, `to({ x, y, zoom }, at, dur = 0.8, ease)`, `cut(target, at)`, `push(zoom, at, dur =
2)`, `focus(actor, at, dur = 0.25, zoom = 1.4)`, `idle(k)` (0 locks the frame). Backgrounds parallax automatically. After a push or focus the frame is
bigger than the safe-zone framing `frame()` chose: keep pushes gentle (1.05..1.15) on faces near an edge.

## Anime grammar

Shot effects (screen space unless noted):

- `shot.focusLines(from, to, { layer: "over" | "under", bg, color, x, y, inner, opacity })` flickering
  concentration lines; `layer: "under", bg: "#FFFFFF"` replaces the background (reaction shots).
- `shot.speedLines(from, to, { dir: "h" | "v" | "up" | "diag", bg, color, layer, lineOpacity })`; with
  `bg` and `layer: "under"` it becomes a speed-line backdrop.
- `shot.aura(actor, from, to, { color, color2, grow })` flaming power-up aura, rising sparks and a ring
  (`color` is a hex or an aura name such as `pink`).
- `shot.sparkles(from, to, { count, area: [x, y, w, h] (fractions), size, color })`,
  `shot.petals(from, to, { count, color })`, `shot.burst(at, { x, y, r })` (impact star),
  `shot.rings(at, { x, y })` (shockwaves). x and y are fractions of the frame.

Film level (whole frame, across cuts):

- `S.impact(at, { x, y, flash, invert })` impact frame: inverted negative, burst lines, flash. (No shake: `shake` is accepted and ignored.)
- `S.flash(at, color, dur)`, `S.memory(from, to)` (sepia memory filter,
  vignette and flicker over every cut in the range).
- Shaking is intentionally not supported: `cam.shake`, `cam.rumble`, `actor.shake` and `S.shakeFrame` are accepted and ignored, so old scene files still run. The kit never makes a shaking picture.
- `S.stripes(at, dur = 0.6)` diagonal stripe wipe; returns the time the screen is fully covered, so start
  the next shot there (`{ location, at: covered }` in `S.cuts`).
- `S.cutIn(name, from, to, { expression, y, h, bg })` letterboxed eyes-only close-up strip; returns the
  strip's actor.

Lettering (HTML over the film, auto-fitted, kept in the safe zone, `*word*` highlights one word):

- `S.titleCard(text, at, { kicker, sub, pos: "center" | "top" | "bottom" | "left" | "right", size: "xl" |
  "lg" | "md", style: "slam" | "slide", until, x, y, maxWidth, color, emColor })`.
- `S.bigWord(text, at, { x, y, width, size, maxLines, maxHeight, color, emColor, until })` giant slam word.
- `S.callout(text, at, { x, y, width, size, kicker, icon, emColor, until })` slanted key-text box (x, y
  are the box centre, 0..1).
- `S.bubble(text, from, to, { x, y, width, size, maxLines, maxHeight, tail: "down" | "up" | "left" |
  "right", tailX, highlight })` speech bubble whose words light up as they are spoken (`highlight: false`
  shows them all lit). Use the narration's own words.
- `S.subtitles({ lines?: [{ text, start, end }], from, to, y, top, size })` anime subtitles from `V.words`.
  Call it once per range (two calls over the same range overlap).
- `S.nameTag(name, from, to, { side, y, color })`, `S.stat(value, at, { prefix, suffix, decimals, label,
  x, y, color, width, size, until })` (counts up), `S.stepCard(n, label, from, to, { x, y, icon, width })`,
  `S.iconPop(icon, label, at, { x, y, size, until })`, `S.boardText(shot, title, items, times)` (chalk rows
  on the classroom board, each written on its time).
- Empty text draws nothing. Every lettering call returns `{ el, box }` (box in px).
- Icons (`S.icons`, `S.icon(name, px)` gives inline SVG): lightbulb, rocket, brain, star, heart, target,
  bolt, book, clock, trophy, calendar, droplet, fire, sword, shield, coin, money, chart, check, cross,
  question, music, leaf, moon, sun, globe, key, lock, flask, sakura, gift, phone, eye, chat, gem (plus
  common synonyms; unknown names draw a star).
- Text never animates with a CSS scale: slams change the font size and pops use wipes, because Chromium
  can reuse glyph rasters made at another scale after a seek. Keep to that in your own HTML.

## Lookups and helpers

`S.cast`, `S.expressions`, `S.gestures`, `S.locations`, `S.icons`, `S.animeEase` (`smear`, `snap`,
`soft`, also usable as ease names), `S.safe()`, `S.find`, `S.phrases`. `S.templates` and `S.render(id,
root, props)` are the engine's own internal scenes: the kit refuses a scene that names a template, so
write shot code instead.

## Rules

- Build everything synchronously and schedule with times: no timers, no `Math.random` (use `V.rand()`),
  no `Date`. Every frame is a pure function of `t`, so seeking works both ways.
- Cue everything on words with `S.at`. Clamp your own times inside `V.duration`.
- Cut every 1.5 to 4 s, keep the same cast and location family inside a scene, and keep lettering short:
  the voice carries the details.

## Worked examples

`starter/01-intro.js` and `examples/` (listed in `examples/README.md`) are complete shot files with
their scripts: a three-cut open, shot / reverse-shot with chalk notes, a counting power-up stat, and a
flashback with a stripe wipe. Borrow techniques from them; never paste one in unchanged.

## Opening (`enter`, every style)

A scene option, not shot code. `"enter": "none"` makes the scene open on its built picture: frame 0
already shows the subject and the title instead of an empty build-in, so a reel's hook frame is never
blank. Frame 0 shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock
at 2 s, and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first
2 s lands up to 1 s early). A number sets that start point in seconds (0 to 3). Give it as `"enter"` on the
scene in `scenes.json`. In shot code `V.enter` is the hold in seconds (0 for a normal build-in). Use it on
the first scene of a reel; later scenes keep their build-in, which reads as the cut.
