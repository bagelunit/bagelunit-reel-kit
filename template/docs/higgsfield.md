# Higgsfield with the kit (optional, rarely needed)

The kit makes reels from code: every style draws its own pictures, deterministically, with no per-clip model cost, and that is what a reel is built on. Do not plan a reel around generated video. Higgsfield is an optional extra for the rare shot you can neither film nor draw from code: a short atmosphere clip, a still, a cover background. The kit works without it. This page says what it can do, which model to reach for, what things cost, and the rules that keep a reel honest. Prices and models change: read them from the service (`models_explore`, `estimate_video_cost`, `estimate_image_cost`) before every job, and treat the numbers below as examples read on 2026-12-02 on one account.

## Two ways to connect

- **The Claude connector** (Settings, Connectors, Higgsfield, sign in yourself). Claude then has the Higgsfield tools: browse models, quote a price, generate, wait for the job, show the result.
- **The command line** (from Higgsfield's own page): `npm i -g @higgsfield/cli`, `higgsfield auth login`, `npx skills add higgsfield-ai/skills`. You sign in yourself; the kit never touches your password or key.

Check the plan, credits and commercial-use terms on higgsfield.ai first. The kit never reads or stores a Higgsfield credential.

## What it can do that matters for reels

| Job | Model to reach for (check `models_explore`) | Notes |
|---|---|---|
| A 4 to 5 second vertical clip from text | `seedance_2_5` (default video), `generate_audio: false` | The kit's own voice and sound carry the audio. Ask for `aspect_ratio: "9:16"`. `draft: true` makes a 480p preview you can finalize later. |
| A clip from a still you control | `seedance_2_5` with `start_image`, or `cinematic_studio_video_4_0` | Best for animating your own picture, so the subject stays yours. |
| A still, a cover background, a diagram | `gpt_image_2_6` (default image), `nano_banana_pro` for diagrams, `recraft_v4_1` for vector icons | `2k`, `9:16` for a cover. Text in generated images is unreliable: put titles on in the kit, never in the picture. |
| A consistent cartoon character | `nano_banana_2` (new illustrated character), `seedream_5_5` (character sheet, edits) | Then animate the character in code or with a start image. |
| Upscale | the upscale tools | Up to 4K. |
| A reframed or extended clip | `reframe`, `seedance_2_5` video extension | Cheaper than a new generation. |
| Read a finished reel | video analysis and the virality predictor | Optional extra signals next to `/reel-review` and `/reel-predict`. They do not replace them. |

## Examples of price (one account, Ultra plan, read 2026-12-02)

| Job | Credits |
|---|---|
| `seedance_2_5`, 5 s, 9:16, 720p, no audio | 35 |
| the same at 1080p | 80 |
| `gpt_image_2_6`, 2k still | 1.25 |

## The money rule

Every paid job is quoted first (`estimate_video_cost` or `estimate_image_cost` is free) and the quote is shown with the job. The owner sets one ceiling per reel in `brand.json` > `tools.higgsfield.budget_per_reel` (credits; empty means ask before every job). A job that fits under what is left of the ceiling goes ahead after its quote is shown; anything over it, a bigger job than the one quoted, or a re-run of a rejected shot, waits for a yes to that exact job. Each shot records its cost in its licensed-assets note (`credits: 35`) and in the reel's ledger (`kit spend <reel> add`, then `kit spend <reel> check` prints GO or ASK against the ceiling, and `kit connectors <reel>` shows the spend with the planned shots). Never top up credits, change a plan or turn on auto-refill: those stay with the owner.

## Rules that keep it honest (the reel fails review without them)

1. Label every shot that re-creates something that did not happen on camera ("AI-generated re-creation") and record it (`/generated-shots`).
2. A generated shot never carries the claim, the proof or the payoff.
3. No real person, no lookalike, no one's voice. No other company's logo or product.
4. Do not recreate another creator's video. The Genjutsu, Katana and ad-recreation tools remake a reference video's motion and structure: the kit's rule is that you copy a formula, never a video, so these stay off for reels made with the kit.
5. Check the provider's terms for commercial use on your plan.
