# Brush Strokes engine: the shot API (`S`)

A shot file is the body of `function scene(V, S, root)`. It builds one painting: parallax layers (`sky`, `far`,
`mid`, `ground`, `near`) painted once in oils, figures redrawn every frame, a camera, and HTML overlays on top.
Every reel in this style is custom shot code; there are no ready-made scenes to pick. Read `SKILL.md` first for
the look, then use this page. Worked shots: `starter/01-intro.js` and `examples/` (each `.js` has a matching `.txt`
script).

## Coordinates, time and the portrait frame

- **World px.** By default the world is `V.width x V.height` (1080 x 1920 on a reel), so at camera zoom 1 a world
  point is the same screen point. Give `S.scene(root, { width: V.width * 2.4 })` for a wide world the camera
  travels across. `ground` moves 1:1 with the camera, `far` and `mid` less, `near` more, `sky` least.
- **Ground.** The horizon is `world.horizon` (0.44 of the height on a portrait reel; set `horizon` to change it).
  `S.groundY(fy)` is a ground line: 0 = horizon, 1 = bottom of the world. Figures shrink toward the horizon, so
  size soldiers with `S.sizeAt(y)` (perspective-matched) or `S.field()` instead of typing pixel sizes.
- **Cues.** Every beat starts on a spoken word: `S.at("charged")`, `S.at("line", tCharge)` (the next "line" after
  `tCharge`). `S.at` is `V.at` plus a check: a word that is not in this scene's narration is reported as an error in
  `kit scene check` instead of quietly landing at 0 s. Never type seconds.
- **Safe area.** Readable text must stay inside x 60..960, y 250..1620. Every overlay below places itself inside
  it (centred on x 510, the middle of the safe area). `S.zones()` gives the portrait bands:

| `S.zones()` field | Portrait value (1080 x 1920) | Use it for |
|---|---|---|
| `x0`, `x1`, `cx`, `w` | 60, 960, 510, 900 | left and right edges, centre line, width of the safe area |
| `top` `{y0, y1}` | 250..600 | banners, versus plaques, a place/date strip with `pos: "top"` |
| `action` `{y0, y1}` | 600..1380 | the subject of the painting, a battle map |
| `bottom` `{y0, y1}` | 1380..1580 | lower-thirds, captions |

## Skeleton (a portrait depth composition)

```js
const w = S.scene(root, { sky: "golden", terrain: "hills" });   // painted; clouds, cloud shadows and grass move
S.haze({ n: 4, opacity: 0.22 });
const f = S.field({ far: 0.16 });            // f.near / f.far: { y, size } ground lines with matched soldier sizes
const tCharge = S.at("charged"), tFire = S.at("British", tCharge);
const line = S.army({ faction: "redcoat", x: w.ww * 0.6, y: f.far.y, size: f.far.size, count: 56, ranks: 2, facing: -1 });
const col = S.army({ faction: "bluecoat", formation: "column", files: 5, count: 30, x: w.ww * 0.36, y: f.near.y, size: f.near.size, facing: 1 });
col.march(0, tCharge, 50, -40).charge(tCharge, V.duration - tCharge, w.ww * 0.2, -(f.near.y - f.far.y) * 0.3);
line.volley(tFire);
S.camera.to(w.ww * 0.42, f.near.y - 300, 1.65, 0, 0, { cut: true });     // open close and low
S.camera.to(w.ww * 0.55, f.far.y + 40, 1.5, tCharge - 0.3, 3);         // travel up the slope
S.lowerThird("Waterloo", { sub: "18 June 1815, 4 pm", pos: "top", at: 0.3, end: tFire - 1 });
S.banner("Into the line", { at: tFire - 0.4 });
```

## World and camera

