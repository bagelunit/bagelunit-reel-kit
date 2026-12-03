# Paper Theatre engine - custom-mode API (`S`)

Everything is cut paper on a craft table, animated **stop-motion style**: motion advances in
steps (default 10 steps/s = "on threes" at 30 fps) and every held piece "boils" (tiny seeded
jitter per step, like hand-placed paper). All S.* sizes and positions are **px** (use `V.s(n)`
/ `S.u(n)`; frame = `V.width` x `V.height`). Do not use `V.timeline()` directly for paper
pieces - use the piece methods below (or `S.tl()` for DOM you build yourself), otherwise the
motion is smooth video motion, not stop-motion.

Every shot is custom code for its reel (the body of `function scene(V, S, root)`). Start from
`starter/01-intro.js`; borrow techniques from `examples/` (`02-pinboard-list`: a list pinned to a cork board;
`03-myth-flip`: a card that flips from myth to fact). Frame: 1080x1920; keep readable things inside the safe zone
x 60..960, y 250..1620 (`S.safe()`).

## Skeleton (9:16)

```js
const sc = S.scene(root, { set: "countryside" });      // world + diorama; returns layers and the ground line
const L = S.layout("stage");                            // title, bubble, feet, puppetSize, left / right / centre
const pip = S.puppet("pip", { x: L.left, y: L.feet, size: L.puppetSize * 0.85 });
pip.enter(0.1, "left").talk();                          // hops in, mouth syncs to V.words
S.cutText("*Rain*", { mode: "ransom", size: V.s(150), y: L.title.y }).place(0.2);   // centred at the top
S.bubble("Where does *rain* come from?", { from: pip, y: L.bubble.y + L.bubble.h / 2, until: S.cue("the") });
S.prop("sun", { parent: sc.mid, x: V.width * 0.24, y: 620, size: V.s(210) }).place(S.cue("sun") - 0.15, "drop");
```

## Layout and timing helpers

| Call | Does |
|---|---|
| `S.layout(kind)` | Rects for a 9:16 stage. `kind`: `"stage"` (title, a bubble band, two puppets; default), `"talk"` (bigger puppets, a tall card or bubble zone), `"board"` (a big `board` rect for cards and lists, small puppets). Returns `{ title, bubble, board?, stage, ground, feet, puppetSize, left, right, centre, safe }`; stand puppets with `{ x: L.left, y: L.feet, size: L.puppetSize }` (keep the right one about 60 px in from `L.right` if it gestures). |
| `S.cue(word, after?, fallback?)` | Start time of a spoken word at or after `after`; a word that is not spoken falls back to its place in the narration, then `fallback`, then `after + 0.4`. **Use it instead of `V.at`**, which returns 0 for a missing word. `S.find(word, after)` is the same but `null` when missing. |
| `S.beats(list, { lo, hi, gap })` | Landing times for `[{ label, keyword }]` in order, spread when a word is missing. |
| `S.bubble(text, { from, x, y, maxW, maxH, size, at, until, color, mode })` | A paper speech bubble (cut-paper strip words inside, each landing as it is spoken) centred on `x, y`, kept in the safe zone, its tail pointing at the top of `from`'s head (a puppet) or at a point `[x, y]`. Pops in just before its first spoken word (or at `at`) and pops out at `until` (`outHow` for another exit). Returns `{ piece, text, box(), out(at) }`. Text 60 px by default. |

## World & sets

| Call | Does |
|---|---|
| `S.scene(root, { set?, push? })` | Creates the stop-motion world (layers `bg/back/mid/front/top`, lamp light, vignette, exposure flicker, stepped camera push-in `push`=0.03). `set`: a diorama or backdrop name. Returns `{ ground, bg, back, mid, front, top, W, H }`. Call once, first. |
| `S.set(name)` | Adds a diorama/backdrop to the current world. Dioramas: `town`, `countryside`, `kitchen`, `classroom`, `ocean`, `underwater`, `space` (layered paper, with stepped ambient life: drifting clouds, turning sun, bobbing waves, leaping fish, swaying weed, twinkling stars, swinging rocket...). Backdrops: `kraft`, `cardboard`, `cork`, `felt`, `mat` (green cutting mat), `night`, `paper:#hex`. Returns `{ name, ground }`. |
| `S.setNames`, `S.cast`, `S.propNames`, `S.gestures` | Lists of valid names. |
| `S.stage(root)` | Compatibility: paper world + a padded flex column in the top layer (shared helpers then work, but prefer paper pieces). |

