# Marker Board engine: the drawing API for shot code (`S`)

Every scene is custom shot code: the body of `function scene(V, S, root)`. A realistic hand holding a marker draws
**everything** on a whiteboard in real time. You never animate opacity or slide things in: you call drawing functions,
and the engine schedules the strokes, moves the hand along the exact pen path, lifts it between strokes, scribbles
colour in after outlines and rests the hand below the safe area (still moving) when it has nothing to draw.

All coordinates are **board pixels**. At the start the camera shows the board rect `(0, 0)` to `(V.width, V.height)`
(1080x1920 for a reel); pan elsewhere with `S.panTo`, `S.page(i).go()` or `S.view`. Size everything from `S.safe()`
and `S.u(px)` (a 1080-based unit, the same as `V.s(px)`).

Every drawing call takes `at` (seconds). Omit `at` and it starts right after the previous drawing (`+0.15 s`), like a
simple timeline. **There is only one hand**: if two drawings overlap in time, the later one waits until the hand is
free, so `at` means "not before". Every call returns an **item** `{ x, y, w, h, cx, cy, t0, t1, end, g }`: its board
bounding box and its draw interval, which you can pass to `S.arrow`, `S.circle`, `S.underline`, `S.box`, `S.view` and
use for timing (`at: item.t1 + 0.1`).

```js
// Body of scene(V, S, root). Narration: "Every great invention starts with a simple idea, and that idea starts with one good question."
const sa = S.safe();                                  // x 60..960, y 250..1594 on 1080x1920
S.board(root, { hand: "medium" });
S.write("Every great *invention*", { x: sa.cx, y: sa.y0 + S.u(30), anchor: "top", size: S.u(84), at: 0.15 });
const bulb = S.doodle("lightbulb", { x: sa.cx, y: sa.y0 + sa.h * 0.42, size: sa.h * 0.5, at: S.cue("idea", 1.6), dur: 1.6 });
const line = S.write("one good *question*", { x: sa.cx, y: sa.y1 - S.u(130), size: S.u(92) });
S.arrow(bulb, line, { bend: 0.35, color: "blue" });
S.underline(line, { double: true, at: S.cue("question", 0.5) });
```

Worked shots to borrow techniques from are in `examples/` (see `examples/README.md`); the starter is `starter/01-intro.js`.

## Portrait layout (1080x1920)

