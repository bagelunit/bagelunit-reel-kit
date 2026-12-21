# Style rules

A style is one look the kit can produce, and every look is a style. There are two kinds, and both live in `styles/`, are registered in `styles/STYLES.json` and are listed by `kit styles`:

- **shots** (`print`, `depth`, `talking`, `custom`): one page draws the whole reel from hand-written shot code cued on the voice's words.
- **scenes** (the other 20): the reel is a `scenes.json`, an ordered list of scenes, and each scene is its own page that runs one custom shot file.

Every shot in every style is custom code that Claude writes for that reel. No style has a list of ready-made scenes to pick from, and a `scenes.json` that names a template is refused.

This page is the agreement between a style and the rest of the kit: the tools in `tools/` know nothing about any particular style and only rely on what is written here. Read it before you add a style or change one.

## Shot styles in this kit

| Style | Drawn with | Frames taken from | The look |
|---|---|---|---|
| `print` | Canvas 2D (two layers: ink + a WebGL print compositor) | the canvas | a riso print on warm stock: engraved line shading, one accent ink, paper-white cards with hard shadows, big condensed caps captions with a marker underline on the key word, a sticker host in the corner who points at the focus and acts every phrase, blind wipes (`styles/print/GUIDE.md`) |
| `depth` | three.js (WebGL) | the screen | warm plaster rooms, Bix the boxy host, machines and glowing dashboards, taped titles and big caption tiles, a film finish (`styles/depth/GUIDE.md`) |
| `talking` | HTML over the user's own video frames | the screen | the user's face take, edited (`styles/talking/GUIDE.md`) |
| `custom` | Canvas 2D (the reel's own `look.js` and `shots/<id>.js` on a blank stage) | the canvas | none of its own: the look is written for the reel from its plan's direction; the stage gives the one light, layers, the directed moves, captions and a still grain (`styles/custom/GUIDE.md`) |

Palette, type, captions and finish belong to each mode's guide. Theme and brand handle come from `reel.json` and every mode honours them.

## Inside a shot style's folder

```
styles/<style>/
  GUIDE.md   the guide to read before any shot is written: the look, its tokens, the shot API, recipes and the review list
  runtime/   the engine (boot, clock, camera, captions, finish), served as /style/runtime/…; a reel never edits it
  parts/     building blocks: sets, props, characters, effects, served as /style/parts/… (optional)
  starter/   what `kit start` copies into a new reel: index.html, reel.json, script.txt and two or three example shots
  examples/  worked shots to borrow techniques from, listed in SHOTS.md (optional; the talking mode has none)
  tools/     helpers that only this mode needs (optional)
```

A style is self-contained: everything about it, from its guide to its examples, lives in its own folder. The general craft that applies to every style sits in `playbook/`.

As soon as `styles/<style>/starter/` exists and the style is in `STYLES.json` with `kind: "shots"`, `kit start` offers it.

## Serving

`tools/server.mjs` serves a reel over local http and maps four kinds of path:

| Path | Comes from |
|---|---|
| `/style/…` | `styles/<style>/`, the reel's own style |
| `/fonts/…` | `fonts/` (pages include `/fonts/fonts.css`) |
| `/studio/…` | the studio folder |
| anything else | the reel's folder |

## The page handshake

A mode's page fills one object, `window.studio`, and `tools/session.mjs` reads it:

| Field | What it holds |
|---|---|
| `ready` | a Promise that settles when fonts, images, word times and every shot have loaded; nothing else is read before it |
| `length` | the reel's length in seconds (usually the last word's end plus a short tail) |
| `show(t)` | draws second `t` of the reel. It depends on `t` alone (no wall clock, no unseeded randomness), so frames can be drawn in any order. It may return a Promise. |
| `grab` | `'canvas'` when the frame is `<canvas id="c">` at 1080×1920, `'screen'` when the whole page must be captured (WebGL, HTML layers) |
| `cues` | optional sound cues `[{t, name, gain}]`; `tools/sound.py` synthesises them, so no mode carries audio files. Names: whoosh, swoosh, pop, click, tick, thud, boom, shimmer, riser, type, cash, stamp (the real-sound step skips any other name and lists it in `build/realsound/report.txt`). |
| `quiet` | optional regions the motion check leaves out (the talking mode uses it for the face) |
| `shots` | optional function returning the page's scene list `[{id, t0, t1, layout, face, props}]`; `kit render` writes it to `build/shots.json` for `kit lint` (the print mode publishes it; depth and talking have their own sources). Give `layout`, `face` and `props` only when the page really knows them, else null |

