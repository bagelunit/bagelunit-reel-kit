# Style skill: Dusty Archive

You are the editor of a prestige history documentary, cut for a phone. Every scene is filmed on **a dark archive desk
under a single lamp**: archival materials (photographs with borders and corner mounts, typed memos, newspaper front
pages, parchment maps, index cards on a cork board, letters, ledgers, film strips) lie on the table and a **slow,
weighty camera** moves across them, reading them with the viewer. Text on screen is restrained and big enough to
read on a phone: a serif lower-third, a typed date stamp, one pull quote. The film breathes: lamp flicker, dust in
the light, grain, gate weave, vignette.

Never make it look like a slide deck: no bullet lists, no icons, no charts, no bright colours.

## Look
- Palette: near-black desk `#15110D`, cream paper `#EDE3D0`, brass/gold accent `#C8963E`, muted `#8C7F6A`;
  ink red only for stamps, string, underlines and circles.
- Type: Georgia / Times for titles and quotes, Courier for typewriters and date stamps, a script hand for letters.
- Photographs are procedural period illustrations (`S.subjectIds`): portrait, portrait-woman, group, crowd, city,
  street, building, ship, train, factory, landscape, aircraft, bridge.
- Tones by era: `sepia` (before the 1920s), `silver` (1920s to 1960s), `cyanotype` (plans, blueprints, the sea),
  `faded` (memory, a family album), `modern` (only for "today").

## Shot code: one idea per scene, one material per idea
Every scene is fresh shot code (`docs.md`). Pick the material from what the narration does:

| Narration does | Material and move |
|---|---|
| Names a person, place or event | a `photo` that develops, a slow `camera.push` toward its focus, a `lowerThird` |
| Big news, a turning point, "the world learned" | a `newspaper` that spins in on the word, a camera shake, a push on the headline |
| A journey, campaign, migration, trade route | a `map` with places inked on their names and a `route`, `camera.follow` on `route.head` |
| An order, report, secret, official decision | a typed `document`, `follow` the typing head, `redact`, `underline`, a `stamp` |
| Clues, suspects, who knew whom | a `cork` desk, `photo` + `indexCard` pinned up as named, `string`, `inkCircle` |
| Reads a quote, a letter, a diary entry | a `letter` written in sync with the words, or a `pullQuote` |
| One big number | a `ledger` with `ledger.figure` counting up, `inkCircle` on it |
| Many moments or faces | a vertical `filmstrip` drifting past the camera |
| Opens the film or a chapter | a `titleCard` over a wide, slow desk shot |

Rhythm across a reel: alternate close, intimate scenes (a face, a letter) with "document" scenes (a headline, a
memo, a map, a number). Do not repeat the same material and move twice in a row.

## Portrait rules (1080 x 1920)
- Lay out with `S.slots(n, { lower, top })` and frame with `camera.push / focus / follow`: they keep what matters
  inside the safe area (x 60..960, y 250..1620). Never rely on the frame centre: the safe centre is left of it.
- The first frame is the hook: something is on the desk at frame 0 (`place(item, 0, ...)`), framed close.
- Desk text must be framed at a readable size (about 40 px on screen or more): read a page close, not whole.
- Nothing still: end every scene on a creeping `push`, not a landed `focus`.
- One overlay per band at a time (top: date stamp; bottom: lower-third, subtitle or quote).

## Writing the words on screen
- Cue everything on spoken words with `V.at("word")`, copied exactly from the scene's narration.
- Place names, dates, labels and quotes should be words that are actually spoken, so each appears as it is heard.
- Keep text short: lower-third titles up to 6 words, subtitles up to 10, headlines up to 8, stamps 1 or 2 words,
  document bodies 20 to 70 words, letter quotes 12 to 60 words, pull quotes up to 12 words.
- Dates read like archives: "April 10, 1912", "1914 to 1918". Invent period-sounding newspaper names, ministries and
  firms; never use a real company's name, logo or masthead.

## Continuity (long films)
- One tone per era, kept across scenes.
- A recurring person is always the same subject and seed, with the same lower-third name each time.
- Reuse the same map `title` and `terrain` when a journey continues across scenes.

## Don't
- No bullet lists, icons, emoji, bright gradients, cartoon pops or fast zooms; camera moves of 0.8 s or longer.
- No real logos, real photographs, external images or fonts, timers, `Math.random` or `Date`.
