# Mini Chronicle engine - the drawing API for shot code

A scene file is the body of `function scene(V, S, root)`. Everything below lives on `S` (the runtime's `V` gives
`V.at`, `V.width`, `V.duration`, `V.isPortrait` and the seeded random). Read `SKILL.md` first for the look; the
starter (`starter/01-intro.js`) and the worked shots in `examples/` show the API in use:

| file | technique |
|---|---|
| `starter/01-intro.js` | a talking character in a location, acting beats, a hard cut to a fitted map, zoom on the answer |
| `examples/02-no-reply.js` | split screen (two countries), letters crossing the split, the listener dimmed, close-up, counter, stamp |
| `examples/03-front-line.js` | one map card for the scene, a corner narrator inset, a front line, arrows, zoom, target, counter |
| `examples/04-street-party.js` | a cheering crowd pouring in, planes, banner and tag, gag cut with focus lines, smoke and a burst |

A scene is a **film**: a list of **shots** (cuts) on a time line. Each shot has its own painted location,
characters and camera; only the active shot is drawn. World coordinates per shot: the frame is **1000 units tall**
and `shot.Ww = 1000 * width / height` units wide (**562 in a 1080x1920 reel**, 1000 square, 1778 wide); x right,
y **down**. A character position is the **centre of its head**; the feet are `278 * scale` below it
(`shot.groundY` is the floor line of the location, so `y = shot.groundY - 278 * scale` stands a character on it).

## Times: always from the voice

- `V.at("word")` gives the start of a spoken word (`V.at("word", after)` the first one after a time). If the word is
  not spoken it quietly falls back to an estimate, or to 0.
- `S.at("word", after)` does the same but reports a word that is not spoken to the scene check, so a typo or a
  narration change cannot silently move a beat to second 0. Prefer it once a voice (or the stand-in) exists.
- `S.find(word, after)` returns null when the word is missing. `V.duration` is the scene length; `1e9` means
  "until the end of the scene".

## Film and shots

- `S.shot(location, from, to, opts?)` makes a shot visible during `[from, to)`. `S.scene(location, opts?)` is one
  shot for the whole scene. `S.currentShot()` is the last shot made. `S.film().filter(from, to, css)` adds a CSS
  filter (e.g. `"saturate(0.6)"`) to every shot in that span.
- Cover the whole scene: when the last shot ends before `V.duration`, the frame goes blank. Give the last shot
  `to = 1e9`.
- Locations (`S.locations`): `war-room, trench, airfield, city, office, alps, sea, map, plain, parade, field`.
  Options: `{ nation, nation2 }` (banners in war-room and office), `{ night }` (trench, city), `{ planes }` (count,
  airfield and city), `{ sign }` (alps border sign). `plain`: `{ color }` paper with faint sunburst rays turning
  slowly (`rays: false` removes them) or `{ nation }` diagonal stripes that slide; `{ still: true }` stops both.
  `map`: `{ names, band, view, mapShift, breathe }` (see Maps).
- `opts.enter`: `"cut"` (default) | `"slide-left"` | `"slide-right"` | `"zoom"` | `"drop"` | `"rise"`; the
  previous shot stays under the new one while it enters.
- Shot fields: `Ww`, `portrait`, `square`, `landscape`, `groundY`, `cam`, `map0` (the `map` location),
  `wallMap` (the war-room wall map), `html` (world-space HTML layer), `onFrame(t => ...)`.
- `shot.frame(kind, side)` returns `{ x, y, scale }` to place a character for this aspect. kind:
  `wide | medium | close | small`; side: `"left" | "center" | "right"` or a 0 to 1 fraction of the width.
  In a tall frame `medium` is scale 1.0 on the floor and `close` puts the head in the middle of the safe area
  (scale 1.3, body to the floor). In a horizontal half (`S.half`) `medium` is 1.12.

## Constant motion is built in