`kit render` also injects a text probe (`tools/ontext.mjs`) before the page loads and reads the DOM text and the 2D canvas text every 0.1 s, so a page needs nothing to be fact checked and measured: a whole-reel render writes `build/on_screen_text.txt` (read by `kit facts`) and `build/text_boxes.json` (read by `kit qa`). A page can label text by setting `window.__ontextKind` (print uses `chrome`, `readout` and `caption`) while it draws it.

Every page understands three query switches: `?t=3.5` for a single frame, `?play` for real-time playback with `audio/vo.mp3` (click to start) and `?only=<shotId>` to draw one shot by itself.

## What a reel folder always has

- `build/words.json`, `[{"w","s","e"}]`: each spoken word with its start and end on the finished audio, written by `tools/voice.py` or `tools/take.py`. Pages load it when they boot.
- `audio/vo.mp3`, `script.txt` and `reel.json` (`{style, name, voice?, theme?, brand?, cta, host?, …}`).
- Shots start on words, never on typed seconds. Each mode's API has a word lookup with a fallback; its guide shows it.

## Every mode, without exception

- **Fonts** come only from `/fonts/`, and they are all open-licensed. Every font stack names `"Fallback"` (the non-Latin font fetched when needed) before its generic family.
- **Nothing from outside the kit:** no absolute paths, no tools except the ones the installer sets up (the real-sound step uses the earshot and sound libraries it installs), no personal handles, and no other company's brands, logos, footage, music or sound files, except Uppbeat assets the brand recorded with `kit licensed add` (never shipped in the kit).
- **Output** is deterministic, 1080×1920, and respects the platform chrome: the bottom ~300 px and right ~120 px are covered by Instagram's and TikTok's own interface, so keep anything important inside the safe zone: x 60 to 960, y 250 to 1620. The single source is `docs/craft-playbook.md`, "Safe zones and text size".
- **Readability:** one hero per beat, on-screen text of 40 px or more, and every state the viewer must read held for at least 0.4 s.
- **Directed motion and light** (`playbook/directing.md`): every style serves the shared moves of `styles/_core/moves.js` (`act` for a move with its wind-up and the plan's ease, `follow`, `squash`, `shape`, `lag`, `idle`) to its shot code: depth as `k.act` and the rest on `k`, print as `MV.*`, a scenes style as `V.moves.*` (`_core/build-scene.mjs` embeds them in every scene page). A page drawn on a 2D canvas can also import `styles/_core/light.js` (`pool`, `haze`, `contact`, `vignette`, `grain`). A new style serves both the same way.

## Scenes styles

The 20 scenes styles (Stick Figure Folk, Map, Comic and the rest) are edited here, in `styles/<id>/`, like every other style. They used to be written in a separate `bagelunit-styles` repo and copied in; that copy step is gone and this folder is the one source. `node tools/kit.mjs styles` names them; `kit styles <id>` says what to read.

**How they differ from a shot style.** A shot style is one page that draws the whole reel (`window.studio`, above). A scene style has no reel page: the reel is an ordered list of scenes, and each scene is its own self-contained page that `styles/_core/build-scene.mjs` builds from the shared runtime, the style's engine and the scene's shot file (the body of `function scene(V, S, root)`), its narration and its slice of the word times. That page fills `window.__scene` instead of `window.studio`:

| Field | What it holds |
|---|---|
| `ready` | a Promise that settles once the scene is built and drawn at 0 |
| `seek(t)` | draws second `t` of the scene; depends on `t` alone, works backwards too |
| `errors` | everything the runtime or the engine complained about |
| `window.SceneStyle.inspect(t)` | optional: `[{kind, label, x, y, w, h, moving}]`, the screen boxes of what is drawn at `t`; the kit uses it for the safe-area checks |

`kit render` renders each scene to its own mp4 with its slice of the voice (`build/scenes/NNN.mp4`), skips a scene whose page and voice slice did not change (content hash in `build/scenes/NNN.json`), joins the scenes without encoding the picture again, and puts the whole `audio/vo.mp3` (plus `reel.json` `"music"`, ducked under the voice at `"music_volume"`, default 0.18) under it at -14 LUFS. It writes `build/video.mp4` (1080x1920) and `build/draft.mp4` (540x960), where the modes' renders go, so `kit qa`, `kit pace`, `kit cover`, `kit export`, the gates and the publisher work as before. Scenes are hard cuts; a scene's transitions and motion are the engine's. `kit export` mixes the final sound with `tools/sound.py` as for every mode (the voice and `reel.json` `"music"`). `kit render` also writes `build/sfx.json` from the scene cuts (a soft swoosh on every cut, none on frame 0; a scene can add its own `"sfx"`), so the real-sound step has cues.

**Folder layout** (`styles/README.md`):

```
styles/
  STYLES.json      the one registry: id, name, kind (shots or scenes), description, palette, fonts, formats
  README.md        what this folder is
  STYLE-RULES.md   this page
  _core/           the template styles' shared runtime: runtime.js, build-scene.mjs (used by the kit), render-scene.mjs, assemble.sh, playwright.mjs
  print/ depth/ talking/    shot styles: GUIDE.md, runtime/, parts/, starter/, examples/
  <id>/            a scenes style: engine.js, engine.css, meta.json, SKILL.md (art direction: read it first), docs.md (the drawing API for shot code), starter/ (a working first shot and its script), templates.json (the engine's own, not used to plan a reel)
```

A scenes style appears in `kit start` as soon as it is in `STYLES.json` with `kind: "scenes"`, `tall` among its formats and its `engine.js` there.

**Licensed pieces in the plan** (`tools/licensed.mjs`, `studio/KIT.md` section L): a scene may be `{"clip": {"asset", "start", "duration", "mute"}, "narration"}` (a stock-video cutaway instead of a drawn scene) and any scene may carry `"overlay": {"asset", "blend": "normal|screen", "opacity", "at", "duration"}` (a motion graphic composited after the scene renders). Both are picture only: they add no text and do not count for the safe zone; assets are resolved by id in the brand's `brand/licensed/assets.json`.

**The plan: `scenes.json`** in the reel folder, next to `reel.json` (`{style: "<id>", name, cta, seed?, tail?, music?, music_volume?}`) and `script.txt`:

```json
{ "scenes": [
  { "code": "scenes/01-hook.js", "narration": "Chapter one. The universe, briefly." },
  { "code": "scenes/02-sunlight.js", "narration": "Sunlight looks white, but blue scatters the most." },
  { "code": "scenes/03-pets.js", "narration": "Cats or dogs? Science has no answer." }
] }
```

- One scene per idea, in script order. `narration` is the exact words of `script.txt` that the scene covers; together the scenes cover the whole script.
- `code` is the path of the scene's shot file: the body of `function scene(V, S, root)` using the style's `docs.md` API, cued on the spoken words with `V.at("word")`. Start from the style's `starter/01-intro.js`. A scene with `template` is refused.
- Optional per scene: `id`, `seed`.
- **No times are typed.** Each scene's start and end come from `build/words.json`: its narration is matched to the spoken words, and the cut between two scenes falls in the middle of the pause between them, on a frame. A scene whose words cannot be found (no voice yet, or narration that is not in the script) shares the time between its neighbours evenly. `kit scene <dir> plan` prints the times and how each was found, into `build/scene_times.json`. Scenes run best at 3 to 12 s.

**Checks.** `kit scene <dir> check` builds every scene and reports `window.__scene.errors`, boxes outside the safe area (y 250 to 1620, x 60 to 960 on 1080x1920, 6 px slack) and frames that change after seeking away and back, with four stills per scene and a sheet in `build/scenes/check/`. `kit render` keeps the resting `S.inspect` boxes on the reel's clock in `build/scene_boxes.json`, and `kit qa` checks the safe zone on them (text size is not measured for scene styles). `kit effort` does not apply (there is no shot code) and `kit lint` finds no shot data; `kit pace` measures the draft against the print bar, except for a calm style (`CALM_STYLES` in `tools/kitcore.py`), which is measured but passes with a note.

**Voice.** `tools/voice.py` voices `script.txt` exactly as for a mode (`reel.json` `"voice"` applies). `kit scene <dir> stand-in` makes a stand-in instead: a tone on each word with fake word times, no key and no credits, for previewing timing and for tests. It never replaces a real voice take, and `kit render` warns while it is in use.
