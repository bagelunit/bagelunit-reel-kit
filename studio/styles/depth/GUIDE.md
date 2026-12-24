# depth · lit rooms (shown as "3D")

Read this whole page before writing a single shot.

## What it is

A depth reel is a run of small, warmly lit 3D sets: a shop at night, a desk by a window, a machine room, a street with a
neon sign, a seamless product stage. Each cut is a new set. The camera glides through every shot and springs in on the
cut. Bix, the kit's boxy host (mustard, denim overalls, red cap), acts on the words: he points, waves, types and hops.
The film finish does the rest: depth of field, a soft bloom on lamps, screens and neon, grain, a vignette, a hint of
lens fringe and a one-frame jolt on every cut.

On top of the 3D sits a flat layer: a **taped title** per shot (top), **caption tiles** with the spoken words (bottom),
and optionally a **counter badge**, a **typing command chip**, **callouts** pinned to 3D points and the **comment box**.

**Use it for:** anything with a process, a place, a product or a screen in it: how a tool works, what happens overnight,
where orders go, what a dashboard shows, what is inside a device. If the script is pure opinion with nothing to show,
use print.

**With or without a host.** Bix is the default. A no-face reel (`reel.json` `"presenter": false`, the brand has no
host) leaves him out: the objects, the screens and the camera act instead (section "No host"). The starter and the
examples b29 to b31 run either way.

## The look (house rules)

- **Every shot is a lit set.** Start each shot from a set builder in `k.rooms` (below), never from an empty scene. The
  sets carry the floor, walls, practical lights, props and a light preset.
- **Change the set or the wall from shot to shot.** The warm plasters are `clay`, `sage`, `butter`, `oat`, `denim` and
  `moss`; the deep `indigo`, `teal`, `slate`, `plum`, `night`, `wine`, `ocean`, `midnight`, `olive` are for a night
  mood. The stage takes `tone: 'warm' | 'cool' | 'dark'`.
- **One idea per shot,** shown by objects doing something on the word: a pin drops, a card lands, a screen fills, a bar
  rises, a packet arrives, a machine starts.
- **No real brands or logos** on signs, screens, cards or commands. Invent names (BAKERY, CAFE 12, BAKE BOT, run-tests).
- **Frame for the flat layer.** The taped title covers y 264 to 350 and the caption tiles y 1360 to 1610, so the thing
  that matters sits between y 360 and 1350, and inside x 60 to 960. Signs stay out of the top 360 px.
- **The portrait frame is narrow:** about 1 m wide at 2.5 m away, 2 m wide at 6 m. Frame one subject; let the rest of
  the set sit soft. If something is cut by the frame edge, move the camera back or the thing over, never leave it.
- **Text drawn in 3D is not measured by `kit qa`**: judge it on the sheet. Screen and sign text must read at phone size:
  about 44 px tall in the final frame. A screen that is 700 px wide on the phone needs 58 px type on a 900 px canvas.
  Screens are light boards with dark ink or dark boards with light ink, never dark on dark. A laptop's glass is bright
  (it blooms with a white page): give laptops the dark UI theme.

## Files a reel owns

```
reel.json      style "depth", theme, presenter (false: no host), cta { keyword, text }, tiles { keys, perTile, chars, off },
               tape, tail, bloom, grain, lift, exposure
script.txt     the voiceover
cuts.js        which shot plays when (by spoken word) and its taped title
shots/<id>.js  one file per shot
```

You never edit `index.html` or anything in the kit's `styles/depth/`.

## cuts.js

```js
export default ({ lines, at, when, nthWord, end, words, reel }) => [
  { id: '01-shop', from: 0, title: 'SOLD OUT BY 9 AM' },
  { id: '02-desk', from: 'Every order', title: 'ORDERS COME IN OVERNIGHT' },   // a phrase is looked up after the previous cut
  { id: '03-machine', from: 'A little', title: 'IT WRITES THE BAKE LIST', turn: 'whip' },
  { id: '04-ask', from: { s: lines.at(-1).t0 }, title: 'COMMENT "BAKE"' },     // exact seconds, read off the words
];
```

