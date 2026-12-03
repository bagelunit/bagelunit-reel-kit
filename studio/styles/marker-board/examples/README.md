# Marker Board worked shots

Each shot is the body of `function scene(V, S, root)` with its narration in the matching `.txt`. They are written for a
1080x1920 reel, cue every beat with `S.cue("word", lead)` and were checked with `kit scene check` and a full render
(motion, frozen and safe-area QA). Borrow the technique, not the drawing: every reel's shots are written for that reel.

| Shot | Technique |
|---|---|
| `../starter/01-intro.js` | one tall frame read top to bottom: headline line, hero doodle, arrow drawn to a measured payoff line (`S.measureBlock`), underline on the last word |
| `02-tall-board.js` | a three-step process down an endless board: `S.page(i)` lays out frame-sized pages, `page.go()` pans while the hand draws the arrow into the next page |
| `03-erase-restart.js` | before and after on one board: a worried `S.figure`, a thought bubble filled with a scribble drawn by `S.path`, `S.erase` on "wipe", then a numbered list with a check and a box on the first line |
| `04-chart-number.js` | a hand-drawn bar chart from `S.line`, `S.path` and `S.fill`, bars landing on the spoken numbers, then a big number written over it and circled |

To try one: copy it into a reel's `scenes/` folder, put its narration in `script.txt` and a `scenes.json` entry
`{ "code": "scenes/02-tall-board.js", "narration": "<the .txt text>" }`, then `kit scene <reel> stand-in` and
`kit scene <reel> check`.
