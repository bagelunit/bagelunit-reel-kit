# The no-face explainer (constant motion)

A full-screen vertical explainer with no face on screen: a voice, a caption that follows the words, and a picture that never stops moving. It is the format behind several of the biggest code-made reels in 2026. This page is the recipe for making it with the Print engine (`styles/print/GUIDE.md`) or a scene style. Read it with `playbook/writing.md`.

## Switch it on

- `reel.json`: `"motion": "constant"` and `"presenter": false` (a brand whose `brand.json` `host.type` is `none` gets this from `kit start`). `kit qa` then FAILS the reel on any still moment (see "Motion floor" below). A brand can ask for it on every reel with `brand/brand.json` `qa.motion: "constant"`.
- Use Print for the default look. A scene style works too, but styles that animate on twos or hold a pose (pixel-world, deep-zoom) will not pass the motion floor without extra ambient motion.

## The first 10 seconds

A viewer decides inside 5 to 10 seconds. The script and the picture both have to earn the next 10 seconds.

- **0 to 3 s: the claim or the problem.** The first sentence is 13 words or fewer and says what the viewer gets or what is wrong. No greeting, no "today I want to talk about". `kit script` errors on a greeting and warns on a long first sentence.
- **By 5 s: the hook has landed.** Say it, show it and put it on screen, all three, in the first 1.5 s (the triple hook, `docs/hook-and-review-playbook.md` section 0).
- **By 10 s: an open loop.** A question the reel has not answered yet, or a tension (but, nobody, stop, here is why). `kit script` warns when the first 10 s has neither.
- **Frame 0 is already moving.** The object that carries the idea is already slamming in at t = 0.
- Pick a thing everyone owns or does (a phone keyboard, a charger, a search bar) and ask a question about it nobody can answer. Those hooks carry the biggest reels of this format.

## Upgrading a weak hook: the four-step ladder

A flat topic line becomes a hook by adding one thing at a time. Worked example from a teaching reel by a large creator (read 2026-12-02; the example is about views, the ladder works for any topic):

| step | what you add | the line |
|---|---|---|
| 0 | the bare topic | "How to get more views." |
| 1 | steps, so it is easy to follow | "Here are the 5 steps to get more views." |
| 2 | diagnose the problem | "Avoid these 5 mistakes if you want to get more views." |
| 3 | a desired outcome with a number | "Avoid these 5 mistakes if you want your first 10,000 views." |
| 4 | a time frame | "Avoid these 5 mistakes if you want your first 10,000 views in 10 days." |

Rules from it: the number of items is stated in the hook and then counted out loud; the outcome is concrete and the viewer's own; the time frame is short enough to be believable. Do not invent a number or a time frame the brand cannot back up (brand rule 1: only what is in `brand/facts.md`). Keep the line under 13 words for the 5 second window, so the finished line may need trimming ("5 mistakes blocking your first 10,000 views").

## The script for a picture-only reel

With no face on screen, the picture IS the reel, so the script has to hand the animator something to show in every line. Write every sentence as **a picture plus a point**, and read it aloud while you imagine the frame. `kit script` checks six rules by word lists and arithmetic (the table `PICTURE_WORDS` in `tools/scriptlint.py`, extend it there):

| # | rule | what `kit script` flags | level |
|---|---|---|---|
| 1 | **Picture-ability.** Every spoken sentence names a thing, a person doing something, a number you can count on screen (a number with a unit, a year, a price) or a named place or product. | a sentence of 6 words or more with nothing to draw ("It is important to think about quality"). Short connective lines and the ask are never flagged. | WARN; ERROR with `"motion": "constant"` or `brand.json` `qa.motion: "constant"` |
| 2 | **Change rate.** A new picture about every 1 to 1.5 s. A clause between commas that brings in a new drawable thing is an idea (two or more things count as two). | a clause or a plan beat that holds one picture over 4 s; an average gap between ideas over 2 s (scripts of 30 words or more). A long beat in `script-plan.json` gets a list of cues, one per picture change. | WARN |
| 3 | **One idea per sentence, at caption pace.** Most lines 6 to 14 words. | 3 or more lines in a row over 18 words; a line of 14 words or more that joins two ideas with "and" plus a verb (a spoken list, "you record, it cuts, it writes, and it builds", is fine). | WARN |
| 4 | **Show, do not say.** The voice carries the point; the picture shows itself. | "as you can see", "look at this", "on screen", "here you can see", "this chart shows", and reading a label aloud ("the button that says"). A link, a command or a menu path is already an ERROR. | WARN |
| 5 | **Numbers and proof.** At most 3 spoken numbers beyond the list count; the rest go on screen. Every spoken number sits next to its picture (30 orders on a counter, 4 hours on a clock). | more than 3 numbers in a no-face explainer (a reel with `"presenter": false` or constant motion); a number in a sentence with nothing else to draw ("it went 3 better"). | WARN |
| 6 | **The payoff picture.** The last line before the ask ends on something the frame can land on: a result, a before and after, a counted total. | an abstract closing line ("In the end it is all about the journey"). | WARN |

