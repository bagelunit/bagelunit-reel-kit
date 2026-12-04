# Skyline Rush - the drawing API (`S.city`)

Every scene is custom shot code: the body of `function scene(V, S, root)`, written for that reel and cued on the
spoken words. This page is the API that code draws with. Read `SKILL.md` first (the look and the continuity rules),
start from `starter/01-intro.js`, and borrow techniques from `examples/` (listed in `examples/SHOTS.md`).

A world is one `<canvas>` redrawn from scratch every frame (a pure function of `t`): a perspective camera looking
down at a procedural terrain and city, depth-sorted ground, extruded buildings, sun shadows, depth fog, shimmering
water, cloud shadows and era-driven light. A thin DOM layer on top holds the overlays (year counter, lower-thirds,
headline, city tag, stats). World units are grid cells: `x` east, `y` south, `z` up; a city is about 38 x 27 cells.

```js
// Body of scene(V, S, root)
const C = S.city;
const tGrid = C.cue("grid", 0.35), tSky = C.cue("sky", 0.85);         // spoken-word times, safe fallbacks
const W = C.world(root, { city: "New Harbor", preset: "island", style: "american", seed: 7, yearFrom: 1609, yearTo: 2024 });
W.yearSchedule([[0.2, 1609], [tGrid, 1811], [tSky, 1931], [V.duration - 0.5, 2024]]);
W.camera.grow({ tight: 0.85 });                                      // open on the fort, pull back as it grows
W.camera.orbit(16);                                                  // a slow turn on top
C.vignette(root);
C.yearCounter(root, W, { population: true, now: 2024, pulse: [tGrid, tSky] });
C.lowerThird(root, [{ at: tGrid - 0.2, title: "The grid", sub: "Straight avenues across the island" }]);
```

## Timing: cue on the words
- `S.city.cue(word, fallback, after)` - the second `word` is spoken in this scene (`V.find`). If the voice has no such
  word yet it estimates from the narration, else uses `fallback` (a fraction of the scene, default 0.5). A word that
  is not in the scene's narration at all is reported as an error (`kit scene check` shows it), because it is a typo
  in the shot code. Prefer it to `V.at`, which silently returns 0 for a missing word.
- Never type seconds for story beats. `V.duration - 0.5` for "the end of the scene" is fine.

