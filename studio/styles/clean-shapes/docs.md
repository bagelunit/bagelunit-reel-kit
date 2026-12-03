# Clean Shapes - drawing API (`S` in shot code)

A rich clean-shapes illustration engine: procedural SVG worlds, illustrations, round bird mascots,
liquid shape morphs, particles and zooms through scales. Everything moves and every property is a
pure function of time, so frames can be drawn in any order. A shot file is the body of
`function scene(V, S, root)`; read `SKILL.md` (art direction) first, start from
`starter/01-intro.js` and borrow from `examples/` (listed in `examples/README.md`).

## Coordinates

All engine sizes and positions are **design units (du)**: the short side of the frame is 1080 du,
so on a 1080 x 1920 reel 1 du is 1 px. `ctx.W x ctx.H` is 1080 x 1920 (9:16), 1920 x 1080 (16:9)
or 1080 x 1080 (1:1). (0, 0) is the top-left. Never multiply by `V.unit` for engine calls.

- `ctx.safe = { x, y, w, h, r, b, cx, cy }`: where everything the viewer must read goes. On a tall
  frame it is x 60 to 960, y 250 to about 1594 (clear of the platforms' buttons and caption bar);
  its centre `cx` is 510, not 540.
- `ctx.inner`: the safe area minus room for the camera drift (56 du at the sides, 64 at top and
  bottom). Keep world things (illustrations, creatures, morphs) inside it.
- Text (`S.say`, `S.tag`, `S.bigNumber`, `S.bubble`) defaults to `x: ctx.safe.cx` and is nudged
  back inside the safe area if it would cross an edge (`clamp: false` turns that off).

## Skeleton

```js
const ctx = S.scene(root, { world: "dusk" });          // backdrop + camera + layers + text layer
const sa = ctx.safe;
const tVolc = S.when("volcanoes"), tMagma = S.when("magma");   // spoken-word times (minus 0.15 s)
const size = 700, gy = ctx.groundY(sa.cx);
S.illus("volcano", { x: sa.cx, y: gy - 0.47 * size + 12, size, erupt: tMagma });   // there from frame 0
S.say(ctx, "How *volcanoes* work", { y: sa.y + 95, size: 116, at: tVolc - 0.1 });
S.burst(ctx, sa.cx, gy - 0.72 * size, tMagma + 0.1, { radius: 300 });
ctx.cam.to(tMagma, { y: ctx.cy + 70, z: 1.07 }, 0.9, "outBack");                  // punch in on the word
S.creature("pip", { x: ctx.inner.x + 120, y: sa.y + 560, size: 190, look: [0.9, 0.6] })
  .enter(0.15, "drop").feel("wow", tMagma + 0.2);
```

Never use CSS transitions, timers, `Math.random` or `Date`: use `V.makeRand(seed)`.

## Timing: `S.when(phrase, frac?, after?)`

Returns when `phrase` is spoken (its first word's start minus 0.15 s), searching from `after`.
Prefer it to `V.at`: if the word is not in this shot's narration it lands at `frac` of the shot
(default 0.3) **and reports an error** (`kit scene check` lists it), where `V.at` silently falls
back to an estimate or to 0. Entrances need about 0.4 to 0.6 s, so `S.when` is already the right
start for a pop. `S.syncTimes(words, { lead })` returns ordered start times for a list of words
(missing ones spread evenly).

## `S.scene(root, opts)` returns ctx

opts: `world` (below), `drift` (camera float in du, default 24; 0 locks it), `ambient` (world life:
0 off, 1 default, up to 3), `seed`.

| world | look | ambient life |
| --- | --- | --- |
| `space` | deep violet cosmos, nebula glows, twinkling stars | breathing nebulae, dust, shooting streaks |
| `sky` | bright day, sun, layered hills with trees (has ground) | sailing clouds, birds, breathing light |
| `dusk` | purple to peach sunset, low sun, mountains (has ground) | pink clouds, birds, breathing sun glow |
| `night` | indigo night, moon, lit city skylines | flickering windows, shooting streaks |
| `micro` | teal liquid, out-of-focus cells | drifting glows, bubbles, plankton |
| `body` | warm red interior, blood cells | flowing cells, a slow heartbeat glow |
| `ocean` | underwater blue, light rays, sandy floor | swaying rays and weeds, bubbles |
| `studio` | indigo stage with turning rings: data and numbers | floating confetti shapes, breathing lights |
| `none` | nothing (for `S.zoomThrough`, which paints its own worlds) | none |

Aliases: `meadow`/`day`/`nature` (sky), `cosmos`/`galaxy` (space), `underwater`/`sea` (ocean),
`city` (night), `cells` (micro), `blood` (body), `data` (studio), `sunset` (dusk). Unknown names
use `studio`.

ctx fields: `W, H, cx, cy, safe, inner, portrait, square, landscape, tone ("light"|"dark"),
horizon, groundY(x)` (only `sky` and `dusk`, else null: the y of the ground surface at x),
`worldName`, `root`, and the layers (SVG `<g>`): `bg` (static), `far` (parallax 0.25), `mid`
(0.6), `world` (1, the default parent), `front` (1.15), `fx` (particles); `ui` (HTML text layer,
no camera), `defs`, `svg`, and `cam`, the camera:

```js
ctx.cam.to(t, { x, y, z }, dur = 1.2, ease = "inOut");   // pan/zoom (zoom interpolates in log space)
ctx.cam.push = 0.035;   // slow push-in across the shot (default); ctx.cam.breathe = 0.014 (zoom wave)
ctx.cam.drift = 24;     // elliptical float in du (default); 0 locks the camera
```

Camera x/y are the world point at the frame centre (default `W/2, H/2`), z = zoom (1). Keyframes
chain: `to` from the previous keyframe's values.

## Actors

Everything returned by `S.illus`, `S.creature`, `S.morph`, `S.say`, `S.tag`, `S.bigNumber`,
`S.bubble` and `S.actor` is an actor. Chainable; times in seconds; all motion composes.

| Method | Effect |
| --- | --- |
| `.at(x, y)` `.size(s)` `.rot(deg)` `.alpha(o)` | base placement (`size` is a scale factor; illustrations are 200 du at 1) |
| `.enter(t, kind?, dur?)` | `pop` (elastic, default) `grow` `rise` `drop` (bounces in from above) `slide-left` `slide-right` `spin` `fade` |
| `.pop(t)` | same as `.enter(t, "pop")` |
| `.exit(t, kind?, dur?)` | `shrink` (default) or `fade` |
| `.float(amp=10, period=3.4, rotAmp=2)` | organic bob and sway (replaces the default float) |
| `.spin(degPerSec)` `.pulse(amt, period)` | continuous rotation / breathing scale |
| `.to(t, { x, y, s, r, o }, dur=0.8, ease="inOut")` | keyframed move (s = scale). Eases: `pop outBack outCubic out inOut inCubic outExpo bounce linear` |
| `.along(connector, t, dur, ease?)` | travel along an `S.connector` path (or anything with `point(q)`) |
| `.hook(fn(t, state))` | extra per-frame logic (pure in t; `state` has x, y, s, r, o you may change) |
| `.radius()` | current radius in du (illustrations, creatures) |

**Idle life by default:** illustrations float gently (one standing on a `sky`/`dusk` ground line
breathes instead, `pulse`), morphs float, headlines, tags, numbers and bubbles bob a little.
Pass `float: false` in the options to keep one still. Calling `.float()` replaces the default.

`S.actor(node)` wraps any SVG element you drew (draw it centred on 0, 0); `S.actor(el, true)` for
an HTML element you put in `ctx.ui`.

## Illustrations: `S.illus(name, opts)`

opts: `{ x, y, size (diameter du, default 200), color, color2, parent (default ctx.world),
shadow: "glow"|"long"|"ground"|"none" (auto by world), seed, face (bacteria/virus/drop/sun/cloud),
float }`. Each illustration animates itself (earth rotates, galaxy spins, DNA twists, flames
flicker, clocks tick, lava flows, smoke rises). An illustration's base is `actor.bottom / 200 x size`
below its centre (0.47 for `mountain` and `volcano`, 0.5 for most others), which is how you stand it
on `ctx.groundY(x)`. `S.illusNames()` lists them all.

- **Cosmos:** `planet` (opts `ring`, `color`, `color2`), `saturn`, `gasgiant`, `mars`, `earth`, `moon`, `sun`, `star`, `galaxy`, `blackhole`, `rocket`, `satellite`
- **Micro and life:** `cell`, `bacteria`, `virus`, `dna`, `molecule` (opt `atoms` 2 to 6), `atom`, `neuron`, `body` (opt `highlight`: brain, heart, lungs, stomach, gut), `brain`, `heart`, `pill`, `tree` (`fruit`), `sprout`, `flower`, `fish`, `people`
- **World and things:** `city`, `house`, `factory`, `mountain`, `volcano` (opt `erupt`: time the lava fountain starts; `calm: true` for no smoke), `cloud` (`rain`), `wave`, `drop`, `flame`, `bolt`, `bulb`, `gear`, `clock` (`speed`), `blast`, `coin` (`symbol`), `cash`, `book`, `laptop`, `chip`, `magnet`, `trophy`
- **Aliases:** `jupiter` (gasgiant), `globe`/`world` (earth), `lightbulb`/`idea` (bulb), `money` (cash), `dollar` (coin), `fire` (flame), `lightning` (bolt), `water` (drop), `person`/`crowd` (people), `building` (city), `microbe`/`germ` (bacteria), `computer` (laptop), `cpu` (chip), `award` (trophy), `time` (clock), `plant` (sprout), `lava`/`eruption`/`magma` (volcano), `explosion` (blast), `ocean`/`sea` (wave).
- Unknown names draw a shaded orb; when the name is one of `S.shapes` (for example `shield`, `crown`) the orb carries that shape in white, otherwise a sparkle.

`S.defineIllus(name, (g, o, rand) => { ...draw into g centred at 0,0, radius about 100...; return { r, bottom, anim(t), glow } })`
registers your own (`bottom` = local y of its base, `glow: true` skips the automatic glow).
Building blocks: `S.svgEl(tag, attrs, parent)`, `S.ball(parent, r, color)` (shaded sphere),
`S.fvGrad(color)` (lit gradient fill), `S.fvGlow(color, alpha)` (radial glow fill),
`S.shade(c, p)` / `S.tint(c, p)` / `S.mix(a, b, p)`, `S.smoothPath(points)`, `S.sparkleD(r)`,
`S.heartD(scale)`, `S.starD(r1, r2, n)`, `S.cloudD(w)`, `S.cuteFace(g, x, y, s)`.

## Recurring cast: `S.creature(name, opts)`

Round bird mascots, identical in every shot: **`pip`** (sunny yellow chick, curly tuft), **`nova`**
(teal bird, pink crest), **`momo`** (violet owl), **`zib`** (mint jelly blob with a glowing antenna,
the micro-world guide). Unknown names use `pip`.
opts: `{ x, y, size (default 200, the body diameter), parent, look: [dx, dy] (-1 to 1),
talk: true | false | [from, to], color }`. The feet are 0.53 x size below the centre.

They blink, breathe, flutter and **talk automatically while words are spoken**; give each speaker
its own `talk: [from, to]` window in a dialogue. Methods (plus every actor method):

| Method | Effect |
| --- | --- |
| `.feel(expr, t)` | `neutral` `happy` `wow` `think` `sad` `excited` (bouncing and flapping) |
| `.look(dx, dy, t)` | pupils glance (-1 to 1) |
| `.wave(t, dur=1.6)` | waves a wing |
| `.hop(t, n=1)` | hops n times |
| `.talk(false)` | silence (a listener) |

`S.mini(parent, color, variant)` draws a cheap static mini creature (crowds); returns a `<g>` of
radius about 40 (wrap it with `S.actor` to move it).

## Speech bubbles: `S.bubble(ctx, text, opts)`

A white rounded card with a tail toward the speaker. opts: `{ from (a creature or [x, y]), x, y,
at, until (it shrinks away), size (52), maxWidth, maxLines (3), color, em }`. Without `x, y` it
sits above the speaker. Keep bubbles to 8 words; `*word*` is coloured.

## Morphing: `S.morph(steps, opts)`

`steps: [{ shape, color, at }]`: the silhouette liquid-morphs (matched outlines, slight swirl,
colour blend, squash on arrival) to each shape at its `at` time. opts: `{ x, y, size (300), dur
(0.75), face, float }`. Shapes (`S.shapes`): `circle blob star sparkle heart drop leaf cloud hexagon
triangle square bolt moon flower gear house arrow person tree bulb planet rocket brain virus cell
shield crown fish`. `S.shapePath(name, scale)` returns a static path `d`. Empty steps draw a circle.
**Match-cut:** morph from a shape matching the outgoing illustration (`circle` for a planet) while
`illus.exit()` hides it, then pop the next illustration as the morph lands.

## Zoom through scales: `S.zoomThrough(ctx, levels, opts)`

`levels: [{ illus, label, world, color, size (share of the short side, 0.52), focus: [x, y] }]`,
outermost first (up to 6). Each next world opens as a wobbly liquid portal inside the previous
hero while the camera keeps zooming. `focus` is the point (in the hero's 200-du box) the dive goes
into. opts: `{ times: [start of each dive], dur (1.6), K (scale step, 7) }`; start a dive about a
second before its word. Use a ctx with `world: "none"`. Returns `{ z(t), level(t), times, K,
levels: [{ g, inner, hero }] }`. Put labels on `ctx.ui` (tags) and creatures on `ctx.world`.

## Particles and effects

- `S.particles(ctx, { kind, count, colors, speed, size, dir (deg), area: {x, y, w, h}, parent, opacity })`:
  kinds `dust stars bubbles sparks snow cells confetti`; they stream endlessly (wrap around). Returns
  the update function. To show particles for part of a shot, give them `parent: S.svgEl("g", null, ctx.fx)`
  and switch that group's display with `S.onT`.
- `S.burst(ctx, x, y, t, { radius, count, size, colors, parent })`: ring and sparkles exploding outward.
- `S.connector(ctx, x1, y1, x2, y2, { at, dur, bend, color, width, dash, head, parent })`: a dotted
  curve that draws itself; returns `{ path, d, g, mid, point(q), len, exit(t) }`. Move something along
  it with `actor.along(conn, at, dur)`.

## Friendly type (HTML layer, design-unit positions, centre-anchored)

- `S.say(ctx, text, { x, y, at, size (96), maxWidth, maxLines (3), em, color, shadow, outline,
  stagger, sync, weight, align, lineHeight, wordGap, float, clamp })`: heavy white headline, words pop
  in with an elastic overshoot; `*word*` turns yellow; `sync: true` pops each word when it is spoken;
  `outline: true` adds a navy outline for light backgrounds. Returns an actor with `w, h, size, lines`.
- `S.tag(ctx, text, { x, y, at, color, size (48), maxWidth, maxLines (2), tone: "solid" | "light" |
  "dark", enter, float, em, clamp })`: a rounded label pill with a colour dot. On a solid pill the
  emphasis colour is chosen to contrast with the pill. Returns an actor with `w, h`.
- `S.bigNumber(ctx, { value, from, prefix, suffix, decimals, at, dur, size (260), x, y, color,
  maxWidth, float, clamp })`: a giant counting number; word suffixes longer than two letters
  (`" million"`) are set smaller and white. It shrinks to fit `maxWidth` (default the safe width).

Text never shrinks below 44 px to fit: it takes up to two extra lines first. All of these return
actors (move with `.to`, hide with `.exit`).

## Layout helpers

- `S.grid(box, n, cols)` returns `[{ x, y, w, h }]`: centres of n cells in rows of `cols` inside
  `box` (default `ctx.inner`), the last row centred. For crowds, rows of icons and lists.
- `S.measureBlock(text, { size, maxWidth, maxLines, weight })` returns `{ w, h, size, lines }`;
  `S.measureText(text, size, weight)` one line's width. `S.safe()` is the safe area.

## Helpers

`S.onT(fn(t))` adds a per-frame function (pure in t); `S.palette` (`ink night deep violet lilac pink
rose coral orange sun cream mint green leaf teal aqua sky blue navy white brown sand grey red gold
yellow purple`): palette names work anywhere a colour is accepted; `S.colorOf(c, fallback)`;
`S.cast`, `S.worlds`, `S.illusNames()`, `S.worldFor(illusName)`. `S.inspect(t)` returns the screen
boxes of titles, labels, numbers, illustrations and creatures for the kit's safe-area check
(particles and items inside a zoom are left out). `S.flush()` reports an entrance that is still
running when the shot ends.

## Never still

The kit's QA compares the picture every 0.1 s and flags any 0.3 s where the whole frame barely
changes. Small bobs alone do not pass it; big moving shapes do. The engine gives you a floating
camera, ambient world life and idle floats; on top of that:

- Give every key word a beat (pop, morph, burst, `ctx.cam.to` punch-in, creature reaction).
- Keep the hero large: its float and the camera drift move a lot of pixels.
- A shot that must be calm can lower `ambient` or `drift`, but then add your own motion.
- Check with `kit render` and `kit qa` (the `motion` line).

## Engine notes

- **Square and wide frames** work with the same calls; `ctx.portrait`, `ctx.square` and
  `ctx.landscape` tell you which one you are in. Reels are tall.
- **Shadows (auto):** in `sky`/`dusk` an illustration whose base is near `ctx.groundY` gets a ground
  shadow, anything floating gets a soft glow; other worlds get a coloured glow.
- The engine's internal scene functions (`S.templates`, `S.render`) are not for reels: every shot is
  your own code. When a shot throws, `S.fallback` draws a simple picture so the render goes on, and the
  error is in `__scene.errors`.

## Opening (`enter`, every style)

A scene option, not a shot call. `"enter": "none"` makes the scene open on its built picture: frame
0 already shows the subject and the title instead of an empty build-in, so a reel's hook frame is
never blank. Frame 0 shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets the
real clock at 4 s, so the opening never stands still, and after that time is untouched, so the voice
and the word cues stay in sync (a cue in the first 4 s lands up to 1 s early). A number sets that
start point in seconds (0 to 3). In shot code `V.enter` is the hold in seconds (0 for a normal
build-in). Use it on the first scene of a reel; later scenes keep their build-in, which reads as the
cut. Either way, put the hero on screen from frame 0 in a reel's first shot.
