---
name: reel-review
description: >
  Review a finished or draft reel against the kit's own quality bar and write a one-line verdict
  before Gate C. Use when the user asks to "review this reel", "run the review", "score this
  draft", or by name (/reel-review). The kit runs it automatically at the end of step 10 (verify) on
  every draft and again on the final before Gate C. It is a check on a built video, not a script or
  hook writer.
user-invokable: true
argument-hint: "[reel folder, e.g. reels/<slug>, or a video file]"
metadata:
  author: BagelUnit
  version: "1.0.0"
  category: content
---

# Reel review: one honest verdict before Gate C

Look at the reel the way a viewer on a phone would, then write down what you saw. Judge what is on
screen and in the audio, not how hard it was to make. When two scores are close, take the lower one.

Inputs: the built mp4 and the reel folder. Output: one verdict line in `approvals.md`. Next step:
`python3 scripts/qa/gate_qa.py <slug>`, then Gate C (see "Part 3").

## What you need
A draft or final mp4 (usually `reels/<slug>/build/draft.mp4` or `out/<name>.mp4`) plus the reel's
`script.txt`, `STORYBOARD.md` and `build/words.json`. Pull frames and timing from the CURRENT video,
never from an old stills folder.

## How to look
1. Frames: the `earshot` `sheet` tool (contact sheets) or `ffmpeg` frames at 0, 0.5, 1, 2 and 3 s,
   then one every 2 to 3 s to the end.
2. Timing: the `earshot` `timeline` tool for what happens when, and `measure` for loudness and peaks.
3. Words: `build/words.json` against what is on screen.
4. Pixel check: run `python3 scripts/qa/gate_qa.py <slug>` on the exact video. It reads the pixels for the
   frame-0 hook, text in the bottom 300 px or right 120 px, and text size, and writes `build/qa-gate.json`.
   Gate C is refused until it passes (only the owner skips it, with `--skip "reason"`). If no text reader
   is installed on this computer the check cannot run: say so, and judge safe zone and size by eye.
