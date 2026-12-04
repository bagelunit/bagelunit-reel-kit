# Pixel World worked shots

Each file is the body of `function scene(V, S, root)` written for a 1080 x 1920 reel; the `.txt` next to it is the
narration it is cued on. Borrow the technique, not the scene: every reel's shots are written fresh.

| File | The game moment | Techniques |
|---|---|---|
| `../starter/01-intro.js` | title screen into play | a hook banner on the first word, a blinking PRESS START drawn with `g.overlay`, `emote`, walk then jump to grab a power-up on its word, a `g.meter` on the ground shelf |
| `02-boss-battle.js` | the problem is a boss | `g.boss` with `hits` on three cue words and `defeat`, the hero's dash, `attack` pose and jump back, damage popups, a battle `g.menu` whose cursor names each move, a victory banner |
| `03-level-walk.js` | three facts as power-ups | `g.follow` side-scrolling, a hero path computed from the cue times (walk or run so it always arrives), short toasts, a labelled `g.enemy` stomped on its word, `g.counter` |
| `04-cutscene.js` | advice from the mentor | `g.dialog` typing word by word with the voice, `emote` reactions, `pose("point")`, the box closing (`until`) for a checklist `g.menu({ check: true })` that ticks on its words, `bubble` |

To try one: copy it into a reel's `scenes/`, put its `.txt` words in `script.txt` and the scene's `narration`, then
`kit scene <reel> stand-in`, `kit scene <reel> check` and `kit render <reel>`.
