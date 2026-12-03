# Inked Body worked shots

Each file is the body of `function scene(V, S, root)` for one scene, with its narration in the matching `.txt`. They
are written for 1080 x 1920 and pass `kit scene <reel> check` with no problems. Borrow the technique, never the words:
every reel gets its own shot code. To try one, copy it into a reel's `scenes/` folder and list it in `scenes.json`
with its `.txt` text as the `narration`.

| file | what it shows |
|---|---|
| `../starter/01-intro.js` | the workhorse: `S.bands`, a whole pull-up loop fitted with `S.fitFigure`, a highlight on the word, a note whose arrow tracks the elbow, a rep counter, a slow progress bar, a punch-in and focus lines |
| `02-arm-cutaway.js` | an x-ray arm stood upright with `S.fitLimb(..., 90)`, layers revealed and lit red one word at a time, notes in fixed height slots on alternating sides |
| `03-tug-of-war.js` | the contrast scene: `S.fitPair` at one shared scale, the red handed from Brick's arms to Rook's grip, a rope tied to both pairs of hands, a force arrow, an impact frame, check and cross marks |
| `04-slow-curve.js` | data drawn by hand: a two-line `inkChart` whose points land on words (`S.syncTimes`), a note on a chart point, a week counter, a small squatting figure fitted in a tall foot band |
