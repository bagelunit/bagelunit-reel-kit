---
name: script-score
description: >
  Scores a reel script out of 100 against a written rubric, in a fresh context that did not write it, and records the line
  Gate A reads. Use on /script-score, as stage 8 of /reel-scripter, after the script lint and the cold read pass.
user-invokable: true
argument-hint: "[reel folder]"
metadata:
  author: BagelUnit
  version: "2.0.0"
  category: content
---

# Script score (the retention bar is 80)

The retention score reaches 80 or the script is redone and rescored. Never raise a number to reach 80.
The human score is a floor, not this bar: `brand.json` -> `writing.human_score_min` (default 70).

**The number is the code's, not yours.** `kit score reels/<slug>` measures every criterion a program can measure. A fresh reader
(below) may lower any criterion, and may raise four of them by a few points, but only with quotes that are really in the script.
`kit score` applies that judgment, checks every quote, and prints the most the Script review line may say. Gate A runs the same
code again on the same files and refuses a line that claims more.

## What the score does NOT prove
It does not predict views. It measures structure that tends to keep a viewer: a hook with a stake, a tease that pays off, short
lines, an action to take, one person spoken to, words that land when heard once. Whether a reel travels is decided by the picture,
the face, the sound, the timing and who the app shows it to. A 95 that gets no views is not a broken score; read the retention
graph (`/analytics-readout`), not this number, to learn what works for the brand.

## How much is measured and how much is judged

| Criterion | Weight | Before (kit 1.4) | Now: measured by code | Now: the judged part |
|---|---|---|---|---|
| Hook | 25 | code: hookscore of line 1, advisory only; the Gate A number was the reader's 1 to 5 | all 25: `hook.py` structure (ladder rungs, tension, viewer, 5 s window) averaged with `hookscore.py`; a greeting caps it at 5, a first sentence over 20 words at 15, a hookscore under 50 at 20 | up to +3, with a quote from the first three sentences |
| Open loop and payoff | 20 | code: lint loop errors; judged in full | all 20: the plan's `opens` and `closes`, the payoff beat near the end, lint loop and count errors (cap 6 and 8), the cold reader's "never answered" (cap 8); no plan caps it at 16 | up to +3, with a quote after the first sentence (where the tease is paid off) |
| Pace | 15 | code: sentence lengths; judged in full | all 15: share of 6 to 14 word sentences, none over 22, spread of lengths, seconds at the brand's measured pace against the brief, something concrete in each 5 s window (or a planned picture every 6 s); a sentence over 28 words caps it at 6 | none: it may only be lowered |
| Payoff, usable this week | 15 | code: so_what present or action verbs; judged in full | all 15: an action line in the ending (not the save ask), a concrete detail in it, each item's `so_what` really said in the script, the brief's takeaway carried by the last 40% | up to +2, with a quote from the last 40% |
| One viewer | 10 | code: count of short questions; judged in full | all 10: one viewer in the plan, no second audience named in the script, few stray questions, "you" spoken, and the cold reader's "who is it for" names the plan's viewer | up to +2, only with a valid cold read and a quote |
| Clear aloud | 10 | code: lint findings; judged in full | all 10: lint (spoken menu paths and links cap it at 4, jargon, sentences over 22 and 28 words, fragments, too many numbers or names) and the cold read's lines heard twice and words not known | none: it may only be lowered |
| Call to action | 5 | code: last-line ask; judged in full | all 5: the last line asks, at most two asks, a tested keyword (cap 1 otherwise), matches reel.json and the Goal line in `approvals.md` (cap 3 otherwise) | none: it may only be lowered |

Before, `kit score` was advice and the Gate A number was the reader's own. Now the most a judgment can add on top of the code is
10 points, so a script whose code score is under 80 cannot reach 80.

## Anti-inflation rules (enforced by `kit score` and Gate A)
1. **Evidence or nothing.** A raise counts only when its criterion has a quote of 4 or more words that is in the spoken script
   (case and punctuation ignored, otherwise word for word) and sits where that criterion is earned (table above).
2. **One made-up quote spoils the judgment.** If any quote anywhere is not in the script, nothing is raised; lowerings still count.
3. **Bands.** Hook +3, Open loop and payoff +3, Payoff +2, One viewer +2. Pace, Clear aloud and Call to action are code only.
   No criterion goes over its cap, whatever is written.
4. **The cold read has to be real.** One viewer and Clear aloud stay at 4 of 10 unless `build/coldread.md` (from
   `/script-coldread`) has a retell (h) of 15 words or more that carries the key terms of the plan's promise and the brief's
   takeaway (35% of them, at least 2), in the reader's own words (no 12 words in a row from the script, not the promise word for
   word), whose (b) names the plan's viewer, and that is newer than `script.txt`.
5. **One text.** The judgment carries the script's fingerprint; a judgment for other words is ignored. Any change to the spoken
   words means a new cold read, a new judgment and a new line.
6. **Must-pass first.** Any lint ERROR caps the total at 89.
7. **Never edit the judgment to chase the number.** Under 80, fix the script. A new judgment comes from a new fresh reader.

## Must-pass (any fail = not ready, whatever the number)
1. No unclosed loop. A tease is allowed when this reel pays it off, or a note names the next episode (`# Next: Series name episode 3`). Bait that never pays off fails.
2. The announced count equals the items said (script lint). "Three bills" plus One, Two, Three counts.
3. Fits the size: words in the band and estimated seconds at or under the brief (script lint).
4. One viewer: the cold read's "who is it for" matches the brief.
5. No `{{needs cleared fact}}`, and the script-scope fact check passes (`/reel-factcheck`). Facts stay a hard pass or fail. Dramatic framing is allowed. An invented fact is not.
6. The human score meets its floor (`/ig-human`; default 70). Below the floor, run `/humanizer` and score again. Do not chase 80 on this number.

