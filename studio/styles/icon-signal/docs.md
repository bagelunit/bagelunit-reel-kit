# Icon Signal engine: the drawing API for shot code (`S`)

Every scene is custom shot code: the body of `function scene(V, S, root)`. This page is the whole API. Read
`SKILL.md` first for the look, then start from `starter/01-intro.js` and borrow techniques from `examples/`.

Everything is a pure function of time, so frames can be drawn in any order. The room is SVG (silhouette pictograms
filled with CSS variables, so light / dark mode and the lights going out are one class flip); the headline stamps,
clock, rule cards, labels, phone and checklist are HTML overlays in screen space. Room coordinates are **world
pixels**: with the default camera the world rect `(0, 0) - (V.width, V.height)` is the frame. Overlays use screen
pixels and ignore the camera. Sizes: `S.u(px)` scales a 1080-based pixel size to the frame.

## The portrait page (1080 x 1920)

The safe zone is x 60..960, y 250..1620 (the right 120 px and the bottom 300 px are under the platform's buttons and
caption bar). The engine keeps to it: `sc.safe` is that box, and everything the engine places by `pos` stays inside.
A portrait page has three bands (`S.bands()`, screen px):

| band | y (1080 x 1920) | what goes there |
|---|---|---|
| `top` | 254 to about 840 | the stamp, the rule card, the clock, the triangle, labels |
| `room` | about 840 to the floor (`sc.floor`, about 1424) | the room, the figures, the pets |
| `bottom` | the floor + 14 to 1614 | one caption (`S.caption(..., { pos: "bottom" })`) |

**Nothing is ever still.** `S.pictogram` gives the camera idle life: a linear push-in (`push`, default 0.06 over the
scene) about the safe centre and a constant-speed elliptical drift (`drift`, default 9 px). People breathe and shift
their weight, pets breathe and wag, landed overlays (stamps, cards, the clock, the list) float on a 4 px ellipse in
step with the camera, and a flashlight beam wavers. The room is inset so the idle camera never carries it out of the safe zone. Turn
it down only on purpose: `S.pictogram(root, { push: 0, drift: 0, idle: false })`, or `fig.idle(false)` for one figure.

```js
// Body of scene(V, S, root)
const sc = S.pictogram(root, { mode: "light" });          // "dark" = white on black
const room = S.setting("bedroom");                         // { objs: { bed, window, door, clock }, slots }
const bed = room.objs.bed.box(0);                          // world box { x, y, w, h }
const tHide = S.cue("hides", 0.2), tWith = S.cue("with", 0.6);
const you = S.figure("you", { x: sc.rx0 + sc.rw * 0.66, at: 0.15 });   // default height sc.fh, feet on sc.floor
const dog = S.figure("dog", { x: sc.rx0 + sc.rw * 0.9, facing: "left", at: 0.3 });
S.clockStamp("2:00 AM", 0.25, { pos: "top-left" });
dog.runTo(bed.x + bed.w * 0.6, tHide - 0.5, 0.5).pose("hide", tHide);
you.face("left", tHide).pose("look", tHide + 0.1);
S.stamp("GET UNDER THERE *WITH* IT", tWith - 0.1, { pos: "top", size: "lg" });
S.arrowTo(room.objs.bed, tWith + 0.4, { ringIfBlocked: true });
```

## Timing: cue on the words

- `V.at("word")` is the start of a spoken word. If the word is not spoken and not in the narration it returns **0**
  (the first frame), which is almost never what you want. Prefer **`S.cue("word", fallback, after)`**: the same
  lookup (exact word, then a prefix match, then the narration estimate), but a missing word lands at `fallback`
  (a 0..1 share of the scene, default 0.5, or seconds if > 1.5) and every cue is kept inside the scene (0.2 s to
  about 1 s before the end). Use `after` (seconds) for the second time a word is spoken.
- Lead times that read well: a stamp `0.1` s before its word, an action about `0.2` s before, a pictogram pop about
  `0.3` s before, a red X or arrow `0.2` to `0.4` s after the stamp.
- `S.syncTimes(["lock", "close", "leave"], { start, end, lead })` gives a list of times in narration order (missing
  ones are spread between their neighbours). `S.lineWindows(lines)` gives `[t0, t1]` windows for lines of text.
  `S.syncAt(word, after, fallback, lead)` is the older single lookup.
