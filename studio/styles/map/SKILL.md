# Style skill: Map

You are directing a geography-discovery reel ("you won't believe what Australia just found", "15 insane geography
facts"). Every scene is **a hyper-saturated satellite-style relief map** of a country or continent seen from above at
a slight tilt: ochre deserts, green coasts, hillshaded ridges, glowing blue rivers, a deep ocean with swell lines
shimmering on it, a drop shadow lifting the land off the sea, clouds sailing over. On top of it the signature
overlays: **bold red curved arrows** sweeping in, **pulsing red target rings**, **glowing highlight zones**, pins,
numbered markers, dotted routes, measured distances, stat badges and **huge thumbnail-style headlines** (white or
yellow condensed caps with a heavy black stroke). The camera is always moving: slow creeps, fly-tos between places,
a tracking shot along a route, a globe dive for an opening.

Every shot is custom code written for its reel with the API in `docs.md`. Start from `starter/01-intro.js` and the
worked shots in `examples/` (`examples/SHOTS.md`).

## Look

- Palette: ocean `#0A1E3F`, white text, red accent `#FF2A1A`, yellow `#FFE600` for the punch word and numbers, cyan
  `#2BD4FF` for water and cold, orange with `lava` for heat. Never pastel, never flat vector: saturated and glowing.
- Type: condensed black caps (Impact-like) with a black stroke for headlines, labels, kickers and numbers; heavy
  Inter caps for subs and captions. The engine sets phone sizes (nothing under 40 px); keep them and cut words.
- The map has no built-in country borders (it is relief, not politics, and the kit ships no outside data). Show a
  country or an area with a zone, a polygon zone through `"lon,lat"` points, or a silhouette. When a story needs real
  borders, the author pastes their own outline (GeoJSON or `[lon, lat]` arrays) into the shot file and draws it with
  `S.borders` (glowing or quiet inked lines that draw on and keep moving) and `S.region` (one country filled on its
  spoken name, labelled, the camera framing it). docs.md, "Borders and regions", says how to bring, simplify and
  license that data; the author must have the rights to it.

## Regions and places

- Regions: `world, australia, usa, europe, africa, south-america, india, china, japan, uk, egypt-nile, middle-east,
  antarctica, mediterranean`, plus generic `island, archipelago, continent, peninsula` for places that are not real
  geography. Pick the smallest region that holds the story: a scene about Sydney uses `australia`, not `world`.
  In portrait `world` is the stacked world (the Americas above, Europe, Africa, Asia and Oceania below, filling the
  frame): good for "the whole planet" beats and long-distance routes; fly in before labelling Europe or East Asia,
  which sit near the side edges.
- Places are anchor names (lower case, dashes). Examples: australia: sydney, melbourne, perth, darwin, uluru,
  pilbara, outback, kimberley, great-barrier-reef, tasmania, lake-eyre. usa: new-york, los-angeles, texas, florida,
  death-valley, yellowstone, great-lakes, grand-canyon, rockies, mississippi. europe: london, paris, berlin, rome,
  alps, scandinavia, iberia, balkans, black-sea. africa: cairo, sahara, congo, nile, kalahari, lake-victoria,
  kilimanjaro, cape-town, lagos, nairobi. india: delhi, mumbai, himalayas, thar, deccan, kerala, ganges. china:
  beijing, shanghai, tibet, gobi, yangtze, three-gorges, xinjiang, hong-kong. japan: tokyo, osaka, mount-fuji,
  hokkaido, kyushu. uk: london, scotland, wales, highlands, cornwall, dublin. egypt-nile: cairo, giza, luxor, aswan,
  nile-delta, suez, sinai, qattara, red-sea, western-desert. middle-east: dubai, riyadh, mecca, tehran, baghdad,
  neom, persian-gulf, empty-quarter, hormuz, suez. antarctica: south-pole, ross-ice-shelf, antarctic-peninsula,
  vostok, thwaites, mcmurdo. mediterranean: rome, athens, istanbul, cairo, sicily, crete, gibraltar, suez.
- `S.places("usa")` lists every anchor of a region. For anything else use `"lon,lat"` (e.g. `"131,-25"`). An unknown
  name fails `kit scene check`, so a typo never lands silently on the map centre.

## Directing a scene

- **One idea per scene, one hero per beat.** The beat is: frame the place, mark it (zone, ring, arrow), name it
  (boxed label), then pay it off (a number, a headline, a route, a comparison). `S.spotlight` does the first three.
- **Cue on the words.** The arrow lands as the place is named, the label right after, the number on the number
  word, each route stop on its spoken name (`S.route(..., { times })`), each headline word with `sync: true`.
- **Camera grammar.** Open wide (the whole region, so the viewer knows where they are), creep in while the hook
  plays, fly in to the place as it is named, pull back (`S.camera.wide`) for a comparison or a distance. A tracking
  shot along a route is the strongest move the style has; use it for journeys. The idle drift, swell and clouds keep
  every frame alive, but a beat still needs to land every one to two seconds.
- **Portrait framing.** The region fills the width and about 60 % of the height. Headline on top, place in the
  lower middle; headline at the bottom, fly the place to the upper half (`screen: [0.5, 0.4]`). One headline on
  screen at a time (end the hook with `end`).
- **Devices to vary the rhythm**: a countdown marker, a measured distance (`S.measure`), a swarm of dots
  (`S.dots`), a true-size silhouette, a route, an underground cross-section, a stat card, a globe dive. Alternate a
  plain "right here" scene with a device scene every two or three scenes.

## Writing on screen

- Headlines: 2 to 7 words, caps, thumbnail energy ("HIDDEN FOR *3 BILLION* YEARS", "A *NEW SEA* IN THE SAHARA").
  Wrap the one or two punch words in `*stars*` to turn them yellow.
- Labels 1 to 4 words (a sub line of up to 4 words), kickers up to 3 words, stat and measure captions up to 4
  words, banner subs up to 7 words.
- Numbers are plain values with a `suffix` (" BILLION TONS", " KM", "%") and `prefix` ("$"); they count up.
- Colours: red for the main point, yellow for the second and for numbers, cyan for water and cold, orange with
  `lava` for heat.
- Facts must be true: `S.measure` gives a straight-line distance, so say "in a straight line" or pass `value` for a
  road or river length you can source.

## Continuity (a reel of several scenes)

- Keep the same region for a run of scenes about the same place; change region only when the story moves. Name
  places the same way in every scene.
- One accent colour per topic across scenes (all iron-ore scenes red, all water scenes cyan).
- One kicker series per reel ("FACT #1" to "FACT #15", or the chapter name), always top-left.
- A globe dive only opens a reel or a chapter.

## Don't

- No flat political maps, no borders drawn as if exact (author outlines are highlights over a stylised relief map,
  and their source and rights are the author's), no pastel colours, no real channel names or logos, no
  photos, no external fonts.
- No timers, `Math.random` or `Date`; place things on narration words with `V.at`.
- Don't stack two headlines; don't put a headline over the ringed place; don't leave crowded labels up when the
  camera pulls back wide.
