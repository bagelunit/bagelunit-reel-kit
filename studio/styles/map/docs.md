# Map engine: the drawing API for shot code (`S`)

A scene's shot file is the body of `function scene(V, S, root)`. It builds one relief map, puts overlays on it and
moves a camera, all cued on the spoken words. Read `SKILL.md` first for the look, start from `starter/01-intro.js`,
and borrow techniques from `examples/` (listed in `examples/SHOTS.md`: globe dive + underground panel, a river
journey with a tracking camera and a measured distance, a true-size comparison, borders and a highlighted region from
pasted outline data).

The map lives in a tilted "world" that the camera pans and zooms. **World px = screen px at zoom 1** (the region is
laid out to fit the frame; in portrait it fills the width). Overlays on the map are drawn in screen space every
frame, so text stays sharp and the same size at any zoom.

- **Places** are an anchor name of the region (`"sydney"`, see `S.places(region)`), `"lon,lat"` (`"131,-25"`),
  `[lon, lat]`, normalised `[x, y]` in 0..1 of the region box, `{ lon, lat }` or `{ x, y }` (world px). An unknown
  name is an error in `kit scene check` (it would land on the map centre): use a listed anchor or `"lon,lat"`.
- **Times** are seconds from the start of the scene and always come from the voice: `V.at("word")`,
  `V.at("word", after)`. Never type seconds.
- **Sizes** `r`, `rx`, `ry` are a fraction (up to 1.5) of the region's smaller side, or px when larger.
- **Overlay items** return `{ g, x, y, at, rect, end_, ... }`; most take `end` (fade out at that time).

## Skeleton

```js
const m = S.map(root, { region: "australia" });           // terrain, clouds, living sea, drifting camera
const tP = V.at("Pilbara"), tB = V.at("billion", tP);
S.kicker("FACT #1", { at: 0.2 });
S.headline("EARTH'S *OLDEST* GROUND", { at: 0.35, pos: "top", end: tP - 0.15 });
S.camera.push(1.12, 0, tP);                                 // creep in over the whole country
S.camera.fly("pilbara", 2.3, tP - 0.7, 1.6, { screen: [0.46, 0.42] });
S.zone("pilbara", { at: tP - 0.4, r: 0.12, color: "red" });
S.ring("pilbara", { at: tP - 0.2, r: 0.06 });
S.arrow("auto", "pilbara", { at: tP - 0.3 });
S.label("pilbara", "The Pilbara", { at: tP + 0.1, box: true, sub: "Western Australia" });
S.headline("HIDDEN FOR *3 BILLION* YEARS", { at: tB - 0.1, pos: "bottom" });
```

The same beat in one call: `S.spotlight("pilbara", "The Pilbara", { at: tP, sub: "Western Australia" })`.

## Never a still frame (built in)

The engine keeps every frame alive without any code: the camera **drifts** all the time (a slow bounded glide of
about 11 px/s plus a creeping push of about 0.9 % a second, added on top of every fly, focus and push), **swell
lines** shimmer over the sea, **clouds** sail across, rings pulse, zones breathe, arrows bob, the globe keeps
turning. A shot still needs its own beats every second or two (an overlay landing, a camera move); drift alone only
stops the picture from freezing. `S.camera.drift(0)` turns the drift off (only for a reason), `S.map(..., { swell:
false, clouds: false })` turns the others off.

## World and camera

