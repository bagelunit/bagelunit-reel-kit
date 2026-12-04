# Blender recipes

The engine's own Blender shots. Each recipe is a Python file in `recipes/` that builds one shot from a params file, with procedural
materials only (no image textures, no downloaded models), a transparent background so the render sits UNDER code-drawn design, a
deterministic seed, and a move that lands on the reel's spoken words. `kit blender` runs them; you rarely call them by hand. Which shots
should be Blender at all: `kit blender-fit <reel>` and `playbook/blender-hybrid.md`.

```
kit blender-fit <reel>                       which shots earn Blender, which stay code (and --apply)
kit blender <reel> plan   --shot <id>        params.json + cues.json, the steps, the measured render time
kit blender <reel> clay   --shot <id>        00-clay.png    grey clay: shape, light, framing
kit blender <reel> still  --shot <id>        01-still.png   the colour still, small
kit blender <reel> test   --shot <id>        02-test.png    one full frame, timed
kit blender <reel> render --shot <id>        frames/0000.png ... + clip.webm (clip.mov for a scenes style), then check
kit blender <reel> check  --shot <id>        report.json: frames, picture, alpha, safe area, edges, beats
kit blender recipes                          this list, from the recipes themselves
```

## What every recipe shares

- **The shot card picks it.** In `visual-plan.json` a shot with `"tool": "blender"` may carry `"recipe": "<id>"` and `"params": {...}`.
  Without a recipe, the one `kit blender-fit` suggests is used. `--recipe <id>` on the command line wins.
- **Common params** (any recipe): `subject` (`box`, `can`, `bottle`, `phone`, `orb`, `gem`, `machine`, `blocks`), `finish` (`gloss`,
  `matte`, `metal`, `glass`, `toon`, `grain`), `model` (a `.glb`, `.gltf`, `.obj` or `.fbx` INSIDE the reel folder, your own or CC0,
  recorded in `brand/library/INDEX.md`; it replaces the subject), `colors` (`paper`, `ink`, `accent` hexes; default: `reel.json` theme,
  then `brand.json` colors), `place` (`{x, y, w, h}` in the 1080x1920 frame; default: the shot's zone), `size` (`WxH` render size;
  default: the place), `seed` (default: from the shot id), `samples` (default 32), `engine` (`eevee` default, `cycles`), `punch` (how much
  the subject swells on a beat word), `dark_ok` (a dark product: the "too dark" check only warns).
- **Beats.** The beat words of the shot card become cue frames (`cues.json`). Every recipe keys a punch that is 1.0 exactly on each cue
  frame (the beat probe the build stage reads back from the animated scene), and its main move lands on the cue frames
  (`lib/beat.py`: `envelope`, `waypoints`, `landing`).
- **Glass** (`finish: glass`) renders with Cycles and "transparent glass", so what shows through it is the code design under it.
- **Stages** each start from the saved `scene.blend`; a changed param or a changed recipe file rebuilds it.

Render times below were measured on an Apple M4 Max at 1080x1920, 32 samples, 90 frames (a 3 s shot); a shot placed in a zone renders
smaller and faster. "Build" includes starting Blender. Local renders are free; a rented GPU is optional and only by quote through
`kit spend`, never automatic.

## The recipes