| Call | Does |
|---|---|
| `S.scene(root, opts)` | Creates the painting and paints a landscape. Call first. Returns `{ layers, horizon, ww, wh, pal, sky, terrain, ground(fy), persp(y), safe, el }`. Options: `sky` (`golden dawn dusk storm noon night winter`), `terrain` (`fields hills forest river coast mountains desert snow plain`), `width`, `height`, `horizon`, `bleed`, `camera: {x, y, zoom}`, `sun: [fx, fy]`, `road`, `water`, `fort`, `town`, `camp`, `mill`, `treeline`, `frameTree: "left" or "right"`, `near: false` (no dark corner banks), `letterbox`, `bare: true` (no landscape). Idle life: `drift` (handheld sway, 0..2, default 1), `creep` (zoom gained per second, default 0.008), `skyDrift` (cloud drift px/s, default 9), `shadows: false` or `{ n, opacity, speed }`, `grass: false` or `{ n, h, wind }`. |
| `S.camera.to(x, y, zoom, at, dur, { ease, cut })` | Move the camera centre to world (x, y) at a zoom (1 = the whole default world). `cut: true` jumps there at `at`. Moves fold in time order, each starting where the earlier ones leave the camera. |
| `S.camera.focus(item, at, dur, { fill, zoom, anchor })` | Frame anything with a `.rect` (armies, guns, maps, tables, portraits, generals). `fill` 0..1 of the screen, `anchor` `[fx, fy]` inside the rect. |
| `S.camera.panZoom(at, dur, { from: {fx, fy, zoom}, to: {fx, fy, zoom}, cut })` | Drift across the painting in world fractions. |
| `S.camera.track(t => ({ x, y, zoom }), at, blend)` | Follow something that moves (a column, a rider): a pure function of t. |
| `S.camera.wide(at, dur)`, `.shake(at, amp, dur)`, `.drift(0..2)`, `.creep(perSecond)`, `.at(t)` | Back to the full world; `shake` is accepted and ignored (the kit never makes a shaking picture); change the idle sway or push; read `{x, y, z}` at t. |
| `S.layer(name)` | `{ g, svg, defs, k, el }` of a layer, to draw your own SVG with `S.draw.*`. |
| `S.landscape(opts)`, `S.interior({ kind: "tent" or "hall", flicker })`, `S.desk()` | Repaint the land; replace it with a candle-lit war-room; or a dark wood desk for a map. Interiors and the desk turn off sky drift and cloud shadows and add breathing candle light (`S.flicker`). |
| `S.zones()`, `S.field({ near, far, back, k })`, `S.groundY(fy)`, `S.sizeAt(y, k)`, `S.persp(y)` | Layout: portrait bands; near/far/back ground lines `{ y, size, fy }` (defaults near 0.52, far 0.22, back 0.08 on a portrait reel; `f.line(fy)` for any other); a ground line; a perspective-matched soldier height (k = height at the reference line, default 0.066 of the frame height on a portrait reel). |
| `S.toScreen(x, y, t, layer)`, `S.safe()`, `S.find(word)`, `S.speechSpan()` | World point to screen `[x, y, scale]`; the safe rect; a word's time or null; `{start, end}` of the speech. |
| `S.onFrame(fn)` | Your own per-frame hook `fn(t)` (a pure function of t). |
| `S.fadeIn(at, dur, { paper })`, `S.fadeOut(at, dur, { paper })` | From or to black (or parchment). Fades chain in time order: `fadeOut(4, 0.3, { paper: true })` then `fadeIn(4.4, 0.4, { paper: true })` is a parchment dip. Keep the last second clear. |
| `S.letterbox(frac)`, `S.dim(at, amount, dur)` | Cinema bars; a dark scrim behind a quote or a centred banner. |

## Figures (all in world px; `layer` takes `far mid ground near`)

