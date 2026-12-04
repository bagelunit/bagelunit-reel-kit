# Origin Story - art direction

The **hand-inked business-history illustration**: a big-headed editorial caricature of a generic business
archetype in the foreground, a sweeping aerial empire (factories, campuses, ports, stores, cities) behind, and a
paper **headline plate** with the company name in bold caps over a red "1937 - 2026" year band. Muted watercolour
fills, crisp ink outlines, cross-hatched shading, paper grain, hard offset shadows. Think "the ENTIRE history of a
company", told one decade, one deal and one disaster at a time.

Every scene is custom shot code (the body of `scene(V, S, root)`) written for that reel with the API in `docs.md`.
Start from `starter/01-intro.js` or the closest file in `examples/`.

**Originality rules (hard).** Archetypes are generic (`founder`, `engineer`, `inventor`, `retailer`, `techie`,
`investor`, `executive`) and any founder is built from look fields; never describe or request a real person's
likeness. Company names are plain typed text, never logos, slogans or trademarks drawn as graphics. Real company
names and numbers from the script may appear as text; the pictures stay generic.

## The portrait frame (1080x1920)

Three bands, top to bottom. Plan every shot on them:

1. **Plate** (y 250 to 470): company and years, on nearly every scene. It is the signature of the genre.
2. **One hero card** (y 480 to 950): a headline, OR a stat, OR a paper card (blueprint, chart, timeline, map,
   contract). One at a time: hand over with `until`. Two cards here at once is the most common mistake.
3. **The face** (y 950 to 1450): the figure's head and shoulders, big. Its legs run under the platform UI.

Keep figures between `sc.Ww * 0.28` and `sc.Ww * 0.72` (`sc.heroX`, `sc.slots(2)`); two figures at `scale: 0.86`.
Characters are checked against the safe zone like text.

## Cast and continuity

| archetype | look | use for |
|---|---|---|
| `founder` | navy suit, glasses, red tie, side-parted hair | the main company's boss (default narrator) |
| `engineer` | blue overalls, yellow hard hat, moustache | factories, products, manufacturing |
| `inventor` | white lab coat, wild white hair, round glasses | origins, patents, R&D |
| `retailer` | red cap, plaid shirt, store apron | retail, food, consumer brands |
| `techie` | grey zip hoodie, messy hair, sneakers | software, internet, startups |
| `investor` | charcoal pinstripe, silver slicked hair, bushy brows | banks, rivals, acquirers |
| `executive` | teal blazer, bob haircut, gold earrings | later-era leadership, partners |

- One figure (archetype + look) per person for the whole reel; if the script names a founder, give them their own
  look once (`look: { hairStyle, hair, glasses, outfit, ... }`) and reuse that exact object in every scene.
- One `empire` per company (`tech`, `factory`, `auto`, `retail`, `shipping`, `finance`, `energy`, `food`, `city`).
  `garage` is for the early days. Let `growth` rise through the reel (0.1 early, 0.5 middle, 1 at the end) and use
  `S.grow(from, to)` inside a scene when the script says the company grew.
- Sky tells the mood: `dawn` for beginnings, `day` for growth, `sunset` for legacy, `storm` for crisis, `night`
  for late-night pivots.

## Shot vocabulary (pick per beat, vary them, never the same card three scenes in a row)

| moment in the script | build it with |
|---|---|
| hook, key statement | plate + `S.headline` + `boss.pose("point-up")`, camera `rise` |
| a big number | `S.stat` (`size: "lg"`, `from` to count from an earlier value) |
| new era, decade, chapter | `S.chapter(year, title, { until })` then the world |
| founding, first invention | `garage` empire + `S.productCard` with specs on words (`examples/01`) |
| growth over decades | `S.timeline` + `S.grow` + camera rise (`examples/02`) |
| revenue or share price | `S.chart` (it falls in red when the last value is lower) |
| new cities or countries | `S.map` with pins on words |
| rivals, lawsuits | two figures, `S.versus`, `nameTag`s |
| crash, recall, layoffs | `storm` sky, a slow `cam.push`, falling chart, `sweat` (`examples/03`) |
| merger, acquisition, funding | `S.contract` signed and sealed on words, `handshake` |
| ending, legacy | `sunset`, full growth, a last stat, `cam.rise` wide |

## Landing visuals on words

- Every cue is `V.at("word")` with the word as the voice says it ("forty", "billion", "seventy"). List items
  (specs, chart points, timeline years, map pins) take a `word` each.
- Headlines are thumbnail text: 2 to 7 words, caps, one `*word*` in red. Stats are `"$48B"`, `"210,000"`, `"47%"`.
- 2 or 3 `beats` per figure per scene (`{ word, pose, expression, mark }`); the figure already lip-syncs, blinks,
  breathes and gestures while it talks.
- Emotion matches the news: good news `thumbs-up` / `fist-pump` / `celebrate` + `happy` / `excited` + `dollar` or
  `sparkle`; bad news `worried` / `facepalm` + `shocked` + `sweat`; doubt `shrug` + `skeptical` + `question`;
  insight `point-up` + `idea`.

## Camera and motion

The default is a slow `rise` over the empire (start low and tight on the figure, climb and widen). Add one accent:
`focus` on a face for a line (the portrait default keeps the face in the lower band), `push` in on a crash or a seal,
`to` back wide for a reveal. The ambient drift keeps every frame alive, so a scene never stands still; keep it on.

## Review before rendering

- Plate on the scene? One hero card at a time in the middle band? Face clear of cards?
- Every card, stat and landing cued on a spoken word; no typed seconds.
- Years written with a plain hyphen ("1937 - 2026"), no other company's logo or mascot, no real person's likeness.
- Look at the check sheet: figures inside the magenta box, nothing important under y 1620 or right of x 960.
