---
name: reel-scripter
description: >
  Turn an idea or a chosen hook into a full 30 to 45 second reel script: hook, value beats, payoff and
  call to action, with on-screen text. Use when the user asks for a reel script or to "script this",
  and to draft reels/<slug>/script.txt before Gate A in this workspace; the voiced, rendered build
  then runs through /bagelunit-reels.
user-invokable: true
argument-hint: "[idea or hook to script]"
metadata:
  author: BagelUnit
  version: "2.0.0"
  category: content
---

# Reel Scripter

Turn one idea into a postable 30 to 45 second script that makes sense heard once. It is a flow, not one prompt: a script written
in one pass leaves promises unpaid, lists with the wrong count and facts with no point. Each stage saves its output in the reel's
folder, so a fault is caught at the cheapest point. Stages 1 to 7 cost no voice credits.

Inputs: an idea or a chosen hook. Outputs: `script.txt`, the table in `STORYBOARD.md`, the fact check and Script review records. Next step: `budget.py`, then Gate A (the Gate A rules need the fact check PASS and the Script review line of 80 or more; only the owner skips them, with a reason written into the record).

## About posting
If the script talks about how the brand posts, describe the brand's real setup, not the questions a skill asks: the platforms are fixed per brand (`brand.json` -> `posting.platforms`) and the times are planned ahead in `brand/plan.md`, then adjusted by the numbers. Never write "I pick the time and tick the platforms", and say nothing about posting that the owner has not cleared in `brand/facts.md`.

## The stages
Before stage 1, if `brand/learnings.md` exists, read it: it says what this brand's own numbers show about hooks, pace and style (a hint, never a rule, and it says when there are too few reels to conclude).

| # | Stage | Who | Saves | Passes when |
|---|---|---|---|---|
| 1 | Brief | `/script-plan` | `script-brief.md` | one viewer, one promise of 20 words or fewer, a takeaway the viewer can do, 4 spoken numbers or fewer, every qualifier assigned to screen or caption |
| 2 | Beat outline | `/script-plan` | `script-plan.json` | `kit script` finds every loop closed, every item with a so-what, every beat with a visual and a spoken cue word, the count and the word budget right |
| 3 | Hooks | `/viral-hook-writer`, then `kit hook reels/<slug> --topic "..."` | the 10 hooks in `hooks.txt`, `build/hooks.md`, top 3 marked | the hook opens the loop the outline closes; the viewer or their stake is named in the first words; the snapback is aimed at that viewer; first sentence 13 words or fewer; no ERROR from `kit hook`; any number or time frame is a cleared fact |
| 4 | Draft | this skill | `script.txt` | every sentence serves one beat; no sentence carries two |
| 5 | Lint | code | `build/script-lint.md` | no ERROR (`node ~/.claude/skills/bagelunit-reels/tools/kit.mjs script reels/<slug>`) |
| 6 | Coherence edit | this skill | `script.txt` | lint clean; the whole script re-read, never only the changed line |
| 7 | Cold read | `/script-coldread` | `build/coldread.md` | a reader who sees only the words retells the promise, the viewer and the takeaway, and finds nothing unanswered or confusing |
| 8 | Facts and human floor | `kit facts <reel> check --scope script`, `/reel-factcheck`, `/ig-human` | the fact check record; the human score | fact check PASS (hard pass or fail); human score at or above its floor, default 70 (`brand.json` -> `writing.human_score_min`) |
| 9 | Score | `kit score reels/<slug>`, then `/script-score` | the `Script review: meets the bar (NN/100; ...) [script <12 hex>]` line in `approvals.md` | retention 80 or more (hook 25, open loop and payoff 20, pace 15, payoff 15, one viewer 10, clear aloud 10, call to action 5), every must-pass passes. Code measures almost all of it (`build/script-score.json`); the judged part (`build/script-judgment.json`, from `/script-score`) adds at most 10 points, each with a quote that really is in the script, and needs a real cold read; Gate A scores again and refuses a line it cannot back up |
| 10 | Credits and owner | `budget.py`, then Gate A | the Gate A record | the script fits the voice credits left; the owner says yes |

