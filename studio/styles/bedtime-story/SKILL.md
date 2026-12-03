# Bedtime Story - art direction

This style is a **painted children's picture-book**, filmed. Every scene is one page of a storybook: cream
deckled paper, soft watercolour washes that bloom in and bleed at the edges, pen-and-wash characters with wobbly
pencil outlines, and text set like a book page in a warm serif that inks in as it is read aloud. It must feel
gentle, handmade and read-aloud, never like a slide deck. Motion is slow and soft, but it never stops: the page
floats under a slow camera, the picture pushes in, washes bloom, things paint themselves on (pencil first, then
the colour soaks in), characters breathe, blink, talk and gesture, and fireflies, leaves, petals and stars drift.

Every shot is custom code written for its reel with the API in `docs.md`. Start from `starter/01-intro.js` and
borrow from `examples/` (`02-journey`: a walk along a trail stop by stop; `03-counting-stars`: one big number in
an inset night painting; `04-two-voices`: a two-voice exchange over a full-bleed room).

## Shaping a page (9:16)

Pick one `S.layout()` per page and vary it from scene to scene:

| The beat | Layout | Then |
|---|---|---|
| Telling, a character's moment (the default) | `art-top` | painting above, the narration as page text below |
| A journey, a landscape, "up the hill", a process as a walk | `art-bottom` | text on top, a tall painting with `S.trail` and a walker |
| One striking fact or number, a quiet moment, a title page | `inset` | an oval vignette, a painted title, `S.bigNumber` or one object |
| Two characters talking, a cosy interior | `full` | the room fills the frame, text on `S.card` |
| A list (three things she packed) | `art-top` or `inset` | objects paint on one by one on their words |

One hero per page. Cue every change on its spoken word with `S.cue("word")`: an object paints on about 0.3 s
before its word, a gesture lands on it, a walker arrives on it.

## Recurring cast and locations (continuity)

The cast is fixed: never invent new characters; the same name always looks identical.

| id | who | good for |
|---|---|---|
| `wren` | curious girl, mustard raincoat, red scarf | the default hero, the viewer's stand-in, asks questions |
| `oli` | cheerful boy, blue striped jumper | the friend, counts and discovers things |
| `nana` | grandmother, silver bun, spectacles, sage shawl | the wise narrator who explains |
| `rusty` | clever fox, moss waistcoat | the guide, tricks and shortcuts |
| `bramble` | big gentle bear, red scarf | kindness, comfort, food, sleep |
| `pippin` | shy little rabbit, rose dungarees | small and brave, journeys |
| `sage` | wise old owl | facts, science, night-time knowledge |

- Pick a **hero** (usually `wren`) and a **mentor** (usually `nana` or `sage`) in the first scene and keep them
  for the whole reel. Animals are companions; keep each one's role.
- Locations: `forest`, `village`, `meadow`, `seaside`, `night-sky`, `cottage` (interior), `mountains`. A chapter
  lives in one or two places; change location only when the story moves. `time` (`day`, `dusk`, `night`)
  progresses naturally: never flip day and night between neighbouring scenes.
- The hero faces right on the left; a listener stands on the right facing left (`face: -1`).

## Words

- Page text is the scene's narration (or its key sentences), at most ~40 words, in the narration's own wording so
  it inks in as it is spoken. Mark one key word `*word*`. Body text 52 to 64 px, titles 80 to 120 px, bubbles
  at least 46 px.
- Bubble lines are the narration's own words, short (12 words or fewer).
- Titles 7 words or fewer, labels 1 to 4 words.
- Tone: warm, simple, storybook ("Once, in a little village..."), never corporate.

## Look rules

- Animate gently: blooms, paint-ons, fades, slow walks and drifts. No fast pops, no bounces, no glows or neon, no
  flat UI cards, no hard drop shadows. Colours come from `S.colors` (warm, muted watercolour), never saturated
  pure hues.
- Something is softly alive at every moment: the camera always floats (leave it on), and the eye has a talking
  character, a gesture on a key word, an object painting on, or particles.
- Readable things stay inside the safe zone (`S.safe()`: x 60 to 960, y 250 to 1620): use the `S.layout()` rects
  and keep characters and objects about 60 px in from its edges (the picture pushes in a little).
- Paintings bleed off the frame; the cast stands on `pt.ground(fx)` or `L.feet`, never below 1620.
- No real company's logo, brand or character.