| Call | Returns / notes |
|---|---|
| `S.army({ faction, x, y, size, count, ranks, facing, pose, cavalry, flags, officer, drummer, spacing, rankGap, formation, files, idle, kneel, layer, seed })` | A formation (up to 220 men). `x` = centre, `y` = front-rank ground line, `size` = one soldier's height. A line: `ranks` (1..10). A column: `formation: "column"` (or `files`): `files` men abreast and as many ranks as the count needs, receding up the field. Poses `stand march aim charge`. Standing men breathe and shift their weight (`idle: 0` stops it). Methods (chainable): `.march(at, dur, dx, dy)`, `.charge(at, dur, dist, dy)` (dist along `facing`), `.volley(at)` (muskets flash and smoke, bows loose arrows), `.setPose(pose, from, to)`, `.hold(at, dur)`. Read: `.at(t)` offset, `.front(t)`, `.bbox(t)`, `.x .y .w .h .rect .size .facing .flags`. |
| `S.cannon({ x, y, size, facing, faction, crew, shake, layer })` | Field gun with crew; `.fire(at)`: recoil, flash, smoke (no camera shake; `shake` is accepted and ignored). |
| `S.flag({ x, y, h, w, faction or flag: {field, pattern, c1, c2}, facing, speed, amp, parent, layer })` | A colour waving on a pole (armies carry their own). |
| `S.figure({ faction, x, y, size, facing, pose, horse, rider, colour, saddle, layer })` | One soldier or horse; `pose` may be a function of t; `.walk(at, dur, dx, dy)`. |
| `S.general({ faction, x, y, size, facing, seed, hat, name })` | Half-length commander (same `name` = same face). `.speak(from, to)` (head and hand move on each spoken word), `.point(from, to)`, `.nod(at)`. |
| `S.table({ x, y, w, candles, faction })` | Candle-lit map table: `.top`, `.map` (the map on it, a rect to focus), `.rect`. |
| `S.portrait({ cx, cy, w, faction, seed, hat, name })` | Oval gold-framed painted bust (`.rect`). |
| `S.wagon({ x, y, size, facing, cover, horse, parent })` | Baggage wagon; with `parent: someArmy` it rolls along with that army and its horse walks while it moves. |
| `S.crows({ n, size, layer })`, `S.wreckage(x, y, size, "wheel" or "drum" or "musket")` | Birds wheeling over the field; painted debris (no gore). |
| `S.factions`, `S.factionInfo[id]`, `S.faction(id)`, `S.guessFaction(text)`, `S.enemyOf(id)` | Presets: `redcoat bluecoat whitecoat greencoat prussian union continental musketeer roman hoplite knight samurai viking mongol ottoman`. Free text ("Carthaginian") maps to the nearest preset anywhere a faction is taken. |

## Atmosphere and idle life

Nothing in a reel may stand still for 0.3 s. Out of the box a landscape already moves: handheld sway and a slow
push-in on the camera, clouds drifting, cloud shadows sliding over the field, wind in the foreground grass, men
breathing in the ranks. Indoors the candle light breathes. Add more on top:

| Call | Does |
|---|---|
| `S.haze({ n, opacity, y, spread })` | Drifting dust and smoke bands across the field. |
| `S.smoke({ x, y, size, n, life, at, burst, dir: [dx, dy], speed, wind, color, opacity, dark, until, layer })` | A rising column (default) or a one-shot `burst` at `at` (a volley along a line, a shell landing). |
| `S.fire({ x, y, size, at, glow, smoke })` | Flames with a glow (and dark smoke unless `smoke: false`). |
| `S.weather("snow" or "rain" or "ash", { n })` | Falling weather over the whole frame. |
| `S.flicker({ x, y, amount, color })` | Light that breathes over the frame (a campfire at night, a burning town). |
| `S.cloudShadows({ n, opacity, speed })`, `S.grass({ y, n, h, x0, x1, wind })` | More shade patches or grass tufts (a second row of grass higher up the field, for example). |

## Battle map

```js
S.desk();                                                     // the wood desk behind it (after S.scene(root, { bare: true }))
const map = S.battleMap({ x: 60, y: 700, w: 900, h: 860, title: "Cannae", at: 0, terrain: { river: true, hills: true, forest: true, coast: false, towns: [{ name: "Canusium", fx: 0.3, fy: 0.84 }] } });
const u = map.unit({ faction: "roman", fx: 0.5, fy: 0.3, kind: "infantry", label: "Legions", at: S.at("Romans") });   // kind: infantry cavalry artillery
u.move(S.at("pushed"), 1.4, 0, 0.18);                         // dfx, dfy in map fractions
map.arrow({ faction: "Carthaginian", from: [0.18, 0.6], via: [0.08, 0.36], to: [0.4, 0.42], at: S.at("closed"), dur: 1.2, unit: u, dashed: false, blunt: false, width: 30 });
map.line({ faction: "roman", pts: [[0.2, 0.4], [0.5, 0.42], [0.8, 0.4]], at: 0.5 });   // a held front
map.clash(0.5, 0.44, S.at("trap"), "Carthaginian");           // a burst where they meet
S.manoeuvre(map, "pincer", { attacker: "roman", defender: "hoplite", at: S.at("closed") });   // a whole classic manoeuvre in one call
```

