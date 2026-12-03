# Inked Body - art direction

This style is a **black-and-white manga ink illustration about the body and strength**: brush contours, hatching and
cross-hatching, pure paper-white (or ink-black) pages, and exactly **one accent: red** for the muscle, tendon or bone
being talked about (red striations that pulse on the key word) plus orange shorts. Someone is always *doing*
something - a push-up loop, a dead hang, a tug of war - with effort shake, sweat drops, speed lines and manga impact
frames. Text is either **handwritten notes with a curved red arrow** ("Not muscle", "(at home)") or **thumbnail
lettering** (white with a thick black outline, one red word). Never a slide deck.

Every scene is custom shot code written for that reel with the API in `docs.md`. Start from `starter/01-intro.js`;
`examples/` shows other techniques (see `examples/README.md`).

## The golden rules

1. **The body does the talking.** Every scene has a figure in motion (an exercise loop, a pose change on a word), an
   x-ray limb, or a hand-drawn chart. Text is a label on the drawing, not the content.
2. **Red means "this part".** Light only the part the narration literally names, on its word, and hand the red on
   with `until` when the next part takes over. Arrows, ticks and one title word may also be red; nothing else.
3. **Portrait is three bands** (`S.bands()`): the title at the top, the drawing in the stage, a counter, bar or note in
   the foot. Fit every figure with `S.fitFigure` (the whole loop, bar to toes) so nothing leaves the frame.
4. **Cue on the words** with `S.cue("word")`: the highlight, the pose change, the note and the punch-in all land on the
   word they illustrate. Items in a list land in narration order (`S.syncTimes`).
5. **Short text.** Notes up to 5 words, titles up to 6, myth / fact lines up to 10. Fragments read best: "(not
   muscle)", "cable", "3 x 8". Star one word for red.
6. **Manga punctuation, sparingly.** One `cam.punch` or `impact` on the payoff word, focus lines for a strain, speed
   lines for a sprint. The engine keeps every frame alive between beats (camera push and drift, breathing figures).

## The cast (always these ids; never real people or existing characters)

| id | who | use for |
|---|---|---|
| `rook` | lean calisthenics athlete - white spiky hair, sharp jaw, orange shorts | the protagonist, every demo, the "after", the one who wins |
| `brick` | hulking heavy rival - buzz cut, heavy brow, stubble, dark hatched shorts | mass without tendon strength, the myth side, the loser of strength tests |

Rook is the hero of the whole video; Brick appears only as the contrast. Never swap their roles mid-video. Pick a page
(`bg: "white"`, or `"black"` for intense chapters) per chapter and keep it for every scene in that chapter.
Exercises: pushup, pullup, squat, plank, planche, sprint, tug, lift (boulder), curl, dip, hang (dead hang), handstand,
flex, lunge, idle. Use the one the narration names.

## Shot patterns that work (all custom code)

| moment in the script | build it from |
|---|---|
| any exercise, a cue, "this works the X" (most scenes) | `S.fitFigure` + `.exercise` + `.highlight` on the word + `annotate` with `track` (starter) |
| what is inside a limb: muscle vs tendon vs bone | `stage.anatomyLimb` upright with `S.fitLimb(..., 90)`, one focus window per word (`examples/02`) |
| lean vs big, a strength test, myth vs fact | `S.fitPair` + two loops + `forceArrow` + `impact` + check / cross marks (`examples/03`) |
| progress over time, plateau, "after N weeks" | `stage.inkChart` with `S.syncTimes` points + `S.weekCounter` (`examples/04`) |
| one impressive number | `S.bigStat` in the stage with the figure small in the foot band |
| right vs wrong technique | the same figure twice (stacked in portrait): `squat` and `squat-bad`, a cross and a check |
| a routine, sets x reps | `S.setsBadge` / `S.tag` rows landing on their words beside a looping figure |
| the hardest rep, the breakthrough | `.shake` + `.sweat` + `focusLines` + `cam.punch` on the word |
| before / after | `build: "soft"` then `build: "lean"` with a `stage.splash` wipe between them |

Vary them; never the same build more than twice in a row.

## Craft checks before you render

- Figures, limbs and charts sit inside their band box; nothing important touches the right 120 px.
- Notes are 50 px or more (60 for a key note), titles `md` or bigger, counter digits about 84 px.
- Exactly one red subject at a time; the highlighted part is the one being spoken about.
- Run `kit scene <reel> check` and LOOK at the sheet.
