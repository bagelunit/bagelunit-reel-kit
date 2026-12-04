# Skyline Rush - worked shots

Each file is the body of `function scene(V, S, root)` (the same as a reel's `scenes/NN-name.js`) and the `.txt`
next to it is the narration it was tested with. They all use the starter's city (`New Harbor`, island, american,
seed 7), so they cut together as one reel. Borrow the technique, then write your own shot for your own words.

| File | Narration | Technique |
|---|---|---|
| `../starter/01-intro.js` | "It began as a fort at the tip of an island. Then came the grid, then steam and steel, and then the race to the sky." | A year schedule keyed on four cue words, `camera.grow` (opens tight on the fort, pulls back as the city spreads) plus `orbit`, the top stack (tag, then the counter with `pulse`), lower-thirds per beat, a `marker` and a `label` on the fort |
| `02-tower.js` | "By nineteen thirty one, one tower rose above the rest. It was taller than anything the city had ever seen." | A fixed year, `addLandmark` + `qFn` rising on its word, one long `camera.frameOn` fly-in with a turn, a `label` that `follow`s the rising top, `stat` counting the height |
| `03-night-quarter.js` | "By the nineteen fifties the old factory quarter stood empty. Then artists moved in, and it became the part of town that never sleeps." | One district: `W.focus` dims the rest, `labelAlpha` hides the other names, `frameOn` closes in with a pitch change, a `marker`, and a day-to-night crossfade with `lightFn` + `mixLight` on the cue word |
| `04-subway.js` | "In nineteen oh four the first subway line opened. And the city spread north along it." | A custom drawable: `W.fxFn` paints a route through three districts with `S.city.proj`, the line grows from its word, stations pop as it reaches them, two trains shuttle on it; `frameOn(points, 0, 0)` cuts straight to a frame and `.to({yaw})` turns from there |

To try them, put them in a reel: copy the files into `scenes/`, list them in `scenes.json` with their narration, add
the narration to `script.txt`, then `kit scene <dir> stand-in`, `kit scene <dir> check` and `kit render <dir>`.
