# Deep Zoom - drawing API (`S` in shot code)

A small 3D renderer drawn to one Canvas 2D per scene: a perspective camera, meshes and sphere impostors with real
shading (key, rim, fill, specular, fresnel, studio reflections for metal), depth of field, bokeh dust, studio haze, film
grain and a vignette, plus a 2D overlay for labels and type. Every frame is repainted from t, so any seek gives the same
pixels. No libraries, no WebGL.

Every reel is custom shot code: each scene file is the body of `function scene(V, S, root)`. Start from
`starter/01-intro.js` and borrow techniques from `examples/` (listed in `examples/SHOTS.md`: a scale dive, a molecule with
partial charges, a crystal surface with a moving prop). Read `SKILL.md` first for the look.

## Units, frame and safe area

- **World units** for 3D: objects are about 1 unit in radius. Y is up. Lattices and molecules are in angstroms times a
  scale (see `S.lattice`).
- **Pixels** for the overlay: `ctx.W x ctx.H` is 1080x1920 for a reel (also 1920x1080 or 1080x1080). `S.u(px)` scales a
  1080-based size (1 in the main formats).
- **Safe area** `ctx.safe = { x0, y0, x1, y1, w, h, cx, cy }`. Portrait: x 60 to 960, y 250 to 1450. The kit's zone runs
  to y 1620; the style stops at 1450 so the post caption never covers a label. Keep every word inside it; `S.label`,
  `S.text` with a target and `S.source` clamp themselves, `S.say`, `S.lowerThird` and `S.number` are placed in it.
- **Text size**: in portrait no text is set or shrunk below 40 px (a long line wraps instead). Defaults: headline 96,
  lower-third title 88, label 44 (sub 40), kicker 42, `S.text` 44, source 40. `tiny: true` on `S.text` opts out (fine
  print nobody needs to read).
- **Times** are seconds from the scene start. Cue on spoken words: `S.when("word", frac)` returns when the word is
  spoken, else `frac` of the scene, and reports a word that is not in the narration at all (a typo shows up in `kit scene
  check`). `V.at("word")` also works but silently returns 0 for a missing word.

## Skeleton (portrait)

```js
var ctx = S.scene(root, {});                               // canvas, main view, camera; dust, haze and grain are on
ctx.view.reflect = true;                                    // glossy floor mirrors nodes marked .reflect
var title = S.say("Why is ice *slippery*?", { at: 0.15 }); // text first...
var R = ctx.regions({ head: title });                       // ...then frame the subject in what is left (R.hero)
var cube = ctx.add(S.object("ice-cube", { material: "ice" }));
cube.reflect = true; cube.shadow = true; cube.subject = true;
cube.spin(12).float(0.03).enter(0, "rise", 2.2);
ctx.view.floor = cube.lo - 0.03;
ctx.camera.set({ pitch: 13, yaw: -12, fov: 28 });
S.frameSubject(ctx.camera, cube.r, R.hero, 0.7);
ctx.camera.move("push-in", { from: 0, to: V.duration });
S.label("Frozen water", { target: cube, offset: [0, cube.top, 0], at: S.when("frozen", 0.3) });
```

No timers, no `Math.random` (use `V.makeRand(seed)`), no CSS animation. Everything is drawn by the engine.

## `S.scene(root, opts)` -> ctx

Clears `root`, makes the canvas and the main view. opts: `floor` (world y of the studio floor, or null for none), `dof`
(depth of field for sphere impostors, 0 = off), `camera` (initial camera parameters), `grain` (0 to 2, default 1),
`vignette` (default true), `haze` (studio air: two soft spill beams that drift and breathe; 0 off, default 1, up to 2),
`dust` (false, or `{ count, alpha, aperture, seed }`), `transitions` (default true: a 0.45 s push-through and light sweep
at the start and a soft sweep in the last 0.4 s; false for stills).

ctx: `W, H, safe, regions(o), view, camera, add(node), portrait, landscape, square, stage`.

`ctx.view` has `floor`, `reflect` (true or an alpha, default 0.26), `dof`, `alpha` (number or `fn(t)`), `rect`, `clip`,
`floorGlow`, `add(node)`. `S.view({ rect, clip, camera, floor, dof, alpha, order })` adds another view (split screens,
layers); its camera is `view.cam`.

