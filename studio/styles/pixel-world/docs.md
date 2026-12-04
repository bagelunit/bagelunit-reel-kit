# Pixel World - the drawing API for shot code

A shot is the body of `function scene(V, S, root)`. You write it fresh for every scene with the calls below; there are
no ready-made scenes to pick. Start from `starter/01-intro.js` and borrow techniques from `examples/` (see
`examples/README.md`).

Everything is drawn on ONE low-res canvas that the page scales up by a whole number with hard pixel edges. All
coordinates are **logical pixels**: `g.W x g.H` is 180 x 320 on a 1080 x 1920 reel (one logical pixel is 6 screen
pixels), 320 x 180 in 16:9, 180 x 180 in 1:1. Lay out with `g.W`, `g.H`, `g.safe` and `g.groundY`, never `V.width`.
Every frame is drawn from `t` alone: you only SCHEDULE things with times (from `S.cue("word")`), you never change
state inside a draw callback.

## Skeleton

```js
const g = S.game(root, { world: "castle", intro: "iris" });
const sa = g.safe, gy = g.groundY;
g.hud({ level: "WORLD 1-1 SLEEP", hearts: 3 });

const tStart = S.cue("start"), tGrab = S.cue("screens");
const kit = g.actor("kit", { x: sa.x0 + 22 });
kit.emote("!", tStart - 0.15).walkTo(sa.cx + 36, tStart + 0.25, 1.2);
kit.jump(tGrab - 0.28, { h: 16, dur: 0.5 });
g.item("clock", { x: sa.cx + 38, y: gy - 36, at: tGrab, label: "No screens 1 hour before bed" });
```

## Timing: cue on spoken words

- `S.cue(word, after?, fallback?)` is the time `word` is spoken (the first time after `after`). A word that is not in
  this scene's narration is **reported** in `__scene.errors` (so `kit scene check` shows it) and placed by estimate,
  or at `fallback`. Prefer it to `V.at`, which guesses silently. `g.cue` is the same.
- Land a grab, a hit or a tick ON the word; start the move that leads to it 0.3 to 1 s earlier (`kit.runTo(x, t - 0.3, 0.26)`).
- `S.landTimes([{label, keyword}], { first, tail, gap })` spreads beats for a list whose words may not all be spoken.
- The first scene of a reel opens on its built picture (frame 0 shows the scene at 1 s, then it runs at three-quarter speed
  until 4 s): put the hook (a title, the hero, the problem) on screen by the first word.

## Portrait layout (1080 x 1920 = 180 x 320 logical)

```text
y   0..42   sky only (platform top bar covers it)        g.safe.y0 = 42
y  42..72   HUD: hearts, score, level name, XP bar        g.hudHeight() = 30 with a level name
y  72..198  the stage: sky, backdrop, hero, items, boss   g.groundY = 198 (62 %)
y 198..265  free ground: menus, dialog, meters, counters  g.safe.y1 = 265
y 265..320  ground only (caption bar covers it)
x  10..160  the safe width (the right 20 px sit under the like / share buttons)   g.safe.cx = 85
```

- The ground area under the floor is the UI shelf: put `g.dialog`, `g.menu`, `g.meter` and `g.counter` there
  (`y: gy + 14`). The stage above the floor is for the hero, items, enemies and bosses. Toasts slide in under the HUD.
- One hero per beat, one window per beat. Close a window (`until`) before the next one opens in the same place.
- Text: scale 1 capitals are 42 px tall on the reel (54 px with the outline: the smallest size, for labels and
  dialog lines); scale 2 (84 px) for headlines,
  numbers and menus that must read at a glance; scale 3 for one title. About 25 characters fit a line at scale 1,
  12 at scale 2, 8 at scale 3.

## Never still

The kit fails a reel when any 0.3 s passes without a visible change. Pixel World animates on twos (12 drawings a
second), and every game already moves on its own:

- `drift` (default 24): the backdrop layers scroll as if a camera drifted at that many px/s, each at its own parallax
  speed. The ground, the deco and everything you add stay put. `drift: 0` stops it.
- `ambient` (default on): each world's own life behind the shot: birds, butterflies and petals on the hills; bats,
  glowing motes and water drips in the cave; rain and night traffic in the city; bats, embers, fog and night clouds at
  the castle; a streaming star field and shooting stars in space; fish and bubbles under water. `"low"` halves it,
  `false` turns it off.
- That baseline is enough for a calm beat in the busy worlds (city, cave, space, underwater); in `grassland` and
  `castle` keep something of your own moving too: the hero walks, runs, jumps or cheers, a window types, a cursor
  blinks, a counter counts, an enemy patrols, or the camera follows (`g.follow`).
