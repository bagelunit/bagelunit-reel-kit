# Suggested tools (we use them; none are required)

Only connectors the kit is actually tied into are listed here: each one is used by a kit command, tool or document (`kit suggest <id>` shows which). Every one has two paths:

| Job | With a connector | Without |
|---|---|---|
| Voice | ElevenLabs, or another voice service | the free built-in voice, or your own recording |
| Music and effects | Uppbeat, Epidemic Sound (recorded with `kit licensed add`) | no music, the kit's own effects |
| 3D shots | Blender (`/blender-shot`, `kit blender`) | every shot drawn from code |
| Generated shots | Higgsfield or another generator (`/generated-shots`, quoted first, `kit spend`) | code shots and Blender |
| Covers and graphics | Canva, Adobe Firefly or Express (or any design tool) | the kit's own cover, or a Blender still |
| Footage you filmed | ffmpeg-skill, claude-shorts (open-source, you install) | your editor, the kit's own ffmpeg steps |
| Motion design | HyperFrames, motion-skills (open-source, you install) | the kit's own styles, shot vocabulary and Blender recipes |
| Research | Apify | files and transcripts you supply, Meta's official API |
| Posting, numbers, DMs | Meta, Cloudflare, Telegram, ManyChat, YouTube, TikTok | the posting card, `brand/insights.csv`, a save ask |

`kit connectors` shows the same two paths for every stage of a reel and which path you are on.

Everything in the kit works with the kit's own parts. These outside tools are ones we use ourselves and suggest. You can use them, use others that do the same job, or use none. Anything you connect is your choice and your account. Before you use any of them, check the tool's own site for its current price, plan and licence terms: this page does not state any.

## How the kit prompts you

The kit does not wait for you to find these tools. It shows them and asks, and every question is a clickable question block, never a typed guess:

- **Once at setup.** `/brand-setup` ends with "Show me optional tools that improve results", "Later" or "No, pure code is fine". Yes runs `/suggested-tools`.
- **`/suggested-tools`** shows the list, asks one question per group (voice, music and effects, 3D, generated video, design: "do you have any of these?", with "I have none of these" and room to type what else you use), saves your answers, and walks you through connecting each tool you have. For each tool you do not have it says once what it would add, with an example, and never pushes.
- **`kit suggest`** any time: the list with each tool's status (connected, not connected, dismissed) and what it adds; `kit suggest <id>` for one tool's example and connect steps; `kit suggest --have elevenlabs,uppbeat`, `--none` or `--other "my tool"` to record what you have; `kit suggest --dismiss <id>` (or a group such as `design`) to stop hearing about one, `--undismiss <id>` to bring it back; `--json` for Claude.
- **One-line tips.** At the step where a tool would help (starting a reel, the cover, the sound and export, a render, the voice) the kit may print one short line on stderr, for example "Tip: Uppbeat or Epidemic Sound could supply a licensed music bed that ducks under your voice, recorded with its licence (kit suggest uppbeat). Dismiss: kit suggest --dismiss music-and-effects". At most one tip per command, a tool at most once a week, only for a tool you do not have, have not declared and have not dismissed. A tip never changes what a command does or prints on its normal output. Turn them off with `tools.tips: false` in `brand/brand.json`, `BAGELUNIT_NO_TIPS=1`, or `--no-tips` on a command.
- **`kit checkup`** ends with what the kit does on its own code and which optional upgrades you could add, by name.

What it checks and what it saves: whether a program (such as `blender`) is on your computer, whether an app is installed, whether a key file exists (it never opens it), whether a connector is listed by `claude mcp list` (skipped if that command is not there), and what you told it. Your answers go in `brand/brand.json` under `tools`, and the tip timestamps in `brand/.tips.json`. Nothing is sent anywhere.

Three ways a tool joins the kit:

- **By hand.** You make or download a file in the tool, then record it with `kit licensed add` (see `/licensed-assets`). The kit stores the file's hash and where it came from.
- **A connector.** If you have the tool's connector in Claude, Claude can search or generate through it for you, and you still record the result the same way.
- **An API key.** A few tools take a key. Claude makes the empty file the kit names, opens it, and you paste the key yourself. Never paste a key into the chat.

Other tools work the same way. If you prefer a different voice, music, 3D, image or video tool, download from it and record it with `kit licensed add`, and give the source and plan so the licence can be shown later.

## Voice: ElevenLabs

- **For:** the voice-over of a reel.
- **Connects:** an API key in `~/.config/bagelunit-reels/elevenlabs.key` (see `SETUP.md`).
- **Check:** that your plan allows commercial use, and that any cloned voice is your own or you have written permission.

## Music and sound effects: Uppbeat, Epidemic Sound

- **For:** a music bed under the voice and sound effects.
- **Connects:** by hand (download the file, then `kit licensed add <file> --type music|sfx ...`). Epidemic Sound also has a Claude connector if you have it. Uppbeat has no API.
- **Check:** your plan covers the channel you post on (for YouTube Shorts, also the safelist step), and write down the credit line the site asks for. See `/licensed-assets`.

## 3D: Blender

