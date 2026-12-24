---
name: visual-plan
description: >
  Plans what the viewer sees on every word of a voiced reel, before any shot code is written: the concept card (the world, the
  props, the wow, the test), a shot card for every shot (idea, hero, zone, the change on each stressed word, idle life, camera),
  the direction (the one light, the lens, the layers, each move's wind-up, follow-through and ease, each hit's sound, the quiet
  before the payoff), the tool per shot, then a checked plan file, an animatic for Gate B, and code stubs for the build. Use on /visual-plan, after
  the voice (KIT.md section D) and before the build, or when the user asks to "plan the visuals", "storyboard this", "make the
  shot list" or "show me the animatic". Writes reels/<slug>/visual-plan.json.
user-invokable: true
argument-hint: "[reel folder]"
metadata:
  author: BagelUnit
  version: "1.0.0"
  category: content
---

# Visual plan: decide the picture on every word, then build it

A reel that is planned in code first ends up as a slideshow. This stage decides the picture word by word in a file the tools can
check, draw as an animatic and turn into code stubs, so the owner approves the timing, the pace and the layout before a line of
shot code exists. The plan is the source of truth for Gate B; `STORYBOARD.md` stays for notes.

Commands (the engine is `~/.claude/skills/bagelunit-reels`; write `reels/<slug>` in every command):
```
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs plan reels/<slug> init        the structure, from the script and the voice
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs plan reels/<slug> direct      add the empty direction fields to an older (version 1) plan
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs plan reels/<slug> check       every rule; build/plan-check.json
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs animatic reels/<slug>         build/animatic.mp4 and build/animatic-sheet.jpg
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs plan reels/<slug> scaffold    code stubs for the reel's style
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs director reels/<slug>         after the build: is the direction on screen?
```

