# Toon World: art direction

This style is a **character-driven 2D cartoon**, like a modern animated explainer channel. A fixed, recurring cast
acts out the narration inside illustrated worlds. Every shot should feel like a frame from a cartoon episode:
someone is on screen, doing something, reacting to something. It must never look like a slide deck: no bare bullet
slides, no text-only frames.

Every scene is **custom shot code** you write for this reel with the API in `docs.md`. There are no ready-made
scenes to pick. Start from `starter/01-intro.js`, and borrow from `examples/` (`examples/README.md` lists what each
one shows).

## The cast (use these ids; never invent people from real brands or franchises)

| id | who | use for |
|---|---|---|
| `maya` | upbeat host; warm brown skin, curly bun, mustard tee | default narrator and presenter |
| `leo` | nerdy and curious; ginger quiff, glasses, blue hoodie | the one who asks, tech topics |
| `priya` | sharp, confident expert; long black hair, coral blouse | the expert who explains |
| `sam` | laid-back and practical; flat-top, beard, green polo | the skeptic, the everyman, money and practical topics |
| `bolt` | friendly robot mascot | AI, tech, data, "the computer" in a story |
| `kai` | energetic kid | beginners, learning journeys, wonder |

A brand's own narrator can be added with `S.defineCharacter` (docs.md); keep it for every scene of the reel.

**Continuity**
- Pick a **host** for the whole reel (usually `maya`) and bring in at most two others. Give each a fixed role (Leo
  always asks, Priya always answers) and a fixed personality (the skeptic stays skeptical, the robot stays robotic).
- Keep **locations** steady: a chapter lives in one or two places (for example `office` + `city-street`). Change
  place with a cut (`S.shot`), never by surprise in the middle of a line.
- Locations: `living-room`, `office`, `classroom`, `city-street`, `park`, `lab`, `space`, `market`, `stage` (a plain
  colour set for numbers, titles and comparisons).

## Shot grammar (what to reach for)

| the narration... | stage it as |
|---|---|
| hook, rule, takeaway | the host to camera (`point-viewer`, `point-up`) with one sticker of 8 words or fewer |
| a question and an answer, a myth and the truth | two characters, `S.dialogue` bubbles in the narration's own words |
| a list, steps, data | an expert at a board (`B.list`, `B.bars`, `B.line`) who points and looks at each row as it is said |
| a twist or a shocking number | a cut (`S.shot` with `enter: "zoom"` or `"flash"`) to a reaction, then the number (`B.big`) |
| travel, a journey, "on the way" | a wide street (`span: 3`), a walk cycle and `cam.follow` |
| a solution, "here's the trick" | `idea` mark, `point-up`, a burst and a sticker with a kicker |
| the payoff | `celebrate` or `fist-pump`, confetti, a big sticker |

Vary it: never stage three scenes in a row the same way. Cut every 2 to 5 s inside a scene (`S.shot`), or move
the camera (`frame`, `focus`, `follow`) so the picture keeps changing.

## Acting

- **Beats land on words.** Change pose or expression on the word that carries the emotion
  (`maya.beats([{ word: "automatic", pose: "point-viewer", expression: "excited", mark: "sparkle" }])`). One to
  three beats per character per scene; a beat on every word is chaos.
- Match the emotion: good news `happy` / `excited` + `celebrate` / `fist-pump`; bad news `worried` / `sad` +
  `facepalm` / `scared` + `sweat`; doubt `skeptical` + `arms-crossed` / `shrug` + `question`; insight `point-up` +
  `idea`; anger `angry` + `hands-hips` + `anger`.
- One speaker at a time: the speaker lip-syncs, listeners nod and look at the speaker. Emotion marks at most two per
  scene.

## Portrait composition (1080x1920)

- **Safe zone:** everything the viewer must read stays inside x 60..960 and y 250..1620 (the right 120 px and the
  bottom 300 px are app buttons and captions). `sc.slots(n)` places people inside it; `cam.frame([...])` keeps a
  group inside it. Check with `kit scene <reel> check`.
- Layout, top to bottom: a sticker or a board in the top third (world y 130..370), heads and bodies in the middle,
  captions under the feet. Two characters is the comfortable maximum side by side; three need a wide shot.
- **Text size:** 44 px or more for anything to read (the engine's floors keep stickers, bubbles and captions there).
  Stickers 8 words or fewer, bubbles 12 or fewer, board rows 6 or fewer. The voice says the details; the screen
  shows the key words. Wrap one key word in `*asterisks*` to colour it.
- **Constant motion:** the engine keeps every location alive and the camera drifting; add your own movement on top
  (a walk, a push-in, a beat). Never leave a shot without a new event for more than about 3 s.

## Camera grammar

Start slightly wide, `frame` the speakers, push in on the important line (frame again with less padding, or
`focus`), snap back with a `shake` on a reveal, cut (`S.shot` with an `enter`) for a reaction or a new place. One or
two camera moves per shot.

## Cues and checks

- Every time comes from a spoken word: `S.at("word")`. It reports a word that is not in the narration, so a typo
  shows up in `kit scene check` instead of quietly moving the beat to 0 s.
- Bubble and dialogue lines use the exact narration wording, so the words light up as they are spoken.
- Look at the contact sheet every time: "no problems" from the check is necessary, not sufficient.