`map.at(fx, fy)` is a map point in world px; `map.rect` frames it for `S.camera.focus`. Manoeuvres: `frontal
flank-left flank-right pincer feigned-retreat envelopment breakthrough defend`. On a portrait reel the town names
and unit labels are drawn at least 44 px tall; keep towns away from the map's right edge (fx 0.75 or less) so the
label stays inside the safe area.

## Screen overlays (on top, not moved by the camera)

| Call | Does |
|---|---|
| `S.banner(text, { at, end, pos: "top" or "center" or "bottom", y, sub, color: "dark" or "red" or "blue", size, slam })` | Cream parchment banner, big dark serif caps (up to 3 lines on a portrait reel). Returns `{ x, y, w, h }`. |
| `S.versus({ count, label, faction }, { count, label, faction }, { at, end, pos, y, countDur })` | "50,000 VS 86,000" plaques that count up; stacked on a portrait reel. Returns `{ plaques, medal, bottom }`: place what follows below `bottom`. |
| `S.lowerThird(place, { sub, at, end, align: "left" or "center" or "right", pos: "top", y, size })` | Parchment place/date strip with a gold rule. Bottom of the safe area unless `pos: "top"`. |
| `S.quote(text, { author, at, end, authorAt, size })` | Large italic quotation; each word lights up as it is spoken. Pair with `S.dim`. |
| `S.caption(text, { at, end, size, y, cx, maxW, pos: "top" })` | Italic caption on a dark band. |
| `S.titleCard(title, { kicker, sub, date, at, titleAt, end })` | Chapter title: gold kicker, big banner, italic subtitle, date. |

All overlay text on a portrait reel is at least 44 px; long text shrinks and wraps to fit, never past the safe area.

## Low-level paint (rarely needed)

`S.draw = { path, rect, circle, ellipse, line, group }` (SVG into a layer group, e.g. `S.draw.rect(S.layer("ground").g, x, y, w, h, fill)`),
`S.gradients.linear(defs, stops)`, `S.dabs`, `S.ridge(g, x0, x1, y, amp, bottom, fill, rand)`, `S.tree`, `S.forest`,
`S.fortress(g, x, y, w, h, { towers, roofs, gate, stone }, rand)`, `S.town`, `S.camp`, `S.windmill` (given a layer group
they paint into that layer's canvas with the oil pass), `S.oil.pass / glaze / parchment / varnish`, colour helpers
`S.mix(a, b, p)`, `S.shade(hex, -0.3..0.3)`, `S.rgba(hex, a)`, raw figure markup `S.soldierMarkup`, `S.horseMarkup`,
`S.hatMarkup`, `S.faceMarkup`. Seeded randomness: `V.makeRand(seed)` (never `Math.random`).

## Engine templates

`S.render(id, root, props)` runs one of the engine's own scene functions (`S.templates`). They exist for the engine's
fallback; a reel's plan never names one, and a custom shot is always better.

## Opening (`enter`)

The first scene of a reel opens on its built picture: frame 0 shows the scene as it is at 1 s, then it runs at three-quarter
speed until 4 s (so cues in the first 4 s land up to 1 s early). `V.enter` is that hold in seconds (0 otherwise).
Build the first shot so its subject is already on screen at 1 s, and give it plenty of motion in the first 4 s.

## Checklist before you render

- Every cue is `S.at("word")` on a word of this scene's narration; `kit scene check` reports errors.
- The subject sits in the action band, text in the title or info band; nothing readable outside x 60..960, y 250..1620.
- Sizes come from `S.field()` / `S.sizeAt()`, so near men are big and far men small.
- Something big happens on the key word (a volley, a charge, a banner, an arrow), and the camera moves at least once.
- No real logos, no portraits of real people, no gore, no em or en dashes in text.
