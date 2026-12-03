---
name: canva-design
description: >
  Designs a cover, thumbnail, slide or ad image in Canva through the Canva connector, exports it itself, downloads it into the reel folder,
  checks it with the kit and puts it on the reel, then looks at the crop check and redoes the design until the words sit inside the safe area.
  Use on /canva-design, from /thumbnail-design when the Canva connector is connected, or when a reel or an ad needs a designed picture.
  It never asks the owner to click, export or upload anything. Without the connector it says so once and falls back to the kit's own cover.
user-invokable: true
argument-hint: "[cover | slide | ad-4x5 | ad-1x1] [the words]"
metadata:
  author: BagelUnit
  version: "1.0.0"
  category: content
---

# Canva design: make it, export it, import it, check it, redo it

Inputs: the reel folder and, for a cover, `/cover-thumbnail-brief` (or the words in the request). Outputs: `build/canva/<kind>-<n>.png`, the provenance in `build/canva.json`, and for a cover `out/cover.jpg` with `build/cover-crops.jpg`. Next step: `/caption-and-hashtags`, then `/reel-review`.

The Canva tools belong to Claude's own connector (names like `mcp__claude_ai_Canva__create-design`). If they are not there, say so in one line, run `kit cover <reel>` (the kit's own cover) and stop: the reel never depends on Canva. Otherwise run all of it yourself. Do not ask the owner to open Canva, export, download or upload.

## 1. The brief (the kit writes it)
`kit canva brief reels/<slug> --kind cover` (kinds: `cover`, `slide`, `ad-4x5`, `ad-1x1`; `--text "line one|line two"` for the words). It writes `build/canva-brief.md` with the Canva format and exact pixel size, the safe area, the brand colours, fonts and handle, the words, and the rules. Use only cleared facts in the words (`brand/facts.md`).

## 2. The brand kit (decided once, never asked again)
- `brand/brand.json` `tools.canva.on_brand` is true and `tools.canva.brand_kit_id` is set: pass that `brand_kit_id` to `create-design`.
- Not set yet: call `list-brand-kits` once. If exactly one kit's name matches the brand (its `name` in `brand.json`), save its id in `tools.canva.brand_kit_id` with `on_brand: true` (that is a settings change in the brand's own file; tell the owner in your final summary). If none matches, do NOT apply another company's or client's kit: leave `on_brand` false and describe the brand colours and fonts in the brief by name.

## 3. Make it
1. `create-design` with `brief` = the brief's Words and Brand parts as plain sentences, `format` = the exact Canva format name in the brief (for a 9:16 cover "Instagram Story (1080 x 1920 px, vertical)"), and `brand_kit_id` when set. State the strict layout: every word between the safe-area lines with a margin of 40 px inside them.
2. It returns a `job_id` and `continuation_token`. Wait `polling_policy.wait_seconds`, then `get-create-design-async-job` with both; repeat with the new token until `status` is `completed` (first poll after 15 s, then about 10 s each). Never poll sooner. The result has `design.id` (11 characters starting with D) and a link.
3. `get-export-formats` with the `design_id` (png must be listed), then `export-design` with `format` `{ "type": "png", "width": <w>, "height": <h>, "export_quality": "regular", "lossless": true }` using the exact size from the brief. It returns a signed `urls[0]`.

## 4. Download and import
- Download the URL into the reel folder (the file is the owner's own export): `mkdir -p reels/<slug>/build/canva-inbox && curl -fsSL -o reels/<slug>/build/canva-inbox/<kind>-export.png '<url>'`. The URL is signed and temporary: use it at once and do not write it into any file.
- `kit canva import reels/<slug> --file reels/<slug>/build/canva-inbox/<kind>-export.png --kind <kind> --design-id <id> --url <the design link>`. It refuses a wrong size, a blank picture, a file over 8 MB or something that is not an image, and says why; fix that and export again. For a cover it also runs `kit cover --image` and writes `build/cover-crops.jpg`.

## 5. Look, and redo until it is right (up to 3 rounds, no asking)
Read `build/cover-crops.jpg` with the image reader. Grey = outside what the profile grid shows, the white box = the profile grid crop (middle 3:4), the yellow box = a feed post. Every word must sit inside the white box. Check also: the biggest line is readable at thumbnail size, spelling is exact, one accent colour, nothing from another brand, no stray text, the handle readable. If anything fails, tighten the layout sentence in the brief (move the content lower, higher or smaller, with exact pixel lines), `create-design` again, export and import again (a new `cover-<n>` file; the latest is the one on the reel). Keep the best round. After 3 rounds, keep the best one and say in the final summary what is still off.

## 5b. Refine in place: add or fix anything you see (edit-design)
Looking at the crop check and the picture, you may notice something to add or fix: a handle or tag outside the safe area, a missing accent, a word that needs a bigger size or a better colour, a small badge ("SAVE THIS", an episode tag, a number), a stray element to remove. Use Canva's editing mode on the design you made in this flow; do not recreate it for a small change. It is faster and keeps everything else exactly as it was.
1. `read-design` with the `design_id`, `open_transaction: true`, `filter.fields: ["design_content", "thumbnails"]`. It returns a `transaction_id` and every element with its `locator_id`, position, size, text, colour and font (the headline, the plates, the handle and the illustration are separate elements).
2. `edit-design` with the `transaction_id`, `page_index: 1`, `finalize: "keep_open"` and `operations`. Useful operations: `position_element` (top and left in px), `resize_element`, `replace_text`, `find_and_replace_text`, `format_text` (font size, colour, weight, alignment), `recolor_element`, `add_text` (page_id, text, top, left, width), `insert_shape` (an SVG path), `update_fill` / `insert_fill` (an image asset), `delete_element`, `rotate_element`, `layer_element`, `update_opacity`, `group_elements`, `add_page`. Apply one change at a time (or a small related set).
3. Every edit comes back as "unverified": compare the before-thumbnail with the after-thumbnail it returns, and read the returned `document` to confirm the element values. If something else moved or it looks worse, call `edit-design` with `finalize: "cancel"` (nothing is saved) and try a different change.
4. When the change is right, `edit-design` with `finalize: "commit"` and no operations (this saves it for good). Then export, download and `kit canva import ... --note "moved the handle into the safe area"` as in step 3 and 4, and look at the crop check again.
5. Only edit a design that this flow made, or one the owner named in the request. Never edit another design in the account. For a design you did not make, create a new one with `create-design` and `references: [<their design id>]` so the original stays as it was. Add only wording that is in the brief or cleared facts; a tag such as "EP 2" comes from `reel.json` series fields. Never commit an edit that fails the crop check, and never leave an open transaction behind.

## 6. Finish
- Record any third-party element: a stock photo, illustration or template element inside a Canva design follows Canva's content licence for the owner's plan. If the design used one, `kit licensed add` it (the registry notes its source and plan) before the cover goes to Gate C.
- Tell the owner in the summary: the design link, which file is on the reel, the brand kit used (or none), what you edited in place and why, and any round that did not pass.

## Rules
- Words are exactly the brief's. Never invent numbers, claims, customer names or quotes.
- No other brand's logos or kit, no real people, and label AI-generated pictures where the platform requires it.
- Never put a token, a signed URL or an account detail in a file or in the chat summary.
- The same flow makes slides and ad images: change `--kind`, keep the export size exact (4:5 is 1080 x 1350, 1:1 is 1080 x 1080).