## 0. Before you start
- Gate A is recorded and the voice is made: `build/words.json` and `build/word_index.txt` exist. No voice yet: KIT.md section D.
- Read, in this order: `playbook/visual-plan.md` (the contract: the schema, what each tool fills, every rule `check` enforces),
  KIT.md section E (the concept card and the shot cards), `playbook/staging.md` (one hero, a set that keeps filling, the rhythm
  table), `playbook/taste.md` (the bar), `playbook/directing.md` (the direction: every choice a default would otherwise make,
  what each field's safe default is, and how each is built in code), `playbook/ideas.md` (print) or `playbook/ideas-3d.md` (depth),
  and the style's own manual:
  `styles/<style>/GUIDE.md` for a shot style, `styles/<style>/SKILL.md` and `docs.md` for a scenes style.
- If `brand/learnings.md` exists (`kit learn` writes it from the brand's own numbers), read it: a pattern there is a hint for the pace, cuts and beats, never a rule.
- Read `reels/<slug>/script-plan.json`: its beats carry the `visual` (what the viewer sees) and the `cue` (the word the picture
  changes on). Those are promises the plan has to keep.

## 1. The style fits the reel
Run `kit pick reels/<slug>` first: it reads the topic, the script's shape, the brand and the format (no face, constant motion) and what this brand's own numbers say, and prints the best three styles with reasons and how sure it is (CLEAR, or CLOSE: then say why the first beats the runner-up). A style the owner already chose in `reel.json` stays; `kit pick` only notes if it is a poor fit. Say in one line which style this reel uses and why it fits the topic (`kit styles` lists them; KIT.md "Styles" says when to
reach for each). Follow the brand folder's own style rules when it has any: `brand/brand.json` (`colors.theme`, `host`,
`qa.motion`) and the brand guide named in `identity.brand_guide`. If the style is wrong for this script, say so now and ask
with a question block; changing it later means a new plan.

**A no-face reel** (`reel.json` `"presenter": false`, or `"motion": "constant"`, or `brand.json` `qa.motion: "constant"`) follows
`playbook/explainer.md`: the picture is the whole reel, so frame 0 is already moving, every shot has idle life, nothing holds
still for more than 1.2 s, and no hero is the presenter (`check` errors on it). Plan more beats, not fewer.

## 2. Draft the structure
`kit plan reels/<slug> init` cuts the voiced script into shots of about 1.5 to 5 s at sentence and clause boundaries, writes
each shot's word range and times, picks the stressed words as beats and carries the script plan's visual and cue into the shot
that speaks the cue. It fills nothing creative. Read its list of shots and the notes it prints (a cue that is never spoken means
`script-plan.json` needs a fix first). Move a cut when an idea is split badly by editing the shots' `words` ranges; keep every
word in exactly one shot. Never type seconds: `check` recomputes every time from the words.

## 3. The concept card (`concept`)
- **world:** one physical object, machine or place whose behaviour IS the argument, and why it fits.
- **props:** 3 to 6, invented from THIS script's words. The examples in `playbook/` and `styles/<style>/examples/` teach
  techniques; never paste them.
- **wow:** one per section of the script.
- **test:** the answer to "could this frame sit in someone else's reel?". If yes, it is generic: invent again until the answer
  is no, and write why.

## 4. A card for every shot
For each shot write `name` (a short label), `idea` (one sentence: what the viewer understands; `init` starts it as the spoken
words, and `check` refuses that draft), `hero` (the one thing the eye goes to, usually what arrived last), `zone` (top, middle,
lower or full, inside the safe area x 60 to 960, y 250 to 1620), `on_stage` (what is already there and stays), an `action` on
every beat (what enters or changes on that word), `alive` (each element's idle life), `camera` (push, drift, kick, cut, whip or
hold-with-drift, and on which word), `new_props` (props this shot needs as new code) and `sound` (one effect per event that
deserves it: a whoosh at the cut, a stamp on the hit).
- Add or move beats freely: a beat is a word index from `build/word_index.txt` with its `word`; aim for one change every 0.4 to
  0.8 s (`playbook/staging.md`), at least 0.25 s apart so each reads. Every script plan cue stays a beat in its shot.
- **The hook is full from frame 0.** The first shot shows the payoff or the conflict straight away, already moving, with a beat
  in its first 1.5 s and the hook picture in `visual`. No title card, no blank set.
- Build up, one focus: each stressed word adds or changes one thing, earlier things stay and keep moving.
- The last shot carries the brand's ask (`brand.json` > `cta`), shown large.
- Vary the frame: no three shots in a row with the same zone and the same hero.

## 4b. The direction: every choice made on purpose
A plan that only says what appears leaves the light, the lens, the layers, the way things move and what they sound like to a
default, and a hundred defaults in a row is what cheap looks like. Write each one down, following `playbook/directing.md`
(its tables give the safe default for every field, what to decide instead and an example):
- **`direction` (the reel, once):** `place` (where and when, concretely enough to build: "a frozen lake at 2 am, one cabin window
  lit", never "a winter scene"), `palette` (`dark`, `light`, `accent` as hex codes or the style's tokens; dark and light at least
  3 to 1 apart), `light` (`key`: the ONE source and where it sits in the frame; `falloff`: what the rest falls to), `lens`,
  `texture`, `type`, `motion`, `sound` (`world`, `contact`, and `silence`: the word everything goes quiet before, or `none:` with
  the reason) and `peak` (the id of the shot that holds the frame someone would screenshot, and why).
- **`direct` (every shot):** `feel`, `size` (wide, medium, close or macro; change it from shot to shot and go in close at least
  once), `angle` (eye, low, high or top), `layers` (`front`, `subject`, `back`; at least two, or the frame is flat), `eye` (where
  the eye lands first and what pulls it there) and `light` (what the key does in this shot).
- **every beat:** `before` (the wind-up: what the thing does in the 0.1 to 0.35 s BEFORE its word), `after` (the follow-through:
  what keeps moving for 0.3 to 1 s once it lands), `ease` (settle, snap, glide, drop, drift, step, or `linear:` with the reason)
  and `sound` (a cue the mixers know, with an optional level and note: `thud -2: hooves on snow`; or `silent:` with the reason).
- **Decide, or say why not.** "None: a hard cut lands it" is a decision. A blank is a default. So is "cinematic", "smooth",
  "dynamic", "clean" or "fades in": write what the camera, the light or the thing does.
- **Decide for this script.** If a decision could be pasted into another reel unchanged, decide again.
- An older plan with no direction (`"version": 1`): `kit plan reels/<slug> direct` adds the empty fields and keeps what is written.

## 5. The tool for each shot (`tool`)
`code` is the default and the norm: the style's own drawing, free, deterministic and editable. Choose another tool only when code
cannot show the thing, and write the reason and the cost into the shot (and the "Tools per scene" line of `STORYBOARD.md`):
- `blender`: a 3D clip made with `/blender-shot` (free, needs Blender installed, render minutes per shot).
- `generated`: an AI shot made and recorded with `/generated-shots` (paid credits: quote first, the brand's budget applies, and
  it is labelled on screen; it never carries the story alone).
- `clip`: a licensed or own clip (`kit licensed add`, KIT.md section L; the licence and its credit go into Gate C).
Every non-code shot names its `asset` (`check` errors without it). Before Gate B run `kit connectors reels/<slug>`: it lists each non-code shot against what is connected (a shot that needs a connector that is not there is a problem) and the reel's spend against the brand's ceiling; show its output at Gate B with the quotes.

## 6. Check until PASS
`kit plan reels/<slug> check`. Fix every ERROR (each line names the shot, says what is wrong and how to fix it) and answer each
WARN in one line (fix it, or why it is fine). Run it again until it prints PASS. After a re-voice run
`kit plan reels/<slug> init --refresh-times`: it moves the times to the new words and keeps everything you wrote. `init --force`
starts a new draft and loses what you wrote; use it only when the script itself changed.

## 7. The animatic, then Gate B
`kit animatic reels/<slug>` draws the plan as a wireframe with the real voice: a labelled hero box in its zone per shot, the
words on time, each beat's action popping in on its word, the cuts, the safe area. Watch it yourself first and look at
`build/animatic-sheet.jpg`: a hero outside the safe area, a beat that lands late or a shot that sits still is fixed in the plan,
then `check` and `animatic` again.

Then show the owner, in one message: the path of `build/animatic.mp4` and `build/animatic-sheet.jpg`, the concept card (world,
props, wow, test), the direction in five lines (the place, the one light and what is dark, the lens, how things move, the quiet
before the payoff and the peak shot), the tools per scene (one line per shot: id, tool, and for a non-code tool its asset and what it costs) and the
`check` summary line, plus the "Names on screen" list (`docs/craft-playbook.md`). In a brand folder run
`python3 scripts/qa/gate_qa.py <slug> --gate B` first; with a sticker host also `kit host reels/<slug> --check`, and list every
missing pose under "New stickers for this reel" with what the image tool costs. Ask Gate B with a question block (approve, or
what to change). On a yes: `kit gate reels/<slug> record --gate B`. Gate B refuses until `check` has passed
for this exact plan and the animatic is as new as the plan, so any change after the yes means `check`, `animatic` and Gate B
again.

## 8. Scaffold, then build
`kit plan reels/<slug> scaffold` writes the code skeleton from the plan and never overwrites a file (it lists what it wrote and
skipped):
- **print:** `timeline.js` (the scene files, a cut constant per cut found with `wordAt`, `TIMELINE`) and `scenes/<id>.js` per shot
  (`SC[id]`, every beat as `const T_X = wordAt('word', S0, n, fallback)`, the actions as comments in the order they happen).
- **depth:** `cuts.js` (each cut on its first word) and `shots/<id>.js` per shot (`shot.at('word')` for every beat).
- **a scenes style:** `scenes.json` (`{code, narration}` per shot, the narration being its exact words) and `scenes/<id>.js`
  (every beat as `V.at("word")`, the starter's set-up lines).
- **talking:** no scaffold yet; build it from KIT.md section T.
When `kit start` already wrote the starter's `timeline.js`, `cuts.js` or `scenes.json`, the plan's version is written beside it as
`timeline.plan.js`, `cuts.plan.js` or `scenes.plan.json`: keep anything you need from the old file, then move the plan's over it
(the command is printed). Each stub is a valid, empty shot with its cues and its card; fill it with KIT.md section F (shot styles)
or S (scenes styles), drawing the props you invented, and preview with `kit frames` or `kit scene check`.

## 9. Build from the plan, then verify
- `kit plan reels/<slug> brief --shots <id>,<id>` writes `build/brief-<ids>.md`: everything one builder needs for exactly those
  shots (the reel, the concept card, what to read for this style, each shot's full card with its words and beats, the
  neighbours' hand-off, the shared names, the files to write, the hard rules, the check loop and the report format). In a crew
  build, hand each sub-agent its brief as its whole task; in a solo build use `kit plan reels/<slug> brief --solo` (every shot in
  order, with a checklist). An unknown shot id is refused with the valid ones.
- When the shots are built and the draft is rendered: `kit director reels/<slug>` looks for the direction in the picture
  (an evenly lit frame, a part of the frame where nothing ever changes, a planned wind-up or follow-through that cannot be seen,
  still seconds, a move at one constant speed). It is information: fix what it names when it is worth fixing, once.
- Then `kit verify reels/<slug> --draft`. One table (render freshness, plan
  check, pace, effort, lint, scene check, trace, the direction, motion, text, frozen, black) and one verdict; the summary names the first
  thing to fix and the command that re-checks it. On the exported final, `kit verify reels/<slug> --final` adds spec, loudness
  and sync. It never writes `build/qa.json`: `kit qa` on the final is still what Gate C reads.

Inputs: the reel folder (voiced, Gate A recorded), `script-plan.json`. Outputs: `visual-plan.json`, `build/plan-check.json`,
`build/animatic.mp4` and `build/animatic-sheet.jpg`, the Gate B line in `approvals.md`, and the code stubs.
Next step: the build (KIT.md section F, or S for a scenes style), then the checks of section G.
