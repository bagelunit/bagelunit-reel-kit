# Paid ads: three hooks, other languages, other shapes

This is the plain-words guide to the paid-ad workflow and to the three tools that go with it: `kit variants` (one ad, several openings), `kit localize` (the ad in other languages) and `kit resize` (the ad for 4:5 and 1:1). The format itself, its sections and its rules are in `formats.json` (`paid-ad`); the gaps these tools close are listed in `capability-map.md`. Nothing here needs an outside service. Nothing here voices or renders anything for you: every step that spends voice credits or machine time is one you run yourself, after a gate.

## The workflow, start to finish

1. **Brief the format.** `kit format --topic "what the ad sells and to whom" paid-ad` picks the paid-ad format and writes the brief: 12 to 30 seconds, six sections (hook, problem, solution, proof, offer, CTA), one product, one promise, one action. Decide the button first (Shop now, Learn more, Sign up): the CTA names the button the platform shows.
2. **Write the body once.** The body is everything after the opening: problem, solution, proof, offer, CTA. Write it as one script (`script.txt`) with a first sentence that is a placeholder or your best guess. Every claim in it must be a cleared fact (`brand/facts.md`); the proof section needs a real result, a real demo moment or a review you have written permission to use.
3. **Write three hooks.** Three genuinely different openings: a problem, a result, a pattern break. The offer is not in the hook. Put them in a file, one per line:
   ```
   Avoid these 3 checkout mistakes if you want your first sale this week.
   Your shop gets visitors and no orders, and nobody tells you the real reason.
   Why does your cart sit full and your till stay empty?
   ```
   `kit hook hooks.txt` ranks them first (ladder, tension, viewer, brevity) and says what each lacks. It is a structure check, not a view predictor.
4. **Make the variants.** `kit variants reels/<slug> --hooks hooks.txt` makes `reels/<slug>-a`, `-b`, `-c` next to the reel. Only the opening sentence differs; everything else is copied unchanged. It writes `reels/<slug>/variants.md` with the ranking, how each hook differs and its warnings, and prints the exact commands for each variant. Use `--opening 2` when your hooks are two sentences long and should replace the first two sentences, and `--from-script-first-line` when the script's own opening should stay as variant A.
5. **Read the warnings.** Two hooks that are near duplicates test nothing: change one. A hook that promises "5 mistakes" over a body that counts 3, or claims "in 10 days" where the body never says it, is a broken promise: fix the hook or the body before any money goes behind it. The copied visual plan still describes the old opening in its first shot: rewrite that shot for each hook.
6. **Gate A, voice, plan, build, for each variant.** Each variant has its own words, so each needs its own Gate A (the old approval does not carry over) and its own voice: the hook changes the timing of every word after it. That is three voicings for three variants. Check the credits first (`budget.py`). Then the usual: `kit plan <variant> init --refresh-times`, `kit plan <variant> check`, `kit render <variant> --final`, `kit qa`, review, Gate C.
7. **Localize the winner, or all three.** `kit localize prepare reels/<slug>-b --to es,de` makes `reels/<slug>-b-es` and `-de` with a `translation-brief.md` each. Claude translates from the brief, you run `kit localize check reels/<slug>-b-es --from <slug>-b` until nothing fails, then the same gates and one voice per language.
8. **Plan the placements, then cut them.** Decide the placements before the build: `kit resize reels/<slug>-b --aspect 4:5 --declare` (and `1:1`) writes them into `reel.json` and reports which shots would be cut. Every check then holds the shots inside the box every crop keeps. After Gate C on the 9:16 final, `kit export reels/<slug>-b --placement all` cuts the 4:5 and 1:1 files, and `kit qa reels/<slug>-b --placement 4:5` checks each one (see `placements.md`).
9. **Test it.** See "What you spend" below.

## kit variants

```
kit variants <reel> --hooks hooks.txt [--opening 1] [--from-script-first-line] [--json]
```