- **`from`:** a word, a phrase, a whole-number word index, or `{ s: seconds }` read off the words. Use a phrase when the
  word appears earlier too ("Every order", not "Every").
- **`title`:** 2 to 5 words, the point of the shot, not the spoken line. `reel.json` `"tape": false` turns titles off.
- **`turn`:** `'cut'` (default: a hard cut with a one-frame jolt), `'soft'` (no jolt, two shots in one set), `'whip'`
  (a fast pan through the cut with speed lines and a whoosh) or `'swoop'` (a fast tilt with a swoosh). `dir: -1` flips
  it, `sound: false` keeps it silent. One or two per reel, on a change of place.
- You can also return `{ cuts, length, keys }`; `keys` are extra words shown as inverted tiles.

A new shot every 2 to 4 s.

## A shot file

```js
export default {
  build(k, shot) {                        // once: build the set, read the word times, queue sounds and labels
    const S = (shot.s = {});
    shot.set = k.rooms.shop(shot.root, { wall: 'clay', neonWord: 'BAKERY' });
    shot.set.wordAt = shot.at('bakery', 0.3);
    S.tSells = shot.at('sells', 0.5);
    if (k.presenter) { S.bix = k.buddy({ ...k.LOOK }, shot.root); S.bix.root.position.copy(shot.set.host); }
    shot.badge = ['LOAVES SOLD', (t) => Math.round(120 * k.ease.out((t - S.tSells) / 1.4))];
    k.sound(S.tSells, 'pop', -6);
  },
  frame(k, t, shot) {                     // every frame: a pure function of t
    shot.set.frame(t);                    // the set's own life: clock, neon, steam, belts, turntable
    const b = shot.s.bix;
    if (b) { b.idle(t); b.talk(t, shot.words); b.wave(t, shot.s.tSells); }
  },
  view: () => 'wide',                     // a named view of the set, or your own move (below)
};
```

What `shot` gives you:
- `shot.root`: the group to build into. Each shot lives in its own corner of the world; only the live one is drawn.
- `shot.t0`, `shot.t1`, `shot.len`, `shot.words` (the words said in it), `shot.line`.
- `shot.at('word', fallback 0..1, nth)`: when that word is said in this shot, else a time inside the shot. `shot.w(i)` is
  the i-th word of the shot (negative counts from the end). `shot.u(t)` is 0..1 across the shot.
- `shot.toWorld(x, y, z)`: a set point in world space.
- What you set on `shot`: `shot.set` (the set), `shot.title`, `shot.badge`, `shot.chip`, `shot.cta`, `shot.tiles = false`.

What `k` gives you:
- `k.rooms.*` the sets, `k.gear.*` story props, `k.charts.*` 3D charts and diagrams, `k.ui.*` screen painters (below).
- `k.buddy(options, parent)`, `k.crowd(n, parent, scale)`, `k.LOOK`; `k.presenter` (false in a no-face reel).
- `await k.mascot(options, parent)`: the brand's own 3D mascot, from `brand/library/mascot/depth/mascot.js` in the brand folder (it exports `async mascot(k, o, parent)` and returns a buddy-style rig). A brand without one gets a plain `k.buddy`. Build it in an async `build` and await it.
- `k.kit`, the toolbox: `box`, `tube`, `ball`, `sheet`, `put`, `group`, `contact`, `paint(color)`, `lit(r, g, b)`
  (self-lit, above 1 blooms), `mat.*` (wood, woodDark, brass, steel, ink, paper, glass ...), `label(text)`,
  `neon(text)`, `card({...})`, `screen(w, h)`, `canvasTex(w, h, draw)`, `icons.*`, `tex.*` (planks, brick, cork ...).
- Motion: `k.ease.{in,out,both,soft,back}`, `k.settle(u, f, z)` (a landing with overshoot), `k.jolt(u)` (a punch that
  rings out), `k.grow(u)` (scale-in, never 0), `k.hopAt(u, h)`, `k.spring`, `k.bump`, `k.lerp`, `k.clamp`,
  `k.wander(t, ch)`, `k.noise01(n)`, `k.TAU`.
