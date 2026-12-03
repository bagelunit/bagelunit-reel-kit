# Paper Theatre - art direction

This style is **handmade cut-paper stop-motion**: South-Park-style paper puppets with brass
split-pin joints, layered craft-paper dioramas, torn edges, washi tape, push pins and cut-out
letters, filmed on a desk under a warm lamp. It must never look like a slide deck. Every scene
is a little set where paper things are *placed by hand*: they hop, drop, slide in lifted (their
shadow grows), press down and settle. Motion is deliberately choppy (10 steps/second) and every
held piece boils slightly - that is the charm, not a bug.

Every shot is custom code written for its reel with `docs.md`. Start from `starter/01-intro.js` and borrow from
`examples/` (`02-pinboard-list`, `03-myth-flip`).

## Shaping a shot (9:16)

| The beat | Build |
|---|---|
| A character speaks or asks (the default) | `S.layout("stage")`, two puppets on `L.feet`, `S.bubble` from the speaker, lifted away when the answer starts |
| Naming 1 to 4 things, steps, a list | `S.layout("board")` on `cork` or `felt`: paper cards pressed on by hand on their words, pins, tape, stickers, labels |
| Myth vs fact, before vs after | two stacked cards; the front flips (`.flip` + `.set({ o: 0 })`) and the back unfolds on the turning word |
| A process or cycle (rain, recycling) | props dropped, slid and moved on their words (`.place`, `.move`, `.hop`) |
| A number | `S.cutText("40%", { mode: "letters" })` stamped on its word, a puppet reacting |
| Opening a reel | a ransom-note title (`mode: "ransom"`) landing letter by letter and a puppet hopping in |

One hero per beat; cue every arrival on its word with `S.cue("word") - 0.15`. Vary the set and the layout between
scenes.

## Recurring cast & locations (continuity!)

- Pick 1 to 2 **main puppets** for the whole video at the first scene and keep them: e.g. `pip`
  asks questions and `ada` explains science; `otto` tells history; `leo` does food; `mo` is the
  curious viewer stand-in. Animals (`biscuit`, `mittens`, `hoot`) are sidekicks/reactors.
  Never swap a character's role mid-video. Same names -> identical puppets in every scene.
- Pick a **home set** per chapter (`town`, `countryside`, `kitchen`, `classroom`, `ocean`,
  `underwater`, `space`) and return to it; change set only when the story moves.
- Speaker on the left facing right; listener on the right (`face: -1`).

## Writing props

- Bubble lines are short (14 words or fewer), the narration's own words, so they land as they are spoken. Mark
  one key word with `*word*`.
- Labels and tags: 1 to 3 words. Notes 10 words or fewer. Titles 1 to 4 words.
- Cue words must really occur in the narration (`S.cue` falls back, but a wrong word lands at the wrong time).
- Props: use the paper prop library names; anything else becomes an icon sticker - fine, but
  prefer real props (they are illustrated).

## Look rules

- Start with `const sc = S.scene(root, { set: "..." })`. Stand puppets/props on `sc.ground`.
- Animate paper only with piece methods (`place`, `hop`, `move`, `wiggle`, `flip`, `out`),
  `puppet.talk/gesture/enter/hopTo`, `S.onStep` or `S.tl()` - never smooth `V.timeline`
  tweens, CSS transitions, fades or blurs. Things *appear* by being placed, dropped, popped or
  slid in from off-frame; they leave by being lifted or slid out - not by fading.
- Every scene needs at least one piece moving at any moment of speech: a talking puppet,
  ambient set life, or items arriving on key words (`V.at(word) - 0.15`).
- Text is cut paper (`S.cutText`, `S.bubble`), never plain HTML text, at least 44 px (tags 36). Keep everything
  readable inside the safe zone (x 60 to 960, y 250 to 1620): use the `S.layout()` rects; a gesturing puppet
  needs about 60 px of room at the side.
- In 9:16 stack the shot: title at the top, the bubble or board in the middle, puppets on the floor line.
- No real company's logo or brand.
- Colours from `S.colors` (warm craft palette); no gradients, glows or neon.
