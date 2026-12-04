# Stick Figure Folk - drawing API for shot code (`S`)

Every shot is the body of `function scene(V, S, root)` that you write for that reel. There are no ready-made
scenes to pick from. Read `SKILL.md` first (the look and the acting), then this page, then copy from
`starter/01-intro.js` and the worked shots in `examples/` (listed in `examples/README.md`).

Everything is SVG drawn with a wobbly pen: each stroke **draws on** over its time window, then keeps living
with a line **boil** (it switches between wobbled copies 12 times a second). You never fade or slide things in:
you call drawing functions with an `at` time and the engine animates them. All coordinates are **world
pixels**; with the default camera the world rect `(0, 0) - (V.width, V.height)` is the frame (1080 x 1920 for a
reel). Size things from `S.zones()` / `S.safe()` and `S.u(px)` (a 1080-based unit). Every frame is a pure
function of time (seekable, deterministic): never use `Math.random`, `Date` or timers.

Every drawing call takes `at` (seconds). Omit `at` and it starts right after the previous drawing (the
auto-cursor). Most calls return an **item** `{ x, y, w, h, cx, cy, t0, t1, piece }`: its world bounding box and
draw interval. Pass items to `S.arrow`, `S.label`, `S.circle`, `S.underline`, `S.cross`, `S.box`,
`fig.pointAt`, or use them for timing (`at: item.t1 + 0.1`). `item.piece.to({ x, y, s, rot }, at, dur, ease)`
moves a drawn thing (x, y = its centre), `item.piece.fade(0, at, dur)` removes it.

## Skeleton

```js
// Body of scene(V, S, root)
S.paper(root);                                   // paper + camera (slow push-in by default)
const Z = S.zones(), sa = Z.safe;                // layout boxes inside the safe area
S.write("Why is the sky *blue*?", { x: Z.title.cx, y: Z.title.cy, size: S.u(84), maxWidth: Z.title.w, at: S.at("why", 0.1) });
const pip = S.figure("pip", { x: sa.x1 - Z.figH * 0.32, y: Z.floor, h: Z.figH, facing: "left", at: 0 });
pip.talk(0, V.duration);
const sun = S.doodle("sun", { x: sa.x0 + sa.w * 0.3, y: Z.stage.y + Z.stage.h * 0.22, size: sa.w * 0.5, at: S.at("sunlight", 0.5), accent: true });
pip.pointAt(sun, S.at("sunlight", 0.1));
S.label("looks white", sun, { x: sa.x0 + sa.w * 0.74, y: sun.y + sun.h * 0.12, at: S.at("white", 0.4) });
```

## Layout for a tall frame

- `S.safe()` is the box everything the viewer must read stays in: on 1080 x 1920 it is about x 64..956,
  y 254..1590 (the platforms' buttons cover the right 120 px, their caption bar the bottom 300 px, their
  header the top 250 px). Wide and square frames get 7 % margins. `kit scene check` flags resting boxes outside it.
- `S.zones()` returns ready-made boxes `{ x, y, w, h, cx, cy, r, b }` inside the safe area:
  `title` (top band, about 17 % of the safe height), `stage` (the middle 55 %), `caption` (the low band),
  `left` and `right` columns, plus `floor` (the y for feet) and `figH` (a figure height that leaves room for a
  title and a picture), and `safe` itself.
- Default positions centre on the safe area, not the frame: `S.write`, `S.doodle` and `S.graph` without `x`/`y`
  land inside it. `S.write` wraps to 94 % of the safe width by default in a tall frame.
- `S.write(..., { safe: true })` clamps the whole text block into the safe area. `S.label` does this by default.
- The default camera pushes in about 3 % over the scene around the safe area's centre, so it never pushes
  the picture into the button strip. Things near the edges still move outward a little: keep 10 to 20 px of air.

## Timing: land on the words

- `S.at(phrase, lead = 0, after = 0)` is the time `phrase` is spoken minus `lead` seconds (one word or several,
  `after` = only look after that time, for a word that is said twice). Prefer it to `V.at`: if the phrase is not
  in the scene's narration at all (a typo, a cue left from another script) it is reported in `__scene.errors`,
  so `kit scene check` fails instead of the beat silently landing at second 0.