- `S.safe()` returns `{ x0, y0, x1, y1, w, h, cx, cy }`. Tall frames: x 60..960, y 250..1594 (the right 120 px and the
  bottom ~300 px are under the platform's buttons and caption bar, the top 250 px under the account line). Wide frames:
  7 % / 7.5 % margins. `cx` is 510, not 540: centre text on `sa.cx`, not on `V.width / 2`.
- Read top to bottom: a hand-lettered line at the top (`anchor: "top"`, `y: sa.y0 + S.u(30)`), one hero doodle in the
  middle (`size` about `sa.h * 0.4` to `0.5`), the payoff line low (`y: sa.y1 - S.u(130)`). Side by side only for two
  small doodles (each about `sa.w * 0.4`).
- Text that must be read: `size` S.u(64) or more (cap height in px; S.u(84) to S.u(100) for a headline). Keep labels to
  1 to 5 words; `maxWidth` defaults to the safe width and long text shrinks to fit `maxLines`.
- **Kept inside automatically:** while the camera has not moved yet, a doodle or text block that would cross the safe
  area is slid back inside it (`keepIn: false` on a call turns this off). After a pan, place things yourself.
- Defaults: a doodle or text with no `x`/`y` is centred on the safe area.
- The resting hand never covers the layout: it lays the marker almost flat and waits BELOW the safe area (on a tall
  frame in the bottom strip the platform's caption bar covers; the whole hand stays under y 1620), so you can use the
  whole safe area, corners included. On a wide frame there is no free strip, so it picks the margin spot that covers
  the fewest drawings (see `rest` under Board).

## Never still

The kit fails a reel when the picture stops changing for 0.3 s. The engine keeps the board alive by itself:

- While drawing, the hand and the strokes move.
- In a pause between strokes the lifted hand sways and rocks on its way to the next stroke.
- With nothing to draw (before the first stroke, in a pause over 1.25 s, after the last stroke) the hand goes to its
  rest spot below the safe area and keeps moving there (the tip circles a flat loop while the wrist rocks, so the motion
  never pauses). This is what holds a finished board above the motion floor, so keep it on (`rest: false` sends the
  hand off-frame and the finished board stands still).

What you still have to do: keep drawing through the scene (one drawing per spoken phrase), start the first drawing at
once (`at: 0.15`) so frame 0 is never an empty board, and use a pan (`S.page`, `S.panTo`) or an erase for a new
thought rather than a long hold.

**First scene of a reel:** the kit opens it on its built picture (`"enter": "none"`): frame 0 shows the board as it is
at 1 s, then the scene plays at three-quarter speed until it meets the real clock at 4 s. So drawings scheduled before 1 s are
already there on frame 0, and cues in the first 4 s land up to 1 s early.

## Board

### `S.board(root, opts?)`

Creates the whiteboard and the hand. Call it first (a drawing call without a board makes one). Returns `{ svg, root, defs }`. `opts`:
- `hand`: `"light" | "medium" | "tan" | "brown" | "dark"`, the skin tone of the hand (default light). Keep it the same across a video.
- `sleeve`: CSS colour of the shirt sleeve (default navy `#34405A`).
- `paper`: `"white"` (default) | `"cream"` | `"grid"` (faint blue squares).
- `handScale`: hand size multiplier (default 1).
- `rest`: where the idle hand waits (before the first stroke, in a pause over 1.25 s, after the last stroke):
  - `"auto"` (default): for each pause, the spot whose hand covers the fewest drawings on screen, then the least of the
    safe area, preferring the right and the spot of the pause before. On a tall frame every spot is below the safe area.
  - `"right"` | `"center"` | `"left"`: always that spot along the bottom margin.
  - `{ x, y }`: a fixed screen point for the pen tip (the hand lies flat with the arm going down from there; you make
    sure it covers nothing).
  - `false` (or `"off"`): off-frame (the board then stands still between drawings, so the motion check can fail).
- `drift`: slow camera zoom over the scene, e.g. `-0.03` pulls back 3 % (default 0). A negative drift is safe for the safe area; a positive one pushes edge content out. It is too slow to count as motion on its own.

## Drawing

### `S.doodle(name, opts) -> item`

Draws a library doodle centred at `(x, y)`: outline strokes first, then colour scribbled in.
`opts`: `x, y` (centre, default the safe-area centre), `size` (box width in px, default `S.u(260)`), `at`,
`dur` (outline + colour time; default from the stroke length, about 0.6 to 4 s), `speed` (multiplier),
`color` (replaces the main fill colour: `red blue green orange yellow purple pink teal brown grey sky` or a hex),
`ink` (outline colour, default black), `fill: false` (outline only), `fillDur`, `rot` (degrees), `flip` (mirror),
`weight` (line weight multiplier), `wobble` (hand jitter in px), `keepIn` (default true, see Portrait layout).
Doodles are drawn in a 100x100 box, so the bounding box is at most `size` x `size` (often a little smaller).

**Library (97):** lightbulb, brain, coins, money, money-bag, piggybank, house, globe, clock, rocket,
heart, gears, chart-up, chart-down, chart-pie, magnifier, phone, laptop, book, trophy, target, mountain,
tree, sun, cloud, cloud-rain, car, factory, thought-bubble, speech-bubble, star, check, cross, warning,
question-mark, exclamation, battery, shield, key, lock, gift, calendar, map-pin, handshake, plant,
hourglass, flag, megaphone, envelope, atom, document, puzzle, scale, pencil, coffee, airplane, team,
cart, eye, water-drop, fire, lightning, graduation-cap, dna, thumbs-up, robot, crown, city, truck,
umbrella, wifi, arrow-right, arrow-up, arrow-down, light-switch, seedling,
stick figures `stick-stand, stick-wave, stick-walk, stick-run, stick-cheer, stick-think, stick-point,
stick-sit, stick-sad, stick-shrug, stick-jump, stick-worried`, sketch portraits `face-happy, face-sad,
face-surprised, face-worried, face-angry, face-woman, face-woman-bun, face-man, face-professor`.
Common synonyms work (`idea`, `growth`, `home`, `goal`, `ai`, `seed`, `water`...). `S.doodles` lists every name,
`S.hasDoodle(name)`, `S.pickDoodle(text)` returns the best doodle for a phrase. A name that matches nothing draws a
lightbulb and adds an error to `__scene.errors` (so `kit scene check` shows the typo).

### `S.figure(pose, opts) -> item`

Stick figure: `pose` is one of `S.poses` (`stand wave walk run cheer think point sit sad shrug jump worried`; an
unknown pose draws `stand`). Same opts as `S.doodle` (`size` = figure height). `flip: true` makes it face left.

### `S.write(text, opts) -> item`

Hand-letters text glyph by glyph with a single-stroke handwriting font (A to Z, a to z, 0 to 9, punctuation, common
accents; other scripts fall back to a marker-style system font revealed under the hand).
`opts`: `x, y` (default the safe-area centre), `anchor`: `"center"` (default: x, y is the block centre) | `"top"`
(x = centre, y = top) | `"bottom"` (x = centre, y = bottom) | `"left"` (x = left edge, y = vertical centre) |
`"top-left"` | `"bottom-left"` | `"right"` (x = right edge) | `"top-right"`, `align` (`"center" | "left" | "right"`),
`size` (cap height px, default `S.u(64)`), `maxWidth` (default the safe width), `maxLines` (default 3; text shrinks to
fit), `color` (default black), `em` (colour for `*emphasis*` words, default red), `at`, `dur`, `speed`, `weight`
(stroke width as a share of size, default 0.085), `lineHeight` (default 1.6), `balance: false` (keep greedy line
breaks; by default lines are balanced so no word is left alone), `keepIn`.
Wrap words in `*asterisks*` to write them in the emphasis colour; `\n` forces a line break. The item also has `size`
(after shrinking) and `lines`. Default duration is about 0.06 s per letter.
`S.measureText(text, size)` is the width of one line; `S.measureBlock(text, { size, maxWidth, maxLines })` returns
`{ w, h, size, lines }`, the box `S.write` will use (measure first to place an arrow or stack lines).

### `S.path(d, opts) -> item` and `S.line(x1, y1, x2, y2, opts) -> item`

Draw any SVG path in board coordinates by hand (every subpath is one pen stroke).
`opts`: `at, dur, speed, color` (default black), `width` (default `S.u(5)`), `wobble` (hand jitter in px, `0` = exact).

### `S.fill(d, color, opts) -> item`

Scribble marker colour into any closed path (clipped to it), e.g. after drawing its outline with `S.path`.
`opts`: `at, dur, spacing, opacity, behind` (default true: placed under the lines).

## Emphasis and connections

- `S.arrow(from, to, opts)`: curved hand-drawn arrow between two items (or `{x, y}` points); it starts and ends at the items' edges. `opts`: `at, dur, color` (default blue), `width, bend` (-1 to 1, default 0.2; 0 = straight), `head` (default true), `pad`.
- `S.circle(target, opts)`: scribbled ellipse around an item or rect (default red). `opts`: `at, dur, color, pad, width`. It is wider than its target: leave about S.u(40) around a circled item.
- `S.underline(target, opts)`: marker underline (default red); `double: true` for two strokes.
- `S.box(target, opts)`: sketchy rectangle around an item (default blue).

All of these return items and appear in `S.inspect`; a mark that runs off the frame (an arrow drawn across a pan) is
not reported, text and doodles always are.

## Camera and board behaviours

- `S.panTo(x, y, { zoom = 1, at, dur = 1.1 })`: glide the camera so board point `(x, y)` is at the centre of the frame. The hand keeps drawing during pans, so draw the connecting arrow while panning. Returns `{ t0, t1, end }`.
- `S.page(i, dir = "down")`: the board as frame-sized pages. Page 0 is the opening frame, page 1 the next frame-sized area below (or `"right"`; `"up"`/`"left"` go the other way). Returns that page's safe area in board pixels `{ x0, y0, x1, y1, w, h, cx, cy, dx, dy }` plus `go({ at, dur, zoom })`, which pans there. Lay each page out from its own box exactly as you would page 0.
- `S.view(rectOrItem, { at, dur = 1.2, pad = 0.12 })`: fit a board rect into the safe area (the "pull back to reveal the whole board"). Text shrinks with the zoom: a pull-back over several pages makes S.u(90) text unreadable, so use it on one or two pages' worth.
- `S.camera(t)` returns `{ x, y, z }`, the camera at time t.
- `S.erase({ at, dur = 1.3, area })`: the hand picks up an eraser and wipes the visible board (or `area`) clean; a faint ghost stays, like a real whiteboard. Drawings after the erase land on a fresh layer.
- `S.dragIn(name, { x, y, size, at, dur = 0.9, from: "right" | "left" | "bottom", color, rot, flip })`: the hand slides a finished, coloured doodle in from off the board and lets go. Use it once at most ("here is one I made earlier").

## Timing

- `S.cue(word, lead = 0.4, after?, fallback?)`: when to START a drawing so it lands on a spoken word: the word's start minus `lead`, never below 0. `after` (seconds) finds a later repeat of the word. A word the scene's narration does not contain adds an error to `__scene.errors` and falls back to `fallback` seconds, or else its estimated place in the text. Leads: about 1 to 1.6 s for a doodle (it must be recognisable on the word), 0.2 to 0.6 s for text, 0.1 to 0.3 s for a circle or underline.
- `V.at("word")` (the shared runtime) is the raw start of a word; it falls back silently, so prefer `S.cue`.
- `S.wait(sec)` pushes the auto-cursor (the next drawing without `at` starts later); `S.cursor()` / `S.setCursor(t)` read and set it.
- `S.syncTimes(words, { lead })`: start times for a list of narration words in order (missing ones are spread evenly).
- `S.plan(items, { gap, start })`: give each item `{ land, dur, lead }` (land = when it should be recognisable, lead = share of `dur` drawn before that); it sets `start`, `dur` and `end` so items follow one another, land near their words, start by 0.2 s and finish a second before the end.
- Budget: roughly one doodle (1 to 2 s) or one short line of text (about 1 s) per spoken phrase. A drawing that would end after the scene adds an error to `__scene.errors`: give it less to draw, a shorter `dur` or earlier times.

## Colours

`S.ink` = `{ black, blue, red, green, orange, yellow, purple, brown, grey, pink, teal, sky }` marker colours; any of
those names (or a hex) is accepted wherever a colour is asked for. `S.colorOf(name)` resolves a name;
`S.color(i)` cycles blue, red, green, orange, purple, teal.

## Rules

- Draw everything with these functions: never fade, slide or scale elements in, never use HTML text.
- `S.render(templateId, ...)` and `S.templates` are the engine's own internal scenes (used for the error fallback). A
  reel never uses them: every shot is written for its reel.
- Black outlines, red for the one emphasised word, blue for secondary text and arrows, green for good; keep each scene
  to two or three colours besides black.

## Test helpers

- `S.inspect(t)` returns the screen boxes `[{ kind, label, x, y, w, h, moving }]` of the drawings visible at time t
  (`kind`: `doodle`, `text`, `mark`); `kit scene check` uses it for the safe-area check.
- `S.flush()` draws the current frame; `S.fallback(root, narration)` draws a simple board when a shot throws.

## Opening (`enter`, every style)

A scene option, not a drawing call. `"enter": "none"` makes the scene open on its built picture: frame 0 already shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands still, and after that time is untouched, so the voice and the word cues stay in sync (a cue in the first 4 s lands up to 1 s early). A number sets that start point in seconds (0 to 3). The kit gives the first scene of a reel `"enter": "none"` unless the scene sets its own; later scenes keep their build-in, which reads as the cut. In shot code `V.enter` is the hold in seconds (0 for a normal build-in).
