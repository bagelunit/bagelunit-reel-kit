# Directing: every choice made on purpose

Read this before you write a visual plan, and paste "The rule" and the shot's own direction into every builder's brief (`kit plan <reel> brief` does it for you).

## Why reels made in code look cheap

It is never the prompt's length. A picture made in code is a hundred small choices: where the light comes from, how dark the rest is, how close the lens sits, what is in front of the subject, how a thing gets ready before it moves, what keeps moving after it lands, what a hit sounds like, when everything goes quiet. When nobody makes a choice, the safe one gets made: even light, a centred subject at middle distance on an empty ground, things that fade in and stop dead, the same pop on every beat. Each safe choice is fine. A hundred of them in a row is what "cheap" looks like.

So the kit asks for those choices in writing, in the plan, before any code exists. `kit plan <reel> check` refuses a plan that leaves one out, the builder's brief carries them, and `kit director <reel>` looks at the render to see whether they are on screen.

## The rule

1. **Decide, or say why not.** Every field below gets a decision. A decision can be "none" or "silent", followed by a colon and the reason ("none: a hard cut lands it"). What is never allowed is a blank, because a blank is a default.
2. **A decision names something.** "The cabin window, left third, low in the frame" is a decision. "Cinematic lighting" is not: nobody could build it or check it. Words like cinematic, epic, dynamic, smooth, modern, clean, beautiful, dramatic, premium, high quality and professional decide nothing; `check` flags them. Write what the camera, the light or the thing does.
3. **Decide for this script.** The place, the light and the sound come from what the reel is about. If a decision could be pasted into another reel unchanged, it is still a default.
4. **One of each.** One light source, one accent colour, one thing the eye goes to, one frame the whole reel builds to. Two of anything is a second default.

## The reel: `direction`

Written once, at the top of `visual-plan.json`. It is the look every shot is held to.

