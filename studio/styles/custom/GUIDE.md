# custom · your own look on a blank stage

Read this whole page, and `playbook/directing.md`, before writing a shot.

## What it is

Every other style comes with a world. This one comes with none. The look is written for the reel, from the plan's direction: the place, the one light, the palette, the type, the parts. It is the style to reach for when a reel should look like no other reel, when the owner shares a reference whose look they want, or when a brand wants a new look for every reel.

The stage (`styles/custom/runtime/stage.js`, never edited by a reel) does the plumbing: it loads the words and the plan, times every shot on its words, draws the frame in the right order, lights it from one source, puts the captions on after the light, adds a still grain, and tells the kit's tools what they need. You write two things:

- **`look.js`**: the look every shot shares. The palette, the type, the captions, the finish, and your parts kit (the functions that draw the things of this world).
- **`shots/<id>.js`**: one file per shot of the plan.

The starter is a worked example, "Night Counter": a post office counter at night under one green lamp, six shots, about 12 seconds. Read its files; they show every technique on this page. Then replace all of it.

## A frame, in order

1. the look's `ground` (optional)
2. the shot's `draw`: its picture, in layers, back to front
3. the light: one `pool`, from the shot's `light` (or the look's)
4. the shot's `words`: titles and labels, after the light so it never dims them
5. the captions (the spoken words, the word being said in the accent)
6. the finish: vignette, then grain

Every frame is a pure function of `t`: no clock, no `Math.random`, so any frame can be drawn in any order.

## Files a reel owns

```
reel.json            style "custom", tail, cta, presenter false, "look": { "name", "why" }
script.txt           the voiceover
visual-plan.json     the plan: the shots, their words, the direction. The stage takes the shots and their times from it
cuts.json            only while there is no plan yet: [{ "id": "01-x", "from": 0 }, { "id": "02-y", "from": "a spoken phrase" }]
look.js              the look
shots/<id>.js        one per shot
index.html           the page (from the starter; it only loads the stage)
```

`kit plan <reel> scaffold` writes a stub `shots/<id>.js` for every shot of the plan, with the beat times cued and the card and its direction in the comments.

## A shot file

```js
import { counter, lamp, stamp } from '../look.js';          // your parts

export default {
  build(S, shot) {                         // once: read the word times, queue sounds
    shot.s.tLands = shot.at('lands', 0.6); // when "lands" is said in this shot (else 60 % into it)
    S.cue(shot.s.tLands, 'stamp', -2);
  },
  cam: (S, t, shot) => ({ x: 0, y: 0, zoom: 1 + 0.06 * S.shape('glide')(shot.u(t)) }),   // the lens: it never stops dead
  draw(S, t, shot) {                       // every frame: the picture, in layers
    S.layer(0.35, () => wall(S));          // back: far, it barely moves when the lens does
    S.haze({ amount: 0.3 });               // so the back sits back
    S.layer(1, () => { counter(S); stamp(S, x, y); });      // the subject
    S.layer(1.7, () => bell(S));           // front: near the lens, dark, crossing an edge
  },
  light: (S, t, shot) => ({ x: 380, y: 900, r: 720, fall: 0.8, glow: 0.24 }),             // the one light
  words(S, t, shot) { S.text('ONE JOB', 540, 420, { size: 120, align: 'center' }); },     // drawn after the light
};
```

What `shot` gives you: `id`, `t0`, `t1`, `len`, `u(t)` (0 to 1 across the shot), `words`, `line`, `at('word', fallback, nth)`, `beat('word')` (the plan's beat: its time and its `ease`, `before`, `after`), `direct` (the plan's direction for this shot), and `s`, a place for your own values.

