---
name: generated-shots
description: >
  Make and record an AI-generated shot (a short video clip or a still) for a reel, with any provider (Higgsfield is the one we use and suggest),
  and use it by id in a scene. Use when the user asks for a generated shot, AI b-roll, an "AI video", a re-creation of something that cannot be
  filmed, or says they made something in Higgsfield or another generator.
user-invokable: true
argument-hint: "[what the shot shows, or the file already made]"
metadata:
  author: BagelUnit
  version: "1.0.0"
  category: content
---

# Generated shots: make it anywhere, record it, label it, never let it carry the story

Inputs: what the shot should show (or a file the owner already made). Outputs: an entry in `brand/licensed/assets.json`, the file in the brand folder, a scene in the reel that uses it by id, and a label on screen. Next step: `kit scene check <reel>`, then the gates and `/reel-review`.

Any generator works; Higgsfield is what we use and suggest, and nothing here needs it. A provider's connector, if the owner has one, can make the shot for them (`docs/higgsfield.md` says which Higgsfield model suits which job). **Money:** quote every paid job first and show the quote. The owner's ceiling for the reel is `brand.json` > `tools.higgsfield.budget_per_reel` (credits). A job that fits under what is left of it goes ahead once its quote is shown; with no ceiling set, a job over it, a bigger job than the one quoted, or a re-run of a rejected shot, ask for a yes to that exact job first. Never top up credits, change a plan or turn on auto-refill, and never ask for a password or key in the chat.

## Rules (the reel fails review without these)

1. **Label it.** A shot that re-creates something (a place, an event, a product in use, a scene that did not happen on camera) shows a short on-screen label such as "AI-generated re-creation". The label text is recorded with the asset (`--onscreen-label`) and the reel must show that text while the shot is on screen.
2. **It never carries the story.** The claim, the proof and the payoff are told by the voice, the facts and the kit's own scenes. A generated shot is atmosphere or illustration, never the evidence for a claim.
3. **No real people.** Do not generate or show a real person, a lookalike of one, or anyone's voice or likeness without their written permission. No other brand's logos or products.
4. **Rights.** Check the provider's terms for commercial use on the plan the owner is on (check the site; do not assume). Record the tool and, if you have it, the prompt.

## Steps

1. **Brief.** One shot, one sentence: subject, motion, length (3 to 5 seconds is plenty), vertical 9:16. Say which scene of the reel it serves and why it earns its place (list it in the "Tools per scene" line of `STORYBOARD.md` at Gate B).
2. **Make it** in the provider, or through the owner's connector. With the Higgsfield connector:
   1. `models_explore` (list, type video or image) to confirm the model and its limits today; pick by purpose from `docs/higgsfield.md` (default video `seedance_2_5`, default image `gpt_image_2_6`).
   2. Quote it: `estimate_video_cost` or `estimate_image_cost` with the exact params (vertical `aspect_ratio: "9:16"`, 4 to 5 seconds, `generate_audio: false` because the kit's voice and sound carry the audio, `resolution` 720p unless the shot needs more). The quote returns `quote_ref`.
   3. Check the budget with the ledger: `kit spend reels/<slug> check --tool higgsfield --credits <the quote>` prints GO (it fits under `tools.higgsfield.budget_per_reel`) or ASK (no ceiling, or over it: show the owner the exact job and wait for a yes). Record the quote with `kit spend reels/<slug> add --tool higgsfield --credits <quote> --what "<the job>" --quote`, and the real cost after the job with the same `--what` and no `--quote`.  spent so far on this reel (the `credits:` notes in `brand/licensed/assets.json` for this reel's assets) plus this quote must stay under `tools.higgsfield.budget_per_reel`. Over it, or no ceiling set: ask for a yes to this exact job.
   4. For anything uncertain, make a cheap draft first (`draft: true` on `seedance_2_5`, 480p) and finalize only the one you keep (`draft_job_id`).
   5. Generate exactly the quoted request (`params: {"ref": "<quote_ref>"}`), wait for the job, and look at the result.
   Look at the result. Reject anything with garbled text, wrong hands, a face that resembles a real person, or a logo. Text belongs in the kit's own scenes, never inside a generated picture.
3. **Download it** by hand (or through the connector) into a scratch place, not the repo.
4. **Record it:**

   ```
   kit licensed add <file> --type generated-video --title "..." --tool "Higgsfield" --prompt "..." --onscreen-label "AI-generated re-creation" --source "..." --plan "..." --notes "model seedance_2_5, 5 s 9:16 720p, credits: 35"
   ```

   Always put the model and the credits the job cost in `--notes` (`credits: 35`): the reel's spend is the sum of those notes. Use `--type generated-image` for a still. This is the way to record a generated file; the engine's `kit licensed add` is the command that knows these types and fields. If the command refuses a type or flag, say so and update the kit with `/kit-update` rather than working around it.
5. **Use it by id** in `scenes.json`: a clip `{"clip": {"asset": "<id>", "start": 0, "duration": 4, "mute": true}, "narration": "..."}`, or an overlay `{"overlay": {"asset": "<id>", "blend": "normal", "opacity": 1}}` on a scene of your own. Put the label text in that scene's on-screen text so it shows while the shot is up.
6. **Check:** `kit scene check <reel>`, `kit licensed check <reel>`, then the gates as normal (`/reel-review`, Gate C). A hand-edited generated file is a new file: record it again.

## Honesty
Say plainly what is generated. If you are unsure whether a shot could be taken as real footage, label it or cut it.

**Next:** `/reel-review`, then Gate C.