## The world
`S.city.world(root, opts)` returns `W`. Options:
- the city (repeat the SAME values in every scene of a reel): `city` (display name), `preset` (`island | bay | desert
  | delta | lake | peninsula | river`), `style` (`european | american | desert | asian`), `seed`, `keyDates` (7 years:
  settlement, village, town, grid, industry, skyscraper, modern), `districts` (up to 8 names; index 4 is the
  industrial quarter), `population` (today's, scales the whole curve);
- time: `yearFrom` + `yearTo` (a default schedule from 0.25 s to the end), or `year` (fixed), then `W.yearSchedule`;
- framing: `viewport` `{x, y, w, h}` fractions of the canvas the city is fitted into (`S.city.layout()` is the
  default: the band between the top stack and the lower-third; `layout("tall")` uses more height, `layout("top")` /
  `layout("bottom")` for two stacked views, `layout("full")` the whole frame), `pitch` (deg, portrait default 46),
  `yaw` (added to the preset's best angle), `fov` (30), `fill` (fit margin, 0.035), `frame` `{x, y, r, ry, h, lots}`
  (fit to a circle instead of the whole city), `frameP` (fit to the city at this progress), `minFrame` (smallest
  framed radius, 5.5), `fitStart` (fit the first frame instead of the last), `rect` `{x, y, w, h}` (canvas box in
  frame pixels, for split views);
- look: `light` (`auto | dawn | day | haze | golden | night`; `auto` sweeps dawn, day, industrial haze, golden hour
  as the city grows), `sunAz` (deg relative to the camera, 215), `plan: true` (a top-down ink street plan that never
  sits still: it turns and pushes faster than the 3D view, cloud shadows drift over it, carts and cars run on the
  roads, boats on the water and a slow ring breathes on every district),
  `districtLabels` (true), `life` (boats, trains, cars; true), `clouds` (cloud shadows; 1, 0 hides, 2 doubles),
  `drift` and `driftPush` (see Camera), `yearEase: "linear"`.

`W.M` is the model, `W.clock` the year/progress clock, `W.state` = `{t, year, p}` of the frame being drawn.

### Time and growth
- `W.yearSchedule([[t, year], ...])` - piecewise year over time (eased inside each span). The counter ticks and the
  city grows with it: each building rises over 0.6 s from the moment the schedule reaches its progress. Keep a
  scene's first year equal to the previous scene's last year.
- `W.setYear(year | t => year)` - a fixed year or your own function of time.
- `W.stateAt(t)` -> `{t, year, p}`; `W.clock.p(year)` and `W.clock.year(p)` convert. Eras (`S.city.eras`): wild,
  settlement, village, town, grid, industry, skyscraper, modern.

## Camera (never still)
Every world drifts on its own: `drift` deg of yaw per second (1.6; 2.4 on a `plan`) and a slow push of `driftPush`
of the distance per second (0.016; 0.032 on a `plan`), on top of every move below, so no frame stands still even when
nothing else moves.
`W.camera.drift(degPerSec, push)` changes it (call it before the moves; `drift(0, 0)` turns it off, only for a
deliberate freeze). The city is fitted to the viewport automatically, at the END of the scene, so a push-in never
crops it.
- `W.camera.grow({from, to, tight, margin, minR})` - THE signature move for growth: the camera starts framed on what
  is built at the first year (a fort fills the frame) and pulls back and re-centres smoothly, never stopping, so the
  whole city fits at every moment. `tight` 0..1 (1 hugs the built area, 0 is the classic fit to the final city),
  `minR` the smallest framed radius in cells (3.5). It owns the position and distance; add a turn with `orbit`.
- `W.camera.orbit(deg, dolly, at, dur)` - slow turn plus dolly over the scene (dolly is ignored under `grow`).
- `W.camera.frameOn(target, at, dur, {yaw, pitch, margin, minDist, maxDist, ease})` - fly to a frame around a
  target: `[[x, y, z], ...]` points or `{x, y, r, h}` (a ground circle of radius `r` cells, `h` the tallest thing in
  it). `dur` 0 cuts straight to it. Chainable: `W.camera.frameOn(...).to({yaw: -14}, 0, V.duration, "linear")`.
- `W.camera.to({yaw, pitch, dist, fov, tx, ty, tz}, at, dur, ease)` - keyframes; `dist` is a multiplier of the
  fitted distance, `yaw` is relative to the preset's angle, `pitch` absolute. Keys on one property chain.
  Ease: `"linear" | "out" | "inOut" |` a function; the default glides (in-out, but never at rest).
- `W.camera.set({...})` base values; `W.camera.focus(x, y, z, dist, at, dur)`; `W.fitTo(points, margin, yaw,
  pitch)` -> `{tx, ty, tz, dist}` for your own `camera.to`. `S.city.applyCamera(W, "orbit|dolly|flyover|reverse|
  static")` presets.
- `W.shakeFn` is accepted and ignored: the kit never makes a shaking picture (a quake darkens and sinks the buildings instead).

## Pointing at things (canvas)
- `W.label(x, y, z, text, {at, until, color, size, big, sub, lift, dot, pFrom, follow, prio})` - a callout with a
  leader line; it avoids the overlays and other labels. Portrait sizes are 44 px (60 with `big`), the `sub` line 44
  px or more; a `size` below 44 is raised to 44 in portrait. `follow: (W, t) =>
  z` keeps it on a rising top; `pFrom` hides it until the city reaches that progress.
- `W.marker(x, y, {at, until, r, color, z})` - a pulsing ring on the ground: "here".
- District names are drawn automatically (portrait: the first 4, 44 px white caps on a soft dark pill, a paper pill on
  the plan). A name that would come within 10 px of another label, a callout or an overlay fades out instead of
  touching it.
  `W.showDistricts = false` hides them, `W.labelAlpha = t => 0..1` dims them, `W.districtMax = n` caps them.
- `W.focus = {key: district.key, kFn: t => 0..1, color}` - highlights one district and dims the rest.
- `W.disaster = {kind: "fire|flood|quake|storm", cx, cy, r, kFn, rebFn, glowFn, look(lot)}` - a non-graphic
  disaster: buildings darken and sink in the radius, then `look` gives each lot its rebuilt `{kind, h}`.

## Light and custom drawing
- `S.city.lightAt(p, mode)` -> `{top, hor, sun, sunCol, amb, dif, fog, fogK, water, lit, stars, haze}`;
  `S.city.mixLight(a, b, k)` blends two. `W.lightFn = (L, t, p) => L` edits the light every frame, for example a
  crossfade to night on a cue: `W.lightFn = (L, t, p) => S.city.mixLight(L, S.city.lightAt(p, "night"),
  V.progress(t, t0, t1))`.
- `W.groundFn = (cell, rgb, t) => rgb` recolours ground cells; `W.groundFxFn(W, ctx, t, state)` draws on the ground
  before buildings; `W.fxFn(W, ctx, t, state)` draws after buildings (routes, glows, smoke, rain);
  `W.extras.push({depth: (W, t) => d, draw: (W, ctx, t, state) => ...})` adds drawables to the depth-sorted pass.
- Inside them: `W.P` is this frame's projection and `S.city.proj(W.P, x, y, z)` -> `[sx, sy, depth]` in canvas
  pixels. Helpers: `W.box(footprint, z0, h, wallRgb, roofRgb, {windows, kind, cx, cy})`, `W.face(pts3, rgb)`,
  `W.pyramid(fp, z0, h, rgb)`, `W.ball(x, y, z, r, rgb)`, `W.line3(a, b, css, width)`,
  `S.city.square(cx, cy, w, d)` -> a footprint.

## The model (`W.M`)
`S.city.model(opts)` returns it (the same options give the same cached object; `world` makes it for you).
- `M.origin` `[x, y]` where the first settlement stands; `M.cores` the city cores (`M.cores[0]` downtown).
- `M.districts` `[{name, key, index, cx, cy, z, born, lots}]` (core first, waterfront next, index 4 industrial);
  `S.city.district(M, "Harbor")` finds one by fuzzy name.
- `M.landmarks` `[{kind, name, x, y, z0, h, p, pEnd, qFn}]`; `S.city.landmark(M, "fort")` finds one.
- `M.lots` `[{x, y, z0, born, stages: [{p, kind, h}], district}]`, `M.bridges`, `M.rail`, `M.bbox`,
  `M.heightAt(x, y)`, `M.pop(p)` (population at progress p), `M.cityName`.
- `S.city.addLandmark(M, kind, name, {x, y, minD, maxD, p, pEnd, h, color, clearLot, bornMax})` places a landmark on
  the free lot nearest `x, y` (returns null when there is none: guard it). Kinds (`S.city.landmarkKinds`): tower
  supertall earlytower spire tvtower dome arch obelisk stadium ferris pagoda cathedral church temple cityhall
  townhall station depot watertower fort citadel mission cranes. `L.qFn = (t, p) => 0..1` drives its build-up by
  time (a tower that rises on its word).
- `S.city.guess("a city name")` -> `{preset, style}`; `S.city.presets`, `S.city.styles`; `S.city.makeClock(yearFrom,
  yearTo, keyDates, style)`.

## Overlays (DOM)
The top of the frame is a stack: `tag`, `yearCounter`, `head` (pos "top", without `until`) and `stat` without an
explicit `y` each take the next free row under the one made before, with a 28 px gap (portrait), so they never
overlap or touch. Make them in the order you want them read. Everything stays inside the safe zone (x 60..960,
y 250..1590 in portrait).

Readable over any terrain: `tag`, `yearCounter`, `stat` and a panel-less (or `ink`) `head` sit on an adaptive scrim,
a soft rounded veil with a feathered edge. Every frame the engine reads the world canvas under the block (a 1/8
size copy, so it is cheap and deterministic) and sets the veil from the brightest tenth of what is there: bright
sand, haze or a golden sky get a dense veil, dark water a light one, never below a floor. Ink overlays on the plan get
a paper veil the same way. Every line also has a tight dark halo (a light one in ink). `scrim: false` on any of them
turns the veil off (only over a background you control). Lower-thirds, chips, callouts and district names carry
their own panels. In portrait no overlay text is set below 44 px: text that does not fit wraps to another line
instead of shrinking under 44.

- `S.city.yearCounter(root, W, {now, population, small, era, label, popLabel, format, pulse: [t...], at, x, y, align,
  size, maxW, ink, scrim})` - the huge ticking year (shows `NOW` once it reaches `now`), the era above it, population
  below (portrait: year 156 px, 112 with `small`; era and population 44 px or more).
  `pulse` bumps the number on each time (cue it on the beat words).
- `S.city.lowerThird(root, [{at, title, sub, until}], {x, bottom, maxW, size, right, ink})` - the era lower-third;
  each item shows until the next one starts. The LAST item stays to the end unless it has `until`.
- `S.city.head(root, {kicker, title, sub, at, until, pos: "top|center|bottom", align, maxW, size, maxLines,
  panel: false, ink, scrim})` - a headline; `*word*` takes the accent colour.
- `S.city.caption(root, text, at, null, {until})` - a bottom caption.
- `S.city.tag(root, name, sub, at, {x, y, align, ink, scrim})` - the city name and a short sub line (two lines at
  most in portrait).
- `S.city.chip(root, {kicker, big, label, x, y | bottom, align, at, until, accent, maxW})` - a year or name chip.
- `S.city.stat(root, {value: t => n, unit, label, max, x, y, align, at, scrim})` - a counting number (a tower's
  height).
- `S.city.vignette(root)`; `S.city.fmtPop(n)` -> `8.8M`; `S.city.fmtYear(y, {now})`; `S.city.autoEraItems(W)` ->
  lower-third items for every era the schedule passes; `S.city.keywords(n)` -> distinctive spoken words.
- `S.safe()` -> the safe box `{x0, y0, x1, y1, w, h, cx, cy}` in frame pixels.

## Rules
- Pure function of time: no timers, no `Math.random`, no `Date` (use `S.city.hash(n)` or `V.makeRand(seed)`).
- One city per reel: same `city`, `preset`, `style`, `seed`, `keyDates`, `districts`, `population` in every scene.
- Never a frozen frame: keep the default drift, give every scene a camera move or a growing year, and let the
  overlays arrive on words.
- Portrait text: the engine's sizes are 44 px and up (year 156, era and population 44 to 54, tag 48/44,
  lower-third 56/44, headline 80/44, labels and district names 44); do not shrink them, cut words instead.
- A seek redraws the whole world (about 1000 ground cells and 700 buildings): keep custom drawables to a few hundred
  primitives per frame.
- The engine still carries its own internal scene functions (`templates.json`, `S.render`), used only as the
  fallback when a shot fails. Reels are never planned from them.

## Opening (`enter`, every style)
A scene option, not shot code. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows
the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never
stands still and the word cues stay in sync after that (a cue in the first 4 s lands up to 1 s early). A number sets
that start point in seconds (0 to 3). In shot code `V.enter` is the hold in seconds. Use it on the first scene of a
reel; later scenes keep their build-in, which reads as the cut.