| Field | The safe default | What to decide | An example |
|---|---|---|---|
| `place` | "a dark stage", "a desk" | Where and when, concretely enough that someone could build it: the place, the time of day, the weather, what is in it | a frozen lake in Lapland at 2 am, one cabin on the far shore, northern lights |
| `palette` | whatever the style ships | `dark`, `light` and `accent`, as hex codes (or the style's own token names). Dark and light must be at least 3 to 1 apart so a frame has a real dark and a real light. The accent is for the one thing that matters | dark `#0b1026`, light `#f4e4c1`, accent `#ffb347` |
| `light.key` | even light from nowhere | The ONE source: what it is and where it sits in the frame | the cabin window, left third, low in the frame |
| `light.falloff` | everything equally bright | What the rest of the frame falls to away from that light: how dark, what colour | blue night; the far shore is almost black |
| `lens` | eye level, medium, everything sharp | The house framing: how close, how high, how much is soft | low and wide, the ice fills the bottom half, the far hills are soft |
| `texture` | flat fills | What things are made of and the finish on the picture: materials, grain, what never appears | packed snow with grain, soft fur, brass; no flat fills, no pure white |
| `type` | white subtitle text at the bottom | How words come on screen: the face, the case, where they sit, how the key word is marked | heavy grotesque, sentence case, top centre; the key word in the amber accent |
| `motion` | everything eases in and out the same | How things move in this world: how heavy they are, what the camera favours, what never happens | a heavy animal: slow starts, long settles; the lens only glides; nothing fades in |
| `sound.world` | silence under the voice | What the place sounds like under the voice, or `none:` with the reason | wind over ice, very low |
| `sound.contact` | the same pop for every hit | What a hit sounds like in this world, so the cues you pick belong to it | a hoof on packed snow, short and dry |
| `sound.silence` | effects and music wall to wall | The word before which everything but the voice drops out for half a second (`leaps`, `leaps#2` for the second time it is said, `leaps 0.8` for 0.8 s), or `none:` with the reason. It is the quiet that makes the hit after it land | `leaps` |
| `peak` | no frame is special | The shot that holds the one frame someone would screenshot, and why. Start with its shot id | `04-leap`: the reindeer at the top of the leap against the green sky |

## Each shot: `direct`

| Field | What to decide |
|---|---|
| `feel` | What the viewer feels or realises in this shot, in one line. It is what every other choice in the shot serves |
| `size` | How close the lens is: `wide` (the whole place), `medium` (the subject and what it stands on), `close` (the subject fills the frame) or `macro` (one detail). Change it from shot to shot. A reel that never goes in close reads as a slideshow |
| `angle` | Where the lens is: `eye`, `low` (looking up: the subject gains weight), `high` (looking down: it loses it) or `top` (straight down: a map, a table) |
| `layers` | `front` (something near the lens: soft, dark, crossing an edge), `subject` and `back` (the place, lit differently). Name at least two. One layer is a flat frame. The layers move at different speeds when the lens moves, and that is what reads as depth |
| `eye` | Where the eye lands first and what pulls it there: the brightest thing, the only thing moving, the only accent, the sharpest thing. Everything else in the frame is quieter on that one count |
| `light` | What the key does in this shot: what it falls on, what stays dark, whether it changes on a word |

**The whole frame is picture.** The safe area (x 60 to 960, y 250 to 1620) is where words and anything that must be read go. It is not where the picture stops: the place carries on to every edge, with a floor, a foreground and a far wall, all lit by the one light. A subject in the middle with an empty band above and below it is the most common cheap frame there is.

## Each beat: `before`, `after`, `ease`, `sound`

A beat's `action` says what happens on its word. These four say how.

- **`before`: the wind-up.** Things with weight get ready before they move: a crouch before a jump, a pull back before a throw, a held breath before a drop, a lid that lifts a little before it opens. It starts 0.1 to 0.35 s BEFORE the word (3 to 10 frames; heavier things take longer) so the hit itself still lands on the word. Without it a move comes from nowhere and reads as a machine.
- **`after`: the follow-through.** Nothing stops all at once. The main thing lands and the loose parts carry on: bells keep swinging, a cable sways, a card rocks once, dust settles, a counter overshoots and ticks back. It lasts 0.3 to 1 s and dies away. Parts of one thing also arrive at slightly different times (ears after the head), never together.
- **`ease`: the shape of the move.** One of:

| Ease | What it does | For |
|---|---|---|
| `settle` | arrives fast, goes a little past its mark and settles | a landing, a card, anything with weight |
| `snap` | there in two or three frames, almost no overshoot | a click, a cut, interface |
| `glide` | eases out of rest and into rest, never past its mark | a camera move, a door, a slow pan |
| `drop` | speeds up all the way down, hits, bounces once | anything gravity moves |
| `drift` | moving from the first frame and slowing all the way | a float, smoke, a slow push |
| `step` | held poses, a few a second | stop motion, a counter, a flip board |
| `linear` | one speed from start to end | only a machine that really moves like that. Write why: `linear: a conveyor belt` |

  Heavy things `drop` and `settle`, interface `snap`s, the camera `glide`s. When every beat has the same ease, nothing has its own weight.
- **`sound`: what it sounds like.** A cue the mixers know (`whoosh swoosh pop click tick type cash stamp thud boom impact shimmer riser`), with an optional level and a note: `thud -2: four hooves on snow`. Or `silent:` with the reason. Every contact that is seen gets its own sound: a hit on every hoof, not one pop for the whole jump. `kit soundplan` turns each of these into a cue on that beat's word.

Not every beat needs a wind-up and a follow-through, and `none: why` is a real answer for a cut or a snap. But every shot's main move has at least one of them, and when most beats say "none" the reel moves like a slideshow.

## Building it in code

The direction is only worth what reaches the screen. Every style has the same helpers (`studio/styles/_core/moves.js`):

| Style | The helpers |
|---|---|
| depth | `k.act`, `k.follow`, `k.squash`, `k.shape`, `k.lag`, `k.idle` |
| print | `MV.act`, `MV.follow`, `MV.squash`, `MV.shape`, `MV.lag`, `MV.idle` |
| a scenes style | `V.moves.act`, `V.moves.follow`, and the rest on `V.moves` |
| custom, or your own page | `import { act, follow, squash, shape, lag, idle } from '/studio/styles/_core/moves.js'` |

- **`act(t, at, dur, { ease, lead, back, land })`** returns progress 0 to 1 for a move of `dur` seconds: it pulls `back` (8 % by default) the other way during the `lead` before the word, then runs the plan's `ease`. Use it wherever you would have written an eased 0 to 1:
  ```js
  const p = k.act(t, S.tLeaps, 0.45, { ease: 'drop', lead: 0.28 });   // crouches from 0.28 s before "leaps", then goes
  deer.position.y = k.lerp(0, 0.9, p);
  ```
  `land: true` makes the move END on the word, so a stamp or a landing makes contact on the word itself. `lead: 0` is a move with no wind-up.
- **`follow(t, at, { swings, life, delay })`** returns a swing from -1 to 1 that starts when the move lands and dies to nothing after `life` seconds: `bell.rotation.z = 0.5 * k.follow(t, tLand, { swings: 3, life: 1.1 })`.
- **`squash(t, at, { amount, life })`** returns `{ x, y }` scale for the moment of contact: wide and flat on the hit, a small stretch back, then 1.
- **`lag(i, gap)`** is the delay of part `i`, so the parts of one thing do not all move at once.
- **`idle(t, seed, speed)`** is -1 to 1, never still and never visibly repeating: breathing, sway, a hover.
- **`shape('settle')`** is the ease function itself, for your own tweens.

Never write a bare time ramp (`lerp(a, b, (t - t0) / d)`): it is the constant speed of a machine. `kit director` lists every one it finds in the shot code. A real machine (a belt, a clock hand) keeps its ramp and says so in a comment on the same line: `// linear: a conveyor belt`.

**Light, by style.**
- **depth:** every set has a light preset. To direct it, export `lights(k, t, shot, rig, at)` from the shot: call the set's own `shot.set.light(rig, at, t)` first, then change what the plan decided. `rig.key`, `rig.accent` and `rig.fill` are spotlights, `rig.rim` a directional light and `rig.sky` the ambient. Lower `rig.fill.intensity` and `rig.sky.intensity` so the rest falls off, move `rig.key.position` to where the plan puts the source, give it the plan's colour. The view's `ap` and `focus` decide what is soft.
- **print:** the look is flat ink on paper on purpose, so the light is contrast: the accent ink and the heaviest black belong to the hero alone, everything else is a tone grey. Write that as the `light` decision.
- **a scenes style:** each engine has its own look. The light is which layer is bright and which is held back: dim what is not the subject (`.dimTo` where the engine has it), put the accent on one thing, keep the sky or wall behind darker or paler than the subject.
- **custom, or your own page (2D canvas):** `import { pool, haze, contact, vignette, grain } from '/studio/styles/_core/light.js'`. Draw in this order: back layer, `haze`, subject layer, `contact` shadows, front layer, `pool`, words, `vignette`, `grain`. `pool(ctx, W, H, { x, y, r, warm, glow, dark, fall })` makes the frame fall to the plan's dark away from the light and glow near it; words go on after it so the light never dims what must be read.

**Depth.** Draw the three layers at different scales and move them at different speeds when the lens moves (the back least, the front most). Put `haze` between the back and the subject so the back sits back. Let the front layer cross the frame edge, darker and softer than the subject.

**Sound.** Give each beat its `sound`; write a shot's extra cues in its `sound` list (`"whoosh @cut"`, `"riser @biggest"`). `kit soundplan <reel>` turns them into cues, removes anything inside the planned silence and tells the mixer to dip the music there. A riser belongs just before the silence; the hit belongs on the word after it.

## A style is a saved look

The look fields of a direction (palette, light, lens, texture, type, motion, and what the place and a hit sound like) do not belong to one reel. Saved with the code that draws them and a small test reel, they are a **style**, and a brand keeps as many as it wants in `brand/styles/` (`kit style`, `/style-maker`). There is no fixed list: the owner describes one, shares a reference whose look they want, keeps the look of a reel that worked, or you invent one for a topic. A reel started in a style (`kit start reels/<slug> --style <id>`) has its look already in the plan and decides only its own place, shots, beats, silence and peak.

A style is kept only when it holds up: every decision of its look written, its own code (not the kit's example, not another style recoloured), three test shots or more that show it at every distance, frames rendered from the files as they are, and the owner's yes after looking at those frames. A look may be made with more than code: a Blender render or a still from another tool is one layer of a directed frame (`styles/custom/GUIDE.md`).

## Looking at the render

`kit director <reel>` measures a draft or a final against the plan. It is information: no score, and nothing here blocks a gate.

| It shows | What it means |
|---|---|
| light | per shot, how far the brightest and darkest areas of the frame are apart (0 to 255), and where the brightest area is. Under 90 the frame is close to one brightness everywhere: no light is doing anything |
| dead area | a quarter of the frame or more where nothing changes for the whole shot: a band with no layer in it |
| moves | for each beat that plans a wind-up or a follow-through: is there movement before the word, and after it |
| still | the seconds in which only the captions change |
| eases | the bare time ramps in the shot code |

Fix what is worth fixing, once, then watch it. The measures cannot see taste: a frame can pass all of them and still be dull, and the person watching decides.

## Before Gate B

- [ ] The place could be built from its one line, and it is this script's place.
- [ ] There is one light, and you can say what is dark.
- [ ] The shots change size, and at least one goes in close.
- [ ] Every shot names what is in front of or behind its subject.
- [ ] Every shot's main move gets ready before its word or carries on after it.
- [ ] The hits do not all sound the same, and there is a quiet before the biggest one.
- [ ] No field says cinematic, smooth, dynamic or clean.
