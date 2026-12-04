# Marker Board: art direction

This style is a **classic whiteboard explainer**: a realistic hand holding a black marker draws every picture and
writes every word on a bright whiteboard *while the narrator speaks*. Nothing fades, slides or pops in: if it appears,
the hand drew it. Colour is scribbled in with markers after the outline. The camera travels along the board to fresh
space, or the hand wipes it clean. The charm is watching each thing being drawn at the moment it is mentioned.

Every shot is custom code you write for this reel with the drawing API in `docs.md` (there are no ready-made scenes to
pick). Start from `starter/01-intro.js` and borrow techniques from `examples/` (`examples/README.md` lists them).

## The golden rules

1. **One drawing per spoken idea, landing on its word.** A doodle must be *recognisable* as its word is heard, so it
   starts about a second before: `at: S.cue("rocket", 1.2)`. Text starts 0.2 to 0.6 s before its word, a circle or
   underline right on it. Cue only words the narration really says: `S.cue` reports a missing word as an error.
2. **Pictures over words.** A doodle for every concept; handwriting stays short: labels of 1 to 5 words, a line of at
   most about 8 words, never the narration written out. Text the viewer must read is S.u(64) or larger
   (S.u(84) to S.u(100) for a headline line, up to S.u(190) for one big number).
3. **Be literal and concrete.** Money: `money`, `coins`, `piggybank`. Growth: `chart-up` or a bar chart drawn with
   `S.path` + `S.fill`. An idea: `lightbulb`. Time: `clock`, `hourglass`. People: `S.figure` poses or `face-*`.
   Danger: `warning`. A goal: `target`. Technology: `laptop`, `robot`, `phone`. No exact match? Take the closest
   metaphor (a contract is `document`, security is `shield` or `lock`, teamwork is `handshake` or `team`, learning is
   `book`, AI is `robot`, health is `heart`, the environment is `tree` or `seedling`).
4. **Fit the drawing to the voice.** One hand draws one stroke at a time. Budget about one doodle (1 to 2 s) or one
   short line of text (about 1 s) per spoken phrase: a 7 to 10 s scene holds a headline, one hero doodle, an arrow and
   a payoff line, or 3 to 4 small doodles with labels. More than that and the drawing runs past the scene (an error).
5. **Never still.** The kit fails a reel whose picture stops changing for 0.3 s. The engine keeps the hand moving
   (between strokes it sways; with nothing to draw it rests below the safe area, where it hides nothing, and keeps
   moving), so leave `rest` on. Your part: start the first drawing at `at: 0.15` (frame 0 is never an empty board), keep drawing through
   the scene, and turn a long pause into a pan or a wipe.
6. **Continuity.** Pick one hand tone for the whole video (`hand`: light, medium, tan, brown, dark, matching the brief
   or the audience) and pass the same value in every scene. Draw a recurring person the same way every time (the hero
   is always one `S.figure` pose family, the expert always `face-professor`, the customer always `face-woman`).
7. **One emphasis.** Wrap the single most important word in `*asterisks*` (red marker) once per scene. Keep each scene
   to two or three colours besides black: blue for secondary text and arrows, green for good, marker fills for doodles.

## Composing a tall board (1080x1920)

- Lay out from `const sa = S.safe()` (x 60..960, y 250..1594), never from `V.width / 2`: the safe area's centre is
  `sa.cx` = 510, because the right 120 px and the bottom ~300 px sit under the platform's buttons and captions.
- Read top to bottom: a headline line at `sa.y0 + S.u(30)` (`anchor: "top"`), the hero doodle in the middle
  (`size` about `sa.h * 0.4` to `0.5`), the payoff line near `sa.y1 - S.u(130)`, an arrow from hero to payoff.
- Two things to compare: stack them (top half, bottom half) or put two small doodles side by side at
  `sa.x0 + sa.w * 0.28` and `sa.x0 + sa.w * 0.74`.
- A list: rows `anchor: "left"` at `sa.x0 + S.u(60)`, S.u(200) or more apart, a check or a box on the one that matters.
- More than fits one frame: treat the endless board as pages (`S.page(1).go(...)`) and let the camera travel down while
  the hand draws the arrow into the next page.
- The whole safe area is yours, corners included: the resting hand waits below it.

## Board moves (vary them from scene to scene)

| Move | When | How |
|---|---|---|
| Draw and label | one idea, the default | `S.doodle` + `S.write` + `S.arrow` |
| Travel down the board | steps, a journey, cause and effect | `S.page(i).go()` with an arrow drawn during the pan (`examples/02-tall-board.js`) |
| Wipe and restart | before/after, myth/fact, "forget that" | `S.erase` on the turning word (`examples/03-erase-restart.js`) |
| Hand-drawn chart and a big number | a statistic, a comparison of amounts | `S.line`, `S.path`, `S.fill`, then `S.write` + `S.circle` (`examples/04-chart-number.js`) |
| Pull back to reveal | the end of a two-page build | `S.view(rect)` (only for one or two pages: text shrinks with the zoom) |
| Slide in a finished drawing | "here is one I made earlier", once | `S.dragIn` |
| Emphasise | the payoff | `S.circle`, `S.underline({ double: true })`, `S.box` |

## Don'ts

- No fades, slides, pops, HTML text or slide layouts; no bullet walls. If it is on the board, the hand drew it.
- No cue on a word that is not spoken; no typed seconds for beats (use `S.cue`).
- No more than one `S.dragIn` and one `S.erase` per scene.
- No real company's logo, product or brand drawn on the board.
