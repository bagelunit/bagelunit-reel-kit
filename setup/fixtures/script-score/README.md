# Script score calibration corpus

Fourteen short reel scripts, from clearly weak to clearly strong, that `setup/test-score-evidence.mjs` scores with
`studio/tools/score.py` (the code behind `kit score` and the Gate A re-check). Each folder holds what a real reel folder holds at
Gate A: `script.txt`, `script-plan.json`, `script-brief.md` and the cold reader's answers (`coldread.md`, copied to
`build/coldread.md`). `expect.json` says what the score must do:

- `kind`: `strong` must reach 90 with a judgment whose quotes are real; `weak` and `mid` must stay under 90 even when every judged
  criterion is given full marks with real quotes in the right places (the most a judge can inflate).
- `code`: the band the code's own score (no judgment) must land in.
- `caps`: the mechanical cap that holds the script down (a greeting caps the hook at 5, a spoken menu path caps clear aloud at 4).
- `max`: the most the code may give that criterion.
- `capped_by_lint`: a lint ERROR caps the total at 89.

The scripts are invented for the test. The numbers in them are not facts about anything. When a scoring change moves a band, change
the band only if the new number is the better reading of that script, and say why in the commit.