A talking-head reel (`"style": "talking"`) skips these: the face carries the frame. Answer each WARN in one line (fix it, or why it is fine), as with every other lint finding.

Before and after, the same point:

| abstract (flagged) | picture plus point |
|---|---|
| "Consistency is the key to success." | "Post one reel a day for 30 days and watch the views line climb." |
| "As you can see, the fee adds up." | "Twelve months later, that fee is 144 dollars gone from your account." |
| "It really makes a difference in the end." | "The fee stops, and the money stays in your pocket." |

## The building blocks (Print)

- `"captions": { "style": "pill", "y": 1500 }` in `reel.json`: the dark mono pill, key word boxed on its word.
- `aiWindow(...)` (`parts/mockwindow.js`): the AI chat window. Cue each step on a word with `wordAt`. A worked scene: `styles/print/examples/p20_mockwindow.js`.
- `ambientBackdrop(T, K, t, { kind })` in a scene's `back`: a moving backdrop on the tone layer (`stripes`, `grid`, `dots` or `rings`) so the whole frame always moves and the paper grain stays.
- `driftCam` and the other helpers in `parts/explain.js`, and the examples `p21_flow`, `p22_code`, `p23_kinetic` and `p24_map` (`styles/print/examples/SHOTS.md`).
- A scene's `cam`: a slow push and drift, easing back to rest by the cut so the next scene starts clean (see `driftCam`).

## The picture follows the words

- One idea per picture. Every spoken sentence gets one thing to look at, never three labels and two arrows.
- A picture changes on the word that names it, never on a typed second. Start every scene on a word from `build/words.json` (`styles/print/GUIDE.md` 2.8).
- Show the action, not the sentence. "It schedules the post" shows the post landing on a calendar, not the words.
- Draw real, recognisable things (a chat window, a repo card, a settings screen) rather than rounded rectangles and icons. `parts/devices.js` and `parts/cards.js` have the building blocks. A reel invents its own object (GUIDE 1.6).
- The caption is the word-by-word caption with one boxed key word per line. The box and the picture move on the same word.

## No stillness

Something is always moving. Every millisecond of the reel has a clock, a drift, a pulse or a travelling object.

| layer | what moves | how often |
|---|---|---|
| the idea | a clear change or cut | every 0.5 to 1 s |
| each landed element | its idle life (GUIDE 1.4): a ticking number, a blinking caret, a swaying badge, a running dot | always, from the moment it lands |
| the camera | a slow push, drift or parallax on the whole stage | always, never a locked frame |
| the background | a slow scroll, grid drift or particles | always |
| the caption | the boxed word pops on its word | every word |

A scene that has landed never freezes while the voice is still talking: it keeps living (idle life), or the next scene is already sliding in under it. If a beat needs to be held so it can be read, keep the camera pushing and let a small element keep ticking, but never hold a flat frame.

## Motion floor (what `kit qa` checks)

`kit qa` compares the picture every 0.1 s. Any 0.3 s stretch whose average pixel change is under 0.5 (out of 255) is a still moment. With `"motion": "constant"` a still moment fails the reel; otherwise it is a WARN. The end hold (`tail`) is not counted. The check measures the whole frame, so a big drifting background is enough to pass it, but the idea layer must still change every 0.5 to 1 s: `kit pace` checks that.

## The ask

The reel ends on the brand's ask. A keyword ask ("Comment WORD and I'll send it") needs a word whose DM automation was tested from a second account (`docs/auto-reply.md`). The DM tool is the brand's own (`brand.json` `cta.dm_tool`, for example `manychat`). Put the keyword in line 2 or 3 of the caption and in the first comment, not as the caption's first words.

## Before you render

1. `kit script reels/<slug>`: no greeting, a first sentence of 13 words or fewer, an open loop in the first 10 s, and no ERROR from the picture rules above (every sentence has something to draw).
2. `kit score reels/<slug>`: retention 80 or more.
3. A storyboard where every beat has a spoken word it starts on, the thing that moves on that word, and its idle life.
4. Stills before the full render (`kit frames reels/<slug> 0.5 1 1.5 2 ... --sheet`, a moment every half second): look for a flat frame.
5. After the render: `kit qa reels/<slug>` must show `motion PASS`.