Nothing may sit still for 0.3 s. The engine gives every shot idle life, so a held shot never reads as a frozen frame:
the camera drifts on a slow orbit with a gentle zoom breath (`shot.cam.drift = 0` stops it, `2` feels handheld;
insets do not drift), characters breathe and sway and bounce lightly on each spoken syllable, maps breathe inside their
frame (`map.breathe = 0` stops it), the `plain` backdrop turns or slides, clouds, flags, lamps and snow move. A
silent character with nothing to do still needs a beat now and then (a gesture, a look, a hop): give one every 2 to
3 s.

## Characters

`shot.character(spec, opts)` returns an Actor. `spec` is `{ role, nation }` or a string like `"german officer"`.
Roles (`S.roles`): `officer, general, soldier, sailor, pilot, diplomat, civilian, nurse, historian` (`S.castInfo()`
describes each). Nations (`S.nations`): germany, britain, usa, ussr, france, italy, japan, switzerland, sweden,
poland, austria, finland, netherlands, belgium, spain, norway, neutral. Unknown roles, nations, gestures, expressions
and props fall back to a default (officer, neutral, rest, neutral, none) without an error.
`opts`: `{ x, y, scale, facing: "left"|"right"|"front"|-1..1, mirror, expression, gesture, prop, propArg }`.

All methods chain; `at` is the start time in seconds.
- `.expression(name, at)`: `neutral, smile, happy, excited, proud, smug, worried, nervous, angry, furious, shocked,
  surprised, sad, gloomy, confused, thinking, determined, serious, scared, dizzy, tired, sleepy, calm,
  embarrassed`. Expressions bring their own eyes, brows, mouth and marks (sweat drop, anger mark, bang, question
  marks, sparkles, stars, zzz, steam, tears, gloom lines).
- `.gesture(name, at, dur = 0.22)` (alias `.pose`): `rest, point, point-up, point-left, point-down, salute, shrug,
  arms-up, cheer, fist, fist-up, facepalm, think, hold, hold-up, hold-both, wave, present, cross, hips, stop,
  hands-head, binoculars, march`.
- `.prop(name, at, arg?)`: `letter, telegram, map, binoculars, phone, flag (arg = nation), pointer, mug,
  sign (arg = text)` in the right hand; `null` drops it. `.hatInHand(at, on = true)`.
- `.say(from, to)` lip-syncs that window; `S.narrate(actor, from?, to?)` speaks every narration word in the
  range; `S.liven(actor, from, to, gestures?)` adds idle hops and gesture swaps for a long listen.
- `.face(dir, at)`, `.look(x, y, at)`, `.lookAt(target | "left" | "right" | "up" | "down", at)`.
- `.moveTo(x, y, at, dur = 0.5, ease)`, `.walkTo(x, y, at, dur)` (legs swing), `.slideIn(side, at, dur)`,
  `.hop(at, height = 40, dur)`, `.show(at)`, `.hide(at)`. (`.shake(at, dur, amp)` is accepted and ignored: the kit never makes a shaking picture.)
- `.beats([{ word, after?, at?, expression?, gesture?, look?, face?, hop?, prop? }])`: acting on words; each beat
  searches after the previous one (or after `after`). `prop: null` drops the prop.
- Extras: `.box(t)`, `.headAt(t)`, `.mouthAt(t)`, `.feetAt(t)`; `.noInspect = true` keeps a background extra out of
  the safe-area check.

## Camera (`shot.cam`, chainable)

`set({ x, y, zoom })`, `to({ x, y, zoom }, at, dur = 0.8, ease)`, `cut(target, at)`, `push(zoom, at, dur = 2)`,
`focus(actor, at, dur, zoom = 1.4)`, `drift` (see above). `x, y` are world units
(`Ww / 2, 500` is the centre). A push over the whole shot (`cam.push(1.1, from, to - from)`) is the cheapest way to
make a talking shot feel directed.