- `S.cursor()`, `S.wait(sec)`, `S.setCursor(t)`: an auto-cursor used when you leave out `at` (each overlay moves it
  0.4 s on). Typed times are for small offsets only; anchor every beat on a word.

## Scene, modes, lights, camera

- `S.pictogram(root, opts) -> sc`: call first. `opts.mode` `"light"` (black on white, default) or `"dark"` (white on
  black, heavy vignette); `push` (0..0.3), `drift` (px), `idle` (false stops all idle life), `vignette: false`.
  `sc` holds `floor` (ground line y), `fh` (default figure height), `rx0`, `rx1`, `rw` (room span), `cx`, `safe`
  (`{ x0, y0, x1, y1, w, h, cx, cy }`), `bands`, `mx`, `my`, `portrait`, `square`, `landscape`, `el`.
- `S.bands()` (the three bands above), `S.layout()` (the whole `sc`), `S.safe()` (the safe box).
- `S.setMode("dark" | "light", at)`: hard flip of the whole scene's art.
- `S.flicker(at, dur = 1.1, density = 0.45)`, `S.lightsOut(at, until?)`, `S.blackout(at, dur, until?)` (fade to
  black), `S.flashFrame(at, dur = 0.09, "red" | "white" | "black")`, `S.shake(at, dur, amp)` (accepted for old scenes, intentionally does nothing: the kit never makes a shaking picture).
- Camera keyframes chain: `S.cameraTo({ cx, cy, z }, at, dur, ease)` (`cx, cy` = the world point at the frame centre,
  `z` zoom), `S.cameraCut({...}, at)` (hard cut), `S.frameRect(target, at, dur)` (fit an object, a figure or a world
  rect into the safe area). While the camera is zoomed in (z > 1.02) or moving, the kit's safe-area check does not
  judge the room: a push-in may crop on purpose. Stamps and cards are overlays and never move with the camera.

## Rooms and pictograms