Layers: put scenery in `back`/`mid`, characters & hero props in `front`, labels/text in `top`.
`sc.ground` is the floor line (px) of the set - stand puppets and grounded props on it.

## Pieces (everything that moves)

`S.paper`, `S.prop`, puppets' `.piece`, cut-text pieces and `S.piece(el)` all return a **piece**:

| Method | Motion (all stepped, shadow lifts while moving) |
|---|---|
| `.place(at, how?, {dur}?)` | Entrance. `how`: `"hand"` (default: slides in lifted and presses down), `"drop"` (falls from above the frame, bounces), `"pop"` (grows out), `"stamp"`, `"flip"` (unfolds from its bottom/top), `"slide-left"|"slide-right"|"slide-up"|"slide-down"` (from off-frame). Hidden before `at`. |
| `.move(at, dur, {x, y, r, s, sx, sy, o}, {ease, lift, arc, hops}?)` | Move to offsets (px from its base position, deg, scale). |
| `.hop(at, dx, dy, {hops=2, height, dur=0.5 per hop})` | Hand-moved hops (no walk cycles in this style). |
| `.wiggle(at, dur, deg)` | Rock back and forth (e.g. a swinging card). |
| `.flip(at, dur, axis "y"|"x")` | Paper flip (squash to an edge and back). |
| `.set(at, props)` | Instant re-placement. |
| `.out(at, how?)` | Exit: `"lift"` (default, picked up out of frame), `"drop"`, `"slide-left/right"`, `"pop"`; hidden afterwards. |
| `.poseAt(t)` | Evaluated pose `{x,y,r,s,sx,sy,o}`. |
| `.el`, `.inner` | Outer element (transform) / inner element (boil + shadow). |

`S.piece(el, { parent?, x?, y?, w?, h?, ax?, ay?, r?, boil?, shadow?, z? })` turns any element into a
piece. With `x, y` it is absolutely positioned at that anchor (`ax, ay` 0...1 of `w x h`, default
centre); without, it stays in flow (flex/inline) and moves relative to where layout put it.

## Paper

| Call | Returns |
|---|---|
| `S.paper(shape, { parent, x, y, w, h, color, edge?, tex?, pattern?, r?, ax?, ay?, inner? })` | A cut-paper shape piece centred on `x, y`. `shape`: `rect round circle ellipse blob cloud star burst tri heart tag banner arrow leaf drop hill arch wave ridge` (or an array of `[x,y]` points in design units). `edge`: `"cut"` (scissors, default), `"torn"` (white fibrous core), `"zig"`, `"clean"` or one per side `["torn","cut","cut","cut"]`. `tex`: `"paper"|"card"|"cork"|"felt"`. `pattern`: `"dots"|"stripe"|"check"|"lines"|"grid"`. `inner`: extra SVG markup in design units (box `w/V.unit x h/V.unit`). |
| `S.prop(name, { parent, x, y, size, ground?, r?, color? })` | A paper object (`size` = px height). `ground: true` -> `y` is its bottom. Names: `tree pine house sun cloud moon star planet rocket car boat plane apple book lightbulb coin money heart flower mountain fish cup clock globe gift trophy cake laptop drop leaf flame bolt bread carrot pizza battery magnet phone tooth` (+ aliases like idea, water, fire, time, world). Unknown names become a round paper **sticker** of the matching icon (`S.iconNames`). |
| `S.sheet(parent, { color, shape?, edge?, tex?, pattern? (CSS), cls? })` | An HTML `div` made of paper (texture + cut/torn outline computed after layout); put content in `sheet.content`. Wrap it with `S.piece(sheet, ...)` to animate. |
| `S.tape({ parent, x, y, w?, h?, r?, kind? })` | Washi/masking tape strip with torn ends (`kind`: `"masking"|"pink"|"blue"|"green"|"clear"`). |
| `S.pin({ parent, x, y, color?, size? })` | Plastic push pin. |
| `S.paperMarkup(shape, w, h, fill, opts)`, `S.pinMarkup(cx, cy, r)`, `S.googlyMarkup(cx, cy, r, px, py)`, `S.stitchMarkup(x1,y1,x2,y2)`, `S.propMarkup(name)` | Raw SVG strings (design units) for building your own SVG art; wrap the `<svg>` with `S.svgBox(w, h, { html, scale })` and `S.piece`. |
| `S.colors` | Craft palette: `kraft cream white ink red tomato orange yellow mustard lime green leaf forest teal sky navy night purple lilac pink rose brown wood grey slate sand cork felt chalk`. |

