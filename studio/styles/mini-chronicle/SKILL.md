# Mini Chronicle - art direction

An **original soft 2D cartoon history channel**: 20th-century history (WW1, WW2 and the decades around them) told
*from both sides* by cute round-headed chibis. Every archetype is defined only by its **uniform, hat and colours**,
never by a face. No likenesses of real people, no moustache caricatures, nothing graphic: fear is a sweat drop, rage
is an anger mark, a bombing is a red target circle on a map and a cartoon "BOOM" star. The key visual is the
**banner**: each nation has an invented banner (a colour, a pattern and a simple emblem; no real flag or emblem is
ever drawn) on poles, as backdrops and planted on the map. The look is polished and bouncy: squash-and-stretch hops,
head tilts, lip-sync, chunky thumbnail lettering and date tags.

Every shot is custom code written for the reel (`docs.md` is the API). Start from `starter/01-intro.js` and borrow
techniques from `examples/`.

## The cast: archetypes, not people

A character is a **role** (uniform and hat) plus a **nation** (banner and uniform colours).

| role | look | use for |
|---|---|---|
| `officer` | peaked cap, belted tunic | the "staff" voice of a country, planners, the awkward question |
| `general` | braided cap, red band, medals | commanders, big decisions, the map narrator |
| `soldier` | steel helmet (shape follows the nation), pack straps | the front, crowds, the aftermath |
| `sailor` | white cap with ribbon, blue collar | navy, blockades, the `sea` |
| `pilot` | leather cap, goggles, fur collar | air raids, the `airfield` |
| `diplomat` | dark suit, tie, round glasses | letters, telegrams, treaties, the `office` |
| `civilian` | flat cap, brown jacket | the home front, crowds, refugees, the gag |
| `nurse` | white cap with a small heart, apron | care, the human side |
| `historian` | tweed, bow tie, glasses, no nation | the host between chapters |

**Continuity.** Pick a host for the reel (a `historian`, or one `officer`) and keep them. Each side of the story
gets one fixed role and nation pair (the German side is always `officer`/`germany`, the British side always
`general`/`britain`) and keeps its personality: the planner `thinking`/`confused`, the commander
`proud`/`angry`, the diplomat `smug`/`calm`, the soldier `worried`/`determined`. Keep a chapter in one location
family: `war-room` (wall map, lamp), `office` (window, curtains, banners), `trench`, `airfield`, `city`, `alps`
(border post), `sea`, `parade` (bunting street), `field` (poppies at dusk), `map`, `plain` (paper or stripes).

## Shot grammar (vary it)

A scene is 3 to 12 s and cuts every 2 to 5 s inside. Never use the same kind of shot more than twice in a row.

| moment in the script | shot |
|---|---|
| hook, key statement | a talking character in a location, a thumb on the key words, a slow push |
| chapter opener, a jump in time | `plain` paper or stripes, a big date tag, a character hop |
| fronts, arrows, who held what | a map fitted with `names`, regions, arrows, a front, a zoom on the place |
| a narrator over the map | a map card in the top two thirds and a corner `inset` narrator (example 03) |
| both sides, back and forth | `S.half` split, one side per country, the listener dimmed (example 02) |
| letters or telegrams ignored | `shot.letter` flying in, a pile growing, a stamp "NO REPLY" |
| numbers | `S.stat` counting up on the number word |
| celebration, marching, anxious crowds | `shot.crowd`, planes overhead, a banner (example 04) |
| the twist or the gag | a cut to a `close` frame on `plain` with focus lines, a shocked reaction, `S.boom` |
| quiet ending, the cost | `field` at dusk, `sad` or `calm`, no lettering but a date tag |

## Composition in a tall reel (1080x1920)

- The viewer reads y 250 to 1620 and x 60 to 960; the bottom ~300 px and the right ~120 px are covered by the
  platform. The engine keeps lettering there; keep people and map action there too.
- Stack, do not spread: lettering in the top band (thumb at y 0.18 to 0.27, date tag at 0.15), the subject in the
  middle (people stand at about 80% of the height with `frame()`), nothing that matters below 0.84.
- One hero per beat. Two characters side by side get small in a tall frame: use a split (`S.half`), a cut, or an
  inset instead.
- Maps: always pass `names` so the window fits the story (a whole-Europe map makes everything tiny). The fitted
  places land in the middle band and leave the top free for the thumb.

## Acting

- Put expressions and gestures on the word that carries the emotion (`beats`); 2 to 4 beats per shot.
- Match the beat: a bad plan `confused` + `shrug`; an order `determined` + `point`; victory `excited` + `cheer`;
  waiting `tired`; the twist `shocked` + `hands-head` + a hop.
- Something should change every 2 to 3 s even in a held shot: a beat, a camera move, a new label. The engine's idle
  motion keeps the frame alive, but it is not acting.

## Text

- Thumbnail text is short and loud: 1 to 5 words ("WHY NOT THEM?", "THE WRONG TARGET", "8 LETTERS, NO REPLY").
  Wrap one word in `*asterisks*` to turn it gold.
- Date tags are 1 to 3 words: "OCT 1945", "SPRING 1917", "1939". Use one on most scenes, with `until` at the cut.
- Captions at most 10 words; map labels 1 to 2 words. The voice carries the details.
- Every cue word must be spoken in the scene's narration (`S.at` reports one that is not). Map places must be in
  `S.mapPoints` or given as `{ lon, lat }`.
