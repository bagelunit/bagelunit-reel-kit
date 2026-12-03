# Comic: worked shots

Each example is a scene shot file (the body of `function scene(V, S, root)`) with the narration it was
written for (`NAME.txt`). Copy a technique, not the whole file: every reel's shots are written fresh
for its own script. The starter (`../starter/01-intro.js`) shows the basic loop: a `"quad"` page read
panel by panel with `S.read`, a balloon, a title and an SFX.

| File | Technique |
|---|---|
| `dialogue-strip.js` | "The page is the shot": three full-width rows (`"strip"` with `weights`) inked in one by one, shot, reverse shot and a two-shot conversation in balloons that fill as the words are spoken, a placed balloon (`x`, `y`) between two speakers, an SFX, a flash and a shake for the punchline. No camera hops. |
| `page-turn.js` | A one-panel splash (silhouette villain, rain, a caption with a label, a slammed `S.logo` title), a push-in on a face rectangle (`S.camera.focus` on `ch.headRect()`), then `S.pageTurn` to a second page built underneath, with an inset close-up (`inset`), a thought balloon and a flash reveal. |
| `versus.js` | A face-off: a tall top row from `weights`, each half-width panel read at camera zoom (its lettering is smaller on the page and still 44 px on screen), facing characters, icons drawn into a panel, speed and focus lines, balloons ended before the pull-back, then a page-size SFX outside any panel with a flash and a shake. |

To try one: start a reel with `node studio/tools/kit.mjs start <dir> --style comic --anywhere`, copy the
`.js` into the reel's `scenes/`, put the `.txt` text in `script.txt` and as the scene's `narration` in
`scenes.json`, then `kit scene <dir> stand-in`, `kit scene <dir> check` and `kit render <dir>`.