- `S.setting(name, { at, time }) -> { objs, slots }`: a floor line plus the room's pictograms. Names: `bedroom
  hallway front-door living-room kitchen street car bathroom basement forest bus-stop outside-window plain none`
  (synonyms work: `room`, `porch`, `woods`, `cellar`...). `objs` by role, for example bedroom: `window clock bed door`
  (portrait drops a few side pieces to keep the room readable); `slots` are three good standing spots as fractions of
  `V.width`. `time` sets a clock object.
- `S.object(name, { x, y, size, at, layer, accent, flip, rot, lit, curtains, time, pop }) -> obj`: one pictogram,
  centre `x`, bottom `y` (default the floor), box height `size`. `layer`: `wall back mid figs front glow fx`.
  73 objects (`S.objects`), for example bed, door, window, phone, clock, clock-digital, house, car, poster, lamp,
  table-lamp, nightstand, tv, couch, chair, table, fridge, laptop, stairs, tree, pine, moon, key, bag, cup, bath,
  mirror, sink, wardrobe, mailbox, bus, lamppost, sign, stop-sign, eye, hand, footprints, pill, flashlight, candle,
  radio, camera, envelope, box, bench, plant, frame, teddy, fence, stone, ladder, bowl, bone, shelf, bulb, doormat,
  keyhole, umbrella, monitor, crib, sun, mask, skull, cross, check, triangle, road, bus-stop, bush, cloud, grave,
  cradle, cake. `S.objectKey(word)` and `S.pickObject(text)` map words to objects; `S.objectWidth(name)` is the box
  width for a height of 100. An unknown name falls back to a near match, never an error.
- Object methods (all chain): `.to({ x, y, s, rot }, at, dur, ease)`, `.fade(op, at, dur)`, `.show(at)`, `.hide(at)`,
  `.pop(at)`, `.box(t)` (world box), `.center(t)`, `.shakeAt(at, dur, deg)` (accepted, does nothing: no rattling); door / wardrobe `.open(at, deg, dur)`,
  `.close(at, dur)`; window `.curtains(1 | 0, at, dur)`; clock `.setTime("2:00", at, dur)`; lamp, lamppost, bulb,
  flashlight, candle `.light(on, at)`; car, bus `.roll(at, dur, turns)`; tv `.staticOn(at, until)`;
  `.part(name, { rot, dx, dy, op }, at, dur)` for any named part.
- `S.action(name, at, opts)`: a whole room beat on the current setting and figures; returns the focus (object or
  rect) for an arrow or ring. `S.actions`: door-opens, door-slams, knock, lights-flicker, lights-out, phone-rings
  (`{ dur }`), curtains-close, curtains-open, visitor-at-door, visitor-at-window, eyes-in-the-dark (`{ x, y }`),
  dog-hides, dog-stares, dog-growls, tv-static, car-arrives, bus-arrives, clock-strikes, footsteps, run, hide, lamp-on,
  lamp-off, owl-watches, poster. An unknown name does nothing.

## Figures

`S.figure(id, { x, y, h, facing, pose, at, eyes, layer, color, halo }) -> fig`. `y` defaults to `sc.floor` and `h` to
`sc.fh` (people) or the pet's own share; size from `sc.fh`, never from `V.height` (a figure of `V.height * 0.42` is
twice the room). Cast (`S.cast`): `you mom dad kid grandma friend stranger visitor dog cat owl crow`; an unknown id
draws `you`. `color`: `"void"` (only eyes and smile, for doorways and the dark), `"red"`, or a hex colour;
`halo: false` drops the paper keyline that keeps a silhouette readable in front of furniture.

People (all chain):
- `.pose(name, at, dur = 0.28)`: `S.poses` stand walk run point point-up point-down hands-up scared hide crouch sit
  sit-floor sit-bed lie sleep phone hush cover-ears cover-eyes knock flashlight stop wave shrug reach look listen peek
  open hold pray fall. Poses blend. `knock`, `wave`, `sleep` and the scared poses animate on their own. Arm-only poses
  (`look`, `phone`, `scared`...) keep the legs of a seated or lying figure.
- `.walkTo(x, at, dur?)`, `.runTo(x, at, dur?)` (walk cycle, faces the way it goes), `.to({ x, y }, at, dur)`,
  `.face("left" | "right" | "front", at)`, `.aim(deg, at, dur)` (near arm to a screen angle: 0 right, 90 down),
  `.tremble(at, dur, amt)` (accepted, does nothing), `.eyes(on, at)`, `.lieDown(at, side)`, `.sleep(at)`, `.talk(t0, t1)`,
  `.hold("flashlight" | "phone" | ..., { size }) -> obj`, `.show(at)`, `.hide(at)`, `.idle(false)`.
- Read back: `.box(t)`, `.head(t) -> { x, y, r, top }`, `.hand(t)`, `.shoulder(t)`, `.center(t)`, `.skel(t)`,
  `.seated(t)`.
- Pets (`dog cat owl crow`): `.pose()` with `S.petPoses` (stand walk run sit lie hide alert stare sleep growl),
  `.walkTo`, `.runTo`, `.face`, `.tremble`, `.eyes`, `.to`, `.box`, `.head`, `.idle`. The owl blinks and looks around.
- The `visitor` is too tall, with white eyes and a smile that slowly widens; it sways slower than people. Give it
  `color: "void"` to show only the eyes and smile, and `layer: "glow"` so a flashlight cone does not hide it.

## Stamps and overlays (screen space)

- `S.stamp(text, at, opts) -> item`: the headline stamp, condensed caps in black blocks. `*word*` (or `opts.key`)
  is the key word in the red block. `opts`: `pos` (`top upper center lower bottom left right`), `x`, `y` (0..1 of the
  frame), `size` (`xl lg md sm xs`; portrait default `lg`), `color` (`mixed` default, `red`, `ink` (key word red on
  black), `yellow`), `maxWidth` (0..1), `maxHeight` (px), `lines`, `minSize` (px, default 60: long text takes more
  lines, up to 5, before it shrinks below this), `until`, `kicker`, `rot`, `shake` (accepted, ignored),
  `avoid: false`. A stamp placed by `pos` steps off any overlay already on screen (the clock, a card) instead of
  covering it. Empty text draws nothing.
- `S.caption(text, at, { pos = "bottom", x, y, size, color, maxWidth, until, free })`: a boxed line, wipes in. In
  portrait it sits in the bottom band under the floor. Default size 50 px; use 56 to 64 for a line that must read.
- `S.clockStamp("2:00 AM", at, { pos: "top-left" | "top-right" | "center", size, x, y, until })`;
  `S.countdown("1:58 AM", "2:00 AM", at, dur, opts)` ticks between the two (with seconds when the gap is short) and
  turns red when it lands.
- `S.ruleCard(n, text, at, { icon, forbidden, label = "RULE", x, y, width, size, until })`: the RULE n card; portrait
  stacks the icon over the text. `x`, `y` are 0..1 or pixels. Read back `item.iconRect`, `item.textRect`, `item.top`.
- `S.badge(n, at, { x, y, size, color })`, `S.triangle(at, { x, y, size, blink, until })`,
  `S.divider(at, { horizontal, pos, from, to, x, y })`.
- `S.label(text, target, at, { size, x, y, px, py, from, maxWidth, lines, noLine, until })`: a tag with a leader line
  to a target. Without `x`/`y` it sits beside the target; give `x`, `y` (0..1) to park it in the top band.
- `S.phoneUI({ kind: "call" | "message", from, time, label, avatar, at, ringAt, ringDur, messages: [{ text, me, at }],
  x, y, h, until })`. A call screen does not vibrate (the kit never makes a shaking picture); `item.acceptRect` is the answer button (a screen rect).
- `S.checklist([{ text, icon, at, checkAt, done }], { title, x, y, width, h, at, lines, until }) -> { rows, title,
  box() }`: numbered rows that wipe in on their `at` and tick on `checkAt` (`done: false` draws a red X). Rows wrap to
  two lines when one line would be too small. Each row has `iconRect` (a screen rect).
- Every overlay item has `.hide(at)`, `.box(t)`, `.visible(t)`, `at`, `until`.

## Marks: arrows, rings, ticks

`target` is a figure, an object, a room role (`"bed"`), a world rect `{ x, y, w, h }`, an overlay item, or a screen
rect marked `screen: true` (`acceptRect`, `iconRect` and `textRect` already are).

- `S.arrowTo(target, at, { from, len, until, color, w, ringIfBlocked })`: a red arrow; without `from` it picks the
  side that crosses the fewest other things; `ringIfBlocked` draws a ring when every side is blocked.
- `S.ring(target, at, { pad, until })`, `S.mark("check" | "x", target, at, { size, x, y, place: "center", until })`.
  Arrows and rings on room things follow the camera.
- `S.cone(fig, { angle, spread = 34, ambient = 0.08, flicker, followArm, at, until }) -> cone`: a flashlight beam from
  the figure's hand that darkens everything else. Angles are screen degrees (0 right, 90 down, 180 left).
  `cone.aim(deg, at, dur)`, `cone.sweep(a0, a1, at, dur)`. Keep the holder in `layer: "front"`.
- `S.stinger(at, { pos: "face" | "full", stamp, key, hold, until })`: hard cut to black and the visitor's eyes, red
  flash. At most twice a video.

## Internal scenes

`S.render(id, root, props)` draws one of the engine's own internal scenes (`S.templates`). The kit does not plan reels
from them (a `scenes.json` that names a template is refused); read one only to study a technique.

## Rules

- Draw with these functions. The shared slide helpers (`S.stage`, `S.title`, `S.card`, `S.kinetic`, HTML paragraphs,
  soft fades) do not belong in this look.
- Black (or white) plus **one** red per scene, on the key word; yellow only for warnings.
- Size figures from `sc.fh` and place them inside `sc.rx0 .. sc.rx1`; put text in the top band, never over a face.
- Cue on words with `S.cue` / `V.at`. Randomness only from `V.rand` / `V.makeRand(seed)`, never `Math.random` or
  `Date`.
- Check the scene with `kit scene <reel> check` and LOOK at the sheet.

## Opening (`enter`, every style)

A scene option, not a template prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows
the subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows the scene
as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands still,
and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s lands up to 1 s
early). A number sets that start point in seconds (0 to 3). The kit gives the first scene of a reel `"enter": "none"`
unless it sets its own. In custom code `V.enter` is the hold in seconds (0 for a normal build-in).