- `k.sound(t, name, db)`, `k.punch(t, amount)` (the camera leans in). `k.shake(t, amount)` still exists so old shots run, but it does nothing: the kit never makes a shaking picture.
- `k.label(key, point, text, o)` (callouts, below), `k.face(mesh)` (turns a mesh to the lens on this frame).
- `k.at('word', nth)`, `k.words`, `k.lines`, `k.length`, `k.reel`, `k.swatch` (the theme: `accent`, `support`, `ink`,
  `paper`, `good`, `bad`, `warn`; anything that should follow the brand takes its colour from here).

**Pure function of t.** `frame()` runs before the camera is placed, so `k.camera` there still holds the previous
frame. Never read it in `frame()`: to face a sign or a tag to the lens call `k.face(mesh)` (or set
`mesh.userData.billboard = true` in `build()`); to turn a character toward the lens, use the view's `from` point.

## The camera

`view(k, t, shot)` returns one of:
- a **view name** from the set (`shot.set.views`);
- a **move** `{ from: [x, y, z], to, look0, look1, fov, ap, focus, kick }` in set coordinates (metres, floor at y 0,
  the lens looks toward -z). The camera eases from `from` to `to` across the shot and never stops dead. `ap` is the
  depth-of-field aperture (0.0014 to 0.0035), `focus` the point held sharp, `kick` where it springs in from at the cut
  (default `[0, 0.3, 0.6]`);
- a **pose** `{ pos, look, fov, ap }`: it still creeps 4 % toward `look` across the shot (`still: true` stops it);
- a **spline** `{ path: [[x, y, z], ...], look: [x, y, z] | lookPath: [[...], ...], roll: 4 | [-4, 3], fov, ap }`: the lens
  runs along the path across the shot; `roll` tilts the horizon in degrees. An orbit around a product or a chart is a
  spline (b30). `look` can follow a moving thing: `frame()` runs before `view()`.

