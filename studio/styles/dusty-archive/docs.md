# Dusty Archive engine: the drawing API (`S`) for shot code

A scene is an archive desk filmed by a slow camera. Your shot file is the body of `function scene(V, S, root)`:
lay materials on the desk, bring them in on the spoken words, move the camera, add a few screen overlays.

- **World px.** By default the world is exactly `V.width x V.height` (1080 x 1920 on a reel) and at camera zoom 1 a
  world px is a screen px. Items take `x, y` (top-left) or `cx, cy` (centre), a width `w` and a small rotation `rot`
  (degrees). An item with no position is centred on the safe area.
- **Every item** returns `{ el, x, y, w, h, rot, rect, point(fx, fy), local(lx, ly), sub(lx, ly, lw, lh) }`:
  `point` is the world position of a fraction of the item, `local` of item px, `sub` a world rect of a part of it
  (rotation included). Anything with `x, y, w, h` (an item, `item.rect`, `S.bounds(...)`, `S.slots(...)[i]`) can be
  handed to the camera.
- **Time.** Every `at` is in seconds and comes from the words: `V.at("word")`, `V.at("word", after)`. Never type
  seconds. A word that is not in the narration falls back to an estimate (or 0), so copy cue words exactly from the
  scene's narration.
- **The safe area** on a tall frame is x 60..960, y 250..1620 (the right ~120 px and bottom ~300 px are under the
  platform buttons and caption). The camera, the overlays, `S.slots` and default positions all keep to it.

## Skeleton (the starter)

```js
S.desk(root);
const tApril = V.at("April"), tShip = V.at("Titanic", tApril), tBig = V.at("largest", tShip);
const [slot] = S.slots(1, { lower: true, top: true });          // safe area minus the date-stamp and lower-third bands
const ph = S.photo({ subject: "ship", tone: "sepia", cx: slot.cx, cy: slot.cy, w: slot.w * 0.92, rot: -1.5, caption: "Southampton, 1912", tape: true });
S.clutter(ph.rect, { tone: "sepia", count: 4 });
S.place(ph, 0, "develop", { dur: Math.max(1, tShip - 0.2) });
S.camera.push(ph, 0, null, { from: 0.86, to: 1.1, anchorTo: [ph.focus.fx, 0.42], lower: true, top: true, cut: true });
S.dateStamp("April 10, 1912", { sub: "Southampton", at: tApril - 0.1, end: tBig - 0.4 });
S.lowerThird("The Titanic", { kicker: "Maiden voyage", sub: "Southampton to New York", at: tShip, end: tBig - 0.3 });
S.pullQuote("the *largest* moving object ever built", { at: tBig, pos: "bottom" });
```

Worked shots with other techniques are in `examples/` (see the end of this page).

## Desk and layout

| Call | Does |
|---|---|
| `S.desk(root, { surface, width, height, lamp:{x,y,r}, camera:{x,y,zoom}, drift, grain, flicker, dust, scratches, letterbox })` | Creates the world. Call first. surface: `wood` (default), `felt`, `cork` (evidence board), `leather`, `lightbox`, `black`. `width/height` make a bigger world (a long timeline). `drift` 0..2 is the handheld sway (default 1). |
| `S.slots(n, { lower, top, gap, dir: "column"\|"row", weights:[...] })` | `n` rects `{x, y, w, h, cx, cy}` that share the safe content area: a column on a tall frame, a row on a wide one. `lower: true` leaves the lower-third band free, `top: true` the date-stamp band. Use them for `cx, cy, w` of your items. |
| `S.bounds(a, b, ...)` | One world rect around several items or rects (arrays are fine). For the camera: `S.camera.focus(S.bounds(photo, card), ...)`. |
| `S.safe()`, `S.contentRect({ lower, top })` | Screen rects: the safe area, and the part the camera frames things into. |

## Camera

The camera is what makes this style. Keep it moving: a push that creeps until the end of the scene is better than a
move that lands and stops. Moves are slow (0.8 to 3 s, `inOutSine`); the drift, gate weave, grain and lamp flicker
run on top.

