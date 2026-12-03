# Clean Shapes - art direction

The premium science-explainer look: big, colourful, clean-shapes **illustrated worlds** that never
stand still. Think illustrated storybook science, not slides. Every shot is a *picture* first (a
planet, a cell, a volcano, a creature) and text is the caption to it.

Every shot is custom code you write for this reel: the body of `function scene(V, S, root)` using
the API in `docs.md`. There are no ready-made scenes to pick. Start from `starter/01-intro.js`, then
borrow techniques from `examples/` (see `examples/README.md`): a zoom dive through nested worlds, a
counting data beat with a crowd, and a two-creature dialogue around a morphing shape.

## The rules

1. **Lead with an illustration, not text.** Every shot has one hero illustration (at least 35 % of
   the frame width, usually 450 to 750 units tall in portrait) or a mascot. Never a shot that is
   only words. At most one headline (7 words or fewer) and up to 3 short labels (6 words or fewer).
2. **Nothing is ever still.** The engine does most of it for you: the camera floats on an ellipse
   and pushes in slowly, every world has drifting and breathing life (clouds, birds, streaks,
   bubbles, cells, floating confetti, soft lights), and illustrations, morphs, tags and headlines
   bob on their own. Your job is a **beat on every key word**: a pop, a morph, a burst, a camera
   punch-in, a mascot reaction. Never leave more than about 2 s without a new event. Do not turn
   the drift off (`drift: 0`) or the ambient life off (`ambient: 0`) unless something else keeps
   the whole frame moving.
3. **Land on the word.** Cue every beat with `S.when("word")` (the time the word is spoken, minus
   0.15 s). Only cue words that are in this shot's narration: a missing word is reported as an
   error by `kit scene check`. Never type seconds for a beat.
4. **Use the signature moves**, a different one in each shot:
   - *Zoom through scales* (`S.zoomThrough`) for "inside", "zoom in", "smaller than".
   - *Liquid morph* (`S.morph`) for transformations, metaphors and match-cuts (end on a circle,
     start the next shot's planet from a circle).
   - *Counting numbers* (`S.bigNumber`) plus a *crowd* (`S.grid` of small illustrations or
     `S.mini` creatures) for statistics.
   - *Dialogue* (`S.bubble` from two cast members) for questions and answers.
   - *Connections* (`S.connector`, `actor.along`) for cause and effect, journeys and flows.
   - *Bursts and camera punch-ins* (`S.burst`, `ctx.cam.to`) for the payoff word.
5. **Pick the world that matches the subject:** `space` (cosmos), `micro` (cells, microbes,
   molecules), `body` (inside the body), `ocean`, `sky` (nature, daily life, has ground), `dusk`
   (moody, volcanoes, landscapes, has ground), `night` (cities, sleep, tech), `studio` (data,
   numbers, abstract). Stay in one world for a run of shots about one place; change worlds to mark a
   new chapter.
6. **Palette:** saturated and harmonious: coral, sky, mint, sun yellow, violet, pink, orange, teal
   on deep indigo or bright sky. Use palette names (`"coral"`, `"mint"`) rather than random hexes.
   Yellow `*emphasis*` on one word per headline. Shadows are coloured, never grey or black.
7. **Depth:** small decorative illustrations go in `ctx.far` (they move less with the camera), the
   hero in `ctx.world`, bursts in `ctx.front`.

## Portrait composition (1080 x 1920)

The platforms cover the right 120 px and the bottom 300 px, so everything the viewer must read sits
in `ctx.safe` (x 60 to 960, y 250 to about 1594). Its centre is `ctx.safe.cx` (510), not the frame
centre: centre text and heroes on `ctx.safe.cx`. World things (illustrations, creatures, morphs)
go inside `ctx.inner`, the safe area minus room for the camera drift, so they stay in the safe zone
while the camera floats.

A tall frame has three bands. Use them:

| band | y (du) | what goes there |
| --- | --- | --- |
| top | 250 to 600 | the headline (`S.say`, size 100 to 120) and one label under it |
| middle | 600 to 1300 | the hero illustration, morph or zoom, big (it carries the shot) |
| bottom | 1300 to 1594 | the host creature, a solid label (`tone: "solid"`) or a row of small icons |

- One hero per shot, large. Two small things beside each other read as clutter on a phone.
- The host creature stands at a side (`ctx.inner.x + 110` or `ctx.inner.r - 110`, size 170 to 240)
  or flies in the open sky; never on top of the hero or the headline.
- In `sky` and `dusk`, stand things on the ground with `ctx.groundY(x)`: an illustration's base is
  `actor.bottom / 200 x size` below its centre (0.47 for a mountain or volcano, 0.5 for most
  others), a creature's feet `0.53 x size`.
- Text is never smaller than 44 px; the engine takes extra lines before it shrinks text under that.

## Recurring cast and continuity

The mascots are the channel's narrators. **Keep them consistent across the whole video:**

- `pip`: sunny yellow chick with a curly tuft, the main host. Default choice.
- `nova`: teal bird with a pink crest, the curious co-host who asks questions.
- `momo`: violet owl, the wise one: history, facts, "actually" moments.
- `zib`: mint jelly blob with an antenna, the guide to the micro-world.

Pick one host for the video (usually `pip`) and use it in at least every third shot. Introduce at
most one co-host. Never recolour a cast member (no `color` override). Give them reactions on key
words: `wow` for surprising numbers, `think` for questions, `happy` or `excited` for payoffs, `sad`
for problems. They talk automatically while the voice plays; in a dialogue give each one its own
`talk: [from, to]` window so only the speaker's beak moves.

Keep locations consistent too: if chapter 2 happens "inside the body", keep `world: "body"` for
those shots, and reuse the same hero illustration (the same `earth`) when you return to a subject.

## Don'ts

- No slide layouts: no cards, bullet lists, boxes of text or tables.
- No more than about 12 actors on screen (plus particles): big shapes read better than many small ones.
- No text over the hero; labels sit under or beside their illustration.
- No CSS transitions, timers, `Math.random` or `Date`: use `V.makeRand(seed)` and times from `S.when`.
- No real company's logo or brand on anything you draw.
