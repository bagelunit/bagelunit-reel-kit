# Origin Story engine - shot code API

A scene's shot file is the body of `function scene(V, S, root)`. Everything below lives on `S`; times are seconds
from `V.at("word")` (never typed seconds). Read `SKILL.md` first for the look, then this page, then copy the
closest worked example from `examples/`.

```js
// starter/01-intro.js (the hook shot)
const sc = S.scene({ empire: "auto", sky: "day", growth: 0.3 });      // aerial empire, sky, camera (drifts by itself)
const boss = S.figure("founder", { x: sc.heroX("left"), facing: "right", expression: "confident" });
S.narrate(boss);                                                     // lip-sync every narration word
S.plate("Halvorine Motors", "1937 - 2026", { kicker: "The entire history of" });
const tForty = V.at("forty"), tBillion = V.at("billion"), tNobody = V.at("nobody");
S.headline("From one garage to *forty* factories", tForty - 0.1, { until: tBillion - 0.3 });
S.stat("$48B", "annual revenue", tBillion - 0.1, { size: "lg", until: tNobody - 0.3 });   // one card at a time
S.grow(V.at("garage"), tBillion);                                    // the missing buildings pop in
boss.pose("point-up", tForty - 0.15).pose("shrug", tNobody).emote("question", tNobody + 0.3);
S.camera().rise(0, tNobody).focus(boss, tNobody - 0.2, 0.9, 1.3);
```

## Coordinates and the portrait layout

- **World** (figures, buildings, camera): the frame is **1000 units tall**, `sc.Ww = 1000 x width / height` units
  wide (562 in portrait, 1778 landscape); x right, y **down**; horizon `sc.horizon` (405 in portrait).