| Call | Does |
|---|---|
| `S.map(root, { region, view, fit, tilt, biome, features, clouds, swell, vignette, drift, anchorY, resolution, camera })` | Builds the world. Call first. `view` (world only): `"stack"` (portrait default: the Americas on top, Europe, Africa, Asia and Oceania below, filling the frame) or `"flat"` (one wide strip, the landscape default); `m.view` says which. `region`: `S.regionIds` = `world, australia, usa, europe, africa, south-america, india, china, japan, uk, egypt-nile, middle-east, antarctica, mediterranean` plus generic `island, archipelago, continent, peninsula`. `biome`: `arid, temperate, tropical, desert, mixed, polar`. `features`: extra terrain `[{ t: "mtn", pts: [[lon,lat], ...], r, h }, { t: "desert" or "forest" or "ice" or "plateau" or "lake", c: [lon,lat], r: [rx,ry] }, { t: "river" or "valley", pts }]`. `clouds`: count (portrait default 7) or `false`. `swell`: 0..2 (default 1) or `false`. `camera: { place, zoom }`: the framing at t = 0. Returns `m` with `m.R` (id, name, anchors), `m.box` (region box px), `m.minSide`, `m.T.elev(x, y)`, `m.T.land(x, y)`. |
| `S.pt(place)` | `{ x, y, nx, ny }` world px of a place. `S.rad(r)` gives px. `S.region(id)` gives `{ id, name, anchors, kmW, generic }`; `S.places(id)` the anchor list. |
| `S.camera.fly(place, zoom, at, dur, { ease, screen })` | Glide to a place. `zoom` multiplies the whole-map zoom (1 = whole region, 2 to 4 = close). `screen: [fx, fy]` lands the place at that point of the frame (0..1), so a headline does not cover it. |
| `S.camera.push(mul, at, dur)` | Smooth push by `mul` from `at` over `dur` s (keeps the centre). `S.camera.push(1.1, 0, V.duration)` for a whole-scene creep. |
| `S.camera.focus(rectOrItem, at, dur, { fill, zoom, area, screen, min, max })` | Frame a rect or an item (`item.rect`, e.g. a zone or a route) inside `area` (a screen rect, default the safe area). |
| `S.camera.wide(at, dur, { fill })` | Back to the whole region (`fill` above 1 pulls further out). `S.camera.to(x, y, zoom, at, dur)` free move. |
| `S.camera.track(t => ({ x, y, zoom }), at, blend, until)` | Follow something moving (e.g. `route.head(t)`), blending in over `blend` s, holding still after `until`. |
| `S.camera.shake(at, amp, dur)`, `S.camera.drift(0..2)`, `S.camera.state(t)`, `S.camera.project(x, y, t)` | `shake` is accepted and ignored (the kit never makes a shaking picture); drift amount (default 1); camera `{ x, y, zoom, moving }` at t; screen point of a world point at t. |

## Overlays on the map (world positions, readable at any zoom)

| Call | Does |
|---|---|
| `S.spotlight(place, text, { at, sub, color, r, zoom, fly, zone, ring, arrow, from, screen, lava, end })` | The signature "right here" beat: camera fly (from `at - 0.7`), zone, ring, arrow and a boxed label landing on `at`. Turn parts off with `fly: false` etc. Returns `{ zone, ring, arrow, label }`. |
| `S.arrow(from, to, { at, dur, color, width, bend, end })` | Bold curved arrow drawing itself from `from` (a place, or `"auto"`, `"left"`, `"right"`, `"top"`, `"bottom"`: the engine picks a clear approach) to `to`. `.end_` is when it lands. |
| `S.ring(place, { at, r, color, rings, end })` | Pulsing target rings with ripples and a turning crosshair. |
| `S.zone(place, { at, r, rx, ry, color, lava, pulse, dashed, end })` or `S.zone(null, { pts: [places], ... })` | Glowing highlight ellipse or a smooth polygon through places; `lava: true` for a hot core. `.rect` for the camera. |
| `S.pin(place, { at, color, size, label, sub, labelPos, end })` | Map pin bouncing in, with an optional boxed label. |
| `S.label(place, text, { at, size, color, textColor, pos, dx, dy, box, bar, sub, maxWidth, gap, prefer, hide, end })` | Thick outlined caps label. `box: true` (or `sub`) puts it on a dark card with a colour bar. `pos`: `auto` (default for boxed labels: placed clear of the HUD, the safe edge and other labels over the whole time it is visible), `above`, `below`, `left`, `right`, `center`, the diagonals, or `right+ left+ above+ below+` (further out, with a leader line). `hide: [a, b]` hides it between two times. |
| `S.marker(place, n, { at, color, size, label, sub, pos, prefer, end })` | Numbered disc with a pulsing halo and a boxed label (countdowns). |
| `S.route(places, { at, dur, times, style, head, color, width, bend, hop, river, hideHead, end })` | A route drawing itself through places. `times: [...]` = arrival per place (cue them on the spoken names). `style`: `dotted`, `dashed`, `solid`; `head`: `dot`, `plane`, `ship`, `car`, `none`. Legs follow a river when both stops sit on one (`river: false` turns that off). Returns `.head(t)` = `{ x, y, ang }`, `.times`, `.end_`, `.rect`. |
| `S.measure(from, to, { at, dur, units, label, color, value, decimals, prefix, suffix, size, countDur, end })` | A dashed distance line with end ticks and a badge that counts up the distance. Great-circle km between real places (`units: "mi"` for miles; `value` overrides). The badge sits on the open side of the line and hides when the line leaves the frame. |
| `S.dots(places or { n, around, r, land, seed }, { at, dur, order, color, size, end })` | Many small glowing points popping in one after another (towns, finds, quakes, outlets). A list of places, or a seeded scatter of `n` points within `r` of `around` (on land unless `land: false`). `order: "x"` or `"y"` sweeps them across the map. |
| `S.badge(place, { at, value, prefix, suffix, decimals, caption, color, pos, stem, size, gap, countDur, end })` | Stat badge pinned to a place by a dashed stem; the number counts up. |
| `S.silhouette(regionId, place, { at, color, label, labelSize, rot, scale, ghost, enter, end })` | Another country's outline at true relative size, centred on `place`. Shapes: `usa, india, china, egypt, uk, europe, middle-east, mediterranean` (other regions use their land). `ghost: true` = dashed outline copy. |
| `S.grid({ step, color })` | Faint blueprint grid under the overlays (plans, proposals). |