## How to draft (stage 4)
**First read `playbook/script-rules.md` in the engine** (what the platforms reward, the hook, the shape of a list script, the ask). Then write THREE drafts that differ in the thesis or the running example, not one draft rewritten again and again: `kit fix <reel> candidates init 3`, a fresh cold reader and a fresh blind judge per draft all started at once, `candidates status`, `candidates pick`. Voice only the pick, and only at 80 or more.
Write from the outline, beat by beat, in this order: the triple hook (`docs/hook-and-review-playbook.md` section 0: context at once, the lean, the contrarian snapback, in the first 1.5 s), the setup, the items, the payoff, the ask.
- **Say the count and number the items out loud** ("Three things. One... Two... Three..."), and no list has more than five items.
- **Every item has a so-what**: what it means for the viewer, or what to do. A fact on its own is not an item.
- **One thing per sentence**, mostly 6 to 22 words, none over 28; read it aloud, and cut 20%. A fragment is allowed only when it is a clear thought.
- **Plain words.** A term the viewer may not know is explained next to it or kept on screen only. Never speak a menu path, a link or a command: say what it does and put the path on screen.
- **Precision goes on screen or in the caption**, not in the voice: eligibility lists, jurisdictions, exact labels and "may not" qualifiers. Keep one spoken qualifier only when it changes what the viewer does.
- **Open a loop only if the outline pays it**, and pay it in words the viewer can use. If the opening teases "the biggest one", name it where the outline says.
- Spoken facts only from `brand/facts.md`; where one is missing write `{{needs cleared fact}}`, which blocks the script until cleared. Never invent a result, number or personal claim.
- Length: the word band in `/script-plan` is the rule (about 110 to 130 words for 40 s, never over 45 s); `kit script` measures the brand's own pace from past reels and fails a script over its time. The CTA is the one the brand picked for this reel (`brand.json` `cta`); offer a keyword only if it is in `cta.tested_keywords`.
- Output a two-column table (spoken line | on-screen text) plus a one-line visual per beat into `STORYBOARD.md`. `script.txt` holds the spoken words. Notes are allowed on their own lines starting with `#`, `//` or `[`; the voice skips them.

### A no-face explainer (no presenter, or `"motion": "constant"`)
The picture is the reel, so every line has to hand the animator something to show (`playbook/explainer.md` in the engine, "The script for a picture-only reel").
- **Write every sentence as a picture plus a point:** a thing, a person doing something, or a number you can count on screen, and what it means for the viewer. "Every order lands on one laptop overnight", not "it is important to stay organised".
- **Read it aloud while imagining the frame.** If you cannot see what is on screen during a line, rewrite the line, not the picture.
- **A new picture about every 1 to 1.5 s:** short lines, one picture each; break a long clause at the next picture. Give a long beat in `script-plan.json` several cues, one per picture change.
- **Most lines 6 to 14 words**, one idea each; never three long lines in a row, never two ideas glued with "and".
- **Never describe the screen** ("as you can see", "look at this", "on screen") or read it aloud (a label, a link, a menu path): say the point the picture proves.
- **3 spoken numbers at most** beyond the list count, each next to its picture; the rest go on screen.
- **End the last line before the ask on a strong picture:** a result, a before and after, a counted total.
- `kit script` checks all of this. Abstract lines are a WARN, and an ERROR for a constant-motion reel; fix them before stage 7.

## Editing rules
- After stage 4 the spoken words change only by going back through stages 5, 7 and 8. A fact-check fix that changes spoken words does the same (stages 5, 7, 8 and 9 again).
- Fix by the smallest change, then re-read the whole script from the top.
- A pasted script from the owner is used word for word, but still run stages 5 and 7 and tell the owner what they found.

**Memory tip:** point Claude at `brand/swipe.md` and `brand/log.md`: use the hooks that performed best there as the pattern.

**At Gate A show, in this order (the Gate A rules are in this folder's `CLAUDE.md`, rule 10):** the viewer and promise (two lines), the script, the cold reader's one-sentence summary and three-sentence retell, the score line, the estimated seconds. One script per question where possible; a batch hides gaps.

## Direction (how it is spoken)
Direct the voice like an actor, inside `script.txt`, at stage 6 once the words are settled (direction is not words: the captions,
the word clock and the Gate A fingerprint use the written words). Markup: `*word*` stress, `{pause 0.3}` (0.1 to 1.5 s) or `{beat}`
(0.5 s) after a word, `{slow}...{/slow}` and `{fast}...{/fast}` for a phrase, `{say "BAY-gul"}Bagel{/say}` for how a name sounds
(a name the brand always says one way goes in `brand.json` `voice.pronunciation` instead).
- **Hook:** energy on the first words. No pause before or inside the first sentence; stress the one word the snapback turns on
  (`Most people *never* check this.`). A `{fast}` context line is allowed; never slow the hook.
- **Reveal and payoff:** a `{pause 0.4}` or `{beat}` just before the payoff lands it. One or two in a script, not one per line.
- **Keyword and ask:** slow down on what the viewer must copy: `{slow}comment the word SAVE{/slow}`, a number, a name, a step.
- **About one stress per sentence**, on the word that carries the meaning, never on a small word (the, is, it, and), and on no
  more than a quarter of the words. Stress everything and nothing stands out.
- **Names:** spell them the way they are said with `{say}`; the caption keeps the real spelling.
- Check with `python3 ~/.claude/skills/bagelunit-reels/tools/direction.py reels/<slug> --check` (no ERROR; read every WARN). It
  prints the exact text each voice will get. Later direction-only edits need no new review, but a stress, `{say}` or ElevenLabs
  v2 pause change is a new paid take, so settle the direction before Gate A.
