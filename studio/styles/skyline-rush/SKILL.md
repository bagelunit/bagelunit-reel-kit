# Skyline Rush - art direction

Every scene is a **cinematic aerial view of one city growing on its terrain**: wild coast and hills, then a fort and
huts, a timber village, a stone town with a spire, the street grid of row houses, factories with smokestacks, rail
and bridges, early skyscrapers, and finally a glass skyline at golden hour. Buildings extrude out of the ground,
roads draw along the grid, trees give way to blocks, boats and trains move, cloud shadows race over the land, the
light changes with the era and the camera never stops turning. The signature overlays: the **huge ticking year
counter**, the **era lower-third**, district names and a small population line. Think "a city from 1609 to NOW in
twelve seconds", never a slide with bullets and never a still frame.

Every scene is custom shot code written for that reel with `docs.md`; start from `starter/01-intro.js` and borrow
from `examples/` (`examples/SHOTS.md`).

## One city, every scene (continuity, hard rule)
- Decide the city ONCE: `city` (display name), `preset`, `style`, `seed`, `keyDates`, `districts`, `population`.
  Repeat exactly the same values in every scene: the same seed, preset and style give identical streets, landmarks
  and district names across the whole reel. Changing any of them silently builds a different city.
- The city is procedural. It is inspired by a real city's geography, never its real map: say "an island between two
  rivers", not "this exact street". Real history is fine (dates, population, events, landmark names); the look of a
  landmark stays generic. No real company names, logos or signage on anything.
- Map a real city to the nearest preset and style and give its real era years as `keyDates`:

| Real city | preset | style | keyDates (settlement, village, town, grid, industry, skyscraper, modern) |
|---|---|---|---|
| New York | island | american | 1624, 1660, 1760, 1811, 1850, 1900, 1960 |
| Chicago | lake | american | 1803, 1833, 1850, 1860, 1871, 1885, 1955 |
| San Francisco | bay | american | 1776, 1835, 1849, 1855, 1870, 1900, 1960 |
| Boston | peninsula | american | 1630, 1650, 1700, 1800, 1840, 1915, 1960 |
| London | river | european | 50, 900, 1200, 1660, 1830, 1930, 1980 |
| Paris | river | european | 250, 900, 1200, 1600, 1850, 1900, 1970 |
| Amsterdam / New Orleans | delta | european / american | pick from history |
| Istanbul / Lisbon | peninsula | european | pick from history |
| Tokyo / Hong Kong | bay | asian | 1457, 1600, 1700, 1870, 1900, 1960, 1990 |
| Shanghai | delta | asian | 1000, 1291, 1550, 1843, 1890, 1930, 1992 |
| Dubai / Las Vegas / Phoenix | desert | desert | 1833, 1900, 1930, 1950, 1970, 1990, 2005 |
| Mumbai / Singapore | peninsula | asian | pick from history |

If `preset` or `style` is left out the engine guesses from `city`; set both explicitly.

## Shots that work (all custom code, see `examples/`)
| The beat | How to draw it |
|---|---|
| Opener: from nothing to a city | a year schedule across the whole span, `W.camera.grow()` so it opens tight on the fort and pulls back, the year counter with `pulse` on the beat words (the starter) |
| Growth over a slice of years (most scenes) | `W.yearSchedule` from the last scene's year to this scene's, one key per spoken beat, `orbit` or `grow`, a lower-third per beat |
| "And then they built..." | `S.city.addLandmark` + `L.qFn` cued on the word, `camera.frameOn` the landmark, `S.city.stat` counting its height, a `W.label` that `follow`s the rising top (`examples/02-tower.js`) |
| One quarter changes | `W.focus` on the district, `camera.frameOn` it, `W.marker` on its centre, a light crossfade with `W.lightFn` (`examples/03-night-quarter.js`) |
| A line across the city (rail, subway, a river crossing, a wall) | `W.fxFn` painting a route with `S.city.proj`, stations popping as the line reaches them, trains running on it (`examples/04-subway.js`) |
| The street plan | `plan: true` (top-down ink plan that turns, with drifting cloud shadows, traffic, boats and pulsing districts) once or twice as a change of rhythm; give it a year schedule so the streets draw on |
| Then vs now | two worlds with `rect` (or `viewport` `layout("top")` / `layout("bottom")`) at two years, chips with the years |
| Fire, flood, quake, storm | `W.disaster` (non-graphic: buildings darken and sink, then rise taller) (a quake never shakes the picture) |

Pacing: never two scenes in a row with the same camera move; alternate `grow`, `orbit` one way and the other,
`frameOn` fly-ins and a `plan` scene. Something changes on every spoken beat: the year jumps, a lower-third lands, a
marker pulses or a landmark rises.

## Writing
- Years: a scene's first year is the previous scene's last. Keep slices long enough that something visibly changes
  (20 years or more in early eras, 10 or more in modern ones). Put a schedule key on each beat word with
  `S.city.cue`, in narration order.
- Lower-thirds: titles of 32 characters or less, concrete ("The grid is laid out", "Steam and steel"); subs of 40
  characters or less. One per beat, one to four per scene; give the last one `until` if the scene goes on past it.
- `light`: leave `auto` (dawn mist, day, industrial haze, golden hour). `night` (or a `lightFn` crossfade) only for
  a "the city never sleeps" moment, `golden` for openers and closers.
- District names: 18 characters or less, two or three words, in order core, waterfront, then outer quarters (index
  4 is the industrial quarter). Reuse the same list in every scene.
- Population: give today's real figure once; the counter scales the whole curve.
- Headlines: 50 characters or less, `*word*` for the accent colour. Most scenes need none: the year counter and the
  lower-third carry the words.

## Portrait (1080 x 1920)
- The top of the frame is the stack (tag, year counter, optional headline or stat); the city fills the middle band
  (`S.city.layout()`), the lower-third sits at the bottom of the safe zone (y up to 1590). Keep it that way: the
  right 120 px and bottom 300 px are under the platform's buttons and caption.
- Text is 44 px or more; the year number is huge (156 px). Do not shrink the overlays to fit more words: cut words.
  The top stack and the district names carry their own adaptive scrims and pills, so they read over any terrain;
  do not add your own dark boxes behind them.
- The camera always drifts and pushes a little, cloud shadows always move, boats and trains always run. Do not turn
  the drift off unless a frozen moment is the point.