- After the last beat, keep life on screen until the cut: `kit.cheer(t, 3)` hops until the end, a bubble or a banner
  waves its letters.

## Game

`S.game(root, opts)` returns the game `g`. opts:
`world` (`grassland cave city castle space underwater`; aliases like `forest`, `ocean`, `dungeon` work; an unknown
name is reported), `intro` (`iris dither wipe none`, 0.3 s), `groundY` (logical px, default 62 % of H in portrait,
80 % in wide), `drift`, `ambient`, `background: false` (flat `bgColor`), `deco: false` (no ground props), `hearts`,
`maxHearts`, `score`, `length`.

| Member | Does |
|---|---|
| `g.W, g.H, g.groundY, g.safe, g.portrait, g.square, g.landscape` | layout; `g.safe` is `{x0, y0, x1, y1, w, h, cx, cy}` in logical px |
| `g.hud({ level, hearts, maxHearts, score, xp })` | hearts, a 6-digit score (`score: false` hides it), the level name, an XP bar that fills with the scene (`xp: false` hides it). `g.hudHeight()` |
| `g.follow(actor, { at, lead, min })` | the camera follows an actor (side-scroll); `at` = where the actor sits across the frame (0.35) |
| `g.camera([[t, x], ...])` or `g.camFn = (t) => x` | a scripted camera (world x of the left edge) |
| `g.platform(x, y, w)` / `g.gap(x, w)` | a floating platform / a pit in the ground (world coords) |
| `g.shake(at, power, dur)` / `g.flash(at, color, dur)` | accepted, does nothing (the kit never makes a shaking picture) / a full-screen flash |
| `g.score(at, value)` / `g.loseHeart(at)` / `g.gainHeart(at)` | HUD counters |
| `g.draw((ctx, t, camX) => ..., z)` | your own drawing in the world (subtract `camX` from world x) |
| `g.overlay((ctx, t) => ..., z)` | your own drawing on the screen layer (no camera) |

## Actors (the cast)

`g.actor(id, opts)`: `kit` (the hero), `orla` (the mentor), `bolt` (robot sidekick), `vex` (rival), `mo`
(merchant). An unknown id is reported. opts: `x`, `y` (floor, default `g.groundY`), `face` (`1`/`"right"`,
`-1`/`"left"`), `scale` (1 or 2), `z`, `shadow`, `hidden: true` (use `show(t)`).

| Method | Does |
|---|---|
| `walkTo(x, at, dur?)` / `runTo(x, at, dur?)` | walk (55 px/s) or run (110 px/s); with `dur` it takes exactly that long |
| `jump(at, { h, dur, to, dx })` | hop `h` px; `to` = the new floor (land on a platform); `dx` = travel while in the air |
| `pose(name, t0, t1?)` | `idle0 idle1 walk0-3 run0-3 jump cheer0 cheer1 hurt attack talk point think` (`S.poses`) |
| `cheer(at, dur)` / `hurt(at, dur)` | hop with arms up / blink and recoil |
| `face(dir, at)` / `talk(t0, t1)` / `hide(at)` / `show(at)` | facing, mouth, visibility (`show` blinks in) |
| `emote(kind, at, dur)` | a pop-up symbol over the head: `! ? heart zzz star wow angry note idea sweat ...` |
| `bubble(text, at, until?, { maxWidth, scale })` | a short speech bubble (1 to 4 words) that follows the actor and types out |
| `xAt(t)`, `yAt(t)`, `headY(t)` | where it is (world px), for placing things on it |

Mouths move by themselves while the actor has a dialog line on screen.

## Things in the level

- `g.item(icon, { x, y, at, label, value, title, appear, toast, toastDur, toastPos })` floats and bobs until `at`,
  then pops with `+value` (default 100), a sparkle and a toast (`ITEM GET!` or `title`) showing `label`.
  Icons (`S.items`): `coin gem heart star key scroll potion book sword shield bulb trophy chest crystal clock bag gear
  flag bomb leaf zap chip map`; an unknown icon is picked from the label (`S.iconFor(label)`).
- `g.enemy(type, { x, y, appear, defeat, label, labelAt, patrol, value, tint })`: `slime bat spike ghost bugbot`
  (`S.enemies`). `label` shows a red tag (the problem it stands for); `defeat` squashes it (`value: 0` = no points).
- `g.boss(type, { x, y, name, appear, hits: [t...], defeat, hp, scale, value })`: `blob golem eye` (`S.bosses`).
  It rises in at `appear`, flashes and recoils on every hit, its HP window (`hp: false` hides it, or
  `{x, y, w}`) drains hit by hit, and it explodes at `defeat`. Returns `{ x, y, w, h, top, hpAt(t) }`.

