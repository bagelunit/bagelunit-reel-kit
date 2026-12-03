# Tiny Cube World - art direction

Every shot is a **miniature living diorama** seen from a 2.5D isometric camera: a floating grass island with soil
edges, tiny buildings, roads with cars, people walking, clouds drifting, data glowing along cables. Think a tiny
living city on a desk, an isometric infographic come alive, never a slide with bullet points. The idea of the
scene is told by what stands on the island and what moves across it; text only names things.

Every shot is custom code you write for the reel with the API in `docs.md`. Start from `starter/01-intro.js`
(a whole block with a cue on every spoken word) and borrow from `examples/` (`SHOTS.md` lists them: a 3D bar
chart, a night network of data arcs, a chain of floating islands).

## One idea per shot

- One island, one idea, 6 to 10 s. 2 to 5 things appear, each on the word that names it.
- Build the idea as a place: a process is a road or a conveyor between buildings; a comparison is two bars or two
  islands side by side; growth is buildings rising one after another; a network is arcs between props; "inside X"
  is `w.cutaway` or a `focus` close-up.
- Frame 0 is never an empty island: put the setting (roads, a few buildings, traffic, trees) there from the start
  and let the story pieces arrive on their words.

## Portrait framing (1080 x 1920)

- Text stays in the safe zone (x 60..960, y 250..1620); the engine keeps labels, captions and headlines there.
- The island's left and right corners run off the frame in portrait. Put what matters on the top-to-bottom
  diagonal (x close to y); put things meant to be compared on a line where x + y is constant (and set `crop: 1.05`).
- Square islands of 8 to 10 tiles fill the frame best. Keep the diorama big: close-ups (`zoom` 1.3 to 1.6) read
  better on a phone than a tiny whole island, so travel between close-ups and save the whole view for the reveal.

## Motion (nothing is ever still)

- Every world drifts by itself (a slow turn and push-in) and the island bobs; keep it. On top of it, move the
  camera on the words: `focus` on what is named, `home` for the reveal, a small `rotate` for energy.
- Always add life: a road with 1 to 3 cars, 2 to 6 walkers or a `crowd`, `w.clouds(2)`, and one moving story
  element (a `flow` with packets, an `arc`, a turning turbine, a crane, smoke, a looping `ping`).
- Entrances: `rise` for buildings, `drop` for houses that land, `pop` for small props, a slab rising for a new
  place. Start each 0.2 to 0.4 s before its word.

## Words on screen

- One headline per shot at most (`S.iso.head`, under 50 characters, `*word*` for the accent), or none: the
  diorama is the message. A caption chip (`S.iso.caption`) only for one short line the picture cannot say.
- Labels are signs on the world: 3 words or fewer, 22 characters or fewer. Numbers go in `value` (counts up) or
  `big`, not in the label text. Badges (`badge: "1"`) number the steps of a sequence.
- Cue only on words spoken in that scene (`V.at("word")`); check `kit scene <dir> plan` and the check sheet.

## Continuity (a whole reel)

- One theme for the reel (`day` by default, `dusk`, `night`, `mint`); switch only when the story does (night for
  "the internet never sleeps").
- The same concept is always the same building: "the bank" is always `bank`, "our company" always `office`,
  "the cloud" always `cloud`, so viewers recognise places across scenes.
- Vary the shot types along the reel: a world shot, then a data shot, then a close-up or a journey.
- No real company's logos, brands or products on the buildings or screens.

## Never

- Text over the middle of the world (use the headline, labels or a caption chip).
- Timers, `Math.random` or `Date`: every frame is a function of `t` (`S.iso.hash(n)` or `V.rand` for variety).
- A long stretch with nothing new: if a scene runs past 8 s, give the camera a second move.
