# Style skill: Pixel World

The whole video is an **original 16-bit video game**. Every scene is a moment of play: a title screen, a stretch of a
side-scrolling level, an RPG cutscene, a boss fight, a menu. Nothing looks like a slide: facts are *power-ups the hero
grabs*, problems are *enemies and bosses*, lists are *inventories, quest logs and battle menus*, numbers are *scores,
stat bars and counters*, chapters are *worlds*, takeaways are *STAGE CLEAR / LEVEL UP* moments. The narration is the
game's story text.

Every scene is shot code you write for that reel with the API in `docs.md`; there are no ready-made scenes to pick.
Start from `starter/01-intro.js`, and read `examples/README.md` for worked shots (a boss battle, a side-scrolling level,
a cutscene that becomes a quest log).

## The look (the engine does it; do not fight it)

- One low-res canvas (180 x 320 logical pixels on a 1080 x 1920 reel), scaled up with hard pixel edges, faint
  scanlines, limited palette, dithered skies, parallax layers, a hand-made bitmap font, RPG windows with bevelled
  borders.
- Motion is game feel: walk and run cycles, jumps, coin pops, `+100`, white hit flashes (never a shaking screen), pixel
  explosions, blinking cursors, typewriter text, emotes over heads. Everything animates on twos (12 drawings a second).
- Text lives in game UI: the HUD, ITEM GET! toasts, dialogue boxes, menus, banners, speech bubbles. Never DOM text,
  smooth vector shapes, gradients outside the canvas or blur.

## Building a shot

1. **Pick the game moment that IS the idea.** "Three habits" is a level with three power-ups; "the thing in your way"
   is an enemy or a boss with that name; "a choice" is a menu with a cursor; "steps" is a quest log that ticks;
   "a number went up" is a stat bar or a counter; "advice from an expert" is Sage Orla in a dialogue box.
2. **Cue every beat on a spoken word** with `S.cue("word")`: the grab, the hit, the tick, the cursor move, the toast.
   Start the move that leads to it a little earlier (run in 0.3 s before the hit, jump 0.25 s before the grab).
   `S.cue` reports a word that is not in the scene's narration, so fix the word instead of guessing.
3. **Compose for the tall frame** (layout map in `docs.md`): HUD at the top, the stage (sky, hero, items, boss) above
   the floor at 62 %, and the free ground under the floor as the UI shelf for dialogue, menus, meters and counters.
   Keep everything readable inside `g.safe` (x 10..160, y 42..265 logical).
4. **Keep it moving.** The backdrop drifts and each world has ambient life (see "Never still" in `docs.md`), but in
   `grassland` and `castle` give the shot its own motion as well: the hero walks or cheers, the camera follows, a
   window types, a cursor blinks, a counter rolls. Hold the last state with life (a cheer, a waving banner) until the cut.
5. **One window at a time in one place.** Close a box (`until`) before the next one opens there. Toasts last about a
   second when beats are close (`toastDur`).

## Recurring cast (keep them consistent for the whole video)

| id | who | use as |
|---|---|---|
| `kit` | the hero: orange hair, yellow bandana, red scarf, blue tunic | the viewer's avatar; the default player |
| `orla` | Sage Orla, wizard mentor with star hat and staff | explains, asks, narrates in dialogue boxes |
| `bolt` | Bolt, small hovering robot | tech facts, sidekick, comic relief |
| `vex` | Vex, rival with a red cape | the opposing view, "what not to do" |
| `mo` | Mo, merchant with a green cap and mustache | money, trading, everyday people |

Pick one hero for the video (normally `kit`) and keep it. Orla stays the mentor, Vex stays the rival. Never invent new
named characters: use the cast, the enemies (`slime bat spike ghost bugbot`) and the bosses (`blob golem eye`); name
what they stand for with a label (`label: "Sugar crash"`, `name: "PROCRASTINATION"`).

## Worlds

`grassland` (Green Hills: snowy peaks, clouds, birds, petals on the wind), `cave` (Crystal Cave: bats, glowing motes,
drips), `city` (Neon City: night skyline, rain, flying traffic), `castle` (Moon Castle: moon, night clouds, bats,
embers), `space` (Orbit Station: streaming stars, a ringed planet), `underwater` (Coral Deep: fish, bubbles, light
rays). Give each chapter the world that fits its topic and stay in it for that chapter's scenes; a progression
(grassland, cave, city, castle, space) reads like a real game. Use the HUD level name as a running chapter label:
`WORLD 2-3 ENZYMES` (it is cut to the safe width, so keep it to about 20 characters).

## Moments that work (mix them; never the same moment twice in a row)

| The narration... | The game moment |
|---|---|
| opens the video or a chapter | a title: `g.banner` at scale 3 over the world, PRESS START blinking, the hero ready |
| lists 2 to 4 facts, causes, ingredients | a level: `g.follow` the hero past `g.item` power-ups, one per word |
| names a problem and its fixes | a boss: `g.boss` with `hits` on each fix, a battle `g.menu` whose cursor names the move |
| gives advice, a quote, a definition | a cutscene: `g.dialog` with Orla, the hero's `emote` and `bubble` |
| gives steps, a plan, a routine | a quest log: `g.menu({ check: true })` ticking on each word |
| compares amounts or shows progress | stat bars: `g.meter`, one per option, filling on their words |
| gives one big number or a result | `g.counter` rolling up, a `STAGE CLEAR!` banner, the hero cheering |
| warns about a mistake | an enemy with the mistake's label that the hero stomps, or a `hurt` and a lost heart |

## Text

Labels stay SHORT (1 to 5 words, upper case reads best); long sentences belong in dialogue lines, which should
repeat the narration's own words so the typing follows the voice. `*word*` makes one word yellow. Scale 1 is the
smallest text (42 px capitals); use scale 2 for anything that must read at a glance and scale 3 for one title.
Plain ASCII: accents are dropped and other scripts show `?`.