## Windows and text (screen layer)

- `g.dialog([{ who, text, at, end, name }], { y, h, bottom, until, style, after })`: an RPG box with a portrait and
  a name plate. Without `at` each word types when it is spoken, so **repeat the narration words** in `text`. The box
  is as tall as the longest line (pages after 7 lines). Default place: the bottom of the safe area.
  `g.narrate({ who })` puts the whole narration in the box, sentence by sentence.
- `g.menu(rows, { x, y, w, h, title, at, until, picks, check, strike, dim, scale, style })`: rows are strings or
  `{ text, icon }`. The cursor moves to row k at `picks[k]` and the row turns yellow; `check: true` draws a checkbox
  per row that ticks at its pick (a quest log); `dim: true` greys rows not reached yet. Returns `{ x, y, w, h, rowY(k) }`.
- `g.meter(x, y, w, { label, from, to, at, dur, open, until, color, value, scale, window, style })`: a stat bar that
  fills from `from` to `to` (0 to 1). `value` is `false`, a fixed string shown when full, or `(p, t) => text`;
  default a percentage.
- `g.counter(x, y, { from, to, at, dur, decimals, prefix, suffix, scale, color, align, show, until })`: a big
  rolling number with thousands separators; it shrinks to fit the safe width.
- `g.banner(text, at, { scale, x, y, dur, color })`: a big bouncing headline with waving letters (STAGE CLEAR!). It
  fits the safe width in up to 2 lines; a text too long for that is cut and reported. Keep it to about 3 words.
- `g.toast(label, at, { icon, title, style, dur, pos: "top" | "bottom" })`: a notification that slides in.
- `g.window(x, y, w, h, { at, until, style, title, text, type, cps, draw(ctx, t, x, y, w, h) })`: an RPG window.
  Styles everywhere: `blue dark red green gold paper`.
- `g.label(text, x, y, { at, until, color, scale, align, type, cps, wave, outline, shadow, maxWidth, maxLines })`:
  pixel text. Text that would cross the safe edge wraps (and steps down a scale for a word that cannot fit).
- `*word*` in any text draws that word in yellow.

## Juice

`g.burst(x, y, at, { n, colors, speed, life, gravity, screen })`, `g.explode(x, y, at, { big, screen })`,
`g.sparkle(x, y, at, { screen })`, `g.popup(text, x, y, at, { color, dur, scale, screen })`. World coordinates
unless `screen: true`.

## Drawing your own pixels

Inside `g.draw` / `g.overlay`: `S.pixel.text(ctx, str, x, y, { color, em, scale, outline, shadow, align, n, wave,
waveAmp, depth, depthColor, lineHeight, top })` (y is the top of the capitals; returns `{w, h}`),
`S.pixel.measure(str, scale)`, `S.pixel.wrap(str, maxW, scale)`, `S.pixel.fit(str, maxW, maxLines, [3, 2, 1])`
(`{scale, lines}`), `S.pixel.height(lines, scale)`, `S.pixel.window(ctx, x, y, w, h, { style, open })`,
`S.pixel.rect / ellipse / line / ring / dither / gradient`, `S.pixel.textClock(text, t0, t1?)` (`{ n(t), speaking(t) }`,
typing aligned to the spoken words). Art: `S.sprite(name, { pose, frame, tint })` returns a canvas for a cast frame,
an item, an enemy, a boss or `mini-<cast id>` (a world-map token); `S.portrait(id, { talking })`; `S.palette`
(`ink white yellow red blue green ...`). The font covers Latin letters, digits and common punctuation; accents are
dropped and other scripts show `?`.

## Checks and limits

- `S.inspect(t)` returns the screen boxes the kit checks against the safe area. Keep text, windows and the hero
  inside `g.safe`; the sky and the ground may fill the rest.
- Never use DOM text, CSS animation, `Math.random` or the clock: all motion comes from `t` (the runtime seeds
  `Math.random`, but placement should come from fixed numbers so a re-render is identical).
- Never invent new named characters; the cast, enemies and bosses are the only people and creatures.
- `S.render(id, root, props)` still runs the engine's old built-in scenes (used for the error fallback). Do not plan a
  reel with it: every scene is shot code.

## Opening (`enter`, every style)

`"enter": "none"` (the kit gives it to the first scene) makes a scene open on its built picture: frame 0 shows the
scene as it is at 1 s, then it runs at three-quarter speed until it meets the real clock at 4 s, so the opening never stands
still and the word cues stay in sync after 2 s (a cue in the first 4 s lands up to 1 s early). A number sets that
start point in seconds (0 to 3). `V.enter` is the hold in seconds (0 for a normal build-in).