5. Caption reading speed: run `python3 ~/.claude/skills/bagelunit-reels/tools/captions.py reels/<slug>` (on Windows `python`).
   It groups `build/words.json` into caption groups the way the print captions do and prints the characters per second and
   words per minute of each, with the times. It flags any group over 17 characters per second (the usual subtitle limit)
   and any group of three or more words that is up for under 1.0 s. A flag fails check 5 ("a payoff stays on screen at
   least a second") when it is a payoff line, and otherwise goes in the verdict with its time. Fast narration can flag many
   groups: name the worst three and say whether the voice or the caption grouping is the cause (`--max-words 4` shows the
   effect of shorter groups). For a subtitle file use `captions.py --srt <file.srt|file.vtt>`.

6. Mix check: run `python3 ~/.claude/skills/bagelunit-reels/tools/mixcheck.py reels/<slug>` (on Windows `python`; add a video path
   after the folder to check a specific file). It needs only ffmpeg and prints PASS, WARN, FAIL or SKIPPED for integrated loudness
   and true peak (the same -15 to -9 LUFS and -1 dBTP bar as `kit qa`), loudness range, clipping, silence gaps over 1.5 s and,
   when `build/music.json` or `build/sfx.json` exist, how far the voice stands above the bed in the gaps between words. It writes
   `build/mix.json`. A FAIL fails must-pass check 6 (Sound) and goes in the verdict with its number; a WARN is named in the
   verdict and lowers "Pace and variety" or "Brand fit" only if you can hear it. A SKIPPED line means that part was not checked:
   say so. The earshot line is optional and never required.

If earshot is not installed, use `ffmpeg` for frames and `ffprobe` or the kit's sound report for the
numbers, and say which checks you could not make.

## Part 1: must-pass checks
Each is pass or fail. A fail is named in the verdict with the second it happens.

1. **Facts.** Every number, claim, name and price on screen, in the voice and in the caption is in
   `brand/facts.md`. No `{{needs cleared fact}}` left. A current `Fact check (final): PASS` from
   `/reel-factcheck` is in `approvals.md` (`kit facts <dir> check --scope final` shows if it is out of date).
   No current PASS, or a FAIL, fails this check.
2. **Words match.** The spoken words and on-screen text are the approved script (typos aside). The
   brand's `voice.never_say` words are not spoken.
3. **Frame 0 and the hook.** The triple hook (section 0 of `docs/hook-and-review-playbook.md`): the context lands at once in the voice, the first frame and the on-screen text; a lean follows; then a contrarian snapback that the rest of the reel pays off. Then the frame-0 checklist (section 1) on the real frames. Read `brand.json` -> `hook.frame0` first. `moving` uses the eight points (frame 0 already moving, the claim building at about 1.2 to 1.6 s). `static-headline` uses the override: a 3-to-5-word headline readable at frame 0, held about 2 seconds. Do not mark a static headline down for being still when the brand has chosen that setting. `python3 scripts/qa/gate_qa.py <slug>` enforces the same setting.
4. **Safe zones and size.** Nothing important in the bottom 300 px or right 120 px. Text about 40 px or
   more. Nothing clipped, overlapping or placeholder.
5. **Handle and payoffs.** The handle is visible. Typed lines finish and hold before the cut. A payoff
   stays on screen at least a second.
6. **Sound.** Voice clear on top of effects; overall near the loudness the kit targets, true peak
   under the limit; real sound step done (not synthesised effects). Report the numbers.
7. **Honesty.** No other company's logos or footage without rights, no invented product screens with
   a real brand on them, nothing copied from another creator's reel.

## Part 2: scored checks (1 to 5)
Score whole numbers. 5 is the best work the brand has shipped, 3 is acceptable, 1 is broken.

| Check | A 5 looks like |
|---|---|
| Picture says the words | Each shot shows exactly what is being said at that moment, concretely |
| Movement on the words | Beats land on their spoken words; nothing sits still for more than about a second |
| Pace and variety | Shot lengths and layouts vary; something new arrives every 2 to 4 s |
| Hook strength | A full triple hook (context at once, lean, snapback); a stranger would stop for it, and it still works on mute |
| Payoff | The promise is delivered, specific and usable straight away |
| Ending | Ends on a clean line or loops back; no drag, no "thanks for watching" |
| Brand fit | Sounds, looks and reads like this brand, not a generic template |
| Cover and caption | Cover reads at 150 px wide; caption's first line is under 125 characters, one ask |

**Calm scene styles.** A reel in a calm style (its `reel.json` "style" is in `CALM_STYLES` in the kit's
`tools/kitcore.py`, today `deep-zoom`; `kit pace` prints "calm style" for it) is slow on purpose, so
two rows are scored against the calm bar instead. Every other row, and must-pass 3 (frame 0 and the
hook), keep the full bar: a calm reel still has to stop a stranger at frame 0.

| Check (calm style) | A 5 looks like |
|---|---|
| Movement on the words | A slow camera move or build is always under way; each beat lands on its spoken word; nothing is frozen for more than about 3 s |
| Pace and variety | A new scene, reveal or label arrives every 4 to 8 s; scene layouts vary; the slowness reads as chosen, not stuck |

**The score** is out of 100: the average of the eight scores (1 to 5) divided by 5, times 100, rounded
(an average of 4 is 80). Round down, never up.

The reel **meets the bar** when every must-pass check passes and the score is **80 or more**. Below
80, or any must-pass failing, it is **not ready**, and a not-ready reel is **redone and reviewed again
until it reaches 80**: it does not go to the approver as it is, and `kit gate <reel> record --gate C`
refuses it. The loop:

1. Name what pulled the score down (the lowest checks, most valuable first).
2. Make the smallest changes that fix them (re-cue, re-cut, re-time, rewrite the caption, remake the
   cover), rebuild, and run every check again from the start, on the new file. Never carry an old score
   over to a changed reel.
3. Score again, with the same strictness. Never raise a score to reach 80.
4. Keep going until 80 or more: a failing check is a work order, not a stop sign. Fix, rebuild and re-check on your own, up to 6 rounds, keeping the best-scoring version. Stop early only for a cause that is outside the reel and that only the owner can fix (a fact that is not cleared, a take the person has to re-record, a key or a payment); then say exactly what is blocking in one line and carry on with everything else. If 6 rounds end under 80, hand over the best version and say in plain words what is still under the bar; never write a score the files do not support and never use an owner-only override.

## Part 3: the verdict
Write exactly one line, then up to three fixes (most valuable first) when the score is under 100, each
with a second and the smallest possible change:

```
Review: meets the bar (92/100; weakest: ending drags after 27 s).
Review: not ready (84/100; weakest: hook has no snapback, handle hidden by the caption band at 12 to 15 s).
Review: not ready (must-pass 1 failed: "3x faster" is not in facts.md).
```

The number in brackets is required: Gate C reads it. The line is written with the video's fingerprint
at the end, so it names the exact file reviewed:

```
Review: meets the bar (92/100; weakest: ending drags after 27 s) [video 3fa91c07d2be]
```

The 12 hex characters come from `node ~/.claude/skills/bagelunit-reels/tools/kit.mjs gate <reel> hash`.
Any rebuild changes the file, so any rebuild needs a new review and a new line. Only the last line
counts: after a redo write a new verdict line (never edit the old one) and keep the earlier ones as the
history of the passes.

Save it in `reels/<slug>/approvals.md` under the Gate C heading. Scores do not go to `brand/log.md`:
`/reel-posting` copies the last verdict into the log row once the reel is posted. Only a line that
meets the bar (80 or more) goes to the approver. Only the owner may send a reel under 80 to
Gate C anyway (`--skip-review "reason"`, written into the record).

## Honesty
This is a judgement from frames, numbers and the transcript, not a prediction of views. Say plainly
what you could not check (for example, no way to hear the mix). Never claim a result the files do not
show.
