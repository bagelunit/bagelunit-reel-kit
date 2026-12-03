# Anime: worked shots

Each example is a complete shot file (the body of `function scene(V, S, root)`) with the script it was
made for (`NAME.txt`, the scene's narration). They were checked through the kit like a reel: stand-in
voice, `kit scene check`, a full render and `qa.py` (motion, safe zone, frozen and black frames). Borrow
techniques; write your own shots for your own script.

| file | script | cuts | techniques |
|---|---|---|---|
| `../starter/01-intro.js` | `../starter/script.txt` | rooftop, meadow, sky | `S.cuts`, title card with kicker, chibi hops on a run of words, callout with icon, speed-line backdrop, aura, impact frame, big word, eye cut-in, subtitles |
| `lesson-board.js` | `lesson-board.txt` | classroom, classroom, plain | shot / reverse-shot, a spoken bubble that lights up word by word, Ren's glint, `S.boardText` rows on their words, name tag, white focus-line reaction shot, subtitles moved low |
| `power-stat.js` | `power-stat.txt` | night-city, plain, sky | `S.stat` counting on its word (prefix and suffix), camera rumble, speed-line power-up with aura, rings and shake, eye cut-in, chibi and mascot two-shot, slide-in title card |
| `flashback.js` | `flashback.txt` | train, sunset-city, sunset-city, shrine | `S.memory` across three cuts, a quoted line in a bubble with the subtitles paused around it, chibi run with a camera pan, `S.stripes` wipe that hides the cut back to the present, petals and a slammed word |

To try one: copy `NAME.js` into a reel's `scenes/`, put `NAME.txt` in `script.txt`, point `scenes.json`
at it (`{"scenes": [{"code": "scenes/NAME.js", "narration": "<the script>"}]}`), then
`kit scene <reel> stand-in`, `kit scene <reel> check` and `kit render <reel>`.
