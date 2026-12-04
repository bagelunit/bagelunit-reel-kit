# Anime: art direction

This style is an **original 2D cel-shaded anime episode** on a tall 1080x1920 frame. A fixed, recurring
cast with big sparkling eyes and hard two-tone shading acts out the narration, and every scene is *cut*
like anime: holds, then fast smears; shot / reverse-shot; eye cut-ins; focus lines; impact frames;
power-up auras; sakura; huge painted cumulus skies; slanted title cards. It must never look like a slide
deck: someone is on screen reacting, or the sky itself is the shot.

Every scene is shot code you write for this reel with the API in `docs.md` (there are no ready-made
scenes to pick). Start from `starter/01-intro.js` and the worked shots in `examples/`.

## The cast (always these ids; never invent characters or borrow existing franchises)

| id | who | use for |
|---|---|---|
| `hikari` | determined student hero: pink spiky bob, star clip, sailor uniform | default narrator and protagonist, the viewer's stand-in |
| `ren` | calm genius mentor: silver hair, glasses (they glint), lab coat | explanations, the board, the expert answer |
| `kaito` | energetic rival and best friend: spiky navy hair, red headband, black jacket | hype, challenges, the one who rushes in, power-ups |
| `yuki` | kind, clever classmate: long dark hime-cut hair, cardigan | the sensible voice, questions, memories |
| `mochi` | magical mascot: round white bunny-cat, gold star | fun facts, comic relief, the celebration |

**Continuity.** Pick a protagonist for the whole reel (usually `hikari`) and keep the same characters in
the same roles all reel long (Ren always teaches, Kaito always hypes, Mochi always does the fun facts).
Personalities never change: Ren stays calm (calm, smug, serious, glasses), Kaito stays loud
(determined, excited, angry), Yuki stays kind (smile, thinking), Hikari carries the emotions.

**Places.** `rooftop` (school roof, blue sky, fence), `sunset-city` (orange-pink sunset, power lines),
`classroom` (chalkboard), `train` (evening train, the city sliding past), `night-city` (neon), `shrine`
(torii, sakura), `space`, `sky` (giant cumulus), `meadow` (hills, lone tree), `plain` (pastel polka-dot
studio for reaction shots). Keep a chapter in one or two places; change place on a cut with a whip,
a crash zoom or a stripe wipe.

## Composing for the tall frame

- **One hero per beat.** A single face, a single headline. Two characters share a frame only as chibis
  or when one is small; otherwise cut between them (shot / reverse-shot).
- **Three bands.** Lettering lives in the top band (y 0.2 to 0.3 of the height), the face in the middle
  (world y 560 to 640 with `close` or `medium`), subtitles under the chin (0.725, or 0.79 when the face
  sits low). The bottom 300 px and the right 120 px belong to the platform: the engine keeps lettering
  and framed heads inside x 60..960, y 250..1620; keep your own HTML there too.
- **Big type.** Nothing the viewer reads is under 44 px (the engine enforces it); headlines are 110 px or
  more. Callouts up to 8 words, big words up to 4, board rows up to 6, bubbles up to 14.
- **Constant motion.** The camera always drifts and the location always moves on its own; add a beat
  every 1.5 to 3 s (an expression, a gesture, a push, an effect) and a cut every 1.5 to 4 s.

## Cutting a scene like anime

A good scene is 2 to 4 cuts made with `S.cuts`, each with a job:

| moment in the script | shots and grammar |
|---|---|
| hook, key statement | protagonist `medium` facing front, slow push, title card on the key word |
| question and answer, misconception and truth | shot / reverse-shot: asker in one cut, answerer in the next (whip or zoom), a bubble with the spoken line |
| twist, shocking fact | crash zoom (`enter: "zoom"`), `S.impact` on the word, white focus lines, `S.bigWord` |
| one impressive number | speed-line backdrop, `shot.aura`, `S.stat` counting on the word, a slow `cam.push` |
| steps, habits, a process | chibi hops on each step word, `S.stepCard` or `S.boardText` rows on their words |
| explanation | Ren at the clean board, `glint` on the first word, chalk rows written as he says them |
| history, "back then" | `S.memory` over the past cuts, `S.stripes` wipe back to the present |
| new place or time, breathing room | a wide sky or meadow cut with a slide-in title card |
| payoff, takeaway | close-up, sparkle eyes, petals or sparkles, a slammed big word |

## Acting

- Expressions are **snappy**: they switch instantly with a tiny pop. Put them on the word that carries
  the emotion with `actor.beats([{ word, expression, gesture }])`; 1 to 3 beats per cut.
- Match the beat: good news is happy or excited with `cheer` or `peace`; resolve is determined with
  `fist`; awkward is sweat-drop; overwhelm is panic or flustered; insight is sparkle with `point-up`;
  Ren explaining is calm with `glasses`, then `explain`.
- A gesture holds until the next: `glasses` and `think` cover the face, so move on within a second or two.
- The speaker lip-syncs with `S.narrate(actor, from, to)`; only one character speaks at a time.

## Text

- The voice carries the details; the screen shows the key words. Wrap one word in `*asterisks*` to colour it.
- Every cue is a word the voice says, through `S.at("word")` (a missing word is reported by the scene
  check). Bubble text is the narration's own wording so its words light up in sync.
- Subtitles (`S.subtitles`) are on by default in this style; pause them around a bubble that says the
  same line.

## Don't

- No real company's logo, brand, product or an existing anime's characters.
- No bullet slides, no centred text-only frames, no gradients or glows on the cast.
- No timers, `Math.random` or `Date`: every frame is a pure function of time.
