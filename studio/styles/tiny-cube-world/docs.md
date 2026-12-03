# Tiny Cube World - drawing API (`S.iso`)

Every shot is custom code: the body of `function scene(V, S, root)` written for that reel. This page is the API
for that code. Read `SKILL.md` first (the look), then start from `starter/01-intro.js` and borrow techniques from
`examples/` (listed in `examples/SHOTS.md`).

Each world is one `<canvas>` redrawn every frame from scratch (a pure function of `t`), with depth sorting,
three-tone face shading, ground shadows and a camera that can pan, zoom and turn. World units are grid tiles:
`x` runs east (screen down-right), `y` runs south (screen down-left), `z` is up. A 2 x 2 building fills 2 x 2 tiles.
Randomness only from `S.iso.hash(n)` or `V.rand`; never `Math.random` or `Date`.

## The shape of a shot

```js
// Body of scene(V, S, root). Every cue is a word spoken in THIS scene's narration.
const tPlant = V.at("plant"), tHomes = V.at("homes", tPlant);     // chain cues with the second argument
S.iso.head(root, { title: "How a *city* breathes", kicker: "Chapter 3" });
const w = S.iso.world(root, { cols: 9, rows: 9, theme: "day", viewport: S.iso.layout(true) });
const road = w.road([[0, 4], [8, 4]]);                              // centre-line points for vehicles
w.car(road); w.car(road, { kind: "bus", phase: 0.5 });              // life from frame 0
const plant = w.building("factory", 0.4, 0.6, { w: 3, d: 2, at: tPlant - 0.3 });
w.label(plant, "Power plant", { at: tPlant + 0.2 });
w.camera.focus(plant, 1.45, tPlant - 0.7, 1.0, "inOutSine");      // move on the word
w.camera.home(tHomes - 0.3, 1.3);                                   // back to the whole island
```

