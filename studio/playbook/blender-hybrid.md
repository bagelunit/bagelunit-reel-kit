# Blender and code in one reel

A reel is mostly code: type, UI, charts, diagrams and captions drawn by the style's own engine, sharp and editable. Blender earns a
place only where real 3D does something code cannot fake well. When it does, the two are composited into ONE reel, locked to the
voice: the Blender render is one layer of the style's frame, picked by the reel time like every other drawing.

## 1. When Blender, when code, when both

Run `kit blender-fit <reel>`. It reads each shot card (idea, hero, camera, zone, beats) and rates it.

| Blender | Code | Both (a Blender subject under code type) |
|---|---|---|
| a physical hero object that must truly turn or be orbited | text, captions, quotes, headlines, numbers, counters | a product that turns while its name and price sit over it |
| refraction, glass, reflections, depth of field | UI, screens, apps, mock windows, notifications, DMs | a machine whose output is a card with words on it |
| a material or light study (metal, gloss, grain, a light sweep) | charts, diagrams, flows, maps, timelines, lists | an exploded view with code callouts naming each part |
| 3D type (one word as a solid object) | flat illustration, cards, stickers, icons | |
| particles, an impact, a liquid splash, an exploded view | anything that must stay editable, or sharp at 44 px | |

The rules behind the table: code is the default; Blender needs BOTH a physical hero AND a true-3D need. A physical object with no 3D
need (a bottle that slides in) is EITHER: a code drawing reads the same and costs nothing. `blender-fit` warns when a plan uses Blender
for something code does better (a dashboard rendered in 3D goes soft and cannot be edited) and when code fakes something plainly 3D
(a turning machine drawn as a flat icon). `--apply` writes `tool`, `recipe` and `asset` into the high-confidence shots only, keeps
`visual-plan.json.bak`, and never touches a shot the author set (any tool but code, an asset, a recipe, or `"tool_fixed": true`).

## 2. The layer order

From the back:

1. **Code backdrop** (the scene's `back`, or the first thing in `draw`): grid, stripes, a room, a colour field.
2. **The Blender subject**: `blenderLayer(...)` in Print, `blenderPlane(...)` in depth, the scene's `overlay` in a scenes style.
   It has a transparent background, so the backdrop shows around it, and its own soft contact shadow.
3. **Code type and callouts** drawn AFTER it: the label, the arrow to the part, the number. They land on top and stay sharp.
4. **Captions and chrome**, drawn by the engine last.

The scene's camera (Print `cam`, `driftCam`, `kick`) moves the whole stage, render included, because the layer is drawn in scene
space. Never animate the Blender clip and the code camera against each other: let Blender carry the object's motion and the code
camera carry the drift.

## 3. The word-to-frame contract

- The beat grid is the reel's spoken words (`build/words.json`). The shot card's beats name the stressed words.
- The clip starts on the shot's cut: the same moment the code shot starts (at most 0.1 s before the cut word, never inside the word
  before it). For a scenes style, the scene's own start (the middle of the gap before its first word, on a frame), so the overlay
  sits at `"at": 0`.
- Frame 0 of the clip is that moment. A beat word spoken at `t` lands on frame `round((t - clip start) * fps)`, at 30 fps.
  `kit blender <reel> plan` prints the mapping and writes it to `build/3d/<shot>/cues.json`.
- The recipe makes its move PEAK or LAND on those frames: a punch that is exactly 1.0 on the cue frame, waypoints the turn or the
  dolly reaches on the cue frame, a burst or a splash that starts on it.
- The layer draws the nearest rendered frame for the reel time: `round((t - clip start) * fps)`. It is a pure function of `t`, the
  frames are preloaded, and there is no video seeking, so a frame rendered on its own is the same as one rendered in a sequence.

## 4. Staging: clay first, then colour, then one frame, then the sequence

Each stage is its own Blender run that starts from the saved `scene.blend` and writes its own numbered file in `build/3d/<shot>/`:

| stage | file | what you check, by eye |
|---|---|---|
| plan | `params.json`, `cues.json` | the recipe, the subject, the frames per word, the measured render time |
| clay | `00-clay.png` | shape, light, framing, nothing cut off, nothing floating (nearly free) |
| still | `01-still.png` | colours true to the brand, the finish reads |
| test | `02-test.png` | one frame at full size and quality; its time x the frame count is the render cost |
| render | `frames/0000.png ...`, `clip.webm` | the whole RGBA sequence, then `check` runs |

`kit blender render` refuses until the clay, still and test of THIS build exist (`--force` skips that, and says so). A changed param
or a changed recipe rebuilds the scene. LOOK at every picture before the next stage; put the still over the paper colour if you need
to see it as the reel will.

## 5. The proof checks (`kit blender <reel> check`, report.json)

| check | rule |
|---|---|
| plan | the frames and beat frames on disk match the plan and the words as they are now (a re-voice is caught) |
| frames | the frame count equals the plan; none missing; every frame decodes |
| picture | no empty frame, no black subject (mean under 0.03), none too dark (under 0.10; `dark_ok` makes it a warning) |
| alpha | the background is transparent (no frame over 95 percent drawn) and the subject covers at least 2 percent (median) |
| safe area | the subject's box, mapped into the reel frame, stays inside x 60..960, y 250..1620 |
| edges | the subject never touches the frame edge (a recipe that enters from the side or fills the frame says from which frame) |
| beats | every beat word's frame is within 1 frame of the keyed peak, read back from the animated scene; the subject's swell seen in the pixels is reported beside it |

FAIL is a work order: fix the cause (frame it smaller, lift a light, re-render after a re-voice) and run it again (house rule 10a).