| id | what it does | good for | not for | build / per frame / 90 frames |
|---|---|---|---|---|
| `turntable` | The object turns (half turn by default, `turn: full` for 360, `float` for a slow zero-gravity roll) or the camera orbits it (`turn: orbit`). Each beat word is a waypoint the turn lands on. | a physical product seen from more than one side | flat things: a card or screen capture turns just as well in code | 0.7 s / 0.30 s / 27 s |
| `crane-reveal` | The camera starts at the object's foot (`direction: down`: overhead) and cranes up to the hero framing, landing on the first beat word at least 0.2 s in. | the first sight of a hero object, landing on the word that names it | anything that must be read at once; flat cards | 0.7 s / 0.30 s / 27 s |
| `push-in` | A dolly toward the object with a little sideways travel (parallax), easing into each beat word. `amount` 0.4. | leaning in on a physical object as the voice gets to the point | text, charts, screens (the code camera does that sharper) | 0.8 s / 0.32 s / 28 s |
| `pull-back` | The push-in backwards: tight on a detail, then the whole object, a step wider on each beat. | a reveal of scale or context | a hook frame that must already show the whole object | 0.7 s / 0.38 s / 34 s |
| `whip-pan` | The camera whips in from the side with motion blur and lands with a small overshoot on the first beat word (`side: left \| right`). | an energetic arrival of a physical object | a cut between two code scenes (the code wipe is cheaper) | 0.7 s / 0.33 s / 30 s |
| `macro-glide` | The lens glides across the surface, close, with a shallow depth of field (`fstop` 2.0) and a grain finish by default. Fills the frame on purpose. | the feel of a material, premium detail between wider shots | the first shot; a surface that is flat colour in real life | 0.7 s / 0.41 s / 37 s |
| `light-sweep` | A narrow band of light crosses the object; each sweep crosses its middle exactly on a beat word. `power` 2500. | a premium beat on a glossy or metal product | matte or flat subjects; text or UI | 0.7 s / 0.39 s / 35 s |
| `particle-burst` | On a beat word the object slams and a burst of shards and a shock ring fly out (`count` 40 per burst, `bursts` 2, `spread` 1.2). Seeded formulas of time, not a simulation, so any frame renders alone. | the hit of a reveal or a number on a physical object | confetti over a card (code `confetti` is cheaper); smoke | 1.0 s / 0.28 s / 25 s |
| `exploded-view` | The parts lift apart along their own directions, landing fully apart on a beat word; `reassemble: true` snaps them back on a later one. | what a thing is made of, "what is inside" | a process or a flow chart (a code diagram explains steps better) | 0.8 s / 0.28 s / 25 s |
| `toon` | Cel shading (three flat bands of the brand colour) with an ink outline; a half turn (`turn: quarter`) with a bounce on each beat. | a 3D object inside a flat or Print-style reel | premium realism; anything a 2D drawing does as well | 0.8 s / 0.30 s / 27 s |
| `text-extrude` | 3D type: the word extrudes into a solid block and swings to face the lens, landing on the beat word; accent front, darker sides. `text` (12 characters a line, 2 lines), `font`, `depth`. | a one-word sting, a brand name or a big number as a solid object | captions, sentences, lists: code type stays sharp at 44 px and editable | 0.8 s / 0.25 s / 23 s |
| `pedestal` | Product on a round plinth, rim lit in the accent, a quarter turn while the camera rises and creeps in (`pedestal: false` leaves the plinth out). A `machine` subject shoots a card out of its chute on each beat after the first. | the product hero | an idea that is not a physical product | 0.7 s / 0.32 s / 28 s |
| `liquid-splash` | A blob of liquid in the accent drops onto the object and splashes: a real Mantaflow simulation baked in the build stage. The drop height comes from the time to the beat word (free fall), then the bake is MEASURED (the frame the liquid first touches the object) and re-baked once if it missed by more than a frame. `resolution` 64, `liquid: accent \| paper \| glass`. | a drink, a sauce, a cosmetic: real liquid landing on the word | quick tests (it bakes first); a splash whose exact shape matters | 26 s (the bake) / 0.44 s / 40 s |
| (any) `finish: glass` | Real refraction (Cycles, transparent glass). Shown: a turning glass gem. | glass, crystal, ice | a quick draft (Cycles is slower than EEVEE) | 0.7 s / 2.03 s / 183 s |

### Sample commands

```
kit blender reels/<slug> plan --shot 03-machine                        # writes params + cues, measures one frame
kit blender reels/<slug> clay --shot 03-machine                        # LOOK at build/3d/03-machine/00-clay.png
kit blender reels/<slug> still --shot 03-machine
kit blender reels/<slug> test --shot 03-machine
kit blender reels/<slug> render --shot 03-machine                      # frames, clip, then check
kit blender reels/<slug> render --shot 03-machine --cut wide           # the same scene as a 16:9 cut (frames-wide/)
kit blender reels/<slug> plan --shot 05-logo --recipe text-extrude      # try another recipe on the same card
```

A shot card for the worked example (`playbook/blender-hybrid.md`):

```json
{ "id": "03-machine", "tool": "blender", "recipe": "pedestal", "asset": "build/3d/03-machine/clip.webm",
  "params": { "subject": "machine", "finish": "gloss" } }
```

## Unsupported

- **Soft body** (a jelly wobble, cloth draping over a product): not built. Blender can bake these headless (the liquid bake shows the
  pattern works), but no recipe makes one yet, and a bad soft-body bake is slow to fix. Use `particle-burst` or `exploded-view`, or
  draw the wobble in code (`ring()` in Print).
- **Smoke, fire, powder clouds:** not built (volumes are slow and noisy at reel sizes). Code `puff()` and `glow()` in Print do a drawn
  version.
- **A liquid wrap** (liquid flowing around a product in a crown): not built; `liquid-splash` drops liquid onto it instead.
- **Image textures and outside models** are not used by the recipes. A brand's own model can stand in through `params.model`.

## Adding a recipe

A recipe file has a `META` dict (`id`, `name`, `vocab`, `params`, `good_for`, `not_for`, `sec_per_frame_1080`) and a `build(ctx)`
function that imports `bpy` (and `bb`) INSIDE it, so the kit can read `META` without Blender. `ctx` gives `p(name, default)`, `colors`,
`n` (frames), `fps`, `cues`, `seed` and `rng`, `subject()`, `shadow()`, `lights()`, `frame_camera()`, `progress()` (waypoints that land on
the cues), `landing()`, `env(f)` (the beat envelope), `key_each(obj, fn)`, `punch(obj)` (the beat probe), `tokens_out()`, `motion_blur()`,
`edge_ok` (frames at the start that may touch the frame edge) and `coverage` (the alpha band for a recipe that fills the frame). Every
recipe must call `ctx.punch` (or `ctx.set_probe`), or the build stage refuses. Then add a row above and run
`node setup/test-blender-hybrid.mjs`.
