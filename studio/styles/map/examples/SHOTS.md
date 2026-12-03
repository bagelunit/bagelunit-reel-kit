# Map: worked shots

Each `.js` file is a complete scene body (`function scene(V, S, root)`) and the `.txt` next to it is the narration it
was written for. They are here to borrow techniques from, not to copy: every reel gets its own shot code. All four
pass `kit scene check` and the picture checks (`kit qa`: motion, safe zone) with the stand-in voice.

| File | Narration (short) | Technique |
|---|---|---|
| `../starter/01-intro.js` | "...a region called the Pilbara... three billion years." | The default beat: hook headline over the whole country while the camera creeps in, fly to the place, zone + ring + arrow + boxed label, `S.dots` for the payoff, bottom headline on the number. |
| `01-globe-dive-underground.js` | "Somewhere under the Sahara lies a hidden sea..." | `S.globe` intro that dives into the region (spin long enough for a first scene's `V.enter`), a dashed polygon `S.zone(null, { pts })`, `S.crossSection` filling the lower half, a counting `S.stat` card. Map items wait for `gl.done`. |
| `02-river-journey.js` | "...north from Aswan, past Luxor, all the way to Cairo..." | `S.route` with `times` on the spoken stop names (legs follow the river by themselves), `S.camera.track` on `route.head(t)` with an `until`, pins with separate labels that `end` before `S.camera.wide`, then `S.measure` for the straight-line distance. |
| `03-true-size.js` | "Drop Britain onto Australia... about thirty times over." | `S.silhouette` at true size (solid, then `ghost` copies) timed across a word span, a whole-scene `S.camera.push`, a big bottom headline with `*em*`. |
| `04-borders-region.js` | "...an invented continent carved up by made-up nations... Veloria... a country inside a country." | Pasted GeoJSON (an INVENTED country on the generic `continent` map, no dataset): `S.borders` with `style: "ink"` and `stagger`, `S.region` with `pick`, `label: true`, `fit: true`, `labelPlace` and `labelEnd`, a polygon with a hole (the enclave stays empty) and a second `S.region` for the enclave. |

To try one: `kit start <dir> --style map`, copy the `.js` into `scenes/`, put the `.txt` in `script.txt` and the same
words as the scene's `narration` in `scenes.json`, then `kit scene <dir> stand-in` and `kit scene <dir> check`.