| Call | Does |
|---|---|
| `S.camera.push(item, at, dur, { from, to, anchor:[fx,fy], anchorTo:[fx,fy], lower, top, cut, glide, ease })` | **The default move.** Glides to the item at `from` fill (0.84) of the safe content area, then creeps to `to` fill (from x 1.14) until `at + dur` (`dur: null` = to the end of the scene). `anchor`/`anchorTo` move the point of interest during the creep. `cut: true` starts on the first framing instead of gliding to it. |
| `S.camera.focus(item, at, dur, { fill, zoom, cover, anchor:[fx,fy], lower, top, ease })` | Glide so the item fills `fill` (0.86) of the safe content area, then hold (the drift keeps it alive; follow it with a `push` if the hold is long). `dur: 0.01` is a cut. |
| `S.camera.follow(t => ({ x, y, zoom? }), at, { zoom, within: item, lower, top, blend })` | Ride a moving point (a map route head, a typing head) with the point kept inside the safe area. `within` keeps the close-up from sliding off the item (no bare desk at the edge). |
| `S.camera.panZoom(item, at, dur, { from:{fx,fy,zoom}, to:{fx,fy,zoom}, cut })` | Classic pan-and-zoom where zoom 1 covers the **whole frame**. On a 9:16 frame that is a very deep zoom into a landscape print (soft and grainy): prefer `push`, or use it on `photo.imgRect()` of a tall print. |
| `S.camera.to(x, y, zoom, at, dur, { ease, rot })` | Free move in world px. |
| `S.camera.wide(at, dur, { fill, safe, lower, rect })` | Show the whole world (or `rect`); `safe: true` fits it into the safe area. |
| `S.camera.track(t => ({ x, y, zoom }), at, blend)` | Raw follow: the point goes to the frame centre (not the safe centre). Prefer `follow`. |
| `S.camera.set(x, y, zoom, rot)`, `S.camera.state(item, { fill, cover, anchor, lower, top })` | The state at t = 0; the state a `focus` would move to (use `set(...)` with it to open on a framing). |
| `S.camera.shake(at, amp, dur)`, `S.camera.drift(0..2)` | `shake` is accepted and ignored (the kit never makes a shaking picture); `drift` sets the slow handheld sway. |
| `S.camera.at(t)`, `S.camera.toScreen(x, y, t)` | Read the camera; project a world point to the screen. |

## Entrances

| Call | Does |
|---|---|
| `S.place(item, at, style, { from, dur, rot })` | `slide` (pushed in from the nearest side, settles), `drop`, `develop` (a print comes up from blank paper; give it a long `dur`), `spin` (newspaper), `fade`, `rise`, `none` (there from the start). An item with no `place` is there from frame 0. |
| `S.removeItem(item, at, { to, dur })` | Lift an item away. |

Put something on the desk at frame 0 (`place(item, 0, ...)`): an empty desk is a bad first frame.

## Archival materials

| Call | Returns / notes |
|---|---|
| `S.photo({ subject, tone, cx, cy, w, rot, caption, border, mounts, tape, damage, aspect, crease, seed })` | A print with border, corner mounts, grain and scratches. Subjects: `S.subjectIds` (portrait, portrait-woman, group, crowd, city, street, building, ship, train, factory, landscape, aircraft, bridge; aliases like `liner`, `plane`, `town` work). Tones: `sepia`, `silver`, `cyanotype`, `faded`, `modern`. border: `cream`, `white`, `deckle`, `mount`, `none`. On a tall frame people are 4:5 prints, wide subjects 1.1:1 (`aspect` overrides). Adds `.focus {x, y, fx, fy}` (point of interest), `.imgRect()`. |
| `S.document({ header, title, date, to, from, subject, ref, body, redact:[...], classification, typeAt, typeEnd, cpl, paper, clip })` | A typed page that types itself between `typeAt` and `typeEnd`. `redact` phrases get black bars (a phrase that wraps across lines is found whole). Returns `.lines`, `.bodyLines`, `.head(t)` (typing position, for `follow`), `.find(phrase)` (local rects of a phrase: feed them to `underline` / `inkCircle`), `.redactAt(t)`, `.typedEnd`, `.size`, `.adv`. `cpl` sets characters per line (fewer = bigger type; 26 to 32 reads well close up on a reel). paper: `memo`, `letter`, `news`, `card`, `manila`. |
| `S.stamp(item, text, { at, color: red\|blue\|black\|green\|violet, fx, fy, rot, size, shake })` | Rubber stamp thump (no camera shake; the `shake` option is accepted and ignored). |
| `S.underline(item, rect, at, { color, width, dur, double })` or `S.underline(item, fx0, fx1, fy, at, o)` | Red pencil underline, drawn on at `at`. |
| `S.inkCircle(item, rect, at, o)` or `S.inkCircle(item, fx, fy, fw, fh, at, o)` | Circles something in red ink. |
| `S.newspaper({ name, date, headline, subhead, kicker, subject, caption, price, tone })` | Front page. `.headlineAt`, `.photoRect`. Bring it in with `place(paper, t, "spin")`. Invent the masthead. |
| `S.map({ title, terrain: continent\|coast\|islands\|inland, places:[{ name, date, x, y }], w, h })` | Parchment map; `x, y` are fractions of the sheet (keep the first place below the title box, y > 0.2). `map.drawPlaces(times)` inks the places in; `const r = map.route(times, { style: land\|sea\|air\|rail })` draws the route, `r.head(t)` is its moving head. `map.placeAt(i)`, `map.places`. Up to 8 places. |
| `S.letter({ text, salutation, signoff, signature, date, place, writeAt, writeEnd })` | Handwritten letter written line by line in sync with the spoken words. `.end`, `.lines`, `.lineCenter(i)`, `.pen(t)`. |
| `S.ledger({ title, year, lines })` | Ruled ledger. `ledger.row(line, label, value, at, { prefix, suffix, decimals, total })`, `ledger.figure(value, at, dur, { prefix, suffix, decimals, fy })` (a big counted number), `ledger.source(text, at)`. |
| `S.indexCard({ title, lines, color: white\|manila\|pink\|blue, typed, w })` | Ruled index card. |
| `S.labelStrip(text, { h, w, maxW, cx, cy, rot, color: white\|manila })` | Typed label strip (case titles, year tags). |
| `S.pin(item, fx, fy)` -> world point; `S.string(p1, p2, { at, dur, color })` | Push-pins and red investigation string. |
| `S.filmstrip({ frames:[{subject, tone}], frameW, x, y, vertical, tone })` | 35mm strip; `vertical: true` for tall videos. `.frameRect(i)`, `.frameCenter(i)`. |
| `S.envelope`, `S.loupe`, `S.pen`, `S.stain`, `S.tape`, `S.paperclip`, `S.clutter(rect, { count, kinds, tone })` | Desk props; `S.clutter` scatters old prints and papers around a rect (dressing that the checks ignore). |
| `S.paper(parent, w, h, { kind, edge, age, stain, creases, seed })`, `S.photoImage(subject, tone, w, h, seed)`, `S.textCanvas(parent, text, { size, font, style, weight, color, width, maxLines, align })` | Lower-level painters for custom props. `S.fonts.serif / times / type / hand`. |

