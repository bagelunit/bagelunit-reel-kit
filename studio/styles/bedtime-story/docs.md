# Bedtime Story engine - the shot API (`S`)

A shot is the body of `function scene(V, S, root)`: code you write for this reel, cued on the narration's words.
Everything is a painted picture-book page on a 1080x1920 frame: watercolour locations painted at build time,
pen-and-wash characters and objects (SVG), book-set serif type. All sizes and positions are **px in the frame**
(`V.width` x `V.height`); use `V.s(n)` for sizes so they scale. Every function here is a pure function of time:
no timers, no `Math.random`, no `Date`.

Start from `starter/01-intro.js`; borrow techniques from `examples/` (journey on a trail, a big number in an inset
painting, a two-voice exchange). Read `SKILL.md` for the look.

## Skeleton (9:16)

```js
const b = S.book(root);                         // the page, a page turn at 0, the camera (floats by itself)
const L = S.layout("art-top");                  // where things go: L.art, L.text, L.title, L.feet, L.castHeight
const pt = S.painting({ location: "forest", time: "dusk", ...L.art, edge: "b", groundTop: L.groundTop, horizon: L.horizon });
const wren = S.character("wren", { x: V.width * 0.3, y: pt.ground(0.3), height: L.castHeight });
wren.enter(0.2).talk();                         // fades in, lip-syncs to every spoken word
wren.gesture(S.cue("met"), "wave");             // cue on a spoken word, never on typed seconds
S.pageText("Deep in the old wood, *Wren* met a fox.", { ...L.text, size: V.s(60), dropCap: true }).show(0.2).speak(0.25);
```

## Timing

| Call | Does |
|---|---|
| `S.cue(word, after?, fallback?)` | Start time of a spoken word (or phrase) at or after `after`. A word that is not spoken falls back to where it sits in the narration text, then to `fallback`, then to `after + 0.4`. **Use this instead of `V.at`**: `V.at` returns 0 for a word that is not in the narration, which fires the beat on the first frame. |
| `S.find(word, after?)` | Like `S.cue` but `null` when the word cannot be placed. |
| `S.lineWindows(lines)` | `[{ start, end, found }]`, one window per narration line (in order) for dialogue; a line that is not found gets an even share of the time. |
| `S.speechSpan()` | `{ start, end }` of the spoken words. |
| `V.duration`, `V.words` | Scene length (s) and the word times `[{ word, start, end }]`. |

Keep every beat inside the scene: the last ~0.6 s should only settle.

## The page, the layouts and the camera

| Call | Does |
|---|---|
| `S.book(root, { turn?, turnDur?, camera? })` | Call once, first. The paper (texture, tea-stained deckled edge, grain over everything), a page turn at t = 0 (`turn: false` for none; the first scene of a reel opens on its built picture anyway), and the camera. Returns `b` with layers `back, mid, cast, front, text, fx, top`, `b.camera`, `b.tl` (a `V.timeline()`), `b.safe`. |
| `S.layout(kind)` | Rects for a 9:16 page. `kind`: `"art-top"` (painting on the top two thirds, text below; default), `"art-bottom"` (text on top, a tall painting below: journeys, landscapes), `"full"` (the painting fills the frame, text on a cream card: put `S.card({ ...L.card })` first), `"inset"` (an oval vignette painting in the middle, a title above, text below). Returns `{ art, text, title, card?, feet, castHeight, groundTop, horizon, safe }`. `art` may bleed off the frame; `text` and `title` sit inside the safe zone with room for the camera float; `feet` is a floor line for the cast inside the safe zone; `castHeight` is the adult height (300 units) that fills the picture (children are about 0.7 of it, `pippin` 0.5, `sage` 0.55). Pass `groundTop` / `horizon` to `S.painting` so its floor meets `feet`. |
| `b.camera` / `S.camera(opts?)` | The camera is ON by default: the whole page floats on a slow loop (at most 28 px sideways, 17 px up and down) and the picture (paint, cast, objects, particles) pushes in slowly about the first painting's centre. Type, the paper and the page turn never zoom, so text stays exactly where the layout put it. `.set({ zoom = 1.06, push = 0.06, float = 1 (0..1), period = 8, focus: [x, y] or a character })`, `.to(at, dur, { zoom, focus })` (an eased move: lean in on a speaker, follow a walk), `.off()`, `.at(t)`, `.map(x, y, t)` (where a picture point shows). `S.book(root, { camera: false })` turns it off: then nothing moves unless you move it. |
| `S.safe()` | The safe zone `{ x0: 60, y0: 250, x1: 960, y1: 1620 }` (scaled to the frame). Keep everything the viewer must read inside it; the bottom 300 px and right 120 px are covered by the app. |