## Cut-paper type

`S.cutText(text, { parent, mode?, size?, maxLines?, maxWidth?, maxHeight?, color?, paper?, ink?, fit? })`
returns `{ el, pieces, place(at, { how?, stagger?, sync? }) }`. `*word*` = emphasis (red strip / accent letters).

| mode | Look |
|---|---|
| `"strip"` (default) | Each word on its own scissor-cut strip (magazine cut-outs). |
| `"ransom"` | Ransom-note collage - every letter on its own scrap, mixed fonts/colours. Titles. |
| `"letters"` | Big letters cut from coloured paper (`color` forces one colour). Numbers/stats. |
| `"label"` | One typewriter label strip. Captions, values. |
| `"stencil"` | Stencilled kraft tag with a punched hole. Short labels. |

`place(at, { sync: true })` lands each word as it is spoken. Text shrinks to fit `maxLines` (default 3) and
`maxWidth`, but never below `minSize` (44 px; labels and stencil tags 36 px): a text that still does not fit takes
more lines, and `S.inspect` reports the real block. Give `x, y` (and `ax, ay`) to place it; without them, on a
layer, it is centred at the top of the safe zone (`y` alone sets the top). It only flows in-line inside an element
you made yourself.

## Puppets (recurring cast)

`S.puppet(name, { parent, x, y (feet), size (px head to feet), face: 1 | -1 })` - paper puppets with
split-pin joints. (`height` is the older scale option: px per 200 rig units, adults come out about 1.3 times
taller; prefer `size`.) People: `mo` (kid, orange hoodie), `pip` (girl, yellow dress, pigtails),
`otto` (grandpa, flat cap, moustache), `ada` (scientist, lab coat, purple bun), `leo` (chef).
Animals: `biscuit` (dog), `mittens` (cat), `hoot` (owl, googly eyes). Give kids about 0.85 and animals about
0.55 of an adult's `size`.

| Method | Does |
|---|---|
| `.talk(from?, to?)` | Mouth replacement (5 cut-out mouths / jaw / beak) on every spoken word in the range (default whole scene) + head bob. |
| `.gesture(at, kind, dur?)` | `wave point cheer shrug think present nod shock` (limbs rotate on their pins; faces right unless `face: -1`). |
| `.look(at, dir)` | Eyes: -1 left ... 1 right. Blinks automatically. |
| `.enter(at, "left"|"right"|"drop"|"pop"|"slide-up")`, `.exit(at, "left"|"right")` | Hop in / out (3 hand-moved hops). |
| `.hopTo(at, x, y?, { hops?, height? })` | Hop to an absolute position. |
| `.place(at, how)` | Same as piece entrances. |
| `.piece`, `.el`, `.svg` | Underlying piece / element. |

## Stop-motion clock