Text painted on the desk is only readable when the camera brings it close: on a reel a typed line needs roughly
40 px on screen, so frame a page at its readable size (`follow` the typing head, `push` on the part that is said).

## Screen overlays (not under the camera)

| Call | Does |
|---|---|
| `S.lowerThird(title, { sub, kicker, at, end, align, size })` | Serif small-caps lower-third with a gold rule, at the bottom of the safe area. |
| `S.dateStamp(text, { sub, at, end, pos: tl\|tr\|bl\|br, size, scrim })` | Typed Courier date stamp. At `bl`/`br` it steps up above a lower-third that is on screen. |
| `S.subtitle(text, { at, end, y, size })` | Italic documentary subtitle (also steps above a lower-third). |
| `S.pullQuote(text, { at, end, by, pos: top\|center\|bottom, y, size, italic, words, step })` | A big quote whose words appear as they are spoken; `*word*` is set in gold, `by` adds an attribution. The hook line of a reel, or the one sentence to remember. |
| `S.titleCard(title, { kicker, sub, date, at, titleAt, end })` | Centred chapter title. |
| `S.fadeIn(at, dur)`, `S.fadeOut(at, dur)` | From / to black. |

One overlay at a time per band: the top band (date stamp), the middle (title card, centred quote), the bottom band
(lower-third, subtitle, bottom quote). End one before the next starts in the same band.

## Hooks for custom code

`S.onFrame(fn)` runs `fn(t)` every frame after the engine's own updates (use `V`'s seeded random, never
`Math.random` or `Date`). `S.tones`, `S.subjectIds`, `S.templates` are lists; `S.render(id, root, props)` runs one of
the engine's internal template scenes (not used to plan a reel).

Kept simple on purpose: photographs are drawn shapes (soft, grainy, toned), not photo-real; faces are generic
studio busts; the "modern" tone is a cool-tinted grey, not full colour; the loupe does not magnify.

## Examples (`examples/`)

| File | Technique |
|---|---|
| `01-secret-memo.js` | A typed memo read close: `follow` on `memo.head(t)`, a wrapped `redact` phrase, `memo.find()` + `S.underline`, a stamp, a pull-back `push` and a top `pullQuote`. |
| `02-voyage-map.js` | A journey: `map.drawPlaces` and `map.route` on the spoken place names, `follow` with `within: map`, a closing wide `push` and lower-third. |
| `03-evidence-board.js` | A cork board: suspects `drop` in as they are named, `S.pin` + `S.string`, `focus` on `S.bounds(photo, card)` per name, `inkCircle` + `stamp` on the one that matters, a bottom `pullQuote`. |

Each has a matching `.txt` narration. To try one: copy the `.js` into a reel's `scenes/` and its `.txt` words into
`script.txt` and the scene's `narration`.

## Opening (`enter`, every style)

A scene option, not a template prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows the subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands still, and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s lands up to 1 s early). A number sets that start point in seconds (0 to 3). Give it to `core/build-scene.mjs --enter none`, or as `"enter"` in a scene's props (taken out before the template sees them). In custom code `V.enter` is the hold in seconds (0 for a normal build-in). Use it on the first scene of a reel; later scenes keep their build-in, which reads as the cut.