- Takes 2 to 5 hooks (counting the script's own opening when you use `--from-script-first-line`).
- Makes the sibling folders (a dated brand layout works: they land in the same date folder). It copies `reel.json` (adding `"variant_of"` and `"variant"`), `script-plan.json`, `script-brief.md`, `visual-plan.json` and the script with only the opening replaced. It does not copy `approvals.md` or `build/`.
- Runs the script lint and the hook workbench on every variant and writes the ranking to `variants.md`: score, ladder rungs, how many words the first sentence takes and how long it takes to say, and how each hook differs from the others.
- Never overwrites: if any variant folder already exists it stops before writing anything.
- Refuses a reel with no script.

## kit localize

```
kit localize prepare <reel> --to es[,de,...]
kit localize check <reel-or-variant> --from <slug>
```

The tool does not translate. `prepare` makes the folder and the brief; the translation is Claude's work, done from the brief; `check` compares it with the source.

The brief carries what a translator needs and cannot guess: every sentence numbered; the protected items (brand and product names, numbers and units, the call-to-action keyword, @handles and URLs) that stay exactly as they are; the sentence count and the beat count to keep; for every beat the cue word, which must be re-chosen in the new language and must be a word that is really spoken, because the plan cannot cue a word the voice never says; the length budget (the original's seconds plus 25 percent, since some languages run longer); which font the language needs; and a voice note (the voice must speak that language: `voicebank.py search ... --lang es`).

`check` prints PASS, WARN or FAIL for the same number of sentences and of beats, the numbers, the protected items, the length ratio (an estimate from letter counts; the real time comes with the voice), the glyph coverage, the cue words, any sentence left in the source language (a cheap heuristic: an unchanged sentence, or one made of English function words) and em dashes. It exits 1 on any FAIL.

After the voice exists the copied `visual-plan.json` needs its word indices and beat words re-mapped to the new `words.json` (a different language has a different number of words); the shots keep their ideas, heroes and zones. Words baked into a shot's own code (a headline, a button) stay in the source language until you change them there.

## kit resize

```
kit resize <reel> --aspect 4:5|1:1|9:16 [--json] [--declare] [--render [--force]]
```

A feed placement is a crop of the finished 9:16 picture: every engine renders the full 1080x1920 stage, so the backgrounds are already there. The table is `studio/aspects.json`; the whole method is in `placements.md`.

| placement | file | the part of the 9:16 picture | text stays inside (9:16 pixels) |
|---|---|---|---|
| 9:16 | 1080x1920 | all of it | x 60 to 960, y 250 to 1620 |
| 4:5 | 1080x1350 | y 285 to 1635 | x 60 to 1020, y 345 to 1575 |
| 1:1 | 1080x1080 | y 420 to 1500 | x 60 to 1020, y 500 to 1400 |

It takes each shot's hero zone (top, middle, lower, full) and says whether it fits the placement's text area, is cut by the crop or its margin, or is cropped away, with the band to build the hero in once the placement is declared. With `build/text_boxes.json` (written by `kit render` on the whole reel) or a scene style's `build/scene_boxes.json` it judges every text on screen for 0.3 s or more the same way, by the shot on screen, with the exact fix ("move it inside y 345..1575"). Nothing is squeezed, so text keeps its size. It writes `resize-report.md`.

- `--declare` adds the placement to `reel.json` `"placements"`. From then on `kit plan`, `kit qa`, `kit look`, `kit trace`, `kit animatic` and `kit scene check` hold every shot to the intersection of the declared text areas (y 345 to 1575 with 4:5, y 500 to 1400 with 1:1).
- `--render` cuts the placement from the final, the same as `kit export <reel> --placement 4:5`. It refuses while any text would be cut, unless `--force`.

What it does not do: move anything. It is one composition, cropped. A native re-layout (a different composition per placement, the hero higher for 4:5, bigger type for 1:1) is still future work, and the report names the files it would touch. So decide the placements before the build, not after it: a reel built only for 9:16 usually has a headline or a caption the 1:1 crop cuts.

## What you spend to test

The kit's own spend is voice credits and machine time: one voicing per variant per language. Three hooks in two languages is six voicings. Check the credits first (`kit budget`, `budget.py --left`) and record paid jobs with `kit spend`.

What goes to the ad platform is your decision and the platform's: the kit does not buy media. A fair test gives every variant the same budget, the same audience, the same placement and the same run time, changes only the opening, and waits for each to have enough results before choosing. The tools rank the hooks by structure so you start with sound openings; only the platform's numbers say which one the audience prefers. Take the winner's hook into the next round and write three new ones around it. Decide the test budget and the stop rule before the ads run, write them in `brand/tests.md`, and never raise a platform spending cap without the owner's yes.

## Compliance reminders (from `formats.json`)

- Only cleared facts, and testimonials with written permission. No invented reviews, ratings or results.
- No before-and-after of health, income or personal attributes, no "are you ...?" aimed at a personal attribute, and no guaranteed results.
- Label AI-generated or altered people and products where the platform requires it. The kit never fakes a person.
- The first 3 seconds must work with the sound off: burned captions.
- Keep text out of the bottom 20 percent and the top 14 percent of the frame.
- The platform's own ad policy is the final word: re-read it before spending, and again for each new language and market (claims, disclosures and restricted categories differ by country).
- A translated ad is a new ad: its words are new, so it needs its own fact check, Gate A and Gate C.
