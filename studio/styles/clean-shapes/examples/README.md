# Clean Shapes worked shots

Each shot is the body of `function scene(V, S, root)` (`NN-name.js`) with the narration it was
written for (`NN-name.txt`). Every cue is a word from that narration. They were rendered and checked
with the kit (safe area, seeking, motion) on 1080 x 1920. Borrow the technique, not the subject:
every reel gets its own shots.

| shot | technique | what to look at |
| --- | --- | --- |
| `../starter/01-intro.js` | one hero standing on the ground, a beat per key word | `ctx.groundY` placement, `S.burst` plus a camera punch-in, a solid payoff tag, the host in the open sky |
| `02-zoom-dive.js` | `S.zoomThrough`: body, cell, DNA | dives started a second before their words, one label per level swapped with `.exit`, a synced headline that stays while the worlds change |
| `03-big-number.js` | a data beat: counting numbers and a crowd | `S.bigNumber` swapped for a second number, `S.grid` of small hearts popping one by one, a beating hero (`pulse`) |
| `04-dialogue-morph.js` | two cast members talking around a morph | `S.bubble` from each speaker, `talk: [from, to]` windows so only the speaker talks, `S.morph` sun to sparkle to drop on the key words |

To try one: copy it into a reel's `scenes/`, list it in `scenes.json` with its narration, then
`kit scene <reel> stand-in`, `kit scene <reel> check` and `kit render <reel>`.
