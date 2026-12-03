# Toon World worked shots

Each example is a scene body (`NAME.js`, the body of `function scene(V, S, root)`) with the narration it was written
for (`NAME.txt`). They were tested together as one portrait reel (stand-in voice, `kit scene check`, a full render
and `qa.py`). Borrow the technique, not the text: every reel gets its own shot code.

| file | length | what it shows |
|---|---|---|
| `../starter/01-intro.js` | 12 s | two shots cut on a word (`S.shot` + `enter: "whip-left"`), a host acting on words with `beats`, stickers with `sub`, `kicker` and `bump`, `cam.frame` for a safe two-shot, captions across the cut |
| `board-explain.js` | 15 s | a question with `S.dialogue` (karaoke bubble, lip sync), a portrait-sized board whose rows pop on their words, the explainer pointing and looking at each row with `B.target(i)`, a payoff sticker that covers the board |
| `street-walk.js` | 14 s | a street three screens wide (`span: 3`), walk legs between beats, `cam.follow` with a lead, `S.motionLines`, a prop on the pavement, a sticker whose bullet rows pop on their words (`points` + `pointsAt`), a hop, a burst of confetti |
| `reaction-cuts.js` | 11 s | three shots in one file: a two-shot with a thought bubble, a crash-zoom cut to a stage where `B.big` counts up to the number over a shocked reaction, a whip back to the host holding a prop |

To try one: copy it into a reel's `scenes/`, put its `.txt` text in `script.txt` and in the scene's `narration`
in `scenes.json`, then `kit scene <reel> stand-in`, `kit scene <reel> check` and `kit render <reel>`.
