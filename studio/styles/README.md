# Styles

Every look the kit can make is a folder here and an entry in `STYLES.json`. `node tools/kit.mjs styles` lists them all.

- **Shot styles** (`print`, `depth`, `talking`): the reel is shot code on one page. Each has a `GUIDE.md`, `runtime/`, `parts/`, `starter/` and `examples/`.
- **Scenes styles** (the other 20): the reel is a `scenes.json` of scenes, each running one custom shot file. Each has `engine.js` + `engine.css`, `meta.json`, `SKILL.md` (art direction), `docs.md` (the drawing API for shot code) and `starter/` (a working first shot and its script).

Every shot in every style is custom code written for the reel. There are no ready-made templates to pick from.
- `_core/` is the scenes styles' shared runtime: `runtime.js` (the `V` API and the `window.__scene` seek contract), `build-scene.mjs` (one scene page from runtime + engine + template props + narration + word times) and the old stand-alone renderer kept for reference (the kit renders with `tools/scenes.mjs`).
- `STYLES.json` is the one registry: id, name, kind (shots or scenes), description, palette, fonts and formats.
- `STYLE-RULES.md` is the agreement between a style and the rest of the kit.

These folders are edited here. (They used to be copied in from a separate `bagelunit-styles` repo; that is no longer the source.)