What `S` gives you:
- **The frame:** `W`, `H`, `ctx` (the 2D canvas), `SAFE` (x 60 to 960, y 250 to 1620), `P` (the palette: the plan's `dark`, `light`, `accent` plus your look's own names).
- **Words:** `words`, `length`, `at('word', nth)` for a word anywhere in the reel (use it when a move runs across a cut), `cue(t, name, db)` for a sound.
- **Layers and the lens:** `layer(depth, draw)`. Depth 0.3 is far, 1 is the subject, 1.8 is near the lens; when `cam` moves, each layer moves by its depth, and that difference is what reads as depth. With no `cam` a shot gets a slow push.
- **Light:** `pool({ x, y, r, fall, glow, warm, dark })` (you return these from `light`), `haze({ amount })` between layers, `contact(x, y, { rx, ry, amount })` under anything that stands on something, `vignette`, `grain`.
- **Moves:** `act(t, at, seconds, { ease, lead, back, land })`, `follow(t, at, { swings, life })`, `squash(t, at)`, `shape('settle')`, `lag(i)`, `idle(t, seed, speed)`. They are explained in `playbook/directing.md`, "Building it in code".
- **Text:** `text(str, x, y, { size, font, weight, color, align, kind })` (one line, measured by the kit's text checks; `kind: 'chrome'` for small decoration), `width(str, o)`.
- **Small things:** `lerp`, `clamp`, `hash(n)` (a fixed 0 to 1 for a number: your only randomness), `rgba(hex, a)`, `tint(a, b, u)`.

## Pictures made outside the canvas: Blender and other tools

Code draws the look, but a look is allowed to be richer than code alone. When a thing needs real materials, real light or real
depth of field (glass, liquid, metal, a model seen from a moving camera), render it and lay it into the stage as a layer; the
words, the timing, the light pool and the captions still come from the stage, so the reel stays cued on the voice.

- **A Blender render, moving:** plan the shot with `"tool": "blender"`, make it with `/blender-shot` (`kit blender <reel> render --shot <id>`),
  then in the shot's `build()`: `shot.s.clip = await S.plate('<id>')`, and in `draw()`, inside a layer: `shot.s.clip.draw(t, { x, y, w, h, fit })`.
  The frame shown is the nearest rendered frame for `t`. Its timing is in `build/3d/<id>/cues.json`.
- **A still** (a Blender still, a photo of yours, a generated image recorded with `/generated-shots`): `const img = await S.load('assets/desk.png')`
  in `build()`, then `S.image(img, x, y, w, h, { fit: 'cover' })` inside a layer. Give it life in code: move the layer, put dust or
  light over it, never let a still sit alone.
- **Motion blur:** `kit render <reel> --blur 2` blends two sub-frames per frame, which smooths fast moves and pans.
- **A style of your own in 3D:** build it on the kit's `depth` style instead (`kit style new <id> --base depth`): a shot there builds
  real 3D from `k.kit` parts with no ready-made set, places its own lights with `lights(k, t, shot, rig, at)`, and has depth of
  field and bloom from the engine.

A render or an outside picture is one layer of a directed frame. It does not replace the direction: the plan still names the one
light, the layers, each move's wind-up and follow-through, and the sound.

## Saving the look as a style of your own

A look that worked is worth keeping. `kit style new <id> --from-reel reels/<slug>` saves this reel's look file, its shots as a
test reel and its plan's look into `brand/styles/<id>/`; `kit style frames <id>` renders its sheet, `kit style check <id>` says
what it still needs, and after the owner's yes `kit style approve <id>` makes it one of the brand's styles. A new reel then
starts with `kit start reels/<slug> --style <id>` and its plan already holds the look. `/style-maker` runs all of it.

## look.js

```js
export function lamp(S, x, y) { /* ... draws with S.ctx ... */ }      // your parts: anything two shots both draw

export default {
  palette: { dark: '#0b1220', light: '#f6e7c8', accent: '#e2412b', wood: '#7a4c2a' },   // the plan's dark, light, accent win
  font: '"Inter", "Fallback", sans-serif',
  fonts: ['800 60px "Inter"'],                         // faces to wait for before the first frame (from the kit's /fonts)
  captions: { y: 1560, size: 62, max: 3, chars: 18 },  // or false; also weight, font, plate, color, accent
  finish: { vignette: 0.34, grain: 0.1 },
  light: (S, t, shot) => ({ ... }),                    // the reel's light, when a shot has none of its own
  ground(S, t, shot) {}, setup(S) {},                  // optional
};
```

Colours come from `S.P`. A new colour goes into the look's palette, never a stray hex in a shot.

## The rules of this style

- **One light.** Every shot returns one `pool`. Decide where the source is and let the rest of the frame fall toward the plan's dark (`fall` 0.7 to 0.9). If the light moves or swings, the pool moves with it.
- **Three layers, or two.** A back, the subject, and something near the lens. Put `haze` between the back and the subject. A flat frame is a default.
- **The frame is filled to its edges.** The picture carries on past the safe area; only words and things that must be read keep inside it.
- **Every move goes through `act`.** It gives the wind-up before the word and the plan's ease after it. What lands gets a `squash`; what is loose gets a `follow`. Never a bare time ramp: `kit director` lists them.
- **Cut on the action, and change distance.** Shots of 1.5 to 5 s; wide, close and macro in turn. A move can run across a cut: time it from `S.at('word')`, as the starter's 04-land and 05-desk do.
- **Never still.** The place has its own life (the starter has snow, a ticking clock, dust in the beam) and the lens always moves a little.
- **Words:** 44 px or more, inside the safe area, drawn in `words()` or as captions. No other company's logos or footage.

## Render and check

```
kit frames <reel> 1 4 8 --sheet      look at stills/sheet.jpg (add --only <shot id> for one shot)
kit render <reel>                    the draft
kit director <reel>                  is the direction on screen? light, dead areas, wind-ups, still seconds, bare ramps
kit verify <reel> --draft            every check in one table
```

`index.html?guides` draws the safe area. A shot the plan names with no file yet draws as a placeholder and is reported.
