# Comic engine: the drawing API for shot code (`S`)

A scene's shot file is the body of `function scene(V, S, root)`. It builds one comic page (or a few
pages that turn) inside a motion-comic camera, and schedules everything on the spoken words. Read
`SKILL.md` first for the look, then this page. Working shots to copy techniques from:
`starter/01-intro.js` and `examples/` (listed in `examples/README.md`).

Coordinates are **page px**: the page is exactly `V.width x V.height` (1080 x 1920 for a reel), and at
camera zoom 1 one page px is one screen px. Positions inside a panel are fractions `0..1` of the
panel's bounding box. Times are seconds on the scene's own clock.

## Skeleton

```js
const tStory = S.at("story"), tTiny = S.at("tiny", tStory), tWorld = S.at("world", tTiny);
const pg = S.page("quad");                       // 2 x 2 tall panels inside the safe area
const [A, B, C, D] = pg.panels;
S.scene(A, "city", { mood: "dusk" });  S.scene(B, "lab");
S.read(A, 0);                                    // cut to A at the start
const sam = S.character("sam", { panel: A, shot: "mid", pose: "present", expression: "grin" });
S.caption("This is the story of...", { panel: A, pos: "top", at: 0.15, label: "CHAPTER ONE" });
S.read(B, tTiny);                                // glide to B so it arrives on "tiny"; B inks in
const nova = S.character("nova", { panel: B, shot: "close", pose: "explain" });
S.balloon("A *tiny* cell...", { speaker: nova, at: tTiny });   // words appear as spoken, Nova talks
S.sfx("KA-BOOM!", { panel: B, at: tWorld, burst: true });
```

## Rules that keep a shot passing the checks

- **Cue on words with `S.at("word", after)`.** It returns the spoken time of the word at or after
  `after` (a narration estimate before there is a voice). A word that is not in the scene's narration
  is reported as an error by `kit scene check` and a time just after `after` is used. `V.at` does not
  report it and returns `after` (often 0), which silently stacks every beat at the start. Chain the
  `after` argument so repeated words resolve in order.