## Layout: `S.regions(o)` / `ctx.regions(o)`

Cuts the safe area into `{ head, hero, foot, safe, full }`, each `{ x, y, w, h, cx, cy }`. `o.head`: a pixel height, or
the overlay returned by `S.say` / `S.text` / `S.number` (its box decides the band). `o.foot`: a pixel height or the
overlay from `S.lowerThird`. `o.gap` (36). Make the text first, then frame the subject in `R.hero`:
`S.frameSubject(ctx.camera, node.r, R.hero, 0.7)`, `S.dive(levels, { center: [R.hero.cx, R.hero.cy] })`.

## Camera (`ctx.camera`, `S.camera(view)`)

Orbit parameters: `target [x, y, z]`, `dist`, `yaw`, `pitch`, `roll` (degrees), `fov` (degrees, default 30), `sx`, `sy`
(screen offset of the target as a fraction of the view).

| Method | Effect |
|---|---|
| `.set(params)` | Base state |
| `.to(t, params, dur = 1.6, ease = "sine")` | Keyed move; distance interpolates in log space |
| `.move(kind, { from, to, amount, ease })` | Preset over a time span: `orbit`, `push-in`, `pull-out`, `dolly-left`, `dolly-right`, `rise`. Default ease `glide` (never at rest at its start) |
| `.drift({ yaw, pitch, roll, dist, sway, period, until })` | Continuous motion per second (`sway` = degrees of yaw oscillation over `period` s). One drift per camera: a later call replaces it (`push-in` and `pull-out` set a small yaw drift) |
| `.hook(fn(t, state))` | Edit the state each frame (pure in t) |
| `.state(t)`, `.moving(t)` | Read the state; true during large keyed moves |
| `.life` | Continuous life on top of everything: `{ push: 0.08, yaw: 7, pitch: 1.2, float: 1 }` by default (an 8 % push and a 7 degree yaw sweep across the scene, a breathing pitch, and a slow slider-like float of the frame). Set your own object before framing, or `false` for a locked-off camera |

