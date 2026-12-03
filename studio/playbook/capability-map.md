# Capability map: what a full video kit does, and where this kit stands

Read from the public page https://higgsfield.ai/mcp on 2026-12-02 (names of capabilities only, the page's own groups; nothing is copied, every capability is built here as the kit's own code, Blender work or an optional connector). The kit never depends on that service. Status: HAVE (works now), PART (some of it), GAP (not built).

| Group | Capability (as the market names it) | Status | How this kit does it |
|---|---|---|---|
| Paid ads | Ad strategist: product and competitor research into ad angles | PART | `kit sources` + `kit hook` + `kit format --topic ... paid-ad` for angles; competitor research through the optional Apify connector |
| Paid ads | Ad recreator: a reference ad's structure, rebuilt for your product | PART | `/reel-analyzer` on a file the owner supplies, then the paid-ad section timeline in `formats.json` (structure only, never the reference's words or footage) |
| Paid ads | Hook multiplier: one video, several opening hooks | GAP | `formats.json` paid-ad says three hooks A B C over one body; build step to render the same body under each hook: planned `kit variants` |
| Paid ads | Headline multiplier (static) | GAP | same, for the static-post format |
| Paid ads | Ad resizer: one ad in every placement (9:16, 4:5, 1:1) | GAP | the style engines render at 1080x1920; planned `kit resize` re-lays a plan for 4:5 and 1:1 by safe-zone, never by cropping |
| Paid ads | Ad localizer: the ad in new languages and markets | PART | `reel.json` `language` re-voices and re-captions; planned: translate the script under the same plan and re-time the cues |
| Paid ads | Customer-voice ads: ads built from real customer feedback | PART | `/comment-mining` reads real comments; a testimonial is used only with written permission |
| Paid ads | Campaign analyst: what to fix and what to test next | PART | `kit learn` does it for organic reels from `brand/insights.csv`; planned: the same for ad exports (CTR, hold rate, cost per result) |
| Motion design | Kinetic type, editorial motion graphics, mixed media | PART | motion-design format; styles `print`, `clean-shapes`, `marker-board`; planned style `editorial-mixed-media` (cut-out photos, type, tape, arrows) |
| Motion design | Whiteboard, stickman, paper collage, illustration animation | HAVE | styles `marker-board`, `stick-figure-folk`, `paper-theatre`, `doodle-world`, `toon-world` |
| Motion design | SaaS interface and product-story animation | HAVE | Print `aiWindow` mock window, `parts/ui.js` in Depth, `tiny-cube-world` |
| Motion design | Presentation slides into motion | GAP | planned: a deck outline in, one shot per slide with the same cues |
| Motion design | Localization of animated designs (text swapped, layout kept) | GAP | planned with `kit resize` (text layers are data, not baked pixels) |
| Marketing | Product hero shots, camera moves (push in, crane, whip pan, orbit, macro glide, light sweep, liquid, particles) | GAP | `formats.json` `shot_vocabulary`; Blender recipes in `studio/blender/RECIPES.md`; flat versions in code |
| Marketing | Static product and ad images (benefits, before/after, specs, three reasons, myth/fact, unboxing) | PART | carousel kit and `kit cover`; planned: `static-post` shot vocabulary as code |
| UGC | Creator-style product review, physical-product tutorial, unboxing, try-on | PART | `ugc` format; hands-on and screen-demo UGC is code plus the owner's own footage; a generated creator is an optional labelled connector; the kit never fakes a person |
| UGC | UGC series, ready to post | PART | `kit plan` for a series, `docs/auto-post.md` for the publisher |
| Production | Short drama / series from a script | GAP | `series` fields exist; no cast or scene generator by design (code styles `anime`, `toon-world`, `comic` cover animated series) |
| Production | Editing room: edit shot by shot on a timeline | PART | `visual-plan.json` is the timeline; planned `kit retime` to move a cut or a beat and rebuild |
| Production | Sound design, redub, dub into other languages | PART | `kit soundplan` + real-sound step; `reel.json` `language`; no lip-sync dubbing of footage |
| Production | Footage VFX: composites, object removal, aura edits, upscale | GAP | footage work is outside a code-rendered kit; optional connector only |
| Production | Vectors in Illustrator, image clean-up in Photoshop, Adobe connector | PART | `suggestions.json` lists the Adobe connector |
| Blender | Model and render in Blender; build 3D scenes; cartoon (toon) materials; render animations | PART | `/blender-shot`, `playbook/ideas-3d.md`, Blender MCP; planned recipe library `studio/blender/RECIPES.md` and `kit blender-fit` (when to use Blender, when not) |
| Blender | Simulations (Houdini-style: flower growth, fluids) | GAP | Blender physics recipes (fluid, particles, cloth) for the hero shot only |
| Games / 3D | 3D scene builder, GLB models, game-like worlds | PART | styles `pixel-world`, `tiny-cube-world`, `depth` |

## What this map drives
1. `kit format` picks the format (what the reel is for); `kit pick` picks the style (how it looks); `kit blender-fit` says per shot where Blender earns its place.
2. Every GAP above is a queue item. The kit lists them itself: `kit gaps` (planned) reads this table and the feedback in `brand/learnings.md`.
3. Nothing here needs an outside service. Where a capability needs real footage or a real person, the map says so, and the kit asks for the footage once, at the start, never mid-build.