- **For:** a product, a label, a phone mock-up or a 3D title as a short transparent clip, or a still for a cover.
- **Connects:** Blender is free (blender.org). The kit's `/blender-shot` runs it from the command line. The Blender Lab MCP is optional: it lets Claude open a `.blend` and take screenshots, and the scripts do not need it.
- **Check:** models, textures and fonts you bring in carry their own licences; keep them in your brand folder and record them.

## Generated shots: Higgsfield, or any provider

- **For:** a short atmosphere or b-roll shot, or a still, that you could not film.
- **Connects:** make it in the tool (or through your connector), download it, then `kit licensed add <file> --type generated-video|generated-image --tool "..."`. See `/generated-shots`.
- **Check:** the provider's terms for commercial use and for what you may show; always label a re-creation as generated on screen; generated shots never carry the story and never show a real person.

## Open-source skills we reference: ffmpeg-skill, HyperFrames, motion-skills and more

These are public GitHub projects. The kit points to them and never copies or bundles their code. Each one was checked for licence, activity and fit before it was listed, and `kit suggest <id>` shows its repo, licence, stars and last push as read on 2026-12-03.

| Tool | What it adds | Licence |
|---|---|---|
| ffmpeg-skill (kajisho5) | edits for footage you filmed: cuts, silence removal, captions, reframe, loudness, delivery checks | MIT |
| HyperFrames (HeyGen) | HTML-to-video blocks and a second renderer for motion design | Apache-2.0 |
| motion-skills (iart-ai) | 56 motion-design skills in 19 packs; install one pack | MIT |
| motion-graphics-skills (charlie947) | a motion brief writer (optional) | MIT |
| claude-shorts (AgriciDaniel) | a long recording into vertical shorts (optional, less active) | MIT |
| yt-dlp | fetch a video you name, for analysis | Unlicense |

Rules: you run the install yourself after reading the code (third-party code runs with Claude's permissions), and the kit works the same without any of them. Judged and not listed: vargHQ/skills (small, tied to paid models), the Three.js skill packs (tiny; the Depth style already uses three), the awesome lists (directories, the largest has no licence), MotionClone (heavy model downloads, and it clones another video's motion), and Ghost Editor (deprecated).

## Posting, numbers and DMs: Meta, Cloudflare, Telegram, ManyChat, YouTube, TikTok

These are the accounts and tools the kit publisher and dashboard are built around, so they are the ones it can connect for you. Each has a path with it and a path without it (see the table above).

- **Instagram, Facebook Page and Threads (Meta):** your real numbers read for you and matched to each reel, and scheduled posting. Connects with a Meta developer app (`docs/connect.md` steps 1 to 4). Without it: type each reel's numbers into `brand/insights.csv` and post by hand.
- **Cloudflare:** hosts the publisher so an approved reel posts at the time you chose, and puts the dashboard online. Without it: the posting card and a local dashboard file.
- **Telegram:** a daily summary on your phone. Without it: open the dashboard on your computer.
- **ManyChat:** the comment-keyword-to-DM automation the kit is set up for (`docs/auto-reply.md`). Test it from a second account before the kit puts a keyword in a reel. Without it: end on a save or follow ask.
- **YouTube Shorts and TikTok:** the same approved reel through the publisher. Platform review rules apply. Without them: upload the mp4 by hand.

## Covers and graphics: Canva, Adobe Firefly, Adobe Express (or any design tool)

- **For:** a cover or thumbnail image, a graphic, a background plate.
- **Connects:** by hand (export a JPG or PNG into your brand folder), or through the Canva connector or the Adobe connector for Claude if you have one. Then `kit cover --image <file>`. See `/thumbnail-design`. Any other design tool works the same way, and Blender can render a 3D still for it (`/blender-shot`).
- **Check:** the licence of any stock or template element you use, and the platform's rules on generated images. No other brand's logos, no real people.

## Editing finish: any editor

- **For:** a final touch in the editor you like (colour, a transition, a cut).
- **Connects:** export an mp4 and put it in the reel folder.
- **Check:** a file finished by hand is a new file: run `kit gate <reel> hash` and the checks again, and it goes back through Gate C. The review line names the exact file reviewed.

## Research and growth: already in the kit

No outside account is needed for these. `/account-audit`, `/comment-mining`, `/hook-mining`, `/reel-analyzer`, `/analytics-readout` and the content calendar's competitor board read your own numbers and public pages. `kit licensed check <reel>` and `python3 ~/.claude/skills/bagelunit-reels/tools/mixcheck.py <reel>` check your files without any outside tool.

## Research and competitors: Apify

**What it is for:** reading other accounts' recent reels (views, likes, comments, personal accounts too) for `/account-audit` and the dashboard's competitors section, where Meta's own API shows only business and creator accounts.

**How it connects:** make an Apify account, create an API token, and save it alone on one line in `~/.config/bagelunit-reels/apify.key` (Claude makes the empty file and opens it; you paste the token yourself, never in the chat). Then set `autopilot.scrape` to `true` in `brand/brand.json`, which is your yes to paid reads.

**What to check:** Apify's current plan, free credit and usage terms (check the site), and the terms of the platform you read from. The kit prints the estimated cost first, logs it in `brand/spend.csv`, and never runs a paid read on a schedule. Meta's official API and your own export files need no Apify at all, and stay the first choice. Other scrapers work the same way: put their data in a file the kit can read.