`S.frameSubject(cam, R, region, fill = 0.8, rect)` places a sphere of radius R at the target so it fills `fill` of the
region's short side, centred in it (region defaults to `S.regions().hero`). It frames the camera's base distance: a
`push-in` adds about 11 % by the end and the life push 8 %, so use 0.7 with a push-in. In portrait the fill is capped so
the subject stays inside the safe area at the end of the life push.
`S.frameBox(cam, hw, hh, region, fill = 0.92)` fits a box of half extents seen by the camera (use `S.boxView(hx, hy, hz,
yaw, pitch)` for a box's half extents at that view) - for lattices and other wide structures.

Eases (`S.ease`): `linear out in inOut sine outSine quart outQuart expo inOutExpo glide`. None overshoot.

## Nodes

Every 3D thing is a node. Methods (chainable unless noted):

| Method | Effect |
|---|---|
| `.to(t, { pos, rot, scale, opacity }, dur = 1, ease = "inOut")` | Keyed transform (rot in degrees, scale a number or [x, y, z]); chain several for a path. `dur` 0 sets a value |
| `.enter(t, kind = "rise", dur = 0.9)` | `rise` (fade in from slightly below), `fade`, `grow` (from 82 %) |
| `.exit(t, dur = 0.8)` | Fade out |
| `.spin(degPerSec, axis = "y")` | Continuous rotation. `skate-blade`, `boot-sole` and `snowflake` sway instead of turning edge-on |
| `.float(amp = 0.035, period = 6.5)` | Slow hover (amp = fraction of the radius) with a gentle tilt sway, for a subject that should live without a turntable |
| `.hook(fn(t, state, node))` | Edit pos / rot / scale / op each frame |
| `.add(child)` | Parent a node (returns the child) |
| `.point(t, local)` | World position of a local point (returns [x, y, z]) |
| `.screen(t)` | `{ x, y, r, z, a }`: screen centre and projected radius |

Flags: `.subject` (reported by `S.inspect`, so the safe-area check sees it), `.shadow` (contact shadow on the floor),
`.reflect` (mirrored in a glossy floor when the view has `reflect`), `.label`, `.r` (bounding radius).
`S.vec` has `add sub mul dot cross len norm lerp` for `[x, y, z]` targets.

## Materials

`ice`, `glass`, `water` (translucent: fresnel, bright edges, caustic crescent), `metal` (studio reflections), `matte`,
`rubber`. Any material takes a `color` (hex or palette name: `ice coral gold text muted pearl steel slate graphite
white`). Atoms use a glossy ceramic `gloss`. `S.materials` lists them.

## `S.mesh(kind, opts)` primitives

Kinds: `sphere`, `drop` (impostors with per-pixel shading and baked bloom; `radius`), `box`, `rbox` (bevelled; `dims [w,
h, d]`, `bevel`), `cylinder` (`radius`, `height`, `segments`), `hexprism`, `disc`, `plane` (`dims [w, d]`, two-sided),
`cone`, `crystal` (hexagonal column with pointed ends; `radius`, `height`, `tip`), `gem` (brilliant cut), `bond` (a shaded
stick `from` [x, y, z] `to` [x, y, z], `radius`). Common opts: `material`, `color`, `pos`, `rot`, `scale`, `opacity`.

## `S.object(name, opts)`

Named studio objects (radius about 1): `ice-cube` (bevelled, inner bubbles and a frosted core), `glass-cube`, `sphere`,
`drop`, `crystal`, `gem`, `coin` (engraved rings and a hexagon), `cylinder`, `skate-blade` (steel blade in a dark
holder), `boot-sole` (rubber sole with treads), `snowflake` (six branched arms). opts: `material`, `color`, `pos`, `rot`,
`scale`, `rest` (rest tilt in degrees, applied under the spin), `seed`. Returns a node with `r`, `top` (height of the top
on the spin axis, for labels) and `lo` (lowest point, for the floor: `ctx.view.floor = node.lo - 0.03`; times `scale`
when scaled). `S.objects` lists the names.

## `S.lattice(opts)` - hexagonal ice

Ball-and-stick water molecules in ice Ih bilayers; every oxygen has four neighbours and two hydrogens (ice rules),
hydrogen bonds are dashed ice-blue lines. opts: `layers` (1 to 5 bilayers, default 3), `radius` (patch radius in hexagon
cells, default 2.6), `scale` (world units per angstrom, default 0.28), `highlight` (`top` | `bottom`), `disorder` (0 to 1),
`disorderAt` (s), `disorderLayers`, `disorderDur`, `buildFrom` / `buildTo` (molecules appear layer by layer, bottom
first), `hbonds` (default true), `dof`, `oxygenRadius`, `hydrogenRadius`, `seed`, plus node opts. Returns a node with
`.anchor(name)` -> `fn(t)` world point for `molecule`, `oxygen`, `hydrogen`, `bond`, `hydrogen-bond`, `top-layer`,
`bottom-layer`, `surface`, `liquid-layer`; and `topY`, `bottomY`, `radiusXZ` (world units). Frame it with `S.frameBox`
(see `examples/surface-layer.js`).

## `S.molecule(opts)`

opts: `preset` (`water`, `carbon-dioxide`, `methane`, `ammonia`, `oxygen`, `hydrogen`) or `atoms` (`[{ element, x, y, z }]`
in angstroms; without coordinates the first atom is the centre and the rest are placed around it; an empty list gives
water), `bonds` (`[[i, j]]`, default by distance), `atomScale`, `bondRadius`, `vibrate` (default 1), `dof`, plus node
opts. Returns a node with `atoms` (`[{ el, p, r }]`; water is O, H, H), `bonds`, `atomWorld(t, i)`. Set `mol.charge =
function (t) { return 0..1; }` to show partial-charge glows (coral on O, N, F, Cl; ice on H). Label the charges with
`S.text("\u03b4\u2212", { target, upper: false, color: "coral" })` (see `examples/molecule-charges.js`).

## `S.particles(opts)`

Many small glossy spheres or tiny water molecules. opts: `behaviour` (`roll`, `jitter`, `flow`, `settle`, `scatter`),
`at` (when the behaviour starts or speeds up), `particle` (`sphere` | `water`), `count` (6 to 260), `radius`, `extent`
(half width of the field), `material`, `color`, `dof`, `seed`, plus node opts. Returns a node with `.anchorAt(which)` for
`particles`, `surface`, `left`, `right`, `top`.

## Subatomic levels

`S.atom()` (a stippled electron cloud around a bright nucleus), `S.nucleus()` (16 packed nucleons, protons warm, neutrons
grey), `S.quarks()` (a glassy proton with three quarks and flux tubes). All are nodes of radius about 1.

## `S.dive(levels, opts)` - the scale dive

`levels`: `[{ kind, object, material, label, note, keyword }]`, outermost first; kinds `object`, `crystal-lattice`,
`molecule`, `atom`, `nucleus`, `quarks`, `surface-layer` (2 to 6 levels; fewer are padded). Each level gets its own view
and camera; the camera dives into the focus point of the current level while the next one grows from it, with a soft
flash, streaming dust and light streaks. Each level lands on its `keyword` (else its label's words, else an even
spread). opts: `reverse` (zoom out, innermost first), `center` ([x, y] screen point; portrait default the middle of the
safe area), `fill` (0.6), `K` (scale step per level, 6), `dur` (dive length, 2.1 s), `times` (arrival times), `rect`.
Returns `{ levels, lands, arrive, trans, visit, s(t), sv(t), n, reverse }`: `visit[j]` is the level index visited j-th,
`arrive[j]` when it settles, `trans[j]` the dive length into it. The dive draws no text: add one `S.lowerThird` per level
(see `examples/dive-down.js`).

## Type, labels and sources (2D overlay)

All type is **bold documentary caps**: heavy upper case in white (display 900, labels 800, body 700; a lighter weight
you pass is raised to these), tight tracking at large sizes and readable tracking at small ones. Emphasis is size and
weight, never colour: in a headline or title, `*words*` in asterisks become the bigger, heaviest line of the block and
the rest is set smaller around it. Lines build in with a left-to-right wipe and a short slide. No accent lines or bars
are ever drawn next to text. `upper: false` keeps case (symbols like the partial charge signs).

**Synced text.** `sync: true` on `S.say`, `S.lowerThird` (its title) and `S.text` builds the block word by word as the
voice says each word (a word the voice does not say nearby lands a beat after the one before). Write the on-screen words
as they are spoken ("Almost *liquid*" for "...almost liquid...").

- `S.label(text, opts)`: a dot on the target, a fine leader line with one elbow, then the text in bold caps and an
  optional `sub` line (ice blue) or `kicker` line above. opts: `target` (a node, `[x, y, z]`, or `fn(t)` -> world point),
  `view`, `offset` (local point on a node target), `edge` ([fx, fy] point on the node's screen circle), or fixed `x, y`;
  `at`, `until`, `side` (`auto` | `left` | `right`), `dir` (`up` | `down`), `len`, `stem` (vertical leader, text centred
  above: best on a big round subject), `line` (false = no leader), `size`, `maxWidth`, `upper`, `color`, `subColor`,
  `restAt`. Labels are kept in the safe area and pushed apart when they would overlap; a label pushed back over its
  subject means it needs `stem`, a shorter text or a point on the subject's edge as target.
- `S.say(text, opts)`: the one headline (heavy caps; `*words*` become the big line), centred at the top of the safe area.
  opts: `x, y` (top), `align`, `valign` (`top` | `middle` | `bottom`), `size`, `maxWidth`, `maxLines`, `at`, `until`,
  `color`, `sync`. Returns the overlay (`y`, `h`, `w`; set `.until` later to make it leave).
- `S.lowerThird(title, subtitle, opts)`: optional ice `kicker`, heavy caps title, subtitle in bold caps, bottom left of
  the safe area. opts: `at`, `until`, `kicker`, `x`, `bottom`, `top`, `size`, `maxWidth`, `sync`. Returns `{ h, w, top,
  box(t) }`.
- `S.number(opts)`: a big heavy numeral counting to `value` (smooth, no overshoot), sliding up as it counts. opts: `value`,
  `from`, `decimals`, `prefix` (a lone "-" becomes a true minus; negative values get one automatically), `suffix` (a short
  unit stays large in ice blue beside it; a word suffix goes on its own line under the numeral in portrait), `x`, `y`
  (centre), `size` (220), `weight`, `maxWidth`, `at`, `dur`, `until`. Returns `{ top, bottom, w, h }`.
- `S.text(text, opts)`: a text block in bold caps. opts: `x, y` (default the safe centre), `align`, `valign`, `size`,
  `weight`, `color`, `upper` (default true), `track`, `maxWidth`, `maxLines`, `lh`, `at`, `until`, `stack` (false: no
  emphasis stack), `sync`, `tiny`, or attached: `target`, `view`, `dx`, `dy`, `clamp`.
- `S.source(opts)`: an on-screen citation. opts: `text` (e.g. "Physical Review Letters, 2025"), `sub` (e.g. the authors),
  `keyword` (appears when spoken; default 30 % into the scene), `at`, `corner` (`auto` (default) | `bottom-right` |
  `bottom-left` | `top-right` | `top-left`), `size`, `maxWidth`. A dark panel with a thin outline, a small bold SOURCE tag
  and the citation, wiping in and staying to the end of the scene, in the corner that collides least.
- `S.highlight(target, opts)`: a fine ring that draws on around a node, a world point or `fn(t)`, with a soft halo, then
  breathes while a faint second ring eases outward. opts: `at`, `until`, `color` (ice; coral only for heat or negative
  charge), `r` (px; default from a node's screen size times `scale` 1.15), `flat` (true: lies on the floor, squashed by
  the camera pitch), `alpha`, `view`. Decoration: not reported by `S.inspect`.
- `S.rule(x1, y1, x2, y2, opts)`: a thin line that draws on, for structural dividers only (never as an accent next to
  text). opts: `at`, `dur`, `until`, `color`, `alpha`, `width`.

## Custom drawing

`S.node(fn(t, d), opts)` makes a node whose `fn` is called every frame with `d = { C, items, X, project(p), line(a, b, {
color, width, alpha, dash }), glow(p, size, color, alpha) }` (world points; depth-sorted with everything else).

## Helpers

`S.when(word, frac)`, `S.syncTimes(words)` (spoken times for a list of cue words, in order), `S.lands(items, { start,
end, gap })` (spoken, ordered, spaced landing times for a list of labels), `S.measureBlock(text, { size, weight,
maxWidth, maxLines })`, `S.measureText(text, size, weight)`, `S.safe()`, `S.regions(o)`, `S.u(px)`, `S.vec`, `S.palette`,
`S.colorOf(c)`, `S.objects`, `S.levels`, `S.presets`, `S.inspect(t)` (screen boxes of subjects and overlays for the
checks), `S.stage()` (the internal stage, for debugging). `S.render` and `S.templates` are the engine's own internal
scenes; a reel never uses them.

## Motion (never a frozen frame)

This is a calm style (`CALM_STYLES` in `tools/kitcore.py`), but every frame changes: the camera life (push, yaw sweep,
breathing pitch, slow float), dust drifting toward the lens, two haze beams drifting and breathing, film grain at 12 Hz,
a softbox reflection sweeping across glossy faces, vibrating molecules, a breathing lattice and the scene transitions.
Give every landed subject its own life as well: `spin`, `float`, a slow `hook` sway, a lattice `disorder`. Use
`ease: "glide"` or `"sine"` for long moves and keep cues 1 s or more before the end.

## Opening (`enter`)

The first scene of a reel opens on its built picture (`"enter": "none"`, set by the kit): frame 0 shows the scene as it
is at 1 s, then the scene runs at three-quarter speed until it meets the real clock at 4 s (cues in the first 4 s land up to 1 s
early). `V.enter` is that hold in seconds (0 for a normal build-in). The engine keeps ambient life (haze, dust, grain,
camera float, `node.float`) on the real clock during it and lays a soft light sweep over the first 2.3 s instead of the
push-through, so the hook frame is clean and never still. Put the hook headline at `at` 0.15 or earlier so frame 0
shows it.

## Engine notes

- Lights travel with the camera (a studio rig), so a turntable spin shows the object's faces turning through the light.
- Spheres, drops and atoms are impostors rendered once per material, size tier and blur level, so a lattice of hundreds
  of atoms stays cheap. Meshes are painter-sorted faces with gradient fills.
- Grain is incompressible: `grain` above 1 makes the video file much bigger; keep the default.
- Fonts: the type asks for Inter. Scene pages get only the fonts installed on the machine (no kit font is embedded), so
  on a machine without Inter the type falls back to Helvetica Neue or Arial.