## Maps

- `shot.map({ x, y, w, h, names, band, muted, grid, border, breathe, layer })` returns a MapView in a box (world
  units). `names` fits the window to those places. In a tall box the named places are framed inside `band`, the
  fraction of the box height they occupy (default `[0.26, 0.84]`, which leaves the top for a thumb and keeps them
  above the platform buttons); `band: [0, 1]` uses the whole box. The `map` location makes a full-frame one as
  `shot.map0` and takes the same `names` and `band`.
- MapView (chainable): `.region(name, nation | "#hex", at, { flag, dur })` floods a country with its colour (and
  plants its banner), `.label(text, at, { at: place, size, dy, color })`, `.arrow(from, to, at, { color, nation,
  curve, width, stop, back, dur })`, `.front([places], at, { color })`, `.target(name, at, { label, boom, r })`,
  `.burst(name, at, { text })`, `.qmarks(name, from, to)`, `.flag(name, nation, at)`, `.zoomTo(name, at, dur,
  zoom, pan)` (zoom inside the frame; pan 0 keeps the place where it is, 1 brings it to the centre),
  `.pt(name)`, `.world(name)` (world coordinates), `.toWorld(x, y, t)`, `.contains(name)`.
- Places: a name from `S.mapPoints` (countries, capitals, seas: britain, france, germany, switzerland, italy,
  poland, ussr, sweden, norway, denmark, balkans, austria, netherlands, belgium, finland, spain, london, paris,
  berlin, moscow, rome, bern, vienna, warsaw, channel, north-sea, baltic, mediterranean, atlantic, north-africa...)
  or `{ lon, lat }`. An unknown name is reported to the scene check. A label whose text is not a place needs
  `{ at: place }`. Labels step around flags, targets and other labels and stay inside the map window.
- Arrows between neighbours are short: start from a capital (`"berlin"`) or a `{ lon, lat }` farther back.

## History grammar (world units of a shot)

- `shot.flag(nation, { x, y, w, h, pole, poleH, dir, layer, wave })`: waving banner; x, y is the pole top.
- `shot.letter(from {x,y}, to {x,y}, at, { kind: "letter"|"telegram", dur, until, arc, scale, rot, spin })`
  returns `{ el, lands }`: a flying envelope.
- `shot.arrow(a, b, at, { color, width, curve, dur, until })`, `shot.target(x, y, at, { r, ring, until })`
  (x, y may be functions of t), `shot.qmarks(x, y, from, to)`.
- `shot.planes(from, to, { count, y, kind: "fighter"|"bomber", speed, dir, scale, formation, layer, color })`.
- `shot.smoke(x, y, from, to, { count, color })`, `shot.snow(from, to, { count })`, `shot.birds(from, to,
  { count, y })`, `shot.sparkles(from, to, { count, area: { x, y, w, h } })`, `shot.focusLines(from, to,
  { x, y, bg, color })`.
- `shot.crowd(n, { x, w, y, rows, roles, nation, scale, march: "left"|"right", speed, cheer })` returns the actors
  (back row first). In a tall frame the default width keeps the crowd inside the safe area.
- `shot.inset(rect, { groundY })`: a screen rect (fractions 0 to 1 or px) with its own world and camera (no
  drift, no clip): a corner narrator that does not move when the map zooms. `groundY: 500` puts the feet half way
  down the inset.
- `S.half(shot, side, { dir, at, groundY })`: a clipped half view for split framing. In a tall frame the split is
  horizontal at 47% of the height and `"left"` is the TOP half, `"right"` the bottom; the floor of the top half
  sits just above the divider and the bottom half stands its people at 80% of the frame height. Paint each half
  with `S.LOCATIONS[name](half, opts)`; `half.dimTo(k, at, dur)` darkens the side that is listening.
  `S.jaggedD(o)` is the divider path.

