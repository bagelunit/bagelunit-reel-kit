---
name: style-maker
description: >
  Makes a new style for this brand: a look of its own (the place it lives in, the one light, the palette, the type, the way
  things move, what it sounds like), the code that draws it and a small test reel that shows it, then asks the owner to approve it
  from its frames. Use on /style-maker, or when the user says "make a new style", "I want a look like this" (with a reel link, a
  picture or a description), "save this reel's look", "invent a style for this topic", or when a reel needs a look none of the
  brand's styles gives. The kit's styles are a starting set, not a limit: a brand keeps as many of its own as it wants.
user-invokable: true
argument-hint: "[what the style should look like, a reel link, or a reel of yours to save the look of]"
metadata:
  author: BagelUnit
  version: "1.0.0"
  category: content
---

# Style maker: a new look, made on purpose

A style is a saved look plus the code that draws it. There is no fixed list: the kit's own styles are where a brand starts, and
every brand adds its own. A style comes from one of four places:

1. **The owner's words.** They describe it ("a night market in the rain, neon in puddles, everything shot from knee height").
2. **A reference.** They share a reel or a picture whose look they want. Run `/reel-analyzer` on a reel link and take its look
   apart: the place, the light, the palette, the lens, the materials, the type, the pacing. A look may be borrowed; a video, a
   script, a logo or a character may not.
3. **A reel of theirs that worked.** `kit style new <id> --from-reel reels/<slug>` saves its look as it is.
4. **Your own invention.** When the topic deserves a look the brand does not have, invent one: start from what the reel is about
   and ask what place, what light and what materials would make that idea visible. Say in one line why this look fits.

Commands (the engine is `~/.claude/skills/bagelunit-reels`; run them in the brand folder):
```
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs style new <id> [--name "..."] [--base custom|depth] [--from-reel reels/<slug>] [--made-by owner|ai|reference] [--from "..."] [--for "..."]
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs style frames <id>      renders its sheet and says what the render shows
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs style check <id>       what it still needs before the owner is asked
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs style approve <id>     only after the owner's yes
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs style list             the brand's styles
```

## 0. Read first
`playbook/directing.md` in the engine (every choice a look is made of, the safe default for each, and how each is built in
code), `styles/custom/GUIDE.md` (the blank stage a style is drawn on: layers, the one light, the moves, pictures from Blender
and other tools), and `kit style list` (what the brand already has: a new style must not be an old one under a new name).

## 1. Decide the look, in writing
Run `kit style new <id>` and write the look in `brand/styles/<id>/style.json`, field by field, the way `playbook/directing.md`
asks: `palette` (a real dark, a real light, one accent, as hex codes), `light` (`key`: the ONE source and where it sits;
`falloff`: what the rest falls to), `lens`, `texture`, `type`, `motion`, `sound` (`world`, `contact`), plus `for` (what kind of
reel it suits) and `tools` (what it is made with: `code`, `blender`, `generated`, `clip`).
- A decision names something that could be built. "Cinematic", "modern", "clean", "smooth" decide nothing and `check` refuses them.
- Make it unlike the brand's other styles: a different place, light, palette and type, not one of them recoloured.

## 2. Build it
- **The look file** (`look.js` on the `custom` base): the palette, the type, the captions, the finish, and the parts kit, the
  functions that draw the things of this world. Parts have material: grain, bevels, a lit side and a dark side, a contact shadow.
  Never flat fills.
- **Three test shots or more**, written for this look: a wide (the place), a close (the subject) and a detail (a material, a
  mark, a texture), so the look is seen at every distance. Each one has a back, a subject and something near the lens, is lit from
  the one light, and has a move with a wind-up and a follow-through.
- **Use a better tool where code is not enough.** A look is allowed to be richer than a canvas can draw:
  - **Blender** for real materials, real light, depth of field and anything that must refract, splash or turn in 3D: `/blender-shot`
    makes the render, and the stage lays it in as a layer (`S.plate`, `S.load`), still timed on the words. A whole 3D style is built
    on the `depth` base (`--base depth`).
  - **A generated image or clip** as one ingredient (a texture, a far background), recorded and labelled with `/generated-shots`.
    It never carries the look alone and it costs credits: quote first.
  - **Licensed footage or graphics** through `/licensed-assets`.
  Whatever the tool, the picture is still directed: one light, layers, weight in every move.

## 3. Look at it, then fix it once
`kit style frames <id>` renders `brand/styles/<id>/frames/sheet.jpg`. LOOK at the sheet before anyone else does, and ask of every
frame: is there one light and a real dark; is the frame filled to its edges; does it have a front and a back; do the materials
look like something; would this frame be mistaken for another brand's or another style's? The lines under it (light range, dead
areas, the seconds that move) are information, not a score. Fix what is weak, render again, then stop. No loops.

## 4. Check, then ask the owner
`kit style check <id>` must print "Ready to show". It names anything still missing: a decision of the look, what the style is
for, fewer than three test shots, a look or shots that are still the kit's example, frames older than the files.
Then show the owner, in one message: the path of `frames/sheet.jpg`, the look in five lines (the place it suggests, the one light
and what is dark, the palette, the type, how things move), what it is made with and what that costs to use (a Blender style takes
render minutes per shot; a generated ingredient costs credits), and what kind of reel it is for. Ask with a question block:
approve it, change something, or drop it. On a yes: `kit style approve <id>`. Approve it yourself only when full auto is on (`autopilot.gates`, `final` and `post` true), `kit style check` passes and you have looked at the frames; say so at the end.

## 5. Using it
`kit start reels/<slug> --style <id>` starts a reel with the style's look file, and `kit plan <reel> init` fills the plan's
direction from the style. The reel then decides only its own place, its shots, its beats, its silence and its peak. `kit styles`
lists the brand's styles above the kit's. A reel may still change one field of the look on purpose; say which and why at Gate B.

## Never
- Offer a style for a reel before the owner approved its frames, unless they asked to try the draft.
- Save a look that is the kit's example or another style with new colours.
- Copy another creator's video, script, logo, mascot or character. The look may be borrowed, nothing else.
- Call a style finished from its description. It is judged from its frames.

Inputs: the owner's words, a reference, a reel of theirs, or a topic. Outputs: `brand/styles/<id>/` (the look, its code, its test
reel, its frames) and, after the owner's yes, an approved style. Next step: `kit start reels/<slug> --style <id>`.