- Leads that work: a doodle `at: S.at("rocket", 0.5)` (it becomes readable as the word is heard), text
  `S.at("word", 0.2)`, a pose `S.at("word", 0.1)`.
- `S.lineWindows(lines)` returns `[{ start, end }]`, the window in which each line of dialogue is spoken (lines
  must be the narration's own words); use it for `fig.talk` and `fig.say` in conversations.
- `S.syncAt(word, after, fallback, lead)` and `S.syncTimes(keys, opts)` are the older helpers (no error on a
  missing word). `S.cursor()`, `S.wait(sec)`, `S.setCursor(t)` drive the auto-cursor.
- A drawing that ends after the scene adds an error. Give it less to draw, or call `S.squeeze()` at the end of
  the shot: it compresses every stroke after the first 0.8 s so drawing ends about 0.9 s before the end (it
  does not move figure actions or camera moves, so cues drift: prefer fixing the times).

## Never still

A frame that does not change for 0.3 s reads as frozen on a phone, and `kit qa` reports it (it compares the
picture every 0.1 s at a tenth of the size, so only big changes count: new ink, moving figures, camera moves).

- Free life, always on: the line boil, figures breathe, shift their weight and nod; while a figure `talk`s,
  its free hand makes a small beat gesture on every word (poses stand, talk, explain, wave, point, present,
  listen, think); the camera pushes in slowly.
- Open on movement: the first 0.5 s of a scene is blank paper. Have a figure on screen from `at: 0` (it draws
  itself in) and, better, walking in (`fig.walkTo(x, 0.1, 2)`), or a doodle that moves.
- Every 1 to 1.5 s something new: a drawing, a pose, a mark, a camera move. Long holds (a speaker's pause, the
  last beat) want a slow camera creep: `S.zoomTo(rect, at, dur, { ease: "linear" })`.
- `S.wiggle(item, opts)` gives one finished drawing a small bob and sway (molecules jiggling, a whale on land).
- Bigger is livelier: a 600 px figure and a half-frame doodle move far more pixels than small ones.

## Paper and camera

- `S.paper(root, opts)` - call first. `paper`: `"plain"` (default) | `"grid"` | `"lined"` (fixed to the screen);
  `drift`: the slow push-in over the scene (default 0.03; it composes with camera moves); `boil: false` turns
  the line boil off (also the hatch boil). Returns `{ el, svg, layers, safe, defs }`.
- `S.cameraTo({ cx, cy, z }, at, dur, ease)` - look at world point (cx, cy) with zoom z (1 = the frame,
  0.1 = ten times further out). Keyframes chain; partial keys keep the rest.
- `S.frameRect(rect, at, dur, ease, margin)` - fit a world rect into the safe area (margin = share of the
  rect, default 0.08). It blends the centre and zoom linearly: fine for small moves.
- `S.zoomTo(rect, at, dur, { anchor, ease, margin })` - the same framing as a true zoom: log-scale zoom with
  one world point held still on screen (by default the point a pure zoom between the two framings keeps still,
  so framings that share a corner zoom about that corner). Use it for big changes of scale (scale comparisons,
  "zoom out to the whole picture"): `frameRect` would whip through empty paper. `ease: "linear"` for creeps.
- `S.camera(t)` -> `{ cx, cy, z }` at time t (drift included).
- Zooming out a lot? Give big things a line weight `ws` of about 1 / (the zoom they are shown at) so their
  lines read the same on screen. `S.doodle`, `S.figure`, `S.line`, `S.ground`, `S.arrow`, `S.youAreHere` and
  `S.scribble` take `ws`. Text on the `"hud"` layer (`layer: "hud"`) is fixed to the screen and ignores the camera.

## Figures - `S.figure(name, opts) -> figure`

The cast (never invent others; an unknown name is drawn as pip and reported as an error): `pip` (curly hair
tuft), `ada` (glasses + bun), `hank` (bowler hat), `juno` (ponytail), `remy` (beret), `anon` (no features).
Role words work as ids too (`narrator`, `expert`, `skeptic`, `curious`, `dreamer`).

opts: `x` (feet centre), `y` (ground line, use `Z.floor`), `h` (height, default 26 % of a tall frame; use
`Z.figH`), `facing` (`"right" | "left" | "front"`), `pose`, `expr`, `at` (draw-in start), `drawDur` (default
0.85 s), `layer`, `ws`. The figure draws itself on (head, body, legs, arms, face) and then lives.

Chainable methods (times in seconds):

- `.talk(t0, t1)` - mouth and head bob on every narration word inside the window, plus beat gestures.
- `.pose(name, at, dur?)` - `stand talk explain point point-up point-down shrug wave think panic celebrate sad
  facepalm hold crossed smug mind-blown sit crouch jump fallen listen present run walk` (`S.poses`; aliases such
  as `fall`, `pointing`, `excited`, `confused` work). Poses snap in with a little overshoot; `panic` flails slowly and
  sweats, `wave` waves, `celebrate` bounces, `mind-blown` adds a burst.
- `.expr(name, at)` - `neutral smile grin frown flat o surprised scream smirk worried angry dizzy sleepy` (`S.exprs`).
- `.face("left" | "right" | "front", at, dur?)`, `.lookAt(x, at)`.
- `.pointAt(target, at, dur?)` - turns to an item or `{x, y}` and points at it (high targets get a raised arm).
- `.walkTo(x, at, dur?)`, `.runTo(x, at, dur?)` - walk or run cycle, facing the way it goes.
- `.jump(at, height?, dur?)` (height as a share of the figure, default 0.32), `.fall(at, dur?)` (falls over
  backwards, dizzy mark; it lies about one figure height wide, behind it), `.getUp(at)`.
- `.mark(kind, at, dur?)` - by the head: `sweat exclaim question idea heart sparkle anger dizzy zzz motion burst`
  (`S.marks`; aliases `!`, `?`, `bulb`, `angry`, `sleep`, `speed`).
- `.say(text, opts) -> item` - speech text with a tail to the head. opts `x, y` (text centre; by default above
  the head, clamped into the safe area), `size` (default `S.u(44)`), `maxWidth` (default 60 % of the safe width
  in a tall frame), `maxLines` (3), `at`, `until` (fade out), `dur`, `style: "bubble"` (a drawn balloon).
- `.think(rect, opts) -> inner` - a thought cloud from the head that fills `rect`; returns the usable inner box.
- `.hold(item, "a" | "b", at?)` - the item follows that hand from `at`.
- `.out(at, dur?)` - fade the figure away.
- Geometry: `.head(t)` -> `{x, y, r, top, side}`, `.hand(t, "a"|"b")`, `.box(t)`, `.center(t)`, `.skel(t)`,
  `.world(p, t)`, `.moving(t)`.

## Drawing

- `S.doodle(name, opts) -> item` - a library doodle centred at `(x, y)` in a `size` x `size` box. opts `x, y,
  size` (default `S.u(240)`), `at, dur, speed, accent` (hatch and highlight in the accent), `color, rot, flip,
  layer, ws, width` (pen), `wobble`. Library (75): lightbulb, question, exclamation, coin, money, clock, globe,
  sun, moon, star, cloud, rain, house, building, tree, mountain, rocket, phone, laptop, book, heart, atom, gear,
  chart, chart-down, chart-pie, arrow, flag, coffee, box, ball, car, ant, cat, fish, whale, cell, virus, galaxy,
  planet, bomb, cake, chair, door, ladder, key, magnifier, rock, trophy, brain, dna, apple, fire, lightning, eye,
  person, crowd, warning, calendar, battery, robot, pizza, dinosaur, plane, pencil, hourglass, money-bag, target,
  ufo, document, scale, dog, tooth. Synonyms work (`idea`, `earth`, `universe`, `ai`...); an unknown name picks
  the closest doodle (`S.pickDoodle(text)`). `S.doodles`, `S.hasDoodle(n)`. Where a doodle's base sits below its
  centre, as a share of `size`: ant 0.31, whale 0.32, mountain 0.36, person 0.42 (put feet on a floor with `y: floor - k * size`).
- `S.write(text, opts) -> item` - hand-lettered text written left to right. opts `x, y`, `anchor` (`center`
  default, `left`, `right`, `top`, `top-left`, `bottom`...), `align`, `size` (default `S.u(54)`; keep it at
  `S.u(44)` or more), `maxWidth`, `maxLines` (3; the text shrinks to fit), `minSize`, `lineHeight`, `color`
  (`ink | accent | muted` or hex), `em` (colour of `*emphasis*`, default accent), `at, dur, speed`, `rot`,
  `caps`, `until`, `weight`, `balance: false`, `safe: true`, `layer` (`"hud"` = fixed to the screen).
  `\n` breaks a line. `S.measureBlock(text, opts)` -> `{ w, h, size, lines }`, `S.measureText(text, size)`.
- `S.scribble(points, opts) -> item` - a hand-drawn line or curve through `[[x, y], ...]`. opts `at, dur, color,
  width, closed, sharp` (straight corners), `fill`, `hatch` (zig-zag fill colour), `wobble, ws`.
- `S.line(x1, y1, x2, y2, opts)`, `S.ground(x0, x1, y, opts)` (a floor line with tick marks; `ticks: false`),
  `S.panel(x, y, w, h, opts)` (a comic panel border). All take `ws`.

## Annotations

- `S.arrow(from, to, opts) -> item` - curved arrow between items or `{x, y}` points, stopping at their edges.
  opts `at, dur, color, w` (pen), `bend` (-1..1), `head`, `headSize`, `pad`, `padFrom`, `fromPt`, `toPt`, `ws`.
- `S.label(text, target, opts)` - text at `opts.x, opts.y` (kept inside the safe area) plus an arrow to the
  target. Default size `S.u(46)`. Also `arrowColor, arrowAt, arrowDur, bend`.
- `S.youAreHere(x, y, opts)` - accent dot, `YOU ARE HERE` (or `text`) and an arrow. `dx, dy` (-1..1, where the
  text sits) and `dist`, or `textX, textY` exactly; `size` (default `S.u(44)`), `r`, `ws`, `layer`.
- `S.circle(target)` (accent scribbled ellipse), `S.underline(target, { double })`, `S.cross(target,
  { strike })` (an X, or a strike-through), `S.box(target)`. They aim at an item's current place if it moved.

## Graphs - `S.graph(opts)`

Hand-drawn axes with arrowheads, a wobbly line or hatched bars, category labels and annotations.
opts: `x, y, w, h` (the whole box with labels; default the safe width in the stage), `type` (`line | bar`),
`values` (2 to 12; fewer is padded), `labels`, `xLabel`, `yLabel`, `caps`, `highlight` (index, in the accent),
`annotations` `[{ index, text, at | keyword }]` (up to 3, placed clear of the data), `at` (axes), `lands` (one
time per value: each point or bar lands on its own word), `dataAt`, `dataDur`, `accent`, `size` (label size,
default between `S.u(36)` and `S.u(50)`), `width` (pen). Returns `{ pts: [{x, y, v}], ox, oy, pw, ph, t1,
dataEnd, hiAt, items, box }`: point figures and arrows at `pts[i]`.

## Idle life - `S.wiggle(item, opts)`

A small bob, sway and breathing scale on a finished drawing, faded in from `at` (default: when it finishes
drawing) until `until`. opts `amp` (px, default from the item size), `rot` (degrees, 2.2), `period` (s, 1.8),
`pulse` (scale share, 0.015). It adds to `piece.to` moves. Use it on the thing the viewer should watch; keep
wiggling things 15 px clear of the safe edge.

## Engine internals (not for planning reels)

`S.render(id, root, props)`, `S.templates`, `S.plan` and `S.fallback` are the engine's own scene functions,
kept for the error fallback. Reels are never planned from them: write each shot with the API above.
`S.inspect(t)` returns the screen boxes the kit's safe-area checks use. `S.colors` (ink, accent, muted,
paper), `S.cast`, `S.u(px)`.

## Worked shots

`examples/README.md` lists them: a graph that acts out its data, a two-figure conversation, a zoom-out scale
comparison. Each is a `.js` scene body with its narration in the matching `.txt`.

## Opening (`enter`, every style)

A scene option, not a prop of the shot. `"enter": "none"` makes the scene open on its built picture: frame 0
already shows the subject and the title instead of an empty build-in, so a reel's hook frame is never blank.
Frame 0 shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so
the opening never stands still, and after that time is untouched, so the voice and the word cues stay in sync
(a cue in the first 4 s lands up to 1 s early). A number sets that start point in seconds (0 to 3). In shot
code `V.enter` is the hold in seconds (0 for a normal build-in). Use it on the first scene of a reel; later
scenes keep their build-in, which reads as the cut.