Film-level (whole frame, across cuts): `S.flash(at, color, dur)`, `S.boom(at,
{ x, y, r, text, until })` (cartoon burst, kept inside the safe area), `S.stamp(text, at, { x, y, color, rotate,
size, width, until })` (rubber stamp, kept inside the safe area), `S.vignette(from, to, amount)`.

Shaking is intentionally not supported: `cam.shake`, `actor.shake` and `S.shakeFrame` (and the `shake` options of `S.thumb` and `S.stamp`) are accepted and ignored, so old scene files still run. The kit never makes a shaking picture.

## Lettering (HTML overlays, auto-fitted, `*word*` turns gold)

All lettering is placed in screen fractions (`x`, `y` of the box centre) and clamped inside the safe area
(x 60 to 960, y 250 to 1600 on 1080x1920). It stays on screen across cuts until `until`: give a shot's lettering
`until: <the next cut>`.

- `S.thumb(text, at, { x, y, width, size: "xl"|"lg"|"md"|"sm", color, rotate, until, kicker, maxLines, upper })`: the chunky thumbnail headline (default y 0.22 in a tall frame).
- `S.dateTag(text, at, { x, y, size: "lg"|"md"|"sm", color, rotate, until, reserve })`; thumbs and captions step
  around date tags unless `reserve: false`. An empty text draws nothing.
- `S.tag(text, at, { x, y, size, color, dark, rotate, until })`, `S.nameplate(actor, text, at, { color, size,
  until })` (follows the actor's feet).
- `S.caption(text, at, { until, color, x, y, width, size })`, `S.captions({ from, to, top })` (word-synced).
- `S.stat(value, at, { prefix, suffix, decimals, label, x, y, size, color, dur, until })`: a counter that rolls up
  to `value`; the default colour is cream, so give a `color` on a light location.
- `S.bubble(text, from, to, { x, y, width, size, tail: actor | "left" | "right" | "down" | {x,y} | "none" })`,
  `S.banner(text, at, { y, color, until })` (two lines in a tall frame), `S.vsBadge(at, { x, y, r, until })`.

Smallest sizes in a tall frame are about 44 px (tags, nameplates, captions, stat labels, map labels); do not pass a
smaller `size`.

## Rules

- Build everything synchronously and schedule with times, never timers. Clamp times inside `V.duration`.
- One scene is 3 to 12 s. Cut every 2 to 5 s inside it, but keep the same cast and location family.
- No likenesses of real people; archetypes only. Banners and uniform colours carry identity.
- Keep text short; let faces, banners, maps and hops carry the scene.

## Engine notes

- **Banners are invented.** `S.NATIONS[key].b` is a field colour, one pattern (band, diag, border, canton, hoist,
  plain) and one geometric emblem (ring, diamond, tri, chev, dot, wave, peak, tower). No real flag or national
  emblem is drawn anywhere; the nation key only picks uniform colours and its banner. Insignia on caps and helmets
  are invented too, and the nurse cap carries a small heart, not a cross. `S.bannerSVG(nation, w, h)` returns the
  banner as an SVG string; `S.nationName(nation)`.
- Lists: `S.roles`, `S.nations`, `S.gestures`, `S.expressions`, `S.props`, `S.locations`, `S.mapPoints`;
  helpers `S.safe()` (the safe area in px), `S.syncTimes(words, { a, b, gap })`, `S.lines(lines)`,
  `S.inspect(t)` (the boxes the kit checks).
- `S.render(templateId, root, props)` and `S.templates` are the engine's own internal scenes; the kit does not plan
  reels from them.

## Opening (`enter`, every style)

A scene option, not a template prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already
shows the subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows
the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never
stands still, and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s
lands up to 1 s early). A number sets that start point in seconds (0 to 3). In custom code `V.enter` is the hold in
seconds (0 for a normal build-in). Use it on the first scene of a reel; later scenes keep their build-in, which reads
as the cut.