## The rubric the reader judges against
| Criterion | Weight | Full marks | Low |
|---|---|---|---|
| Hook | 25 | the viewer's stake is in the first words; context, lean, snapback, and the snapback is paid off | a greeting, a preamble, or nothing at stake |
| Open loop and payoff | 20 | every tease is closed in this reel with something the viewer can use, or the script names the next episode that closes it; the best item is last | a tease with no answer, or "watch till the end" and then nothing |
| Pace | 15 | most spoken lines are 6 to 14 words, none over 22, and a new stat, twist or picture lands about every 3 to 5 seconds | even long lines, or a stretch with nothing concrete |
| Payoff, usable this week | 15 | the last beat answers the promise in words the viewer can act on this week | it ends on observations |
| One viewer | 10 | every beat serves the promise for the same person | a second audience appears |
| Clear aloud | 10 | no unexplained term; no sentence over 28 words; no spoken menu path or URL; every "it/this/they" has a clear referent | jargon or a run-on |
| Call to action | 5 | one ask that matches the goal: save, follow, send it to a named kind of person, or Comment WORD where WORD is in `cta.tested_keywords` or `cta.keywords` | no ask, or a keyword that was never tested |

## Run it
1. Run `kit score reels/<slug>` (`node ~/.claude/skills/bagelunit-reels/tools/kit.mjs score reels/<slug>`). It needs
   `script-plan.json`, `script-brief.md` and `build/coldread.md` in the reel folder. Fix every lint ERROR and an invalid cold read
   first. If its line "the most a judgment with evidence could make it" is under 80, no review can pass: fix the script.
2. Get the fingerprint: `node ~/.claude/skills/bagelunit-reels/tools/kit.mjs script reels/<slug> --hash`.
3. Start a **fresh agent** that did not write the script (the Agent tool, `subagent_type: "general-purpose"`). Give it the brief,
   `script.txt`, `build/script-lint.md`, `build/coldread.md`, the fingerprint and the two tables above (the rubric and the bands).
   Do **not** give it the `kit score` numbers: it judges blind, and the code decides how much of its judgment counts. It writes
   `reels/<slug>/build/script-judgment.json`:
   ```json
   { "script": "<the 12 hex fingerprint>",
     "criteria": {
       "hook":   { "points": 22, "quotes": ["the exact words from the script"], "why": "one line" },
       "loop":   { "points": 17, "quotes": ["the line that pays the tease off"], "why": "..." },
       "pace":   { "points": 13, "quotes": [], "why": "..." },
       "payoff": { "points": 12, "quotes": ["the action line from the ending"], "why": "..." },
       "viewer": { "points": 9,  "quotes": ["a line that speaks to that one person"], "why": "..." },
       "clear":  { "points": 9,  "quotes": [], "why": "..." },
       "cta":    { "points": 5,  "quotes": [], "why": "..." } },
     "must_pass": "all pass, or which one failed and why",
     "weakest": "the criterion that lost most", "fix": "the smallest change that would gain the most" }
   ```
   **Score by defects, not by impression.** For each criterion start at full marks and subtract only for a specific defect the reader can quote from `script.txt` and name (for example "the line 'X' is a metaphor never explained: -2"). List every defect in that criterion's `why`. No defect, no deduction; a matter of taste is never a defect. A judge that gives about 70% on everything whatever the draft is guessing, and the loop cannot use a guess (an earlier run scored three very different drafts 70, 72 and 74).
   Points are out of each weight. Every quote is copied from `script.txt`, never retyped or improved. A criterion it cannot back
   with a quote it scores without one; that can only lower the code's number.
4. Run `kit score reels/<slug>` again. It checks every quote, applies the bands, writes `build/script-score.json` (per criterion:
   the code's points, the cap, the judged points, the final points and the evidence) and prints
   `Script review line may say at most NN/100 (weakest: ...)`.
5. If a must-pass fails or the score is under 80, **run the loop yourself; do not hand it back.** `kit fix reels/<slug> status` records the round, writes the work order (`build/fix-brief.md`: the weakest criteria, the blind judge's own fix, the cold reader's unclear lines) and names the next step: fix lint, run the cold read, run the blind judge, or REWRITE. Rewrite from the work order (the cause in the words, never the reader), update `script-plan.json`, run `kit script`, then a new cold read and a new blind judge on the new text, then `kit fix status` again. It ends at PASS, or at CONVERGED (6 rounds, or 3 with no gain): then `kit fix reels/<slug> restore-best`, go on to Gate A, and say in plain words what is still under the bar. Never ask the owner whether to continue the loop, never edit the judgment, never use an owner-only override.
6. When it passes, run `kit score reels/<slug> --record`. The KIT writes the line into `reels/<slug>/approvals.md` from its own result, so nobody types it: `Script review: meets the bar (NN/100; weakest: <criterion>) [script <fingerprint>]`. It writes nothing unless the whole score is a PASS (the bar, the human floor, a clean lint, a current fact check) and a fresh judge's judgment was applied. Never type this line by hand. `kit gate <reel> record --gate A` scores
   the folder again and refuses a line over that number, a line for other words, or one under 80, and it needs the human score at
   its floor (only the owner overrides, with `--skip-script-review "reason"` or `--skip-human "reason"`). The record carries the
   verified points per criterion.
   A score belongs to one text: any change to the spoken words afterwards, including a fact-check fix, cancels it and sends the script back through the lint, the cold read and this score.