- **HUD** (plate, headline, stat, cards): screen fractions `{ x, y }` (0 to 1) or a name (`"right"`, `"left"`,
  `"top"`, `"bottom"`, `"centre"`, `"top-right"`, ...). Every HUD box is clamped into the engine's safe area:
  x 60..960 and y 250..1450 in portrait (the kit's zone is 250..1620; the band below 1450 belongs to the figure).
  In portrait a named centred position centres on the safe area (x 510), not the screen.
- **The portrait frame has three bands.** Build every shot around them:

| band (1080x1920) | what goes there |
|---|---|
| y 250..470 | the plate (`S.plate`), drops in top-centre |
| y 480..950 | ONE hero card at a time: headline, stat, chart, timeline, product, map or contract (they all default here) |
| y 950..1450 | the figure's head and shoulders (big face, legs under the platform UI) |

- Two HUD cards in the middle band at once overlap: hand one over to the next with `until` (the card wipes out
  0.3 s after `until`). The plate may stay all scene, or leave with `until` when a tall card needs the room.
- Characters count for the safe-zone check too: keep a figure's x between `sc.Ww * 0.28` and `sc.Ww * 0.72` in
  portrait (`sc.heroX`, `sc.slots(2)` do), and give two figures `scale: 0.86`.

## Scene

`S.scene(opts)` builds the world and becomes the current scene; call it first. Returns `sc`.
- `empire`: `tech | factory | auto | retail | shipping | finance | energy | food | garage | city | none`
  (unknown names fall back to `city`). `sky`: `day | dawn | sunset | storm | night` (storm adds rain and lightning).
  `growth`: 0 to 1, or `"small" | "growing" | "full"`: the share of buildings standing at the start.
  `drift`: ambient camera float, 0 (off) to 3, default 1 (see Camera). Also `horizon`, `ground`, `charScale`, `heroSide`.
- Fields: `sc.Ww`, `sc.G`, `sc.horizon`, `sc.portrait`, `sc.square`, `sc.hud` (screen HTML layer), `sc.html`
  (world HTML), `sc.propLayer`, `sc.actorLayer`, `sc.fxLayer`, `sc.frontLayer` (world SVG groups), `sc.empire`.
- `sc.heroX("left" | "right")` the stage mark for one figure; `sc.slots(n)` n evenly spaced marks (portrait-safe
  for 2); `sc.toScreen(x, y, t?)` world to screen px; `sc.onFrame(t => ...)` your own per-frame code (pure
  function of t); `sc.pop(svgGroup, x, y, scale, at)` pops your own world drawing in.
- `S.grow(from, to)` pops the hidden buildings in rank order between two times. `S.currentScene()` returns `sc`.

## Figures (caricatures)

`S.figure(archetype, opts)` returns a Figure. Archetypes (`S.archetypes`): `founder, engineer, inventor, retailer,
techie, investor, executive` (unknown names become `founder`). `opts`: `{ x, y, scale, facing: "right" | "left",
pose, expression, gestures: false, look: { ... } }`. In portrait the figure stands so its chin sits above y 1450.
Every method chains; `at` is a start time.
- `.pose(name, at, dur = 0.5)`: `idle, talk, explain, arms-crossed, point, point-up, point-viewer, point-down,
  blueprint, tablet, contract, phone, thumbs-up, hands-hips, worried, handshake, present, open-arms, wave, facepalm,
  shrug, fist-pump, think, celebrate, sad, briefcase, coffee, wrench, money, megaphone, nod, headshake, bow`
  (`S.poses`; unknown names become `idle`). `blueprint, tablet, contract` draw a two-hand prop; `phone, briefcase,
  coffee, wrench, money, megaphone` put a prop in the hand.
- `.expression(name, at, dur = 0.3)`: `neutral, confident, happy, excited, worried, shocked, angry, determined, smug,
  sad, thinking, laughing, skeptical, tired` (`S.expressions`).
- `.emote(mark, at, dur = 1.6)`: `sweat, exclaim, question, idea, dollar, anger, sparkle, zzz, check, cross` (`S.marks`).
- `.beats([{ word | at, pose, expression, mark, look }], { after: "arms-crossed" })`: up to 6 beats found in
  narration order; `after` settles back into that pose between beats. Missing words are skipped.
- `.say(from, to)` lip-sync window; `S.narrate(fig, from?, to?)` speaks every narration word in the range (use it
  per figure when two figures talk in turns).
- `.lookAt("camera" | "up" | "down" | "left" | "right" | otherFigure | worldX, at)`, `.face(dir, at)`.
- `.hold(prop, at, until)`: hand props `phone, briefcase, coffee, wrench, money, megaphone, pen, mic`, or
  two-hand `blueprint, tablet, contract` (`S.handProps`).
- `.enter("left" | "right", at, dur = 1.3, x?)` hidden until `at`, then walks in to its mark; `.exit(side, at, dur)`;
  `.moveTo(x, at, dur)` walks; `.show(at)`, `.hide(at)`.
- Look overrides (in `opts.look` or directly in `opts`): `skin, hair, hairStyle (sidepart | slick | wild | messy |
  bob | short | curly | bun | buzz | long | ponytail | bald), head (square | long | round | egg | broad | oval), nose
  (bulb | long | button | hook | straight), glasses (rect | round | false), moustache, beard (true | "stubble" |
  "#hex"), hat (hardhat | cap | fedora), hatColor, outfit (suit | blazer | hoodie | overalls | labcoat | apron), suit,
  shirt ("plaid" or a colour), tie, bowtie, pinstripe, pocket, pants, shoes, brows (normal | thick | bushy | thin |
  white), browColor, earrings, lips, build (0.9 to 1.15), sleeves ("rolled")`. Presets: `S.looks`.
- Fields: `.x0`, `.y0`, `.scale`, `.us` (world units per rig unit), `.moveX(t)`, `.anchorAt(t)` (`{ head, handF,
  handB, feet, r, side }` in world units), `.box(t)`.
- Idle life is automatic: breathing, sway, blinks, talking gestures while the figure speaks.

## HUD components (screen space)

Each returns a component `c` (`c.at`, `c.x`, `c.y`, `c.w`, `c.h`, `c.el`). Common options: `until` (the card
wipes out 0.3 s later), `pos`, `rot` (degrees), `color` (#hex), `enter` (`pop | slide-r | slide-l | rise | drop |
unroll | wipe | fade`). `*word*` in a text is coloured.
- `S.plate(company, years, { kicker, color, at = 0.15, until, pos: "left" })`: the signature headline plate (top
  right; top-centre in portrait, two lines for a long name). Write years with a plain hyphen: `"1937 - 2026"`.
- `S.headline(text, at, { size: "sm" | "md" | "lg" | "xl", kicker, maxWidth, maxLines, ... })`: bold caps card;
  2 to 7 words. Default spot: the middle band in portrait, `"right"` otherwise.
- `S.stat(value, label, at, { size: "sm" | "lg", from, countDur = 1.1, prefix, suffix, decimals, kicker, arrowTo })`:
  a number that counts up (from `from`, default 0); `value` may be `"$3.2B"`, `"47%"`, `"210,000"` or a number; a
  value with no digits shows as text. `arrowTo`: a figure or `{ x, y }` world point gets a dashed ink arrow.
- `S.chapter(year, title, { sub, kicker, at = 0.2, titleAt, until, rays: true, color })`: era card over a pale
  wash with a slowly turning sunburst; give it `until` to hand over to the world.
- `S.label(text, at, { pos, accent, size: "lg" })` small ink label; `S.nameTag(fig, text, at, { above, rot })`
  follows a figure (above the head in portrait, hidden while it would leave the safe area).
- `S.versus(at, { pos })` VS badge with a burst and a camera thump; `S.burst(x, y, at, { r, color, count, width })`
  screen-space ink burst (px).
- `S.captions({ text, top, x, maxWidth })`: a paper strip with the narration, the spoken word inked. Default: just
  above the figure's head in portrait. Most reels leave captions to the kit; use it only when the scene needs them.

## Paper cards (the middle band in portrait)

Each takes `{ at, until, pos, w (fraction or px), rot, enter }`; the portrait default is centred at y 0.38 and up to
550 px tall. Words in their lists land on their spoken words (missing words are spread evenly).
- `S.productCard({ kind, name, year, kicker, specs: [text | { text, word }], blue })`: blueprint sheet, the sketch
  draws on, up to 4 spec callouts. Kinds (`S.sketches`): `car, truck, phone, computer, software, rocket, plane, shoe,
  bottle, chip, box, lightbulb, engine, burger, bike, watch, ship, tv, camera, battery, robot` (+ aliases such as
  `laptop`, `app`, `sneaker`; unknown kinds draw a box).
- `S.chart({ points: [{ label, value, note, word }], title, prefix, suffix, falling, color, milestones })`: a line
  that draws itself point by point; the last value lands big with an arrow. Returns `c.times`, `c.endAt`.
- `S.timeline({ points: [{ year, label, word }], title, spacing: "years", color })`: an era strip; a marker
  travels to each year on its word and that point's label shows big above it (one label at a time, so up to 8
  points stay readable in portrait). Points may also be plain years. Returns `c.times`, `c.endAt`.
- `S.map({ region, pins: [{ place, word, lat, lon, label }], title, counterLabel, lines })`: pins drop on their
  words, routes ink between them, a counter counts them. Regions `S.regions` (`world, americas, north america, usa,
  south america, europe, asia, east asia, africa, australia, middle east`); known places `S.places`.
- `S.contract({ title, amount, parties: [a, b], signAt, sealAt })`: signatures draw, then the seal stamps (with a
  camera thump). Cue `signAt` and `sealAt` on words.
- `S.paper({ ratio, title, blue })` returns `{ el, svg, inner, vw: 600, vh }` for your own drawing;
  `S.drawSketch(svgGroup, kind, { color, transform })` and `S.drawOn(group, at, dur)` ink it on.

## World props

- `S.assemblyLine({ product, speed, color, y, back: true, arms })`: a conveyor of units; in portrait use
  `back: true` (behind the figure).
- `S.workbench({ x, scale, ground, lamp, lampX })`: garage bench (landscape and square framings; in portrait it
  sits under the platform UI).
- `S.buildings[name](svgGroup, opts, rand)` draws one building; `S.buildEmpire(sc, preset, { growth })`.

## Camera

`const cam = S.camera();` (chainable)
- `cam.rise(at, dur, { fromY, toY, fromZoom, toZoom, x, fromX })`: the default move: start low and tight, climb
  and widen over the empire.
- `cam.focus(fig, at, dur = 0.9, zoom = 1.35, { focusY, dx, dy })`: frame a face (portrait default puts the head
  in the lower band, `focusY` 0.62, so the cards stay readable). `dx` shifts the camera right (the figure left).
- `cam.to({ x, y, zoom } | { actor, zoom, focusY, dx, dy }, at, dur, ease)`, `cam.cut(target, at)`,
  `cam.push(zoom, at, dur)`, `cam.set({ x, y, zoom })`. (`cam.shake(at, amp, dur)` is accepted and ignored: the kit never makes a shaking picture.)
- `cam.drift(k)`: the ambient float (0 off, 1 default, up to 3). It is always on, so no stretch of a scene is
  ever still, even after the last move; parallax (sky to near) comes on top. Turn it down, not off, for calm beats.

## Timing rules

- `V.at("word")` returns the word's start; a word that is not spoken is estimated from its place in the narration,
  so a typo never crashes, but the cue drifts: use the words exactly as the script says them ("forty", "billion").
- Every engine time is clamped into the scene (0.2 s to duration minus 1 s for landings).
- Build everything synchronously at the top level; never timers, `Math.random` or `Date` (use `V.rand`, `V.random`).
- `S.render`, `S.templates` and `S.stage` are the engine's internal scene recipes: the kit plans every reel from
  custom shot code, so do not call them.

## Worked examples (`examples/`)

| file | technique |
|---|---|
| `starter/01-intro.js` | hook: plate, headline then stat handed over with `until`, grow, a closing turn with focus |
| `examples/01-garage-blueprint.js` | chapter card handing over to the world, a custom-look founder walking in, name tag, blueprint specs on words, `beats` |
| `examples/02-timeline-boom.js` | `S.timeline` across decades, `S.grow` paced to it, assembly line behind the figure, plate handing over |
| `examples/03-crash-and-deal.js` | storm sky, falling chart, a second figure entering, contract signed and sealed on words |

Each has a matching `.txt` script: copy both into a reel to see it run.

## Opening (`enter`, every style)

A scene option, not a code call: `"enter": "none"` in `scenes.json` makes the scene open on its built picture
(frame 0 shows the scene as it is at 1 s, then runs at three-quarter speed until it meets the real clock at 4 s; a cue in
the first 4 s lands up to 1 s early). In code `V.enter` is that hold in seconds (0 for a normal build-in). Use it
on the first scene of a reel.
