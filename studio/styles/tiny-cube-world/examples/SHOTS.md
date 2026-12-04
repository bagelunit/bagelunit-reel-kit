# Tiny Cube World - worked shots

Each file is the body of `function scene(V, S, root)`, written for the short script in its header comment. Copy
the technique, not the shot: every reel gets its own code. All three were checked through the kit's flow
(`kit scene check`, `kit render`, the picture QA) with no problems and something moving in every 0.3 s.

| File | Script | Technique |
|---|---|---|
| `../starter/01-intro.js` | "Every city runs on a hidden loop. The power plant makes electricity, cables carry it to the homes, and buses bring everyone to work." | A living block from frame 0, one story piece per spoken word, a camera that pushes in (`focus`), glides and pulls back (`home`). |
| `data-towers.js` | "Ten years ago this town used ten megawatts. Then it used thirty. Today it needs sixty." | A 3D bar chart made of the world: `w.block` bars side by side on an x + y = constant line, `value` labels counting up, years painted on the ground (`groundText`), `crop: 1.05` so no bar is cut, camera `start` close then `home` for the trend. |
| `network-night.js` | "Every message leaves your phone, jumps to a tower, races through a data center and lands on a friend's screen." | The night theme: giant `phone` props, elevated glowing `w.arc` hops on their words, `ping` flashes, plain halo labels, a camera swing (`rotate(0.15)`) and back before the wide shot. |
| `island-chain.js` | "A farm grows the beans. A factory roasts them. A port ships them over the sea, and a cafe pours your cup." | No single island: `island: false` and four `w.slabAdd` blobs on the diagonal (the last rises on its word), `fillLot` groups, goods conveyors (`flow` with `goods` and `pipe`), numbered `badge` labels, a cargo `plane`, `S.iso.follow` down the chain. |

To try one: `kit start <dir> --style tiny-cube-world`, copy the file into `<dir>/scenes/`, put its script in
`script.txt` and a matching entry in `scenes.json`, then `kit scene <dir> stand-in`, `kit scene <dir> check` and
look at the sheet.