Layers, bottom to top: `back` (paintings), `mid` (washes, trails), `cast`, `front` (objects), `text`, `fx`
(particles), grain, `top` (page turn). The camera zooms `mid`, `cast`, `front`, `fx` and the paint inside each
painting; `text` and `top` only float.

## Paintings and washes

| Call | Does |
|---|---|
| `S.painting({ location, time?, x, y, w, h, edge?, horizon?, groundTop?, sun?, bloom?, bloomDur?, pan?, ambient?, seed?, parent? })` | Paints a location into the box. `location`: `forest village meadow seaside night-sky cottage mountains` (synonyms like `woods`, `beach`, `home`, `garden` work). `time`: `day dusk night`. `edge`: `"soft"` (feathered all round, default), `"oval"`, `"none"`, or the feathered sides, e.g. `"b"`, `"tb"`. `horizon`, `groundTop`: fractions of the box height (move the land up or down). `sun: [fx, fy]` moves the sun or moon, `sun: false` leaves it out. Blooms in at `bloom` (s, default 0.05). Built-in ambient life (clouds, birds, smoke, leaves, butterflies, fireflies, stars, fire, boats, waves). A side that touches the frame is painted further out so the floating page never shows past it. Returns `{ el, x, y, w, h, ground(fx), groundY, bloom(at, dur) }`; `ground(fx)` is the floor line (px) at horizontal fraction `fx` of the box: stand characters on it. |
| `S.wash({ x, y, w, h, color, shape: "blob"/"oval"/"rect"/"cloud", alpha?, solid?, pencil?, parent? })` | A loose watercolour wash (in `mid` unless `parent`). `.bloom(at, dur)`, `.out(at)`. |
| `S.card({ x, y, w, h, at?, color?, alpha? })` | A steady cream paper card in the text layer, slid under any words already set. Use it for text over a full-bleed painting (`{ ...L.card }`). |
| `S.colors` | `paper cream ink terracotta rust rose blush ochre honey butter gold sage moss leaf spring forest pine sky skyLt blue sea teal navy night indigo plum lilac violet brown bark wood sand stone slate snow`. Any `color` option also takes these names or `#rrggbb`. |
| `S.locationNames`, `S.cast`, `S.gestures`, `S.objectNames`, `S.templates` | Valid names. |

## Characters (the recurring cast)

`S.character(name, { x, y (feet px), height (px of a 300-unit adult), face: 1 | -1, parent? })`. Cast: `wren`
(girl, mustard raincoat), `oli` (boy, striped jumper), `nana` (grandmother), `rusty` (fox), `bramble` (bear),
`pippin` (rabbit), `sage` (owl). Give everyone the same `height` and true relative sizes follow. They breathe,
sway, blink and wag on their own.