## Borders and regions (bring your own data)

The kit ships **no borders and no outside map data** (everything in it is our own code). Borders are something the
author supplies in the shot file: paste an outline, and the engine projects it with the map's own projection (so it
sits on the terrain, insets and the stacked world included), draws it on a word and keeps it alive.

| Call | Does |
|---|---|
| `S.borders(data, { at, dur, stagger, color, width, style, dashed, glow, fill, pick, closed, simplify, maxPoints, end })` | Border lines drawing themselves from `at` over `dur` (default 1.3 s); `stagger` s between features (a FeatureCollection draws feature by feature). `style: "glow"` (default: dark casing, glowing halo that breathes, bright core; colour default yellow) or `"ink"` (thin white dashes on a dark casing that keep marching: quiet context borders). `dashed: true` marches the dashes of a glow line too. Returns `{ rect, end_, features, rings, points, ... }`: `S.camera.focus(item, at, dur)` frames it. |
| `S.region(data, { at, dur, color, fill, glow, label, sub, labelAt, labelEnd, labelPlace, labelPos, labelSize, pick, fit, style, width, simplify, maxPoints, end })` | One area highlighted on a word: its outline draws on, then the fill lands with a short flash and keeps breathing (holes stay empty, even-odd fill). `color` default red; `fill: false`, a colour, or an opacity 0..1; `glow: false` or 0..2. `label: "Text"` or `label: true` (the feature's `name`, `NAME`, `name_en` or `ADMIN` property; nothing is drawn when there is none) puts a boxed label (56 px, inside the safe area, placed like `S.label`) on a point well inside the biggest polygon, at `labelAt` (default after the outline draws), ending at `labelEnd` or `end`. `fit: true` (or `{ fill, screen, at, dur }`) moves the camera to frame the region before it lands. `S.highlight(data, o)` is the same call. (`S.region("id")` with one argument still describes a built-in region.) |
| `S.geoInfo(data)` | `[{ name, polygons, lines, points }]` per feature: check what you pasted (and its point count) before drawing it. |

**What `data` can be** (lon/lat degrees, longitude first, like GeoJSON):
- a GeoJSON `FeatureCollection`, `Feature` or geometry: `Polygon` and `MultiPolygon` (outer ring plus holes),
  `LineString` and `MultiLineString` (open border lines), `GeometryCollection`. `Point` geometries are ignored (use
  `S.pin` or `S.dots`). The JSON text of any of these works too (`S.borders('{"type": ...}')`).
- plain arrays: `[[lon, lat], ...]` one outline, `[[[lon, lat], ...], ...]` several outlines (a polygon's rings),
  `[[[[lon, lat], ...]]]` several polygons. Points may also be `"lon,lat"` strings, `{ lon, lat }` or anchor names.
  For `S.borders` a plain outline is a closed ring when its last point repeats the first (or with `closed: true`),
  otherwise an open line; for `S.region` every outline is closed.
- a string of points `"lon,lat lon,lat ..."` (the engine's own data format).
- `pick` chooses features from a collection: a name (matched against every text property, case ignored), an index, a
  list of them, or a function `(props, index) => true`. A pick that matches nothing is an error in `kit scene check`.
- On the generic maps (`island`, `archipelago`, `continent`, `peninsula`) lon/lat are the map's own pretend
  coordinates (x -20..20, y -13..13): invented countries go there (`examples/04-borders-region.js`).

**Behaviour.** Rings are unwrapped across the antimeridian (a ring from 179 to -179 stays one shape) and moved next to
the map's longitudes; on the stacked world a whole polygon goes to one panel by its middle. Empty data draws nothing
and is not an error. At `S.flush` each call is simplified for the closest zoom the camera reaches while it shows
(an error of about half a screen pixel), then coarsened until it holds at most `maxPoints` points (default 6000);
`simplify: px` sets the tolerance in world px yourself. Lines keep their pixel width at any zoom. The outline is drawn
exactly as given, coast included: real coasts will not match this map's hand-made rough coasts, so for a clean
look prefer land borders as `LineString`s, or let the glowing region read as a highlight over the coast.

**Bringing your own border data.**
1. **Rights first.** You (the author) are responsible for having the rights to the outline data you paste: use your
   own tracing, public-domain data, or openly licensed data whose terms you follow (some licences require a credit in
   the post, some forbid commercial use). Do not paste data from a map product or website whose terms you have not
   checked. Borders can be disputed: say whose borders they are when it matters.
2. **Take only what the shot needs**: the one country (or the few) on screen, not a world file.
3. **Simplify before pasting.** Use your GIS tool's simplify command and round coordinates to 2 decimals (about 1 km,
   plenty for a whole country; 3 decimals for a city or a small island). Aim for **under about 2,000 points per shot
   file** (`S.geoInfo(data)` counts them): a pasted outline is part of the shot code and its size. The engine still
   copes with more (it keeps at most `maxPoints` per call, default 6000, and a 20,000-point ring renders at normal
   speed), but big pasted files slow `kit scene check` and are hard to read.
4. **Paste it** as a `const` at the top of the scene file (GeoJSON straight from the tool), then draw it:
   `S.borders(DATA, { at: V.at("borders"), style: "ink" })`,
   `S.region(DATA, { pick: "Chile", at: V.at("Chile"), label: true, fit: true })`.

Colours: `red, yellow, cyan, green, orange, white, blue, purple, pink` or any hex.

## HUD (screen space, the camera does not move it)

| Call | Does |
|---|---|
| `S.headline(text, { at, pos, x, y, cy, color, em, size, maxWidth, maxLines, sync, stagger, end })` | Giant outlined headline; words pop in one by one (`sync: true` lands each word on its spoken time). `*stars*` colour words yellow and never break across lines. `pos`: `top` (below a kicker), `bottom`, `center`. A bottom headline moves up by itself above a bottom panel shown at the same time. Returns `.land`, `.rect`. |
| `S.kicker(text, { at, pos: "tl" or "tr", color, size, end })` | Skewed tag at the top of the safe area ("FACT #1"). |
| `S.banner(text, { at, color, sub, x, y, size, end })` | Bottom strip with white caps and an optional sub line. |
| `S.stat({ at, value, prefix, suffix, decimals, caption, color, pos, x, y, size, countDur, end })` | Big stat card that counts up. `pos`: `tl, tr, bl, br, center` (portrait default `bl`). |
| `S.legend(items, { at, title, pos, x, y, end })` | Legend `[{ label, color }]`. `S.versus({ at, text, x, y, color, pos })` big VS (`pos` may be `t => [x, y]`). |
| `S.caption(text, { at, end })` | Outlined subtitle line at the bottom (moves up above a bottom panel). |
| `S.crossSection({ at, kind, label, depth, title, pos, rect, site, depthFrac, end })` | Underground panel: strata, scan line, drill, glowing deposit (`gold, oil, water, lava, crystal, gas, diamond, fossil, cave, ore, iron, lithium, copper, uranium, coal, salt, aquifer, magma`). Portrait default `pos: "bottom"` (the lower half of the safe area). Returns `.reveal` (when the deposit lights up). |
| `S.globe(root, { target, at, spinDur, holdDur, zoomDur, color })` | Spinning globe on top that dives into `target` (an anchor or `"lon,lat"`) and dissolves into the map. Build the map first. Returns `.arrive .zoom .done`: start map overlays after `.done`. |
| `S.fadeIn(at, dur)`, `S.fadeOut(at, dur)`, `S.flash(at, dur)` | Black fades and a white impact flash. The latest started fade sets the black level, so a dip is `S.fadeOut(t, 0.2); S.fadeIn(t + 0.2, 0.3)`. |

`S.stage(root, { region, dim, clouds })` is a dimmed map for a scene that is mostly HUD. `S.safe()` gives the safe
area, `S.inspect(t)` the screen boxes the kit checks.

## Portrait layout (1080 x 1920)

- Safe area: x 60 to 960, y 250 to 1600 (the right 120 px and the bottom 300 px sit under the platforms' buttons and
  caption bar). Labels, badges, arrows and HUD place themselves inside it; free text you position yourself must too.
- Type sizes are set for a phone: headlines 100 px, labels 56 to 64 px, kickers 46 px, and nothing the viewer must
  read below 40 px. Keep the defaults; shorten the words instead of shrinking the size.
- The region fills the width and about 60 % of the height at zoom 1. A whole-region shot has room above and below
  for a top headline and a bottom headline; a close shot (zoom 2 or more) fills the frame.
- `world` in portrait is the **stacked world** (`view: "stack"`): the Americas fill the top half and Europe, Africa,
  Asia and Oceania the bottom half, about 84 % of the frame height and the full width, so continents are big enough
  to point at. The headlines sit over the far north and the far south. Europe and the Far East sit near the side
  edges of the frame: fly in (zoom 1.6 or more) before you pin or label them. A route between the halves (New York to
  Cairo) is drawn as one arc across the gap. `view: "flat"` gives the old single strip.
- One headline on screen at a time: end the hook headline (`end`) before the payoff headline lands.
- When a headline sits at the bottom, fly the place to the upper half (`screen: [0.5, 0.4]`), and the other way
  round.

## Recipes

- **Countdown list**: one scene per fact, `S.kicker("FACT #3")`, `S.marker(place, 3, { at, label })`, a fly per
  fact; keep the region when the story stays there.
- **"X is bigger than you think"**: `S.silhouette("uk", place, { at })`, then `ghost` copies across a word span,
  then `S.headline("FITS *30 TIMES*")` (`examples/03-true-size.js`).
- **Journey**: `S.route(stops, { times })` + `S.camera.track` + `S.measure` (`examples/02-river-journey.js`).
- **Hidden underground**: `S.zone(..., { lava })` or a dashed polygon, then `S.crossSection` and `S.stat`
  (`examples/01-globe-dive-underground.js`).
- **Spread or density**: `S.dots({ n: 60, around: place, r: 0.2 }, { order: "x" })` sweeping across, then a badge.
- **Plan or proposal**: `S.grid()`, a dashed `S.route` or zone in cyan, `S.banner("THE PLAN", { sub })`.
- **Country on a word**: paste its outline, `S.borders(NEIGHBOURS, { style: "ink" })` for context, then
  `S.region(DATA, { pick: "Name", at: V.at("Name"), label: true, fit: true })` (`examples/04-borders-region.js`).
- **The whole world**: `S.map(root, { region: "world" })` (stacked in portrait), a kicker and a top headline, then fly
  to a half (`S.camera.fly("americas", 1.6, ...)`) or between places.

## Engine notes

### Simplified geography: what can be drawn and how rough it is

All outlines are hand-made lon/lat rings inside `engine.js` (no outside data). They are deliberately rough, clean
shapes for a stylised relief map: not accurate coastlines and not political borders (there are no built-in country
borders; show a country with a zone, a polygon zone, a silhouette, or your own outline with `S.region`).
- Land: Africa, Eurasia (one ring with the Baltic, Gulfs and Red Sea cut in), Great Britain, Ireland, small
  Scottish isles, Iceland, Sicily, Sardinia, Corsica, Crete, Cyprus, Zealand, Mallorca, Novaya Zemlya, Svalbard,
  Japan (Honshu, Hokkaido, Kyushu, Shikoku), Sakhalin, Taiwan, Hainan, Philippines (3 shapes), Borneo, Sumatra,
  Java, Sulawesi, New Guinea, Sri Lanka, Madagascar, North America plus Alaska, Canadian arctic islands, Greenland,
  Newfoundland, Vancouver Island, Cuba, Hispaniola, Jamaica, Puerto Rico, Hawaii, South America, Falklands,
  Australia, Tasmania, New Zealand (2), Antarctica.
- Water cut out of land: Caspian, Black Sea, Azov, Marmara, the five Great Lakes, Winnipeg, Great Slave, Great Bear,
  Victoria, Tanganyika, Malawi, Chad, Nasser, Baikal, Balkhash, Ladoga, Onega, Titicaca.
- Detail: about 1 to 2 degrees between points on big coasts; about 0.2 to 0.5 degrees where a regional map needs it
  (UK, Japan, Nile delta and Suez, Red Sea and the Gulfs, Mediterranean). Coasts get a seeded wiggle at build time.
- Terrain hints: about 100 ridge lines, 70 biome areas, 60 rivers (the Nile, Indus, Tigris, Euphrates, Colorado,
  Niger, Orange, Rio Grande and Yellow River paint a green strip through deserts), and about 600 named places.
- To add more: append a ring to `LAND` or `WATER`, a ridge to `MTN`, an area to `AREAS`, a river to `RIVERS`, a
  place to `PLACES` ("name:lon,lat"), or a region to `REGION_DEFS` (a lon/lat box plus optional local `anchors`).

### Regions

- Real regions are lon/lat windows on the same data, so a coast or river looks the same everywhere. Antarctica uses
  a polar projection; the rest are equirectangular with a cos(latitude) squeeze (so on `world` far-north shapes are
  stretched; `S.measure` still gives true great-circle distances between real places).
- The stacked world is two equirectangular panels with one squeeze (0.88): the Americas (lon -170 to -12, lat -57 to
  84) above the rest (lon -25 to 180, lat -48 to 82). A point belongs to a panel by its longitude (east of -26 is the
  lower panel, except Greenland north of 67.5 N; west of the Bering Strait, -169, is Asia); a coast, river or author
  outline goes to one panel as a whole by its middle. Antarctica lies below the lower panel, off the bottom edge.
- Region-local anchors override global places where the meaning changes (in `egypt-nile` "mediterranean" is the
  coast north of Qattara); most regions also define center, north, south, east and west.
- `usa` draws Alaska and Hawaii as dashed insets in the south-west corner; their anchors land in the insets.
- `island`, `archipelago`, `continent`, `peninsula` are seeded generic shapes. Anchors: center, north, south, east,
  west, northeast, northwest, southeast, southwest, peak, interior, bay, harbor, capital, coast, cape, lake;
  archipelago adds island-1 to island-6 and lagoon; continent adds desert, forest, mountains, river-mouth, gulf;
  peninsula adds tip, neck, isthmus, island. Distances on generic maps are map units, not real km.

### Behaviour worth knowing

- Layout runs once, after the shot code: labels, badges and marker labels choose a side, then arrows choose the edge
  they sweep in from, both scored over every moment the item is visible (against the HUD, the safe edge and each
  other). Labels placed while the camera is close stay the same pixel distance from their place when it pulls back,
  so end crowded labels (`end`) before a `S.camera.wide`.
- While the camera flies or tracks, map labels are reported as moving and the safe-area check skips them; a tracking
  shot may carry an earlier stop's label off the frame on purpose.
- A first scene opens `V.enter` (1 s) into itself, so a globe intro there needs `spinDur` of 2.4 s or more.
- Seeded and seekable: clouds, dots, coasts and drift come from the seed; every frame is a function of t only.

## Opening (`enter`, every style)

A scene option, not a prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows the
subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows the scene as
it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands still,
and after that time is untouched (a cue in the first 4 s lands up to 1 s early). The kit gives it to the first scene
of a reel by itself. In custom code `V.enter` is the hold in seconds (0 for a normal build-in).
