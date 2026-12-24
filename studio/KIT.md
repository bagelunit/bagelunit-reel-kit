# BagelUnit Reel Kit · studio guide

You're the editor and this folder is your studio. You write the words and the shot code; the studio's tools voice, render, check and export. `KIT_DIR` is the folder this file is in. After install that is `~/.claude/skills/bagelunit-reels`. Run every tool by its full path, for example `node "$KIT_DIR/tools/kit.mjs" frames reels/<slug> 2.5`.

**The flow, in one line:** checkup (once) → style → project and script → Gate A → voice → visual plan and its direction → Gate B → build → checks → cover and caption → final fact check → present → watch → Gate C → hand over.

**Words used here.** *Style:* what the owner picks: any look in `kit styles` (Print, 3D, Talking head, Anime, Comic, Map and the rest). Every style is written as custom shot code; the flow is the same. *Host:* the on-screen character; `reel.json` calls it `presenter`. *Sticker host:* the brand's own pose pictures (`/sticker-host`, `kit host`). *`<project>`* means the reel's folder, `reels/<slug>`.

---

## Gates

Gate A approves the script, Gate B the visual plan, Gate C the final video. The approver says yes to each (ask with a question block, never as plain text); `kit gate <reel> record --gate A|B|C` records it in `approvals.md`.
- **Gate A** needs the script fact check PASS for the script as it is now. Nothing else. In a brand folder `voice.py` refuses to make a voice before Gate A is recorded.
- **Gate B** needs Gate A recorded and the checked visual plan and animatic.
- **Gate C** needs A and B recorded, the final fact check PASS, a `kit qa` result of PASS for that exact file, in a brand folder `scripts/qa/gate_qa.py` passed for it, and the approver's yes after watching the finished reel. There is no score: the person watches and decides. `kit verify`, `kit pace`, `kit trace`, `kit effort` and `kit lint` are information only; they show on `kit present` and never block or loop. With `autopilot.gates` on in `brand.json`, the kit records Gates A and B by itself when their checks pass; with `autopilot.final` on, Gate C too (`kit gate <reel> auto --gate A|B|C`). With a switch on, **ask no approval question** for that gate anywhere below: run the auto command instead. With `autopilot.post` on, publish the reel right after Gate C (the brand's `CLAUDE.md` rule 11).
- Gate C also needs `kit licensed check <reel>` to pass: every licensed asset the reel uses (section L) is recorded in the brand's `brand/licensed/assets.json` and its file is unchanged. No override. The assets' credits are written into the Gate C block of `approvals.md`.
- **Owner-only overrides**, each recorded with a reason: `--skip-facts`, `--skip-qa`, `--skip-order`, `--before-gate-a` (on `voice.py`). Never use one yourself.
- A changed video needs a new QA and a new Gate C. `kit gate <reel> check` shows whether the file changed after approval.

---

## Styles

Every look is a style. **The kit's styles are a starting set, not a limit.** `kit styles` lists them (24 today) under the brand's own, and a brand keeps as many styles of its own as it wants in `brand/styles/` (`kit style list`): directed by the owner in words, borrowed from a reference, saved from a reel that worked, or invented by you when a topic deserves a look the brand does not have. `/style-maker` makes one; only a style the owner approved from its frames is offered for a new reel by default; `kit start reels/<slug> --style <id>` starts a reel in it with the look already in the plan. A style may be made with more than code: a Blender render or another tool's picture is one layer of it (`styles/custom/GUIDE.md`). The kit's own styles come in two kinds, one list:

| Style | On screen | Reach for it when |
|---|---|---|
| `print` (default) | a riso print on warm paper: engraved line shading, one accent ink, paper-white cards with hard shadows, big condensed caps captions with a marker underline on the key word, a sticker host in the corner who points at the focus and acts every phrase, blind wipes | tips, tools, lists, takes, news: anything "here's how / here's why" |
| `depth` (3D) | 3D explainers of what goes on inside things, in lit rooms: warm plaster walls, lamps and depth of field, Bix the boxy host, machines, light dashboards, a workbench for close-up object stories, a storefront CTA | how a physical thing or a system works |
| `talking` | the user's own face take, edited: split window, seam, punch-in, full-canvas graphics, dark cards, per-word captions | the user sends a video of themselves talking |
| `custom` | your own look on a blank stage: the place, the one light, the palette, the type and the parts are written for this reel from its plan's direction, in `look.js` and one file per shot (`styles/custom/GUIDE.md`) | the reel should look like no other, the owner shares a reference whose look they want, or the brand wants a new look for each reel |
| the other 20 (`kit styles`) | each its own drawn world: Anime, Comic, Map, Pixel World, Marker Board, Toon World and more | the topic suits the look |

Every style is built from custom shot code that Claude writes for the reel: `print`, `depth`, `talking` and `custom` as shot files on one page (sections E and F), the other 20 as one shot file per scene in a `scenes.json` (section S). There are no ready-made templates to pick from. Which layout a style uses is in `styles/STYLES.json` (`kind`); the flow, gates and checks are the same for every style.

**Branding** comes from `reel.json` and is the same in every style:
- `"theme"`: `"studio"` (default), `"harbor"`, `"ochre"` or `"ink"` (older names clay / cobalt / forest / mono still work), or `{ "preset", "accent", "paper", "ink2", "ink" }`.
- `"brand": { "handle": "@name" }`.

**Where a style lives:** everything about a style is in `styles/<style>/`: for a shot style its manual (`GUIDE.md`), runtime, parts, starter project and example shots; for a scenes style its engine, art direction (`SKILL.md`), drawing API (`docs.md`) and starter shot. New styles plug in through `styles/STYLE-RULES.md`.

---

## A · Checkup (first time on a computer, ~2 minutes)

