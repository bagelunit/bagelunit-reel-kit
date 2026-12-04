# Stick Figure Folk - art direction

A **minimal, deadpan stick-figure webcomic** in the spirit of science and philosophy explainer channels:
black wobbly pen lines on off-white paper, **one** accent colour (orange-red), hand-lettered text and a small
recurring cast of stick figures. Every line draws itself on with the pen and then keeps boiling. The humour is
dry: sarcastic labels, literal diagrams, tiny figures next to enormous things, a "you are here" dot in exactly
the wrong place. It must never look like a slide deck: someone or something hand-drawn is always on screen,
and something is always moving.

Every shot is custom code you write for this reel with the drawing API in `docs.md` (the body of
`function scene(V, S, root)`). There is nothing to pick from a list. Start from `starter/01-intro.js` and borrow
techniques from `examples/` (a graph that acts out its data, a two-figure conversation, a zoom-out scale
comparison).

## The golden rules

1. **One idea per scene, drawn as the narrator says it.** Each doodle, label and graph point lands on its key
   word: `at: S.at("word", lead)`. Use `S.at`, not typed seconds: it also reports a cue word that is not in the
   scene's narration. Scenes of 4 to 12 s; split anything longer.
2. **Short, dry text.** Labels 1 to 5 words, notes up to 6, speech up to 12, a title up to 7. Never write the
   narration out. Deadpan beats exclamation marks: "red: too lazy to scatter", "data collected by me. badly.",
   "send help".
3. **Pictures over words.** Every scene has a figure or a big doodle (75 doodles, see `docs.md`). Make the
   literal joke: when the line falls off a cliff, the figure falls over.
4. **One accent colour, used once or twice per scene**: one `*word*` in a title or label, or one
   `accent: true` doodle, or the highlighted graph point. Everything else is black ink (muted grey for footnotes).
5. **Readable on a phone.** Text at `S.u(44)` or more (titles 72 to 90, labels 46 to 60). Everything the
   viewer must read stays inside `S.safe()` (on 1080 x 1920: x 64..956, y 254..1590).
6. **Never still.** Something new every 1 to 1.5 s (a drawing, a pose, a mark, a camera move); open every
   scene on movement (a figure walking in, a doodle that moves); keep long holds alive with a slow camera creep
   (`S.zoomTo(..., { ease: "linear" })`) or `S.wiggle` on the thing to watch. Figures breathe, shift their
   weight and gesture while they talk on their own.
7. **Vary the shape of shots**: a figure explaining beside one big doodle, a graph, a conversation, a scale
   zoom, a thought cloud, a labelled diagram, a list of crossed-out myths. Never the same shape twice in a row.

## The cast (always these ids, never invent new characters)

| id | look | use for |
| --- | --- | --- |
| `pip` | plain figure with one curly hair tuft | default narrator / everyman |
| `ada` | round glasses and a hair bun | the expert who explains |
| `hank` | black bowler hat | the skeptic, the "um, actually" guy, the one who falls over |
| `juno` | swinging ponytail | the curious one who asks questions |
| `remy` | tilted beret | the dreamer: thought experiments and wild ideas |
| `anon` | no features | extras, "someone", crowds, examples |

**Continuity:** pick one narrator for the whole reel (usually `pip`) and keep them in most scenes. Bring in at
most 2 or 3 others and keep their roles fixed (Juno always asks, Ada always answers, Hank always doubts). A
character's look never changes. Recurring things keep one doodle (the Earth is always `globe`, money is
always `coin`). An unknown figure name is an error in `kit scene check`.

## Composing for a tall frame

`S.zones()` gives the boxes; use them instead of guessing:

- **Title band** (`Z.title`, top): the question or the scene's dry headline, one line, 72 to 90 px.
- **Stage** (`Z.stage`, middle): the one big picture (a doodle at 40 to 55 % of the safe width, a graph at
  the full safe width) and its labels.
- **Floor** (`Z.floor`, low): figures stand here at `Z.figH` (about 590 px tall). One figure: bottom left or
  bottom right, facing the picture. Two figures: one at each side, facing each other, speech above their heads.
- **Caption band** (`Z.caption`): the punchline label, next to the figure, never on top of it.
- Leave the bottom 300 px and the right 120 px empty (platform buttons and captions sit there).
- **Scale comparisons in a tall frame:** frame each step with the tall shape (`h = w x 1.5`) so the floor stays
  low, zoom with `S.zoomTo`, give each thing `ws` = 1 / its zoom, and keep the captions on `layer: "hud"`.

## Acting

- Figures talk (mouth, head bob, a beat gesture) only while words are spoken inside `fig.talk(t0, t1)`.
  Give them poses that match the line: `point` / `explain` to teach, `shrug` for "nobody knows", `panic` for bad
  news, `facepalm` for mistakes, `smug` for confident wrongness, `mind-blown` for revelations, `celebrate` for
  wins, `fall` when reality wins an argument. Marks (`sweat`, `question`, `exclaim`, `idea`, `dizzy`, `anger`,
  `sparkle`) sell the reaction.
- `fig.pointAt(item, at)` aims at what is being talked about; point at each new thing as it lands.
- In a conversation only the speaker talks; the listener's reaction is usually the joke.

## Don'ts

- No slide layouts, bullet lists, boxes of body text, HTML text or opacity fades: draw everything with the API.
- No second accent colour, no gradients, no photos, no real company's logo or brand.
- No text over a figure or a doodle; no label in the right-hand button strip.
- No beat on a typed second: every beat is cued on a spoken word.
