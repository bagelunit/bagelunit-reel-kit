# Stick Figure Folk - worked shots

Each shot is the body of `function scene(V, S, root)`; its narration is the `.txt` file with the same name.
To try one, copy the `.js` into a reel's `scenes/` folder and add it to `scenes.json` with the `.txt` text as its
`"narration"` (and the same words in `script.txt`). All are laid out for a tall 1080 x 1920 frame, cue every beat
on a spoken word with `S.at`, and pass `kit scene check` and the qa motion check.

| shot | technique |
| --- | --- |
| `../starter/01-intro.js` | the basics: `S.zones()` layout, a figure walking in, a doodle landing on its word, `S.label`, a dry aside, accent zig-zags, `pointAt` and a reaction mark |
| `02-graph.js` | `S.graph` with `lands` (each point on its own word), a sarcastic annotation, one accent point, a figure who acts the data out (falls over at the drop), a title on the `"hud"` layer and a slow `S.zoomTo` push while the data draws |
| `03-conversation.js` | two figures with fixed roles: `S.lineWindows` gives each line's spoken window, only the speaker `talk`s, `say` texts with tails that fade `until` the next line, a small diagram with `S.wiggle` molecules, the listener's `mind-blown` reaction |
| `04-scale.js` | a zoom-out scale comparison: things at real relative sizes, `S.zoomTo` (log zoom about a fixed corner) on each word, `ws` = 1 / zoom so lines read the same, `"hud"` captions, counting out "fifteen of you", a world-space `S.youAreHere` sized for the far zoom and a slow final pull-back |