| Method | Does |
|---|---|
| `.enter(at, how?, dur?)` | `"fade"` (default, soft rise), `"paint"` (pencil draws, washes soak in), `"walk-left"` / `"walk-right"` (walks in from that side of the frame; hidden before `at`). |
| `.exit(at, how?, dur?)` | `"fade"`, `"walk-left"`, `"walk-right"`. |
| `.talk(from?, to?)` | Lip-sync (five mouth shapes, or the owl's beak) on the spoken words in the window + a head bob. One call per speaking window. |
| `.gesture(at, kind, dur?)` | `wave point present open cheer think shrug hold heart nod wonder`: eases in, holds, eases out. |
| `.pose(at, kind)` | Holds a pose from `at` on. |
| `.look(at, dx, dy?)` | Eyes: dx -1..1 left/right, dy -1 up .. 1 down. |
| `.walkTo(at, x, dur?)`, `.turn(at, dir)` | A gentle walk (legs, bob) to an absolute x; flip facing. |
| `.follow(fn)` | Drive the position from `fn(t) -> { x, y, moving, dir, dist }` (what trail walkers use). |
| `.headCenter(t)`, `.headTop()`, `.headBox(t)`, `.mouthPoint(t)`, `.box(t)`, `.xAt(t)`, `.width`, `.el` | Geometry for bubble tails and layout (picture space: the camera zoom is not applied). |

## Words on the page (steady type)

| Call | Does |
|---|---|
| `S.pageText(text, { x, y, w, h, size?, align?, italic?, dropCap?: true / "illuminated", color?, emColor?, valign?: "top" / "center" / "bottom", lh?, minSize?, maxSize? })` | Book-set serif that fits its box (`{ ...L.text }`). `*word*` = rust italic with a painted wash swiped under it when spoken. Body text never shrinks below about 40 px unless you pass `minSize`: a box that is too small overflows and the safe-area check reports it. Returns `{ el, words, show(at, dur), speak(from, to, { dim }), box(), top, bottom, moveBy(dy), moveX(dx) }`; `speak` inks each word in as it is spoken (unspoken words wait at `dim`, 0.2). Use 52 to 64 px for body text. |
| `S.paintedText(text, { x, y, w, h, size?, colors?, all?, italic?, align?, valign?, maxLines?, at?, dur? })` | A title: `*words*` (or all of it with `all: true`) filled with a painted texture, brushed on from the left at `at`. 80 to 120 px. |
| `S.bubble(text, { cx, bottom, maxW?, tail: { x, y }, kind: "speech" / "thought", from, to?, size? })` | Painted speech or thought cloud, centred on `cx` with its bottom at `bottom`, kept inside the safe zone, tail toward `tail` (use `character.headCenter(t)`). Words ink in from `from`. Text 46 px by default, never under 38. |
| `S.label(text, { x, y, w, size?, align?, color?, italic?, at? })` | A small-caps line (chapter titles, captions), 44 px by default, shrinks to fit `w` down to 34 px. |
| `S.ornament("fleuron" / "corner", { x, y, w, flip? })` | A pencil-and-wash divider or corner vine; `.paintOn(at)`. |
| `S.bigNumber(value, { x, y, w, size?, prefix?, suffix?, decimals?, at, dur?, colors? })` | A big painted numeral that counts up from `at` over `dur`, then keeps a slow breath. `x, y` is the top left of its line, centred in `w`; it shrinks to fit `w`. Light `colors` (`["butter", "honey", "cream"]`) read on a night sky. |

## Painted objects, trails and ambient life

| Call | Does |
|---|---|
| `S.object(name, { x, y, size, rotate?, parent?, show?, idle?, at? })` | A pen-and-wash object centred on x, y (in `front`, over the cast; `parent: b.mid` puts it behind). Names: `apple pear acorn mushroom leaf flower tulip tree pine forest house castle tower lighthouse windmill bridge well mountain boat star moon sun cloud rainbow heart book key lantern candle teacup cake bread honey basket umbrella feather shell fish bird butterfly crown gift clock letter map compass egg carrot berries seed snowflake tent cave lake village` (plurals and a few synonyms work; any other word becomes its initial on a sage wash). Once it has landed it sways gently (`idle: 0` or `.still()` stops that). Methods: `.paintOn(at, dur)` (pencil first, then the colour soaks in; the default, at 0.3 s), `.fadeIn(at, dur)`, `.bob(amp, speed)`, `.out(at, dur)`, `.box()`. |
| `S.trail(points, { at?, dur?, times?, width?, color?, dots?, road?, roadAt? })` | A painted road with a dotted trail through `[[x, y], ...]` (px). The dots draw on from `at` over `dur`, or stop by stop with `times` (one time per point: arrive at point i at `times[i]`). Returns `{ at(f), point(i), progress(t), walker(name, { height }) }`; `walker` makes a cast member walk the road, facing the way they go. |
| `S.fireflies({ x, y, w, h, n, color?, dim?, from? })`, `S.leaves({ x, y, w, h, n, kind: "leaf" / "petal" / "seed" / "snow", from? })`, `S.twinkles({ x, y, w, h, n, color? })` | Drifting glowing motes, falling leaves or petals or snow, twinkling stars (`{ ...L.art }` fills the picture). |
| `S.paintOn(el, at, dur)`, `S.washMarkup(points, color)`, `S.penMarkup(points)` | Paint-on for your own SVG built from wash and pencil markup. |
| `S.onFrame(fn(t))` | Your own per-frame code; read `t` only. |

## Motion rules (the kit checks them)

- Nothing may stand still for 0.3 s. The camera float gives every frame some motion; add life where the eye is:
  a talking character, a gesture on a key word, an object painting on, particles. A painting without characters
  still drifts.
- Keep readable things inside `S.safe()`; use `S.layout()` rects. A zoomed picture item near the edge moves
  outward by up to ~6 %, so keep characters and objects about 60 px in from the safe edge.
- `S.inspect(t)` lists the screen boxes (text, labels, titles, numbers, bubbles, objects, characters) as the viewer
  sees them; `kit scene <dir> check` uses it.

## Opening (`enter`, every style)

A scene option, not a template prop. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows the subject and the title instead of an empty build-in, so a reel's hook frame is never blank. Frame 0 shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands still, and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s lands up to 1 s early). A number sets that start point in seconds (0 to 3). Give it to `core/build-scene.mjs --enter none`, or as `"enter"` in a scene's props (taken out before the template sees them). In custom code `V.enter` is the hold in seconds (0 for a normal build-in). Use it on the first scene of a reel; later scenes keep their build-in, which reads as the cut.

## Internal templates

`S.render(id, root, props)` still draws the engine's own whole-page templates (`S.templates`); the kit does not
plan reels with them. Read them in `engine.js` for more techniques (the map, the winding path, the dream cloud).