Every set has hand-tuned views; when the subject plus Bix does not fit the narrow frame, write your own move a little
further back (the starter's 02 and 04 do). Don't switch views inside a shot: that's a jump without a cut.

## The sets (`k.rooms`)

Each takes `(shot.root, options)` and returns the set: `.views`, `.light(rig, at)` (applied for you), `.focus`,
`.frame(t)` (call it in your frame) and handles.

| Builder | What it is | Options | Handles you animate |
|---|---|---|---|
| `shop` | a shop interior at night: lit doorway, OPEN/CLOSED sign that flips, window with stars, a neon word, clock, hanging lamp, desk | `wall`, `neonWord`, `openSign` | `host`, `door`, `signAt`, `wordAt`, views `wide` `host` `desk` |
| `board` | a corkboard with 1 to 3 pinned cards that fly in on cue and a red string | `wall`, `cards: [{ title, lines, icon }]`, `x`, `y` | `cards[i].at`, `yarnAt`, view `board` |
| `desk` | a desk by a big window with a laptop you paint live, a mug, a plant, an optional neon | `wall`, `sky: 'night'\|'day'\|'cycle'`, `neonWord`, `laptopFaces: 'lens'\|'host'` | `screen`, `dawn = [t0, t1]`, `cycleFrom`, `signAt`, `host`, `peek`, views `wide` `screen` |
| `monitor` | a screen on a desk, painted live; `w`, `h` in metres (0.9 x 1.1 fits between title and tiles) | `wall`, `w`, `h`, `sw`, `glow` | `screen`, `peek` (Bix at the screen's corner), views `screen` `wide` |
| `machine` | a sage press on a production line: copper hood, gauge, lever, bulbs, ticket slot, belts, labelled trays | `wall`, `name`, `body`, `hood`, `inLabel/inSub`, `outLabel/outSub` | `line` (add your items), `beltX`, `startAt`, `toSet(x, y, z)`, view `line` |
| `mapTable` | a little town on a table with named blocks | `wall`, `names` (12), `streets` | `pin(name, t0, { pickAt } \| { greyAt })`, `blocks`, view `table` |
| `street` | a shopfront at dusk: clapboard, lit window, canopy, blade sign, string lights, A-frame, stoop | `sign`, `facade`, `trim`, `canopy`, `board` | `host`, `queueFrom`, `stoop`, `wordAt`, view `front` |
| `calendar` | a week planner on the wall | `wall`, `title`, `days`, `hours` | `add(day, row, time, text, colour, t0, stamp)`, view `wall` |
| `bench` | a maker's workbench under a lamp, a pegboard, a stool: close-up object stories | `wall`, `board`, `top` | `centre`, `TOP`, `peek` + `peekYaw`, `host`, `lampAt`; views `top` `close` `wide` |
| `tanks` | three glass tanks joined by pipes with flowing tokens | `wall`, `names`, `colours` | `flowAt`, view `wall` |
| `studio` | a warm product table: walnut top, felt mat, gooseneck lamp; for close-ups with `k.gear` | `wall`, `mat`, `top` | `centre`, `TOP`, `peek` + `peekYaw`; views `hero` `top` `macro` `wide` |
| `stage` | a seamless product stage: a curved sweep (no corner), a turntable plinth, two light bars that bloom. For products, charts, floating screens, diagrams and no-host reels | `tone: 'warm'\|'cool'\|'dark'`, `color`, `plinth`, `spin` (turns a second), `bars` | `top` (a group on the turntable: what you put there turns), `centre`, `TOP`, `left`/`right` (spots beside the plinth), `whirl = [t0, turns, s]`; views `hero` `close` `top` `wide` `orbit` |
| `city` | a model city at dusk: roads, lit blocks, park, clock tower, airport, cars, a jet | `mood`, `blocks` (12 names), `trafficLanes`, `landmark`, `airport` | `spot(name)`, `route(points, t0, len)`, `cars.carAt`, `jet` + `takeoffAt`; views `high` `street` `runway` `tower` `aerial` |

Also `k.rooms.room(parent, { wall })` (the bare shell), `plant`, `mug`, `table`, `laptop`, `windowFrame`, `neonSign`.
To see every set: `node styles/depth/tools/props-sheet.mjs <any depth reel>` writes `stills/props_sheet.jpg`.

**A product on the turntable:** build it from `k.kit` parts into `set.top`, view `'hero'` or `'orbit'`, and give it a
`set.whirl = [shot.at('new'), 1]` (one extra fast turn on the word) plus two `k.label` callouts on its parts.

## Screens and UI (`k.ui`)

Painters for any live screen (a laptop, a monitor, a phone, a floating panel). Each draws on the screen's canvas and is a
pure function of t and the cue times you pass in. Wrap them in `k.ui.paint(screen, t, (g, w, h) => ...)`, which repaints
once per frame.

- `k.ui.window(g, w, h, { title, dark, live, t, head })`: app chrome (three dots, a title, a LIVE pill that pulses from
  `live`); returns the content rect `{ x, y, w, h }` the others draw into.
- `k.ui.feed(g, r, [{ title, sub, at, color, tag }], t)`: cards that land on their `at`, newest on top (orders, leads, alerts).
- `k.ui.chat(g, r, [{ from: 'me' | 'them', text, at, think }], t)`: bubbles; 'them' shows typing dots, then types word by word.
- `k.ui.aiChat(g, w, h, t, [{ from: 'me' | 'ai', text, at, think, typeFrom }], { name, status, placeholder, dark })`: a full
  assistant chat screen (header with avatar and online dot, typing dots, replies that stream in, an input bar that types
  `typeFrom` to `at` and a send button). `k.ui.proofCard` is described under "Progress bar and proof card".
- `k.ui.terminal(g, r, [{ text, kind: 'cmd' | 'out' | 'ok' | 'err' | 'dim', at }], t)`: commands type, output pops, it scrolls.
- `k.ui.code(g, r, src, t, { at, cps, mark: [{ line, at, color }] })`: an editor that types itself, colours the syntax and
  lights a line. Fit `cps` so the typing ends before the first cue (b29).
- `k.ui.bars(g, r, [[label, value, color]], t, { at, stagger, hot, hotAt })`, `k.ui.line(g, r, values, t, { at, dur })`,
  `k.ui.stat(g, r, label, value, t, { at, delta })`, `k.ui.progress(g, r, u)`, `k.ui.toast(g, w, text, t, at, { sub })`,
  `k.ui.cursor(g, x, y, press)`; helpers `k.ui.count(t, at, to, dur)`, `k.ui.wrap`, `k.ui.fit`.
- `k.ui.panel(shot.root, { w, h, px })`: a floating glass screen in 3D (bezel, self-lit face, a soft halo) with
  `.screen`, `.frame(t)` (a gentle hover) and `.spot(u, v)`: an Object3D at a point of the canvas, to pin a `k.label` to a
  line of code or a button.

Default sizes read on a phone when the screen fills the frame width (body 44 px, titles 56 px, numbers 96 px on a
900 px canvas). A smaller screen in a wider view needs bigger type: check the sheet.

## Charts and diagrams (`k.charts`)

Real 3D, so the camera can move around them. Every handle has `frame(t)`; call it from your shot's `frame()`.

- `k.charts.bars(shot.root, [[label, value, colour]], { at, stagger, height, unit, hot, hotAt })`: bars on a plinth that
  rise with a springy landing on their cue; value tags count up and face the lens; label plates on the plinth front;
  `hot` lights one bar in the accent from `hotAt` and greys the rest. `.tops[i]` is a `k.label` point (b30).
- `k.charts.donut(shot.root, [[label, value, colour]], { at, stagger, hot, hotAt })`: thick ring slices that sweep in one
  after another; the hot slice lifts. `.slices[i]` are label points. Tilt it to the lens with `.g.rotation.x`.
- `k.charts.flow(shot.root, { nodes: [{ id, p, label, color, show }], links: [{ from, to, at, every, travel, count }] })`:
  a data-flow diagram: tiles pop in, links draw themselves, packets ride them and the target jolts as each lands.
  `.node(id)` is a label point (b31).
- `k.gear.trail(root, points)` draws any glowing line (a line chart in the air, a route, a signal).

## Gear (`k.gear`): props a story is told with

- `k.gear.phone(root, { face: 'up' | 'front' })`: a phone with a live screen (`p.screen`, paint it with `k.ui`),
  `p.wake(t, t0)`, `p.xray(t, t0)` (the shell goes ghostly, a scan line sweeps, the insides lift apart), `p.spot(u, v)`,
  `p.marks.battery | chip | camera | antenna` (pin labels on them).
- `k.gear.hand(root, { dir: 'down' | 'forward', sleeve })`: the origin is the fingertip. `h.tap(t, t0, point, { from })`,
  `h.press(t, t0, point, { hold })`, `h.swipe(t, t0, a, b)`, `h.at(point)`; each returns the contact 0..1.
- `k.gear.pen(root)` (`pen.write(t, t0, len, path)`), `k.gear.field(root, { from, to, lines })` (field lines with charges:
  `f.frame(t, tDraw)`), `k.gear.trail(root, points, { color })` (`r.reveal(u)`).
- `k.gear.car(root, { color })`, `k.gear.traffic(root, lanes)` (`cars.frame(t)`), `k.gear.jet(root)` (`j.fly(t, path, t0, t1)`).

## Callouts (`k.label`)

`k.label(key, point, 'Text', { at, until, sub, side, dx, dy })` inside a shot's `build()`: a card-stock label pinned to a
3D point with a leader line, re-projected every frame so it sticks while the camera moves. `point` is an Object3D (it
follows it: a bar top, a node, a `panel.spot`), `[x, y, z]` in set coordinates, or `(t) => point`. Labels stay inside
the safe zone, out of the caption band and from under the title, and step aside from each other. Two or three per shot
at most, each on its word.

## Bix (`k.buddy`)

```js
if (k.presenter) {
  const b = k.buddy({ ...k.LOOK }, shot.root);   // the kit's host: mustard Bix in denim overalls and a red cap
  b.root.position.copy(shot.set.host);
}
// or dress him: { color, overalls, shirt, hat: 'cap' | 'fedora', hatColor, chef, suit, suitColor, tie, beanie, glasses, apron, bow, headset, scale }
```

In `frame()`, call one idle first, then layer the rest: `b.idle(t, seed)` or `b.walk(t, seed, pace)`; `b.talk(t, shot.words)`;
`b.hop(t - tWord, height)`; `b.blink(t, [times])`; arms `b.point(t, t0, 'left' | 'right')`, `b.wave(t, t0)`,
`b.cheer(t, t0)`, `b.type(t)`, `b.rest(t)`, `b.arm(side, angle)`; `b.lift(dy)`; `b.body.rotation.y` to turn him;
`b.shadow.visible = false` when he sits on something. He is about 1 m tall at scale 1. A crowd:
`k.crowd(8, shot.root, 0.32)` returns small Bixes in a friendly palette (customers, a team).

Bix belongs in most shots of a hosted reel, but never in front of the hero object: when the frame is too narrow for both,
leave him out of that shot (the starter's machine shot does).

## No host (a no-face reel)

`reel.json` `"presenter": false` (or `"host": false`) sets `k.presenter` to false. Leave Bix out; the explainer bar
(`playbook/explainer.md`) still holds: something moves on every word and nothing is ever still.
- The actor is an object: a screen that types, a bar that rises, a packet that arrives, a product that whirls.
- The camera works harder: a spline (an orbit, a drift down a diagram) instead of a short glide.
- `k.rooms.stage` is the natural set: no clutter, the subject in the light. `k.ui.panel`, `k.charts` and `k.gear` live there.
- Small `k.crowd` figures as customers are props, not a presenter; use them sparingly.
- Examples: b29 (code fix), b30 (bar chart), b31 (data flow).

## A Blender render in the set

For a shot `kit blender-fit` rates BLENDER (a physical hero that must truly refract, splash, burst or come apart in a way the set's own
three.js props cannot), render it with `kit blender <reel> render --shot <id>` and stand it in the set as a card. The frame shown is a
pure function of `t` (the nearest rendered frame, `round((t - clip start) * fps)`), and every frame loads in `build()`, which the stage
awaits.

```js
import { blenderPlane } from '/style/parts/blenderlayer.js';
export default {
  async build(k, shot) { shot.s = { bl: await blenderPlane(k, shot, { id: shot.id, at: [0, 1.2, -1.2], height: 2.0 }) }; },
  frame(k, t, shot) { shot.s.bl.frame(t); },
  view: () => ({ from: [0, 1.4, 3.4], to: [0, 1.3, 2.9], look0: [0, 1.2, -1.2], look1: [0, 1.2, -1.2], focus: [0, 1.2, -1.2] }),
};
```

The card faces the lens (billboard), keeps paper whites under the bloom threshold (`dim` 0.92) and stays sharp only at the view's
focus. Labels (`k.label`) and the flat layer draw over it. Most depth shots never need this: the set's own props already turn and are
lit. The flow and the proof checks: `playbook/blender-hybrid.md`.

## The flat layer

- **Taped title** (y 264 to 350): from the cut's `title` (or `shot.title`), 2 to 5 words, uppercase is applied.
- **Caption tiles:** automatic, from the words: up to 3 words (14 characters) per group, broken at punctuation, on a soft
  band at y 1360 to 1610. Key words (`reel.json` `tiles.keys` and `cuts.js` keys) are inverted. `tiles: { off: true }`
  hides them.
- **Badge** (top left, y 440): `shot.badge = ['LABEL', (t) => number]`: pops in at the cut, punches when the number changes.
- **Chip** (y 1262): `shot.chip = 'command'` or `{ text, at }`: a terminal line that types itself, then "running".
- **Comment box** (y 690 to 908): `shot.cta = { keyword, at, sub }`: rises at the cut, the keyword types on the spoken
  word, Post presses, hearts float up, `sub` pops under it. Last shot only, and only for a tested keyword.
- **A save or follow ask** (the brand's default; `brand.json` > `cta`): leave `shot.cta` out and remove `cta.keyword`
  from `reel.json`. In the last shot use the taped title (`'SAVE THIS'`) with Bix waving (or, with no host, the hero
  object doing one last thing) and let the caption carry the spoken ask.

## Timing and motion

- Every beat lands on a word: `shot.at('word')`. Never type seconds.
- Something changes every 0.5 to 1 s: a card, a counter tick, a hop, a bar, a packet, a typed line.
- Landings use `k.settle` (overshoot), punches `k.jolt`, appearances `k.grow`. Never linear moves.
- **Directed moves (`playbook/directing.md`).** A plan's beat names its wind-up, its follow-through and its ease; build them with
  the shared moves: `k.act(t, S.tWord, seconds, { ease: 'drop', lead: 0.28 })` is progress 0 to 1 that pulls back during the
  `lead` before the word and then runs the ease (`settle`, `snap`, `glide`, `drop`, `drift`, `step`, `linear`); `land: true` makes
  the contact fall on the word. `k.follow(t, tLand, { swings: 3, life: 1.1 })` is a swing that starts when the thing lands and
  dies away (multiply it by an angle); `k.squash(t, tLand)` is `{ x, y }` scale for the contact; `k.lag(i)` delays part `i` so
  the parts of one thing do not move together; `k.idle(t, seed)` is -1 to 1 and never still. Never a bare time ramp.
- **Directed light.** A set's preset lights every shot the same way. To light a shot from the plan's one source, export
  `lights(k, t, shot, rig, at)` from the shot file: call `shot.set.light(rig, at, t)` first, then change what the plan decided.
  `rig.key`, `rig.accent` and `rig.fill` are spotlights (`.position`, `.target.position`, `.intensity`, `.color`), `rig.rim` a
  directional light, `rig.sky` the ambient. Lower `rig.fill.intensity` and `rig.sky.intensity` so the rest of the frame falls
  off; `at(x, y, z)` turns set coordinates into a world point. The lights are reset before every frame, so set them every frame.
- One `k.punch` on the shot's biggest word. No shake (it is not supported).
- Nothing is still: the camera always glides, sets have ambient life (steam, neon, belts, the turntable, panel hover),
  and every element keeps an idle life after it lands. Never use a `still: true` pose for a whole shot.

## Sound

`k.sound(t, name, db)` with the kit's names: pop, click, tick, thud, stamp, whoosh, swoosh, shimmer, type, cash, riser,
boom. Whip and swoop cuts add their own. Keep it sparse: one or two per shot, on the beat that matters.

## Render

- Preview: `node studio/tools/kit.mjs frames <reel> 1 4 8 --sheet` and LOOK at `stills/sheet.jpg`. One shot alone:
  `--only <shotId>`.
- Draft: `kit.mjs render <reel>`; export: `kit.mjs export <reel>`.
- It needs WebGL. If the page says so, or frames come out black, run `node studio/tools/checkup.mjs`.
- Cost: about 45 ms a frame at 1080 x 1920 on a laptop GPU (a 15 s reel renders in about 20 s). Every shot is built
  up front and stays in memory: each set holds a few 1024 px canvases (the city and the map table more), so keep a reel
  to the shots it needs and canvases to the size they show at (a 900 px screen, not 2048).

## Self-check before you show it

- Every shot is a lit set with one clear subject, nothing important cut by the frame edge, and the set or wall changes
  between cuts.
- The subject sits between the taped title and the tiles (y 360 to 1350), inside x 60 to 960.
- With a host: Bix is in most shots, acts on a word and never covers the hero object. Without: an object acts on every beat.
- Screen and sign text reads on the phone (about 44 px tall in the frame); no dark-on-dark screens; no real brand names.
- The last shot is the ask: the brand's own ask (see the flat layer), or the comment box only for a tested keyword.

## Progress bar and proof card
- `reel.json` `progress: { name, flags: [cue words], loops: [{ label, open: cueWord, close: cueWord }] }` draws a bar above the captions: it fills with time, a flag lights at each cue word, and each loop label appears at its open word and shows a tick at its close word. Omit it for no bar.
- `k.ui.proofCard(g, w, h, t, { host, path, heading, quote, at, label })` paints a browser page with the quote highlighted and a SOURCE badge. Call it inside `k.ui.paint`.