| Call | Does |
|---|---|
| `S.step(fps?)` | Get/set the step rate (6 to 15, default 10). Set it before building. |
| `S.stepTime(t)`, `S.stepIndex(t)` | Quantise a time. |
| `S.onStep(fn(ts, stepIndex, t))` | Per-frame callback with the stepped time - use for your own continuous motion (`ts` only changes 10x/s). |
| `S.tl()` | A `V.timeline()` whose tweens advance in steps (same `to/from/fromTo/set/call` API). |
| `S.boil(k)` | Global boil amount (0 = locked, 1 default, 2 = very handmade). |
| `S.wordAt(t)` | Index of the word being spoken at `t` (-1 when silent). |

## Added by the engine (beyond the API above)

| Call | Does |
|---|---|
| `"slide-left"` etc. | The name is the direction of motion: `slide-left` enters from the right edge moving left, `slide-up` rises from below; for `.out` it leaves in that direction. |
| `.place(at, how, { dur, dist, from })` | `dist` (px) replaces the off-frame start for `drop`, `hand` and slides (a short drop, a short slide); `from` (`"left"`, `"right"`, `"up"`) picks the side `"hand"` comes from. `how: "hop"` with `{ dir, hops, height }` hops in from off-frame (what `puppet.enter` uses). |
| `.flip(at, dur, axis, { swap: [a, b] })` | At the half-way step, element `a` is hidden and `b` shown (front and back of a card; SVG or HTML elements). |
| `.ambient(fn(ts, step))` | Continuous set life on top of the acts: return `{ x, y, r, s, sx, sy, lift, hide }` offsets; called with the stepped time. |
| `.hopAbs(at, x, y, { hops, height, dur })` | Hop to an absolute frame position (what `puppet.hopTo` uses). |
| `.kind(k, label)`, `.box()` | Tag a piece for `S.inspect` (pieces without a kind are scenery); its screen box before motion. |
| `.set(at, { o })` | `o` is opacity and only changes instantly (a cut, never a fade). |
| `S.prop(name, { hang, kind })` | `hang: true` adds a thread up to the top of the frame (lower it with `place(t, "slide-down")`). `kind: null` makes it scenery. Your own `sun` or `moon` prop hides the set's own, so there is never a second sun. |
| `S.cutText(text, { x, y, ax, ay, align, paper, ink, color })` | With `x, y` the block is positioned at that anchor (no wrapper box needed). `paper` / `ink` recolour strips, labels and tags. The result also has `w, h, size, lines, times` (landing time of each word after `place`), `box()` and `out(at, how)`. |
| `puppet.turn(at, face)` | Turn to face right (1) or left (-1) at a time. Puppets also expose `height` (px, head to feet), `halfWidth` and `reach` (px, with an arm raised) for layout. |
| `S.beats(list, { lo, hi, gap })` | Landing times for `[{ label, keyword }]`: keyword, else the longest content word of the label (numbers also as words, `4` = `four`), else spread between known neighbours; in order and inside the scene. |
| `S.safe()`, `S.u(px)`, `S.iconNames`, `S.templates` | Safe zone `{ x0: 60, y0: 250, x1: 960, y1: 1620, w, h, cx, cy }` (scaled to the frame), unit scale, sticker icon names, the engine's internal template ids (the kit does not plan reels with them). |
| `S.inspect(t)` | Screen boxes `{ kind, label, x, y, w, h, moving }` of the visible key pieces (text, props, puppets, cards...). |

Motion: the step clock, the boil, the lamp flicker and the slow camera push keep every frame alive; still, give
the eye something on every beat (a talking puppet, a gesture on the key word, a piece landing).

Notes: motion is quantised to the step clock, so a piece placed at `t` starts on the nearest step and every
pose holds for one step (3 frames at 30 fps). A piece that is still moving after `V.duration` pushes an error.

## Opening (`enter`, every style)

A scene option, not a template prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows the subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands still, and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s lands up to 1 s early). A number sets that start point in seconds (0 to 3). Give it to `core/build-scene.mjs --enter none`, or as `"enter"` in a scene's props (taken out before the template sees them). In custom code `V.enter` is the hold in seconds (0 for a normal build-in). Use it on the first scene of a reel; later scenes keep their build-in, which reads as the cut.