- **Safe area:** everything the viewer must read stays inside x 60..960, y 250..1620 (the right
  ~120 px and the bottom ~300 px are under the app's buttons and caption). Pages are laid out inside
  that box (`S.safe()`), the camera fits a focused panel inside it, and lettering is kept inside its
  panel, so normal use stays safe. Things you place by hand in page px are your responsibility.
- **Readable lettering (automatic):** lettering lives on the page, so its size on screen is its page
  size times the camera zoom. Two rules keep it at 44 px or more on screen at every moment it can be
  read:
  1. *Lettered for the reading zoom.* Balloons, captions and caption labels are sized for the zoom
     that reads their panel (`S.readSize(panel)` gives the page-px minimum: 44 for a full-width panel,
     about 22 for a panel the camera reads at zoom 2), and text never shrinks under it to fit.
  2. *Hidden when the camera is too far out.* The camera is a pure function of time, so the engine
     works out for every balloon, caption, SFX and `S.logo` when its smallest letter would be under
     44 px on screen. It fades out (0.12 s) just before a pull-back (`S.camera.page`, a `zoom` below 1,
     a glide to a wider panel) takes it under 44 px, and fades back in when the camera brings it back
     over 44 px (read the panel again). A readable stretch under 0.3 s (the camera only passing
     through) is skipped. So the page view shows the art plus the big lettering: SFX, `S.logo`,
     captions in full-width panels. You can still `end` balloons before a pull-back; you no longer
     have to.

  Lettering that is never 44 px on screen for 0.4 s while it is on (a balloon in a small panel the
  camera never reads, or a `size` that is too small) stays hidden and is reported as an error: `S.read`
  its panel while it shows, make it bigger, or move it to a bigger panel. Text that cannot fit its panel
  at the readable size is reported as an error too: shorten it or give it a bigger panel.
- **Nothing still:** the camera floats on a slow ellipse, backdrops drift behind the characters,
  clouds move, characters breathe and blink. Add beats (a pose, an expression, a balloon, an SFX)
  every 1.5 to 3 s on top of that.
- Build everything synchronously and schedule with times. No timers, no `Math.random` (use `V.rand()`
  or `V.makeRand(seed)`), no `Date`.

## Pages and panels

| Call | Does |
|---|---|
| `S.page(layout, opts?)` | A new page. `layout`: a number 1 to 6, or `"splash"` (1), `"duo"` (2), `"trio"` / `"feature"` / `"strip"` (3), `"quad"` (4), `"five"`, `"six"`. Returns `{ el, panels, over, area }`. |
| page `opts` | `kind`: `grid` (default), `feature` (first panel big), `strip` (all in one direction: rows in portrait); `weights`: relative sizes of the top-level rows (portrait) or columns, for example `[2.3, 1]`; `slant` 0..2 (gutter tilt, default 1); `gutter` (px); `area: {x,y,w,h}` lays the panels out in that box instead of the safe area (for a title above them); `margin` (a plain inset instead of the safe area); `polys` (your own panel polygons in page px); `inset: { panel, corner: "tr"/"tl"/"br"/"bl"/"t"/"b", size: 0.15..0.7, aspect }` adds a small inset panel (it is the LAST panel); `borderless: [i]`; `seed`. |
| Portrait layouts | `3` = two panels on top, one wide below; `3` + `feature` = one big panel on top, two below; `"strip"` = three full-width rows; `"quad"` = 2 x 2 tall panels (each fills the screen when read); `5` = one wide then 2 + 2; `6` = 3 rows of 2. |
| `S.panel(i)` / `S.panels()` | Panels of the current page: `{ i, bbox: {x,y,w,h}, inner, poly, w, h, el, bg, fg, fx }` (`bg`, `fg`, `fx` are SVG groups in panel px). |
| `S.revealPanel(panel, at, style?)` | The panel is a light blue pencil outline until `at`, then its border inks in and its art appears. `style`: `wipe` (default), `pop`, `drop`, `flash`, `none`. A panel that is never revealed is drawn from the start. |
| `S.read(panel, at, o?)` | The motion-comic beat in one call: the camera glides to the panel so it arrives as `at` is spoken, and the panel inks in on the way. `o`: `style` (reveal style), `lead` (s the move starts before `at`, 0.45), `dur` (0.6), `zoom` (multiplies the fit), `anchor`, `ease`, `reveal: false` (camera only). At `at` 0 it cuts. Returns the panel. |
| `S.pageTurn(at, dur?)` | The current top page peels away (a paper curl) and shows the page under it. Each `S.page` call after the first builds a page UNDER the previous one, so call `S.page` once more for every turn. Lay out and fill the second page before or after the call, as you like. |
| `S.scene(panel, name, o?)` | Paint a backdrop: `city`, `street`, `lab`, `space`, `interior`, `sky`, `action` (turning sunburst), `explosion` (pulsing), `halftone`, `focus` (radial lines), `speed` (moving lines), `plain`. `o`: `mood` `day`/`dusk`/`night` (city, street, sky, interior, lab), `palette` `red`/`blue`/`yellow`/`purple`/`green`/`pink`, `cx`, `cy` (centre of action, explosion, focus), `horizon`, `drift` (backdrop parallax: 1 default, 0 off, up to 3). Unknown names fall back to `plain`. |
| `S.focusLines(panel, { at, cx, cy, clear, color, opacity })` | Radial concentration lines that punch in at `at`. |
| `S.speedLines(panel, { at, color, opacity })` | Moving horizontal speed lines from `at`. |
| `S.weather(panel, "rain" or "snow", { at })` | Falling rain or snow in front of the panel's characters. |

## Characters

`S.character(name, opts)`. Cast: `sam`, `nova`, `pip`, `vex`, `bolt`, `ace` (`S.cast`,
`S.castInfo()`). An unknown name is reported and drawn as `sam`.

opts: `panel`; `shot`: `full` | `mid` (waist up) | `close` (head and shoulders) | `xclose` (eyes and
mouth) | `silhouette`; `x` (centre, 0..1 of the panel); `y` (feet for `full`, frame bottom for `mid`
and `close`, face centre for `xclose`, 0..1); `scale` (multiplies the fitted size: 0.8 leaves room
for a balloon); `maxW` (fraction of the panel width); `facing`: `right` | `left` (default: toward
the panel centre); `pose`; `expression`; `silhouette: true`; `box: {x,y,w,h}` (page px: fit the shot
in that box instead of the panel); `at` + `enter` (`pop`, `slide`, `drop`, `fade`) for an entrance.

| Method | Does |
|---|---|
| `ch.pose(name, at)` | Blend to a pose in about 0.3 s: `stand, point, explain, present, wave` (animated), `think, cheer` (hops), `shock, fist, hips, shrug, crossed, run` (animated), `fight`. Chainable. |
| `ch.expr(name, at)` / `ch.expression` | Snap to `neutral, happy, grin, shock, angry, sad, smirk, think, determined, scared` (sweat, anger vein, tear and blush included). Chainable. |
| `ch.talk(from, to)` | Mouth moves with the syllables of the spoken words (Bolt: an equaliser). A speaker's balloon calls it for you. |
| `ch.enter(at, style)` | Entrance (`pop`, `slide`, `drop`, `fade`). |
| `ch.anchor(name)` | Page-px point: `mouth`, `eyes`, `head` (top), `chest`, `feet`, `center` (head centre). |
| `ch.headRect()` / `ch.bounds()` | Page-px boxes of the head and of the visible body (camera targets, layout). |

Characters always breathe and blink.

## Lettering

`*word*` marks the emphasised word (bold italic red). Empty text draws nothing.

| Call | Does |
|---|---|
| `S.balloon(text, o)` | Speech balloon. `speaker` (a character: the tail points at its mouth, it talks while the words are spoken, the balloon avoids faces), `panel`, `kind`: `speech`, `thought` (cloud and bubbles), `shout` (jagged), `whisper` (dashed), `radio` (electronic); `at`, `end`; `x`, `y` (0..1 of the panel: the balloon centre) or auto-placed; `maxWidth`, `size` (px; under `S.readSize(panel)` it shows only while the camera makes it 44 px on screen), `tail: {x,y}` (page px) or `"none"`, `sync: false` (all words at once), `talk: false`, `bounds: {x,y,w,h}`. Returns `{ el, x, y, w, h, at, end, last, panel }` (`last` = when the last word is spoken). Write the balloon text as the exact narration words so they appear in sync. |
| `S.caption(text, o)` | Narration box. `panel`, `pos`: `tl`, `tr`, `bl`, `br`, `top`, `bottom`, or `x`, `y` (0..1, top-left); `at`, `end`; `tone`: `yellow`, `white`, `dark`, `red`; `label` (a red heading such as "MEANWHILE...", never under the readable minimum; the box leaves room under it), `labelSize`; `maxWidth`, `size`, `tilt`; `sync: true` (words appear as spoken); `screen: true` (pinned to the screen, untouched by camera moves; x, y then refer to the safe area). |
| `S.sfx(text, o)` | Animated 3D sound effect: letters pop in one by one, then hold still. `panel` + `x`, `y` (0..1) or, with no panel, `x`, `y` in page px; with a panel and no `x`/`y` it finds a free spot. `at`, `size` (px), `palette`: `fire`, `pow`, `zap`, `ice`, `slime`, `pink`, `red`, `gold`; `rotate` (deg, default -8), `burst: true` or `"#color"` (jagged burst behind, kept inside the bounds), `ramp` (letters grow), `hold` (s, then it pops out), `cameraShake` (true or px), `bounds`. Returns `{ el, x, y, w, h, at, land }`. Like all lettering it is hidden while the camera makes it smaller than 44 px (with `ramp`, the smallest letter is 0.7 x `size`). |
| `S.logo(text, o)` | A big title in extruded letters (1 or 2 lines) that slam in. `x`, `y` (page px centre), `maxW`, `maxH`, `size`, `at`, `palette`, `arc`, `slam: false`. Returns `{ el, at, land, rect, size }` (`land` = when the last letter lands). |
| `S.burst({ panel, x, y, r, spikes, fill, fill2, at, end, aspect })` | A jagged impact burst. With a panel, x, y, r are fractions; without, page px (default: the page centre). |
| `S.icon(name, parent, x, y, size)` | An inked icon drawn into an SVG group (for example `panel.bg` in panel px). Names in `S.icons` (battery, bolt, bulb, brain, rocket, coin, chart, phone, robot, trophy, warning, question and about forty more); unknown names fall back by meaning, then to a star. |
| `S.lettering(parent, text, o)` | Static 3D lettering block (low level). |
| `S.measureBlock(text, { size, maxWidth, maxLines })` | Measured, balanced lettering block `{ w, h, size, lines }`. |

## Camera (motion comic)

| Call | Does |
|---|---|
| `S.camera.focus(target, at, dur?, { zoom, anchor: [fx, fy], ease })` | Glide so the target fills the safe area. `target`: a panel, a panel index, or any `{x, y, w, h}` in page px (a face from `ch.headRect()`, a group of panels). `zoom` multiplies the fit (below 1 = looser). `dur: 0.01` is a cut. A panel that already fills the safe width or height is read at zoom 1: the camera does not move for it. |
| `S.camera.page(at, dur?)` | Pull back to the whole page. |
| `S.camera.to(cx, cy, zoom, at, dur, ease)` | Free move in page px (zoom at least 1). |
| `S.camera.shake(at, amp?, dur?)` | Accepted and ignored: the kit never makes a shaking picture (same for the `cameraShake` and `shake` options of `S.sfx` and `S.logo`). |
| `S.camera.flash(at, strength?)` | White flash (0..1). |
| `S.camera.float(amount)` | The handheld float (default 1, 0 to 4). Leave it on: a still frame fails the motion check. |
| `S.camera.drift(amount)` | A slow push over the scene (default 0.012 zoom). |
| `S.camera.at(t)` | Camera state `{ x, y, z }` at time t. |

The camera starts on the whole page unless a move starts at 0. Moves are evaluated purely from time.

## Lookups and helpers

- `S.at(word, after?)`: cue time (see the rules). `S.find(word, after?)`: the same lookup but `null`
  when the word is missing (no report). `S.when(word, after?, fallback?)`: `fallback` (0.3) when missing.
- `S.phraseEnd(text, at)`: when a spoken phrase that starts near `at` ends (for `talk` or an `end`).
- `S.safe()`: the safe area `{x, y, w, h}` in page px (portrait: x 60, y 250, w 900, h 1370).
- `S.readSize(panel)`: the smallest lettering in page px that reads 44 px when that panel is in focus
  (lettering smaller than that on screen is hidden: see the readable-lettering rule).
- `S.pattern(kind, color, size, { bg, r, angle })` gives a `url(#id)` fill (`dots`, `hatch`, `cross`,
  `lines`); `S.halftone(svgParent, { x, y, w, h, color, angle, radial, maxR, step })` draws graduated
  dot shading; `S.svg(tag, attrs, parent)`; `S.colors`; `S.bumpy(cx, cy, rx, ry, n, rand)`; `S.u(px)`.
- `S.comic(root?, { print: "clean" | "aged" | "misprint" })`: the print finish (call it first; one
  finish for the whole video). `S.page` starts a clean comic when it was not called.
- `S.inspect(t)`: screen boxes of the lettering and faces visible at t (the kit's safe-area check).
  Items in a panel the camera is not looking at, and lettering hidden because the camera makes it too
  small, are skipped. Lettering boxes carry `size`: the smallest letter's height on screen (px).
- `S.poses`, `S.expressions`, `S.cast`, `S.icons`, `S.templates`. `S.render(id, root, props)` runs one
  of the engine's internal templates; the kit plans reels from custom shot code only.

## Opening (`enter`, every style)

A scene option, not a shot-code call. `"enter": "none"` makes the scene open on its built picture:
frame 0 already shows the subject and the title instead of an empty build-in, so a reel's hook frame
is never blank. Frame 0 shows the scene as it is at 1 s; it then runs at three-quarter speed until it meets
the real clock at 4 s, and after that time is untouched, so the voice and the word cues stay in sync
(a cue in the first 4 s lands up to 1 s early). A number sets that start point in seconds (0 to 3).
In shot code `V.enter` is that hold in seconds (0 for a normal build-in). Use it on the first scene
of a reel.

## Measuring lettering size

`node studio/styles/comic/tools/letter-sizes.mjs <reel>` (after `kit scene <reel> check` or `kit render`)
seeks every built scene frame by frame and reads each balloon, caption, SFX and title from the page
itself: font size times the camera zoom, only while it is drawn, at least half opaque and on screen.
Per item it prints the **held min** (the smallest size it keeps for 0.4 s in a row, which must be 44 px
or more) and the smallest size at any frame (entrances and exits included). Exit code 1 when a held
min is under 44 px. It reads the DOM, not the engine's numbers, so it measures old and new engines the
same way.