`node "$KIT_DIR/tools/checkup.mjs"` checks Node, ffmpeg, Python, the headless browser, the ElevenLabs key and the voice, and prints the exact fix for each gap. Walk the user through the fixes one at a time, in plain words. They may not be technical, and `SETUP.md` has the details.
- **What you may run** (with the user's OK): `npm install` and `npm run browser` in `$KIT_DIR`, and `pip3 install numpy`. For anything else, point to `bash setup/install.sh` (Windows: `node setup/install.mjs`).
- **Keys:** the user saves their key in the file the checkup names. Never ask for a key in chat; never print or log one.
- **Voice** (every style except talking): if none is saved, pick one with them (section D). It's saved for every future reel.
- **Plan:** ask once, as an AskUserQuestion block, which AI plan they're on. You can't detect it. Save it with `checkup.mjs --set-plan <max|pro|api|team|codex|cursor|other>`. Max, API and Team plans build shots with several helpers at once (crew build); other plans build one shot at a time (solo build), see section F.
- **Brand:** ask once, as an AskUserQuestion block, for their handle and theme (the four themes as options), and save them with `checkup.mjs --set-brand @handle --set-theme <studio|harbor|ochre|ink>` (either flag works alone). `kit start` copies them into each project.
- **Host look** (print only): in a brand folder offer the sticker host first (`/sticker-host`, then `kit host <project>`); otherwise offer to build the drawn host from a photo (`playbook/host.md`), or no host. It's saved in their config.
- **Ask only what is still missing** (local addition). In a brand folder, `/brand-setup` already answered most of this: take the handle from `brand/brand.json` > `handle`, the theme from `colors.theme`, the voice from `voice.voice_id` and the presenter from `host`, and save them with the flags above without asking again. Skip the plan question when the checkup already shows a saved plan.

Run the checkup again whenever a tool fails with a setup-looking error. Next step: section B. On failure: read the line the checkup prints for the gap, fix that one thing, and run the checkup again.

---

## B · Brief

**Full auto** (a brand folder with `autopilot.gates`, `final` and `post` all true): ask none of the questions below that are choices (style, topic, voice already saved, theme, host, new-style approval). Pick, carry on and say what you picked at the end.

From the prompt, settle: **topic and angle**, **their script or yours**, **style**, **language**. The ask comes from the brand (section C). Infer the rest. Ask nothing beyond the style question unless the topic itself is unclear.
- **A video of them talking** → `talking`. Jump to section T.
- **A pasted script** is used **word for word**. Fix only obvious typos.
- **Style:** ask one question block with the AskUserQuestion tool, before anything else, even when the topic or a pasted script suggests a style. Options: the brand's own approved styles that fit (`kit style list`), Print, 3D (`depth`), Talking head (`talking`, only if they sent a video of themselves), the two or three other kit styles that fit the brand's niche (`kit styles`), "A new style for this reel" (then `/style-maker`: from their words, from a reference they share, or your own invention) and "See all styles". Put your pick first with one line why. Never default silently. <!-- local change, owner rule 2026-11-05; re-apply after kit updates -->
  - **The brand's own standing rule is allowed:** if the brand folder's `CLAUDE.local.md` says "you pick the style for each reel", that is the owner's rule. Pick the style, say which one and why in one line, and do not ask.
  - A scenes style (see `kit styles`) then follows section S.
- **Language:** set `"language": "xx"` in `reel.json` (ru, es, de, ar…). The voice, captions, CTA and UI text follow it.
  - Latin, Cyrillic, Greek and Vietnamese fonts ship with the kit.
  - For other scripts, run `python3 "$KIT_DIR/tools/glyphs.py" check <project>` after the voice.
- **Voice vs host:** if the saved voice clearly doesn't fit the person they describe, say so and offer `voicebank.py search`. For non-English scripts, prefer a voice tagged with that language.

Next step: section C. On failure (no answer, unclear topic): ask the one clarifying question, then go on.

---

## C · Project, words, Gate A

1. **Start the project:** `node "$KIT_DIR/tools/kit.mjs" start reels/<slug> --style <style id from kit styles>`. `<slug>` is a short kebab-case topic. It keeps a `script.txt` already there.
2. **Write the words** (skip when they gave a script), following `playbook/writing.md` (a no-face, constant-motion explainer also follows `playbook/explainer.md`):
   - the hook is a triple hook (local addition; in a brand folder, `docs/hook-and-review-playbook.md` section 0): the first one or two sentences set the context in the first 1.5 s (said, shown and on screen), lean (proof from `brand/facts.md`, a pain or benefit, or something unexpected), then a contrarian snapback that the rest of the reel pays off;
   - the stakes are concrete;
   - the answer comes only after the problem is felt;
   - it's conversational. Length: about 85 words for 30 s, 110 to 130 words for 40 to 45 s. For 10 to 15 s write 40 to 48 words in 3 to 5 shots; for 20 to 30 s write 80 to 110 words in 5 to 8 shots (`playbook/writing.md`, "Short reels"). `kit script reels/<slug>` checks the length (pass `--seconds 60` for a longer reel);
   - it ends on ONE ask: the brand's own (`brand/brand.json` > `cta.style`: save this, follow, or visit the link). "Comment WORD" only when WORD is listed in `cta.tested_keywords` (its DM auto-reply was tested), or when there is no brand folder and the person asked for it. Write the ask in `reel.json` > `cta`. Where a mode's starter scene is a keyword comment box, see "A save or follow ask" in that mode's guide.
3. **Check the script.** In a brand folder the words come through the staged flow (`/reel-scripter`): `/script-plan` (viewer, one promise, a beat outline where every beat has a picture and a spoken cue word), the hooks (`/viral-hook-writer`, ranked with `kit hook`), one good draft, `kit script reels/<slug>` (the lint), then the fact check. Where this section and the brand's own word band differ, the brand folder's `CLAUDE.md` and `docs/` win. Outside a brand folder run at least `kit script` on the draft.
4. **Gate A (before any voice credits).** Run `kit facts reels/<slug> check --scope script`, then `/reel-factcheck`, then record it with `kit facts reels/<slug> record --scope script --result PASS`. Run `python3 "$KIT_DIR/tools/budget.py" reels/<slug>/script.txt` (will the script fit the ElevenLabs credits left; `budget.py --left` shows just the account). Show the script, the fact check and the credits, and ask Gate A with a question block. On a yes run `kit gate reels/<slug> record --gate A`. Do not voice anything before that: in a brand folder `voice.py` refuses, and only the owner overrides with `--before-gate-a "reason"`. Outside a brand folder, show the script first only if they asked to review; otherwise keep going.

Next step: section D. On failure: if `kit script` reports errors, fix the words and run it again; if the fact check fails, fix the claim or clear it in `brand/facts.md`, then check again.

---

## D · Voice

```
python3 "$KIT_DIR/tools/voice.py" reels/<slug>
```
- `voice.py` writes:
  - `audio/vo.mp3`: pauses over 0.45 s cut to 0.28 s, ×1.15, −14 LUFS;
  - `build/words.json` and `build/word_index.txt`: every word with its time.
- **Every animation is cued on those words.**
- **Direction (optional, in `script.txt`):** `*word*` stresses a word; `{pause 0.3}` (0.1 to 1.5 s) or `{beat}` (0.5 s) is a deliberate pause after the word before it; `{slow}...{/slow}` and `{fast}...{/fast}` pace a phrase; `{say "BAY-gul"}Bagel{/say}` says a name by sound (captions keep the written word). A brand-wide map goes in `brand.json` `voice.pronunciation` (or `voice.pronounce`), a reel's own in `reel.json` `"pronounce"`. Note lines (`#`, `//`, `[`) are never voiced.
  - Check it before Gate A: `python3 "$KIT_DIR/tools/direction.py" reels/<slug> --check` (no ERROR). It lists every marker, the problems (unbalanced `{slow}`, a pause over the limit, stress on more than a quarter of the words or on a small word, a pronunciation for a word the script does not have) and the exact text each voice would get.
  - Each voice gets what it supports: ElevenLabs capitals for stress, `<break>` tags on the v2 models, `...` on v3/v4, IPA in slashes on eleven_v4 only; OpenAI names the stressed words in its instructions; `say`, espeak-ng, piper and Windows each get their own form; your own command gets a `{direction_file}`. Anything a voice cannot do is dropped and listed in `build/voice_source.json` `direction`.
  - After the take, every pause is set to its exact length and a phrase the voice could not pace is stretched. `build/words.json` still lists the written words, so cues and captions are unchanged.
  - The Gate A fingerprint is taken on the clean words, so direction alone never asks for a new Gate A. The credit guard hashes the text actually sent: a change to stress, a `{say}` or an ElevenLabs v2 pause is a new paid take; a pause length or pace change that is applied after the take only re-cuts the saved take, free.
- **Reels are made only in a brand folder** (local addition): `<brand>-reels`, with `brand/brand.json`. If Claude Code was opened anywhere else, ask which brand (an AskUserQuestion block) and tell the owner to open Claude Code in its folder. If there is no brand folder yet, point them to `/brand-setup` in the kit's folder. `kit start` refuses any other folder (`--anywhere` is for tests only).
- **Choosing a voice:**
  1. `voicebank.py search "<what they want>" [--lang xx]` and give them 3 preview links.
  2. `voicebank.py add <owner> <voice_id> "<name>"`, then `voicebank.py use <voice_id> --name "<name>"`.
- **Other voice sources:**
  - their own voice-only recording: `voice.py reels/<slug> --provider file --audio take.mp3`;
  - OpenAI voices: `voicebank.py provider openai`.
- **Credits:** voice each approved script once. Voice again only when the words change. For timing fixes run `voice.py reels/<slug> --reuse` (free).

Next step: section E (or S for a scene style). On failure: a message about a key or credits means run the checkup (section A); a refusal about Gate A means finish section C step 4.

---

## E · The visual plan (plan before code)

The plan is a file, `reels/<slug>/visual-plan.json` (`playbook/visual-plan.md` is the contract), and tools read it: `kit plan <reel> init` drafts the shots, word ranges, times, stressed words and cue times from the script, `build/words.json` and `script-plan.json` (structure only); you write the creative fields below; `kit plan <reel> check` runs every rule and writes `build/plan-check.json`; `kit animatic <reel>` draws the checked plan as a wireframe video with the real voice and a contact sheet (`build/animatic.mp4`, `build/animatic-sheet.jpg`); and after Gate B `kit plan <reel> scaffold` writes the code stubs so the build follows the plan. `/visual-plan` runs these steps. The concept card and shot cards below say what goes in each field.

**Concept card.** Read `playbook/taste.md` (the bar) and `playbook/ideas.md` (print) or `playbook/ideas-3d.md` (depth). Then write at the top of `STORYBOARD.md`:
- **The world:** one physical object, machine or place whose behaviour *is* the argument, and why it fits.
- **The props:** 3 to 6, invented from THIS script's words. The examples in `playbook/` and `styles/<style>/examples/` teach techniques; never paste them.
- **The wow:** one per section.
- **The test:** "could this frame sit in someone else's reel?" If yes, it's generic. Invent again.

**Shot cards.** Open `build/word_index.txt` and cut the script into shots of about 1.5 to 5 s (one idea each; `kit lint` flags a shot under 1.0 s). Read the mode manual's quality section and look at its reference frames first. Then fill this card for EVERY shot:
```
shot NN · "<words>" · w i0 to i1 · s to e
  on stage  : what's already there and stays (and where)
  on the beat: stressed word → what enters or changes (one per stressed word, every 0.4 to 0.8 s)
  alive     : each element's idle life (ticks, swings, types, blinks, floats)
  host      : (print) what it points at + its act per phrase · (3D) who/what acts
  camera    : push / kick / cut on which words · how the shot comes in
  new props : which invented props appear here (new code)
  hits      : slams, cuts, whips, reveals (kit pace measures the rate and says what it passes)
```
**The direction (`playbook/directing.md`, read it in full).** The cards above say what appears. The direction says everything a default would otherwise decide, and it is what separates a reel that looks made on purpose from one that looks cheap. Write it in `visual-plan.json` next to the cards; `kit plan <reel> check` refuses a plan that leaves a decision out.
- **The reel (`direction`):** the place (where and when, concretely), the palette (a real dark, a real light, one accent), the ONE light source and what the rest of the frame falls to, the lens, the texture, the type, how things move in this world, the sound (the place, a hit, the word everything goes quiet before) and the peak (the shot that holds the frame someone would screenshot).
- **Each shot (`direct`):** what the viewer feels, the size (wide, medium, close, macro) and the angle (eye, low, high, top), the layers (front, subject, back: at least two), where the eye lands first, what the light does here.
- **Each beat:** `before` (the wind-up, starting ahead of the word), `after` (what keeps moving once it lands), `ease` (settle, snap, glide, drop, drift, step, or linear with a reason) and `sound` (a cue name, or silent with a reason).
- A decision names something that could be built and checked. "None: why" is a decision; a blank, or "cinematic", "smooth", "dynamic", "clean", is not.

Staging rules (`playbook/staging.md`):
- **Build up, one focus.** The stage grows: each stressed word adds or changes one thing, and earlier things stay and keep moving. There is one focus at a time.
- **Readable on mute.** The picture makes sense with the sound off.
- **Never still.** Nothing sits for more than 1.2 s (`playbook/staging.md`; `kit pace` lists every flat stretch).
- **Hits land on the stressed word.**
- **The hook is full from the first frame.** It shows the payoff or the conflict straight away.
- **Safe zone:** text and anything that matters stays inside the safe zone, quoted from one place: `docs/craft-playbook.md` "Safe zones and text size" (bottom 300 px, right 120 px, top 250, left 60; x 60 to 960, y 250 to 1620).

**Gate B.** Gate B refuses until `kit plan <reel> check` has passed for this exact plan and `kit animatic <reel>` has drawn an animatic from it (the owner alone skips that, with `--skip-plan "reason"`). Show the animatic (`build/animatic.mp4`) and its sheet, the concept card and the tools-per-scene list with what each non-code shot costs, and ask Gate B with a question block. In a brand folder with a sticker host run `kit host reels/<slug> --check` first. Record it with `kit gate reels/<slug> record --gate B`. Start building only after that.

Next step: section F. On failure: if they ask for changes, change the cards and ask again.

---

## F · Build

**Start from the plan.** After Gate B, `kit plan <reel> scaffold` writes the code stubs (each beat is already a word cue), and `kit plan <reel> brief` writes a self-contained builder brief for the shots you name (`--shots 01-hook,02-x`; `--solo` writes one for all of them): the shot cards with their exact words and times, the hand-off from the shots either side, the shared names list, the files to write, the hard rules and the check loop. A crew builder gets that brief and nothing else to guess from. The plan's beats are the build contract: each beat's action must be visible on its word, and `kit trace` checks it.

Read `styles/<style>/GUIDE.md` in full before writing code: the bar, the look, the tokens, the API, the shot contract and recipes. The runtime gives you HOW things move (springs, swings, gravity, the building stage, host acting, camera, typing, rolling numbers, transitions) and the house finish. WHAT moves is your props, written as new code in the project. Strong reels run 50 to 110 lines of custom shot code and 3 to 7 hand-drawn objects per second.
- **Cue on words, never seconds:** use the style's word lookup (print: `wordAt('word')`, depth: `at('word')`; both listed in the manual).
- **Build the direction, never a default.** Every move goes through the shared moves (`styles/_core/moves.js`: depth `k.act`, `k.follow`, `k.squash`; print `MV.act`, `MV.follow`, `MV.squash`; a scenes style `V.moves.*`): `act(t, wordTime, seconds, { ease, lead })` gives a move its wind-up before the word and the plan's ease after it, `follow` what keeps swinging once it lands, `squash` the moment of contact. Never a bare time ramp (`lerp(a, b, (t - t0) / d)`): that is the constant speed of a machine. Light every shot from the plan's one source and let the rest fall off (depth: a shot's own `lights(k, t, shot, rig, at)`; a custom page: `styles/_core/light.js`). Fill the frame to its edges: the safe area is for words, the picture carries on past it. `playbook/directing.md`, "Building it in code", has the recipes.
- **Colours come from the style's theme tokens** (named in its manual), never hex codes, so a theme recolours everything. Fixed material colours of a prop (wood, brass, skin, a screen's dark glass) use the mode's named material tokens where it has them (print draws them as tone greys and the `C` tokens; depth names its materials in its manual); in 3D a prop's own paint colour may be a literal, but anything that should follow the brand (accent, tiles, badges) comes from the theme.
- **Preview each new prop alone** (`kit frames <project> <t> --only <id>`). Preview sheets: `kit frames <project> 0 1 2 3 4 5 --only presenter` (print presenter: portrait, poses, expressions, hairstyles, aims, moods).
- **Read the end of every `kit frames` / `kit render` output.** "error while drawing frames" means those frames are broken: fix them first.
- **Crew build vs solo build:**

  | | Crew build (plans max / api / team) | Solo build (pro / codex / cursor / other / unknown) |
  |---|---|---|
  | Builders | one sub-agent per 1 to 2 shots, in parallel | you build every shot yourself, one at a time |
  | Each builder gets / scope | `playbook/taste.md`, the style's manual, `playbook/ideas(-3d).md`, the concept card, its shot cards and words, the neighbours' hand-off state | 3 to 6 richer shots |
  | Stills | each renders `--out <shot>` | at key moments only |
  | Review | 2 to 3 rounds | 1 to 2 rounds and one draft |

  In solo build, tell the user up front that a reel uses a good part of their usage window.

  **Crew hand-off rules** (so builders agree):
  - **Shared props live in one file written by you (the lead) before any builder starts:** in print `scenes/props.js`, listed first in `SCENE_FILES` in `timeline.js` so it loads first (other modes: see the mode's guide). Anything two shots both draw (the story object, a recurring card, a character's look) is defined there once; builders call it, never redraw it.
  - **The hand-off is in the brief** (`kit plan <reel> brief`), made from the plan. Add to `STORYBOARD.md` only what the plan cannot say: names and ids (every person, product, file, number on screen), colours (theme tokens used for each), which slot/seat/item is the hero, and the end state of each shot that the next one starts from. Every builder reads it and follows it exactly; a builder that needs a new shared fact asks you to add it, never invents its own.
- Write `reels/<slug>` in every command. When `brand.json` > `reels.layout` is `dated`, the kit files the reel under its post date for you; never write the dated path. To carry on with a reel, read `approvals.md` (the last gate recorded), `STORYBOARD.md` and the shot files. Never regenerate the voice unless the script changed.

Next step: section G. On failure: read the end of every `kit frames` and `kit render` output; "error while drawing frames" means fix those frames first.

---

## G · Check (mandatory, this is what makes it look pro)

Full checklist: `playbook/self-review.md`.
0. **One verdict:** `kit verify reels/<slug> --draft` runs every check for the reel's style kind in one table (render freshness, plan check, pace, effort, lint, scene check, trace against the plan, the direction, motion, text, frozen, black) and names the first thing to fix and the command that re-checks it. Run it after every render; steps 1 to 3 are what it runs for you, kept here for when you want one check alone. On a final, `kit verify reels/<slug> --final` adds spec, loudness and sync. It is information only: it shows the numbers and what it flagged, and never blocks Gate C.
1. **Frames:** `kit frames reels/<slug> <t…>` at the middle of every shot and 0.1 s after every cut, into `stills/sheet.jpg`. Look at the sheet, fix, and re-render until it's clean.
2. **Draft:** `kit render reels/<slug>` writes a fast low-res `build/draft.mp4`. Pull frames around each transition (`ffmpeg -ss T -frames:v 1`), and fix pops, overlaps and dead air.
3. **Measures (information only):** `kit pace reels/<slug>`, `kit effort reels/<slug>` and `kit trace reels/<slug>` show how the picture moves and whether it changes on the plan's beat words (a beat that did not fire is named with its word and time). They never block; use them to find what to fix. `pace` reads the rendered draft, so run `kit render` first.
   - `pace` lists every flat stretch with its words. Give each one a build-up, secondary motion, a camera move or a host act.
   - `effort` checks for enough original work, with no stock prop carrying the reel.
   - `kit director reels/<slug>` (information only) looks for the plan's direction in the render: per shot how far the brightest and darkest areas are apart (under 90 of 255 the frame is evenly lit), any quarter of the frame where nothing ever changes, whether each planned wind-up and follow-through can be seen around its word, the still seconds, and moves in the shot code that run at one constant speed. Fix what it names when it is worth fixing, once.
   - Fix what they flag when it is worth fixing, then render the final.
   - `kit lint reels/<slug>` (local addition, information only) checks shot grammar for depth and talking reels: shot length, face time, repeated layouts, cuts on words, rhythm, movement in the first second. Fix what it names when it is worth fixing. Print reels get their shot list from `build/shots.json`, which `kit render` writes (a print shot is a timeline scene, so SHOT-LEN flags a scene longer than 5 s; layout, face and props are checked only where a scene file declares them). Scene styles have no shot data, so nothing is checked there.
4. **Last look:** the sheet once more through `playbook/taste.md`'s questions. If any answer is "not yet", improve first.
5. **Final:** `kit render reels/<slug> --final`, then `kit export reels/<slug>`, which writes `out/<name>.mp4` (1080×1920, 30 fps, H.264 + AAC).
5b. **Sound plan:** when the visual plan's shots carry cue lines in `sound` (`"pop @ten"`, `"whoosh @cut"`) or its beats name their own sounds (a directed plan), run `kit soundplan reels/<slug>` before `kit export`: no ERROR, and answer each WARN in one line. It writes `build/sfx.plan.json`, which `kit sound` and the real-sound step add to the engine's cut sounds, and `build/sfx.silence.json`, the quiet before the word the plan names in `direction.sound.silence`: no effect plays inside it, and `kit sound` dips the music there (the real-sound step drops the effects but does not dip its music yet).
6. **Real sound (local add-on, owner 2026-11-05, replaces the synthesised effects):** `"$EARSHOT_PY" "$KIT_DIR/tools/realsound.py" reels/<slug>`. `EARSHOT_PY` is `~/dev/sound/earshot/.venv/bin/python` (Windows: `%USERPROFILE%\dev\sound\earshot\.venv\Scripts\python.exe`); the installer sets it up. It takes the exported `out/<slug>.mp4` and leaves ONE final in `out/`, named `out/<slug>.mp4`; the original kit-sound file is kept at `build/pre-real/<slug>-kitsound.mp4` so the step can be redone. `--out <file>` chooses an exact name instead. <!-- local change, re-apply after kit updates -->
   - It mixes real CC0 recordings, snaps every hit to the frame where the motion lands and keeps the voice on top. It keeps at most one cue per 0.45 s, and mixes hits louder by default (`--hits softer` for less).
   - It knows these cue names: whoosh, swoosh, stamp, boom, riser, shimmer, thud, pop, click, tick, type, cash. A name outside that list is skipped; `build/realsound/report.txt` says what was skipped.
   - Read `build/realsound/report.txt`: every picture check must pass. If one fails, fix that cue and run it again.
7. **Cover:** `kit cover reels/<slug>`; look at `build/cover-crops.jpg`. The cover is a dedicated cover, never a frame grabbed from the hook.
8. **Caption:** `/caption-and-hashtags` writes `out/caption.txt` (the caption, up to 5 hashtags, a line of search keywords), then `caption.mjs check`. It must come before the final fact check, because that check covers the caption.
9. **File check:** `kit qa reels/<slug>` on the final `out/<slug>.mp4` (format, loudness and peak, black or frozen stretches, a picture that shakes or vibrates, first-word sync). It must print PASS and says which checks it skipped. In a brand folder `scripts/qa/gate_qa.py` is the text and on-screen check (OCR) and must pass for the same file; Gate C refuses without it.
10. **Final fact check (local addition):** `kit facts reels/<slug> check --scope final` (mechanical: digits, sources, clearance dates, absolute wording; writes `build/factcheck.md`), then `/reel-factcheck` (a fresh re-read of every source), then `kit facts reels/<slug> record --scope final --result PASS|FAIL`. `kit gate` refuses Gate C without a current PASS; a caption or script changed afterwards makes it stale.
11. **Present:** `kit present reels/<slug>` shows the video path, what the kit measured and what it flagged (information only), the caption and the cover. Stop there: the person watches the reel and decides.
12. **Gate C:** ask Gate C with a question block. On a yes run `kit gate reels/<slug> record --gate C`: it stores the file's fingerprint with the QA result in `approvals.md`. Later, `kit gate reels/<slug> check` shows whether the file changed after approval.
13. **Facts and estimate (local addition):** `kit measure reels/<slug>` writes plain facts (cuts, pauses, loudness, still stretches, contact sheets); `kit predict reels/<slug>` adds a watch-time and skip-rate estimate only once `kit calibrate <insights.csv>` has been run on at least 8 of the brand's own reels. Until then it gives measurements, never a prediction.

**Connectors and spend (local addition):** `kit connectors [reels/<slug>]` shows which outside tool does which job at each stage (or the kit's own code when none is connected) and, for a reel, its planned non-code shots against what is connected and its spend against the brand's ceiling; show it at Gate B with the quotes. `kit spend reels/<slug> check|add|list` is the ledger for paid connector jobs (quote first, GO or ASK against `tools.<tool>.budget_per_reel`). **Feedback (local addition):** `kit learn` (in a brand folder) turns `brand/insights.csv` plus each reel's own files into `brand/learnings.md`; the hook, script and plan stages read it first.

**Choosing the style (local addition):** do not guess. `kit pick reels/<slug>` (or `kit pick --topic "what it is about"` before a reel exists, or `kit start <dir> --topic "..."`, which picks and prints its reason) scores all 24 styles on the topic (the `fit` block of each style in `styles/STYLES.json`), the script's shape (steps, story, timeline, rules, how-it-works), the format (a no-face or constant-motion reel drops styles that need a face or are calm), the brand's own style list when it has one, and the brand's numbers (`kit learn`). Read its top three, say in one line why the winner fits, and use the runner-up when it says CLOSE and the reasons favour it. `--style` always wins.

**Placements (local addition):** an ad that must also run at 4:5 or 1:1 declares `"placements": ["9:16","4:5","1:1"]` in `reel.json` before the plan; every check then holds the shots to the safe box all of them keep, and `kit export <reel> --placement all` cuts the feed files from the final (`playbook/placements.md`).

Next step: section H. On failure: if QA or a fact check fails, fix the cause and run it again from the step that failed; any change to the video means steps 9, 10, 11 and 12 again.

**Paid calls are guarded (local addition):** `voice.py` and `take.py` keep a marker in `build/.markers/` for every paid request. The same request again prints "reused (no credits spent)"; a request that may already have been billed is refused until you re-run with `--force`.

One render runs at a time (built-in lock). Drafts first, final once.

---

## S · Scenes styles

A scenes style is a style whose `kind` in `styles/STYLES.json` is `scenes` (`styles/STYLE-RULES.md`, "Scenes styles"): the reel is a list of scenes, and every scene is a custom shot file that Claude writes for this reel with the style's drawing API, timed by the voice. There are no ready-made scenes to pick from. Sections B to D and G apply; the concept card and shot cards of section E are written the same way, Gate B shows them with the `scenes.json` plan and the `kit scene check` sheets, and the shot files are section F.
```
node "$KIT_DIR/tools/kit.mjs" styles [<style>]                     every style, then what to read for one
node "$KIT_DIR/tools/kit.mjs" start reels/<slug> --style <style>  reel.json, script.txt, scenes.json and a first shot in scenes/
python3 "$KIT_DIR/tools/voice.py" reels/<slug>                     the voice and build/words.json, as for every style
node "$KIT_DIR/tools/kit.mjs" scene reels/<slug> plan             each scene's time from the words, and what does not match
node "$KIT_DIR/tools/kit.mjs" scene reels/<slug> check            errors, safe area and seeking per scene; sheets in build/scenes/check/
node "$KIT_DIR/tools/kit.mjs" render reels/<slug> [--scene n]     changed scenes only; build/video.mp4 + build/draft.mp4
node "$KIT_DIR/tools/kit.mjs" scene reels/<slug> stand-in         optional: a tone and fake word times to preview timing (no key, no credits; never for posting)
```
1. Read `styles/<style>/SKILL.md` (the art direction and its golden rules), `docs.md` (the drawing API) and `starter/01-intro.js` (a working first shot) before planning.
2. Write `script.txt` (section C), the concept card and shot cards (section E), then `scenes.json` and one shot file per scene in `scenes/`: one scene per idea, `narration` = the exact words of the script it covers, each shot cued on the spoken words with `V.at("word")`, using the narrator's own words in labels. Reuse the same cast and props across scenes by sharing code, and vary the shots. The last scene carries the brand's own ask (save, follow or visit the link) in its narration and labels; a keyword ask only when the keyword is tested. A scene that names a template is refused.
3. Voice, then `kit scene <dir> plan`: every scene should say `words n/n`. Fix the narration of any scene on `even split`. Aim for 3 to 12 s a scene.
4. Check and render:
   - `kit scene reels/<slug> check`, then LOOK at every sheet. Fix the shot code (shorter labels, fewer items) and check again.
   - `kit render reels/<slug>`; pull frames around each cut.
   - Then section G from step 3: `kit pace` (a style in `CALM_STYLES` in `tools/kitcore.py`, today `deep-zoom`, is measured with a note), `kit qa`. `kit effort` says it does not apply and `kit lint` finds no shot data; skip both.
5. Sound: `kit render` writes `build/sfx.json` from the scene cuts (a soft swoosh on every cut, none on frame 0), so `kit export` and the real-sound step (section G step 5) have cues. A scene can add its own with `"sfx": "pop"` (at its start) or `"sfx": [{"at": 1.2, "name": "pop", "gain": -3}]` (seconds into the scene); `reel.json` `"sfx": "off"` turns the cut swooshes off. Names: whoosh swoosh pop click tick thud stamp boom riser shimmer type cash (the real-sound step knows these and skips any other).
6. Revisions: change a scene's code or narration and render again; only changed scenes are drawn again.

Next step: section G from step 3. On failure: a scene on `even split` in `plan` means its narration is not in the script; fix the narration.

---

## T · The talking style (`talking`)

Their own face take drives everything, with no TTS. Read `styles/talking/GUIDE.md` in full first.
1. **Start:** `kit start reels/<slug> --style talking`, then `python3 "$KIT_DIR/tools/take.py" reels/<slug> --video <their take>`. It:
   - tightens the pauses and polishes the voice;
   - writes the face frames;
   - writes `build/words.json` (ElevenLabs speech-to-text with their key, or Whisper).

   Tell them the tightened length. If they asked to review the cut, get their OK first.
2. **Shots:**
   - one layout every 1.5 to 3 s (hard cuts, never one layout three times in a row);
   - one graphic per named thing;
   - KEY words for the captions;
   - their real screenshots over rebuilt UI.
3. **Gate A for a talking reel** approves the planned words. The fact check and Gate A read `script.txt`, but the spoken words are in `vo_raw/transcript.txt`. If they differ, put the transcript into `script.txt` (keep the plan as `script-planned.txt`) before `kit facts`.
4. **Build and check:** write `scenes.js` with the talking API, show Gate B (the cut length and the layout list), then run the checks in section G.

Next step: section G. On failure: if `take.py` cannot read the speech, run the checkup (section A) for the speech-to-text key or Whisper.

---

## R · Revise (when they ask for changes after seeing a reel)
- **Keep everything they didn't mention.** Same script, voice take, shots, layout and props. Change only what they asked for; never rebuild the reel.
- **Map the request to the smallest edit:** a shot's moment or size → edit that shot file; "bigger text" → the caption/card sizes; "more motion" → add beats inside the existing shots; "shorter" → cut lines and re-time; a new style → only then start a new project.
- **Voice:** keep the take. To change one line, re-voice just that sentence and splice it in at the pauses (check every word is heard); re-record the whole take only if they ask for a new voice or speed.
- **Re-render only what changed**, then run section G again from step 3. A changed video needs a new QA and a new Gate C.
- **Version it:** export to `out/v2/`, `out/v3/` … and keep the earlier versions.
- **Show what changed:** before/after stills of the changed moments, plus one line per change.

## H · Hand over

Give them:
- the path to `out/<name>.mp4`, the cover (`out/cover.jpg`) and the caption (`out/caption.txt`), all approved at Gate C;
- if the ask is a keyword ("Comment WORD"), a reminder that it needs a DM auto-reply tested for that exact word before the reel goes live (`docs/connect.md` step 7).

Posting: in a brand folder, `/reel-posting` and the brand's rule 11. Never post by yourself. Offer one round of changes: faster hook, different voice, swap a shot, different theme (section R).

Next step: none; the reel is done. On failure: if Gate C was refused, `kit gate` says which check is missing; do that check, not an override.

---

## L · Licensed material (any source; Uppbeat suggested; local addition, 2026-11-17)

The kit ships no music, clips, graphics or LUTs. Any source the brand has rights to works; Uppbeat is the one we suggest and use. The owner downloads by hand and records each file: `kit licensed add <file> --type music|sfx|stock-video|motion-graphic|lut --title "..." [--artist --url --source --plan --channels --credit]` (registry `brand/licensed/assets.json`, media in `brand/licensed/<type>/`, never committed; `kit licensed list|check [<reel>]|remove <id>`; the brand folder's `/licensed-assets` skill and `brand/licensed/README.md` explain it). A reel uses an asset by its id:
- `reel.json` `"look": {"lut": "<id>", "strength": 0-1}` (default 1): the grade is applied to the whole picture by `kit export` (ffmpeg `lut3d`, blended by strength). A reel LUT wins over the brand's `scripts/fx/look.cube` slot and `kit export` says so.
- `reel.json` `"music": [{"asset": "<id>", "from": 0, "fade": 1, "gain_db": -18}]`: `kit sound` loops the bed to the end, fades it, sets it `gain_db` under full level and ducks it under the voice (ffmpeg `sidechaincompress`); `build/music.json` records each bed and its hash. A string in `"music"` is the old single-track form.
- Scene styles, in `scenes.json`: a scene `{"clip": {"asset": "<stock-video id>", "start": 2, "duration": 5, "mute": true}, "narration": "..."}` is a cutaway (scaled and cropped to 1080x1920, same codec settings, timed from `build/words.json` like any scene, held on its last frame if the scene is longer; `kit frames` shows one frame of it), and any scene may carry `"overlay": {"asset": "<motion-graphic id>", "blend": "normal|screen", "opacity": 0-1, "at": s, "duration": s}`, composited by ffmpeg after the scene renders (alpha kept for .mov and .webm; `screen` for black-background light leaks). An overlay is picture only: it is never text for the safe zone or the on-screen text.

Next step: `kit licensed check <reel>`. On failure it names the asset (not recorded, file missing, changed since recorded, wrong type); fix that, never edit `assets.json` by hand to make it pass.

---

Your own renders in scenes. A scene's clip or overlay can take `"file"` instead of `"asset"`: `{"clip": {"file": "renders/orbit.mp4", "start": 0, "duration": 5}}`. The path is relative to the reel folder or to `brand/library/`, and must stay inside the brand folder (no `..`, no absolute paths, no links that leave it). The file is the owner's own, so it is never recorded or credited as licensed; its hash is part of the scene's cache hash. AI-generated pictures and video from any tool are recorded with `kit licensed add <file> --type generated-video|generated-image --tool "..."`. They carry an on-screen label ("Re-creation" or "AI-generated" by default) that the reel must show, or Gate C refuses it (no override); the owner can record `--no-label "reason"` instead, and the reason is kept. `kit cover <dir> --image <file> [--fit cover|contain]` builds the cover from an image you made. Every outside tool named here is only a suggestion (`docs/suggested-tools.md` in a brand folder).

## Always
- Their script, brand names and claims are used exactly as given. Never invent stats, prices or quotes about real products.
- No one else's logos, footage or characters unless the user supplies them and has the rights. Licensed music, clips, graphics and LUTs from any source with rights, recorded with `kit licensed add` (section L; we suggest Uppbeat).
- Never print keys. Never post or upload anything by yourself; outside a brand folder you only create files, and in a brand folder follow its rule 11 and `/reel-posting`.
- When a tool errors, read the message, fix the cause (often setup: run the checkup) and retry. Don't silently switch approaches.
- Keep them posted in plain words at each stage (script ✓, voice ✓, shots 3/7, check, final), without log dumps.

## Map
- `tools/`:
  - `kit.mjs`, the one command; run `node "$KIT_DIR/tools/kit.mjs"` alone to print every verb: start, frames, render, pace, script, effort, lint, qa, facts, gate, measure, calibrate, predict, licensed, sound, export, live, cover, organize, tidy, scene, host
  - `stylebook.py` (`kit style`: the brand's own styles in `brand/styles/`: new, list, show, check, frames, approve; `kit start --style <id>` starts a reel in one)
  - `licensed.mjs` (`kit licensed`: the licensed-assets registry and check), `scenes.mjs` (scenes styles: plan, timing, render, check, stand-in voice), `styles.mjs` (the one list of styles), `session.mjs`, `server.mjs`, `chromium.mjs`, `lock.mjs`
  - `voice.py`, `take.py`, `voicebank.py`, `budget.py` (credits left), `markers.py`, `glyphs.py`, `checkup.mjs`
  - checks: `pace.py`, `effort.py`, `lint.py`, `scriptlint.py`, `qa.py`, `facts.py`, `gate.py`, `measure.py`, `calibrate.py`, `predict.py`
  - the direction: `director.py` (`kit director`: the plan's direction rules and the measures on a render; `kit plan <reel> direct` adds the fields to an older plan)
  - sound: `sound.py` (export mix), `realsound.py` (the real-sound step)
  - `kitcore.py` (shared settings), `folders.mjs`
- `styles/<style>/`: its manual (`GUIDE.md`), runtime, parts, starter project and example shots; plus `styles/STYLE-RULES.md`.
- `styles/`: every style, one folder each (`STYLES.json` is the one registry; `_core/` is the scenes styles' shared runtime plus `moves.js` and `light.js`, the directed motion and light every style can use; `STYLE-RULES.md` is the agreement). Edited here.
- `playbook/`:
  - `taste.md` (read first)
  - `directing.md` (the direction: light, lens, layers, wind-up and follow-through, sound, and how each is built in code)
  - `writing.md`, `staging.md`
  - `ideas.md` + `ideas-3d.md`
  - `self-review.md`, `host.md`, `posting.md`
- `styles/<style>/examples/`: worked scenes to learn techniques from, each listed in its `SHOTS.md` with when to use it.
- `SETUP.md` explains each line of the checkup; `README.md` says what this is.

## M · Optional tools and the built-in voice (local addition, 2026-11-17)

**The kit works on its own code with no outside tool.** `kit suggest` lists the optional ones by category (voice, music and effects, 3D, generated video, design) with each tool's status, what it adds and how to connect it, and records `--have`, `--none` or `--other` in `brand/brand.json` under `tools`. `--dismiss` and `--undismiss` take a tool or a category. Detection is existence-only: a command on PATH, an app path, a non-empty key file (never read), a connector in `claude mcp list`, and the owner's own declaration. Nothing is sent anywhere. At start, cover, sound, export and a final render the kit may print one tip on stderr (at most one per command, a tool once per 7 days, off with `--no-tips`, `BAGELUNIT_NO_TIPS=1` or `tools.tips: false`); other tools print their own with `node tools/suggest.mjs tip <step>`. Ask the owner which tools they have with the `/suggested-tools` skill: one selectable question per category with "I have none of these", never plain text. `/brand-setup` asks once near the end.

**Voice.** A reel is always voiced by a paid voice tool (owner rule 2026-12-03). `tools/voice.py` uses ElevenLabs when a key is saved (or another paid service through `voice.provider` "openai" or "command"); with no key it stops and says how to connect one. The free built-in voice (macOS `say`, Windows System.Speech, Linux `piper` or `espeak-ng`) is only for the kit's own tests (`BAGELUNIT_ALLOW_FREE_VOICE`) and is never used for a reel. `brand/brand.json` `voice.provider` can be `elevenlabs`, `local`, `command` (`voice.command`: `my-tts --in {text_file} --out {audio_file}`, run with no shell, only those two placeholders replaced) or `auto`. `build/voice_source.json` says who spoke it and whether the word times are `whisper` or `estimated` (then captions may drift; install Whisper). After every built-in-voice run tell the user it is basic quality and that `kit suggest elevenlabs` is the upgrade. `kit budget` only applies to ElevenLabs. A `command` voice may call a paid service, so it waits for Gate A like ElevenLabs; the built-in voice does not.
