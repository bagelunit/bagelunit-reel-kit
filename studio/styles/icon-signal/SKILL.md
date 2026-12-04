# Icon Signal - art direction

This style is the **safety-sign pictogram** look, at its best for rules, protocols, warnings and quiet dread ("survival
rules", house rules, what to do if...). Solid black silhouette figures with round heads and **no face** stand in flat
white rooms built from pictogram objects (bed, door, window, phone, clock, poster...), or white silhouettes in pure
black rooms at night. Heavy, simple shapes; **one alarm colour** (signal red) plus the occasional warning yellow; bold
condensed uppercase stamps that SLAM onto the key spoken word; numbered RULE cards; red arrows and rings; warning
triangles; clock stamps. The dread is quiet: lights flicker, the camera creeps in, hard cuts, and an uncanny
**visitor** (too tall, too-long arms, white eyes and a too-wide smile) whose eyes are all you see in the dark. Creepy,
never gory. It must never look like a slide deck: there is always a room, a figure or an object on screen.

Every scene is custom shot code written for that reel with the API in `docs.md`. Start from `starter/01-intro.js`;
`examples/` shows other techniques (see `examples/README.md`).

## The golden rules

1. **One rule or beat per scene, stamped on its word.** Write the stamp in the narrator's own words and star the key
   word: `"DON'T *OPEN* IT"`, `"CHECK THE *DATE*"`. Cue it with `S.cue("open")` about 0.1 s early.
2. **Short, hard text.** Stamps 1 to 6 words, labels and callouts up to 5, captions up to 10, rules up to 12. Always
   imperative or flat: "DON'T MOVE", "DO NOT ANSWER", "IT IS NOT YOUR DOG". Never paragraphs.
3. **Red is the alarm, used once per scene** (the key word, the X, the arrow, the visitor's flash). Everything else is
   black on white or white on black. Yellow only for warning triangles and signs. A second stamp in the same scene
   has no starred word.
4. **Portrait is three bands.** Stamps, rule cards and the clock in the top band, the room in the middle, one caption
   under the floor (`S.bands()`). Text never sits over a face or the object the line is about.
5. **Something happens on every line.** A door swings, the lights stutter, the dog hides, the clock ticks, a stamp
   slams, an arrow lands, the camera leans in. The engine keeps the picture alive between beats (camera push and
   drift, breathing figures), but that is the floor, not the show.
6. **Dread escalates.** Open in light mode; move to dark scenes, a flashlight cone, eyes in the dark, and save a
   `S.stinger` (the hard cut to the visitor) for the scariest line, at most twice a video.

## Shot patterns that work (all custom code)

| moment in the script | build it from |
|---|---|
| a rule in a situation, "if X happens..." (the workhorse) | `S.setting` + figures acting on words + `S.stamp` + `S.arrowTo` (starter) |
| stating rule N | `S.ruleCard(n, text)` in the top band, the room acting it out below (`examples/02`) |
| "at exactly 2:00 AM..." | `S.countdown` in the top band, then the beat on the minute (`examples/03`) |
| calls, texts, DO NOT ANSWER | `S.phoneUI` + `S.mark("x", phone.acceptRect)` (`examples/03`) |
| searching a dark room | `mode: "dark"` or `S.action("lights-out")`, `S.cone` + `sweep`, `eyes-in-the-dark` (`examples/02`) |
| the protocol, the recap | `S.checklist` with rows on their words, a ring on the key row (`examples/04`) |
| do this, never that | two stamps in turn (the second with the red word) or `S.mark("check" / "x")` on two objects |
| one object to inspect | `S.object` large in the room + `S.cameraTo` push-in + `S.label` from the top band |
| the hard cut to the visitor | `S.stinger(at, { stamp })`, or `S.action("visitor-at-door")` for the slow version |

Vary them; never the same build twice in a row.

## The cast (always these ids; never invent new characters)

| id | look | use for |
|---|---|---|
| `you` | plain figure | the viewer, the protagonist of every rule |
| `mom`, `dad`, `kid`, `grandma`, `friend` | dress + bun / cap / small / cane / backwards cap | family members and friends in the house |
| `stranger` | brimmed hat, long coat | the courier, the neighbour, whoever knocks |
| `visitor` | too tall, long arms, white eyes, wide smile | the thing: only in actions, stingers and bad outcomes |
| `dog`, `cat`, `owl`, `crow` | pictogram animals | pets that hide, stare, growl; the owl that watches |

**Continuity:** `you` is the hero of the whole video. The threat is always `visitor` (never give it a name). Keep the
family consistent, keep the house consistent (pick 2 to 4 settings and reuse them: `bedroom`, `hallway`, `front-door`,
`living-room`, `kitchen`, `bathroom`, `basement`, `street`, `car`, `forest`, `bus-stop`, `outside-window`), and keep
clock times consistent and advancing ("1:58 AM", then "2:00 AM", then "2:04 AM").

## Acting

- Figures are silhouettes: they act with **pose and motion**, not faces. `look` / `listen` for noticing, `scared` /
  `hands-up` / `cover-ears` / `cover-eyes` for fear (held still, never trembling), `hush` and `stop` for the rule, `hide` / `crouch`
  to hide, `sit-bed` / `sleep` for night scenes, `phone`, `knock`, `reach`, `flashlight`, `pray`. Pets: `hide`,
  `stare`, `growl`, `alert`, `sleep`.
- The visitor never runs or attacks on screen: it stands at a door or window, it reaches, it smiles. The fear is that
  it is *there*.

## Craft checks before you render

- Figures are sized from `sc.fh` and stand inside `sc.rx0 .. sc.rx1`; nothing important touches the right 120 px.
- Every stamp is at least 60 px tall type (the engine adds lines before it shrinks below that); captions 50 px or more.
- Each beat is cued on a word that is really in the narration (`S.cue` names a fallback if it is not).
- Run `kit scene <reel> check` and LOOK at the sheet: one hero per beat, red only once, the room readable.