Order does not matter much: everything is collected at build time and drawn from the first frame on. `S.iso.head`
may come before or after the world (the first world sets the frame's theme and repaints an earlier headline).

## Portrait composition (1080 x 1920)

- **Safe zone.** Everything the viewer must read stays inside x 60..960, y 250..1620 (the right 120 px and the
  bottom 300 px are covered by the platform UI). Labels, captions and headlines are kept inside it by the engine;
  `S.iso.safe()` returns it in px. Buildings are not clamped: place them so the ones that matter stay inside.
- **Use the diagonal.** In portrait the island is wider than the frame (`crop` 1.4 by default), so its left corner
  (x 0, y = rows) and right corner (x = cols, y 0) run off the sides. Put the story on the top-to-bottom diagonal,
  x close to y: the top corner (0, 0) is just under the headline, the bottom corner (cols, rows) is near the caption.
  Screen x follows `x - y`, screen height follows `x + y`.
- **Side by side** (a bar chart, A vs B): put the items on a line where `x + y` is constant, e.g. (1, 5), (3, 3),
  (5, 1); then none hides another. Set `crop: 1.05` on that world so the ends are not cut.
- **Square-ish islands** (8 x 8 to 10 x 10) fill a portrait frame best. A 12 x 10 island reads small.
- **Headroom.** `headroom` (tiles above the ground kept in the fit, 2.2 in portrait) must cover the tallest thing,
  or the fit leaves it out. A 6-tile tower needs about `headroom: 6`.
- **Text sizes** (portrait defaults, all at least 44 px except the kicker chip): headline 76 px, sub 44, caption 46,
  label 44 (big numbers 70). A label longer than the safe width shrinks to 80 % and then cuts its last line with
  "...", so keep labels to 3 words.

## Constant motion (the kit's motion check: something must change in every 0.3 s)

- **Every world drifts by itself**: a slow turntable (1.5 degrees per second) and a slow push-in (3 % per second,
  at most 35 %), at a constant speed for the whole scene and on top of any camera keyframes; the island also bobs.
  `S.iso.breathe(w, {sway, zoom, from, to})` replaces it (`sway` degrees each side, `zoom` total growth);
  `S.iso.breathe(w, {sway: 0, zoom: 0})` or `world({drift: false})` switches it off. The drift runs on the real
  clock even through the reel's `enter` opening (below), which plays everything else at three-quarter speed.
- **Soft sky puffs** drift behind the first world (`world({sky: false})` removes them); `w.clouds(n)` adds 3D clouds
  with shadows that are already in view at frame 0 and fade behind headlines.
- **Life**: give every shot at least two of: cars on a road, walkers, a `w.flow` with packets, a turning `turbine`
  or `crane`, a smoking `factory`, `w.ping(..., {loop: true})`. Mostly empty sky moves very little: keep the
  diorama big in the frame, especially in the first second.
- **Move the camera on words**: `focus` on the thing being named, `home` for the reveal, `rotate` for a turn.

## World

`S.iso.world(root, opts)` -> `w`. opts: `cols, rows` (island size, default 12 x 10; 8 to 10 square is best in
portrait), `theme` (`day | dusk | night | mint`), `viewport` ({x, y, w, h} fractions of the frame, from
`S.iso.layout`), `island` (false = no ground slab, build islands with `w.slabAdd`), `thickness` (0.9), `headroom`
(3, portrait 2.2), `fill` (0.94), `maxFitH`, `crop` (portrait horizontal overscan, default 1.4; 1 = whole island),
`yaw` (45), `zoom` (1), `fitPoints` ([[x, y, z?]...] to frame instead of the island), `drift` (true), `sky` (true),
`bob` (1; 0 = no bobbing), `stars` (night theme, true), `checker` (true). Several worlds can share a root (each
gets its own canvas; the first one decides the background).

- `S.iso.layout(hasHeadline, pos?)` -> viewport that leaves room for `S.iso.head` (`pos: "bottom"` for a bottom title).
- `S.iso.head(root, {kicker, title, sub, at, until, pos, plate, scrim, theme})` DOM headline, centred in portrait at
  the top of the safe zone (`pos: "bottom"` puts it at the bottom). `*word*` in the title is painted in the accent.
  The title shrinks to fit 3 lines. A soft band of sky colour sits under a top headline (`scrim: false`
  removes it) so tall buildings and close-ups never fight the title; `plate: true` puts a card behind it instead.
  `until` fades it out.
- `S.iso.caption(root, text, at, tl?, {until})` caption chip at the bottom of the safe zone (one short sentence).
- `S.iso.badge(root, text, cx, cy, at, color)` round DOM badge (a "VS" between two worlds).
- `S.iso.safe()` (also `S.safe()`) the safe area `{x0, y0, x1, y1}` in px; `S.u(px)` scales a size like `V.s`.
- Labels never cover a headline, caption or badge; drifting clouds thin out behind them.

## Camera

`zoom` is a multiplier of the fitted zoom. Keyframes for the same property chain smoothly from wherever the
previous one left the camera. All of these add to the constant drift.

- `w.camera.set({yaw, zoom, x, y, z})` base values (x, y, z = the point at the centre of the viewport).
- `w.camera.to({yaw, zoom, x, y, z}, at, dur, ease)` a move (default ease `inOutCubic`).
- `w.camera.focus(objOr[x, y, z], zoom = 1.6, at, dur = 1.2, ease)` centre and zoom on a thing.
- `w.camera.start(objOr[x, y, z], zoom = 1.6)` open the shot already framed close on a thing.
- `w.camera.home(at, dur = 1.2, ease)` back to the fitted view of the whole world (the reveal).
- `w.camera.rotate(q, at, dur = 1.4)` yaw `45 + 90 q`; whole numbers are the four iso angles, fractions work
  (0.15 = a small swing). Rotate back (`rotate(0, ...)`) before a `home` if you want the classic angle.
- `S.iso.follow(w, spots, lands, zoom = 1.4)` starts close on `spots[0]` ([x, y, z]), moves to each spot just
  before its time in `lands`, then pulls back to the whole world about 1.5 s before the end.
- `S.iso.breathe(w, {sway, zoom, from, to})` the drift (see Constant motion).

## Ground

- `w.road(points, {at, dur})` auto-joined road tiles along axis-aligned legs (dashes, curbs, crossings where roads
  meet; a road that ends on the island edge runs off it) -> centre-line points for `w.car` and `w.walker`.
  The sidewalks are the outer 0.17 of the road tile: a road on row 4 has its walkers at y 4.09 or 4.91.
- `w.river(points)` water tiles with banks and shimmer -> centre-line points for `w.boat`.
- `w.tile(x, y, type, at)` / `w.area(x0, y0, x1, y1, type, at)` (both corners included). Types: `road water field
  crop plaza park sand dirt rail grass glow` (glow = highlight).
- `w.slabAdd({x, y, w, d, at, thick, top, checker})` or `w.slabAdd({shape: [[x, y]...], at})` an extra floating
  island that rises in at `at` (null = there from the start). `S.iso.blob(cx, cy, r, n, seed)` makes a rounded shape.
- `w.groundText(x, y, text, {size, at, color, alpha})` text painted flat on the ground (a year under a bar).
- `w.ping(x, y, {at, color, radius, loop, period, until})` expanding rings on the ground.

## Buildings (procedural kit)

`w.building(type, x, y, {w, d, floors, color, roof, accent, style, at, anim, dur, label, smoke, h, z, key,
keyLabel})` -> object. Types: `house cottage tower(skyscraper) office shop factory hospital school bank datacenter
server(rack) warehouse turbine solar barn silo tank crane containers dockcrane rocket cloud phone laptop fountain
lamp bench block lab mine tree` (`S.iso.buildingTypes()`; an unknown type draws a plain `block`). Notes: `tower`
`{floors, style: "glass"}`, `factory` smokes, `rocket` `{launch: t}` lifts off, `cloud` floats (`z`, `glyph`),
`crane` swings (`angle`, `hookZ` as numbers or `t => value`, `load` colour), `turbine` spins, `phone` and `laptop`
are giant props with live screens. `label: "text"` adds a callout 0.3 s after the entrance.

- `w.tree(x, y, {kind: round | pine | bush, size, color, at})`.
- `w.block(x, y, {w, d, h, z, color, top, win: {rows, cols, lit}, at, anim, dur})` a plain extruded block (a bar).
- `w.blockText(text, x, y, {cell: 0.34, depth: 2, anim: "drop", dur, colors, at, stagger})` standing 3D block
  letters (A-Z 0-9 ! ? . % $ & + -) -> letter objects with `.width` in tiles; `S.iso.blockTextWidth(text, cell)`.
  In portrait keep it to 7 letters per line and make the island wide enough.
- `S.iso.fillLot(w, {x, y, w, d}, kind, {at})` fills a lot with a group: `trees park cottages turbines farm
  barnyard tanks servers containers portyard` or any building type.
- `S.iso.townLayout(cols, rows)` -> `{roads, lots, strips}` and `S.iso.townLife(w, layout, {cars, walkers})` build
  a whole town; `S.iso.scatter(w, {density: 0.3, pad: 1, avoid: [[x0, y0, x1, y1]], houses, at})` fills free tiles
  with trees, bushes, cottages and fields so the island never looks bare (call it last).

## Entrances and exits

Every object takes `at` (seconds; null = there from frame 0), `anim` and `dur` (0.7):
`rise` (grows from the ground with overshoot, buildings' default), `drop` (falls with a bounce and dust), `pop`,
`grow`, `fade`.

- `S.iso.appear(objOrArray, at, anim, dur)` sets them after the fact; `S.iso.leave(objOrArray, at, dur)` sinks it.
- `w.cutaway(obj, at, dur)` sinks everything standing in front of `obj` (for a look inside).

## Life

- `w.walker(points, {speed, phase, mode: loop | pingpong | once, closed, color, at, wave})` a tiny person.
- `w.crowd(x, y, n, {at, wave})` a small milling group (n up to 30).
- `w.car(points, {kind: car | van | truck | bus, speed, phase, color, lane, at, cargo, mode})`; `w.truck(points, o)`.
- `w.boat(points, {kind: boat | ship})` on water; `w.plane(points3, {speed, phase, at})` flies a loop with a shadow.
- `w.clouds(n, {z})` drifting 3D clouds with shadows (n up to 8).
- `w.flow(points3, {color, speed, count, at, until, width, pipe, goods, size, reveal, reverse, over})` a cable or
  pipe that draws itself in over `reveal` s, then carries glowing packets (`goods: true | "#hex"` = crates).
  Flows higher than 0.4 tiles draw above objects with a marching dash.
- `w.arc(a, b, {height, ...flow options})` an elevated glowing data arc between two objects or points.
- `S.iso.smoke(w, x, y, z, t, opts)` a smoke puff inside a custom draw.

## Labels

`w.label(anchor, text, {at, until, color, value: {from, to, prefix, suffix, decimals, dur, ease, delay}, big,
badge, plain, side: "left" | "right", lift, size, maxW, z, dim, key})` a floating callout card with a leader line.
`anchor` is an object, `[x, y, z]` or `t => [x, y, z]` (it follows the object's growth and the camera). `value`
counts up, `big` shows a fixed big figure, `badge` puts a number chip on the card, `plain: true` is halo text
without a card (good on the night theme), `dim` mutes it, `key: false` keeps it out of the safe-area check.
Overlapping cards push apart, stay inside the safe zone and fade when their anchor leaves the frame.

## Custom drawing

`w.add({x, y, w, d, h, z, at, anim, draw(w, ctx, t, o), update(t, w, o), layer: "over", manual, round, top})`
adds a depth-sorted object. Inside `draw` use world-space primitives: `w.box(x, y, z, w, d, h, color, {top, win:
{rows, cols, ribbon, lit}, stripes, rot, deco, topDeco, z0})`, `w.gable(..., axis)`, `w.pyramid`, `w.prism(points,
z0, z1, color)`, `w.cyl(cx, cy, z0, z1, r, color, {bands})`, `w.ball`, `w.dome`, `w.cone`, `w.line3(points3, color,
width)`, `w.flat(points, z, fill)`, `w.disc`, `w.glow(x, y, z, r, color)`, `w.face(points3, normal, color)`,
`w.solid(faces, centre3, z0)`, `w.P(x, y, z)` -> screen `[x, y]`, `w.K(units)` -> px.
`w.ground.push(fn)` / `w.over.push(fn)` add per-frame drawing under / over all objects (`fn(w, ctx, t)`).
Colours: `w.pal` (theme palette: `accents[]`, `walls[]`, `roofs[]`, `ink`, `accent`, ...), `S.iso.shade(hex, f)`,
`S.iso.mix(a, b, p)`. `S.iso.themes` lists the themes.

## Cue timing

- `V.at("word", after)` is the time the word is spoken in this scene. Chain cues (`V.at("homes", tPlant)`) so a
  repeated word finds the right one. Only use words that are in the scene's `narration`: a word that is not there
  quietly falls back to `after` (0 for the first cue), so everything lands at the start. `kit scene <dir> plan`
  and the check sheet show it.
- Start an entrance 0.2 to 0.4 s before its word and a camera move 0.5 to 0.7 s before, so the picture lands on the
  word. When the cue word is the scene's last word, start the action earlier: the scene cuts soon after.
- `S.iso.landsFor(list, labelOf, keywordOf, {lo, hi, gap})` spoken times for a list of items (keyword, then the
  label's longest word, then a narration estimate), in order and finishing about 1 s before the end;
  `S.iso.syncTimes(words)` is the plain version.

## Opening (`enter`, every style)

A scene option, not shot code. The first scene of a reel opens on its built picture (`"enter": "none"`, the kit's
default for scene 1): frame 0 shows the scene as it is at 1 s, then it plays at three-quarter speed until it meets the real
clock at 4 s. Cues in the first 4 s land up to 1 s early, so anything cued before 1 s is already there at frame 0.
`V.enter` is that hold in seconds (0 for a normal build-in). The world drift ignores the three-quarter speed.

## Templates (internal)

`templates.json` and `S.iso.templates` are the engine's own scene functions, kept for the engine; a reel never
names one (a `scenes.json` entry with `template` is refused). Write custom code with the API above.