## 6. Cost

A local render is free: the clay, still and test take a second or two each; a 3 s shot at 1080x1920 renders in well under a minute on
a recent laptop (the measured numbers are in `studio/blender/RECIPES.md`, and `kit blender <reel> plan` measures this computer).
Glass (Cycles) and a liquid bake cost more. A rented GPU is optional, only for a heavy shot, only by a quote recorded through
`kit spend <reel> add --tool gpu --credits N --what "..." --quote` and the owner's yes, never automatic.

## 7. When Blender is missing

`kit blender-fit` says so and `--apply` changes nothing. `kit blender <reel> plan` still runs (with a rough time), and every render stage
refuses politely: the kit never downloads Blender. Keep the shot in code and say so in the plan, in the shot card's note:
"Blender missing: drawn in code". Draw the object in the style's own parts (Print `mechanics.js`, depth `gear.js`) with a code turn
(`X()` with a rotation, a squash on the beat). To use the recipes later, the owner installs Blender (blender.org, or
`brew install --cask blender` on a Mac) or sets `BLENDER_PATH`.

## 8. Per style

- **Print** (`styles/print/parts/blenderlayer.js`): `blenderClip('<shot>')` at scene load, `blenderLayer(T, K, t, { shot })` in `draw`.
  Full colour on the ink layer K by default; `tone: true` prints it as engraving on T (render the clay or a grey finish for that). The
  style's GUIDE has the section.
- **depth** (`styles/depth/parts/blenderlayer.js`): `await blenderPlane(k, shot, { id })` in `build`, `.frame(t)` in `frame`. A card that
  stands in the lit set and faces the lens; keep it at the view's focus.
- **Scenes styles** (comic, map and the rest): the scene in `scenes.json` gets `"overlay": {"file": "build/3d/<shot>/clip.mov", "at": 0}`.
  ffmpeg lays it over the finished scene (scaled to fill 1080x1920, so `kit blender` renders these at full frame). Use the `.mov`
  (ProRes 4444): ffmpeg's built-in VP9 decoder drops the alpha of a `.webm`, so a webm overlay would come out as a black box. The
  alignment rule: the clip starts on the scene's own start, which is the shot's cut word's scene boundary, so `at` stays 0; if a scene
  starts earlier than its shot (a merged scene), `at` is the clip start minus the scene start (`kit scene <reel> plan` prints the scene
  times).
- **talking**: no Blender layer; use a cutaway clip.

## 9. Worked example: the three automation mistakes reel

Script: "Avoid these three automation mistakes. Mistake one: automating a mess. Your signup machine spins faster, but it spits out
broken leads. ..." Style Print, no face.

1. `kit blender-fit reels/automation-mistakes`: the hook (a headline card with the number three) is CODE, the checklist is CODE,
   the dashboard with a bell icon is CODE (and it WARNS: the plan had it as Blender). Shot 03, "the signup machine, a glossy red
   machine" that "spins faster on its pedestal and turns", is BLENDER, high confidence, recipe `pedestal`, subject `machine`, and it
   warns that code was faking it. `--apply` sets that one shot to `"tool": "blender"`, `"recipe": "pedestal"`,
   `"asset": "build/3d/03-machine/clip.webm"` and keeps the backup. Run `kit plan <reel> check` and the animatic again.
2. `kit blender reels/automation-mistakes plan --shot 03-machine`: the clip runs 4.56 to 9.38 s (145 frames) from the cut word
   "Your"; "signup" lands on frame 14, "spins" on 43, "spits" on 94; about 49 s to render, measured.
3. Clay, still, test, looked at in turn: the machine stands on its plinth, the hopper on top, the window lit, nothing cut off.
4. `render`: 145 RGBA frames and the clip; `check` PASSes: no empty, black or dark frame, background transparent, the machine inside
   x 227..793, y 667..1273, and every beat on its frame, keyed and in the pixels (14, 43, 94). On "spits" a sign-up card shoots out of
   the chute and lands on the plinth.
5. The Print scene, in this order: the grid backdrop (`back`), `blenderLayer(T, K, t, { shot: '03-machine' })`, then
   `MISTAKE 1` in code type over it from "signup", and from "spits" a `BROKEN LEADS` tag with an arrow to the card the machine just
   spat out, anchored to the box `blenderLayer` returned. `driftCam` moves the whole stage; the captions sit on top.

```js
(() => {
  const CLIP = blenderClip('03-machine');                         // preloads build/3d/03-machine/frames/*.png
  const T_SIGNUP = wordAt('signup'), T_SPITS = wordAt('spits');
  SC.machine = {
    cam: t => driftCam(t, CUT_MACHINE, CUT_NEXT),
    back: (T, K, t) => ambientBackdrop(T, K, t, { kind: 'grid' }),
    draw: (T, K, t) => {
      const r = blenderLayer(T, K, t, { shot: '03-machine' });    // the Blender subject
      if (t > T_SIGNUP) text(K, 'MISTAKE 1', 540, 560, { font: F.anton, size: 120, color: C.ink, align: 'center' });
      if (r && t > T_SPITS) {                                     // code callout over the render
        tag(K, 'BROKEN LEADS', 640, 1260, { size: 46, fill: C.red, color: '#fff' });
        arrow(K, 700, 1240, r.x + r.w * 0.45, r.y + r.h * 0.6, clamp((t - T_SPITS) / 0.3), { col: C.ink, lw: 6 });
      }
    },
  };
})();
```

The rest of the reel stays code; one Blender shot, placed where the idea is a physical machine, is what makes that frame belong to
this reel and no other.
