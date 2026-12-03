# BagelUnit Reel Kit commands

Every command in the kit (version 1.4.0) and what it does. Also as a [PDF](docs/commands.pdf) and a [spreadsheet](docs/commands.csv) (opens in Excel).

Most of the time you only need four: `/brand-setup`, `/bagelunit-reels` with your topic, `/analytics-readout` with your numbers, and `/kit-update`.

## Get started (once per computer)

Type these in a terminal in the kit folder, or ask Claude Code there to run them.

| Command | What it does |
|---|---|
| `bash setup/install.sh` | Installs the kit on a Mac or Linux computer: checks the programs it needs, installs the reel engine, the sound library and the plugins. Safe to run again; run it after every kit update. |
| `node setup/install.mjs` | The same installer, for Windows (it works on every system). |
| `/brand-setup` | The first command after installing: makes your brand's own folder (named <brand>-reels) and asks about your brand. |
| `node setup/new-brand.mjs <folder>` | Makes a new brand folder from the command line, for example ~/Reels/acme (it becomes acme-reels). |
| `node setup/sync-template.mjs <brand folder>` | Shows what a kit update would change in a brand folder (replaced, merged, conflicts); add --apply to do it. Your edits to kit files are merged, not lost. /kit-update does this for you. |

## Set up and keep up to date

Type these in Claude Code inside a brand folder.

| Command | What it does |
|---|---|
| `/brand-setup` | Sets up the brand (name, handle, colours, logo, fonts, presenter, voice, call to action) or changes it later. |
| `/sticker-host` | Makes your sticker host, a cartoon of you or your mascot for Print reels: a base pose from one photo, then a starter 10, then any pose a reel needs (new, add <pose>, check <reel>, status). |
| `/logo-library` | Adds and checks the logos and app icons your reels show: finds the brand's own artwork (it asks before downloading anything), records the rights, puts the SVG in a reel, and blocks posting a reel whose logos are not approved. The kit ships no logos. |
| `/suggested-tools` | Shows the optional outside tools (voice, music, 3D, generated video, design), asks which you have as clickable questions (with "none of these"), saves your answers, and walks you through connecting each one. None are required. |
| `/generated-shots` | Makes and records an AI-generated shot for a reel with any tool (Higgsfield is one we suggest): labelled on screen, used by asset id, never carrying the story. |
| `/radar` | The content format radar flow: scan the tracked accounts, tag each winner format and hook in your own words, pick the gap that wins while few use it, brief the hook and script stages, post as a trial and read it after 72 hours. |
| `/canva-design` | With the Canva connector, Claude designs a cover, slide or ad image itself, exports it at the exact size, downloads it into the reel folder, imports it with kit canva import, checks the crop and redoes it, and can edit it in place (add text or shapes, move, recolour, resize). The brand kit is the owner's one standing choice in brand.json. |
| `/thumbnail-design` | Takes a cover brief to Canva, Adobe or a Blender still (any tool works), saves the picture in the brand folder and puts it on the reel with kit cover --image. |
| `/licensed-assets` | Records music, sound effects, stock video, motion graphics and LUTs you downloaded by hand from any source, such as Uppbeat (the kit ships none), says what each does in a reel, and checks them before Gate C. Nothing licensed is ever committed. |
| `/kit-update` | Checks for a newer kit, shows what changed, updates this folder without touching your brand or reels (your edits to kit files are merged in, conflicts are left beside the file as .kit-new), and updates the engine too. |

## Instagram skills (research, writing, planning)

Ready-made Instagram skills in every brand folder.

| Command | What it does |
|---|---|
| `/ig-audit` | Post-mortem on what you posted: which reels worked, why, and what to stop making. |
| `/ig-caption` | Writes the Instagram caption (first line, body, one ask, search terms, hashtags) and lints it. |
| `/ig-carousel` | Builds a carousel: the cover, slide-by-slide copy and the 1080x1350 files. |
| `/ig-comment` | Writes comments on other people's posts that read as a person with an opinion. |
| `/ig-dm` | Writes DMs that get replies: keyword delivery, first message, collab pitch and follow-ups. |
| `/ig-human` | Strips the machine fingerprint out of a draft (dashes, AI words) and scores how human it reads. |
| `/ig-plan` | Builds the week: what to post, which format, when, and who to engage with. |
| `/ig-profile` | Scores an Instagram profile out of 100 and rewrites the parts that lose points. |
| `/ig-reel` | Writes a reel from a raw idea: hook options off 26 formulas, script, on-screen text and a timed beat sheet. |
| `/ig-repurpose` | Turns one long asset (video, podcast, newsletter, call) into a week of reels and carousels. |
| `/ig-reply` | Drafts replies to the comments under your own posts, worth-answering first. |
| `/ig-story` | Writes the day's Stories: the frame-by-frame sequence and the one that moves people to DMs. |
| `/ig-viral` | Finds the reels working in your niche, ranks them by how far each beat its own account, and builds a swipe file. |

## Make a reel

The main command, plus the steps it uses. Claude picks the right one; you can also type it.

| Command | What it does |
|---|---|
| `/bagelunit-reels` | Makes a reel: type it with your topic. Script, voice, animated shots, self-checks and the final mp4, with three approvals on the way. |
| `/viral-hook-writer` | Writes hooks (the first 1 to 3 seconds) for a reel. |
| `/hook-mining` | Makes new hooks from a file of hooks that already worked, keeping what made them work. |
| `/ab-hook-tester` | A/B tests a reel's hook: two clearly different versions, each approved, posted as Instagram trial reels, compared on one number; add record to save the winner. |
| `/blender-shot` | Makes a short 3D shot in Blender for a reel, of anything (a product, a box or can with a label, a phone showing a screen capture, 3D text, a model): writes it from a brief, renders one still, looks at it, fixes it, then renders a transparent clip to place over the reel. Needs Blender (optional). |
| `/script-research` | Researches a reel's topic before the script: the viewer's questions, then sources (your cleared facts, official pages, then reputable press), each claim saved with its page, the date read and a quote of 25 words at most. Ends with an evidence pack for /script-plan and facts.md rows for you to clear. |
| `/script-plan` | Plans a script before it is written: one viewer, one promise, and a beat outline where every promise has a payoff and every list item a so-what. Checks the outline by code. Writes no script. |
| `/script-coldread` | A fresh reader who hears only the spoken words says what the reel is about, who it is for, what to do, what it promised and whether it delivered, and which lines made no sense. |
| `/script-score` | Scores a script out of 100 in a fresh context that did not write it. The bar is 80 on retention: hook 25, open loop and payoff 20, pace 15, payoff 15, one viewer 10, clear aloud 10, call to action 5. The human score is a floor (default 70), and the fact check is a hard pass or fail. Records the line Gate A reads. Run kit score first. |
| `/reel-scripter` | Turns an idea or a hook into a full 30 to 45 second script. |
| `/reel-builder` | Turns an idea into a ready-to-shoot plan (lines, on-screen text, scenes), without rendering. |
| `/humanizer` | Rewrites a script, caption or reply so it sounds like you, not like AI, and checks the brand's banned words. |

## Check before you post

Run on every reel; Claude runs them at the approvals.

| Command | What it does |
|---|---|
| `/reel-factcheck` | Checks every claim against its source, before the voice is made and again on the final. |
| `/reel-review` | Reviews a draft or final against the kit's quality bar and writes a one-line verdict. |
| `/reel-predict` | Measures a reel and, once 8 or more posted reels have numbers, estimates where viewers may drop off. |

## Finish and post

| Command | What it does |
|---|---|
| `/caption-and-hashtags` | Writes the caption in three blocks: the caption, up to 5 hashtags picked from what has worked for you, and a line of search keywords. Uses only cleared facts. |
| `/make-reel` | One line in, a finished reel out: research, three script drafts with the best kept, the paid voice, plan, scenes, sound, every check, both reviews, then one honest card. No questions on the way; it never posts and never records Gate C. |
| `/reel-loop` | The self-improving loop: reads what your trial reels did (skip rate, watch time), says what to change, makes the next reel from it and takes it to you for approval, until one breaks out. Never posts by itself. |
| `/cover-thumbnail-brief` | Writes the cover text and the brief for a cover that stops the scroll. |
| `/reel-repurpose` | Turns an approved reel into its TikTok and YouTube Shorts versions (captions, titles, a check of where each app's buttons sit), a carousel and a blog post. |
| `/reel-posting` | Gets an approved reel posted: a posting card for posting by hand, or scheduling it through the kit's publisher on Instagram, your Facebook Page, Threads, YouTube Shorts and TikTok (dry run first), and setting that up step by step. |
| `/db` | Opens your dashboard in the browser, redrawn from your files first. Add refresh to pull your account numbers first, or live to watch it on your Wi-Fi as it changes. Posts nothing. |
| `/content-calendar` | Your content calendar and dashboard: every reel from idea to posted, what needs you, the four agents, followers and trends. Add plan to fill the next weeks, days to set your posting days and times (any number a day), how-often for a suggestion of how often to post from accounts like yours, what you can keep up and your own numbers, best-times for the hours to post at (from your own posts, when your audience is online and, as weak evidence, the winners of the accounts you track; it moves the times in the plan on your yes), competitors to track other accounts (what they post, what beats their own normal, what the winners share), ideas for post ideas drawn from what is working for them, watch for a section on the news pages, release notes or changelogs you follow (watch add to pick them, watch rename to give it your own name), host to view it on your Wi-Fi or online (Netlify suggested), connect instagram, connect facebook or connect threads for your numbers on each, connect telegram for a phone summary, auto to refresh by itself, all for every brand on one page. Posts nothing. |

## Research and plan

| Command | What it does |
|---|---|
| `/comment-mining` | Reads your comments and DMs for the questions and words your audience uses, and turns them into ideas. |
| `/reel-sources` | Finds reference material: what people in your niche ask, reels to study, the top posts for a hashtag (Meta's API), and a reel downloaded for study. |
| `/account-audit` | Finds the reels that beat an account's own median (yours or a competitor's), by arithmetic. Reads competitors through Meta's official API when Instagram is connected with Unified Login. |
| `/reel-analyzer` | Breaks down a reel you supply: hook, structure, pacing and visuals. |
| `/going-viral` | The strategy: pick the goal, the emotion behind it, then the hook and the angle. |
| `/virality` | Plans or reviews a reel so it gets watched, or explains why a post flopped. |

## After posting

| Command | What it does |
|---|---|
| `/analytics-readout` | Type it with your numbers a day or more after posting: adds them to brand/insights.csv and says in plain words what to make more of. |
| `/comment-responder` | Lists the comments and DMs waiting for you and answers, hides or sends a private reply, one at a time after your yes. Also sets up an automatic keyword reply in your publisher, off until tested. |
| `/content-factory` | The opt-in autopilot that runs the whole loop, one reel at a time, only as far as your permissions allow. |

## Engine commands (Claude runs these for you)

`node ~/.claude/skills/bagelunit-reels/tools/kit.mjs <command> reels/<slug>`

| Command | What it does |
|---|---|
| `kit styles` | Lists every bagelunit style (23: Print, 3D, Talking head and 20 more) with what each is for; with a style name, its details. |
| `/visual-plan` | Plans what the viewer sees on every word before code: concept card, a card per shot, the tool per shot, kit plan check until PASS, the animatic, Gate B, then the code stubs. |
| `kit verify` | One command, one verdict for a built reel: every check for its style kind in one table (render freshness, plan check, pace, effort, lint, scene check, trace, motion, text, frozen, black, and spec, loudness and sync on a final), the first fix and its re-check command. Writes build/verify.json. |
| `kit soundplan` | Turns the sound lines of the visual plan ("pop @ten", "whoosh @cut", "stamp @mistakes -3") into cues on those words, checks them (known names, the word is spoken in that shot, a hit in the first 1.5 s, big hits not too close, no empty stretches) and writes build/sfx.plan.json, which the sound step adds to the engine's cues. Writes build/soundplan.json. |
| `kit format` | What the reel is for: organic explainer, paid ad, UGC-style, product promo, motion design or static post. Picks the format from the brief, prints the section timeline for the length with each section's job, the rules, the compliance notes, and what builds it in code, in Blender or needs from outside. Writes format-brief.md for a reel. |
| `kit radar` | The content format radar: scores each reel of the accounts you track against its own account median (2 times a winner, 5 times a breakout), sorts the winners by format, shows the formats that win while few accounts use them, and writes a brief for the hook and script stages. Reads brand/research only; never calls anything or posts. |
| `kit blender` | A Blender shot for a visual-plan shot with tool blender, staged so nothing expensive runs before you look: plan (each beat word mapped to a clip frame, the render time measured on one test frame), clay (grey clay still), still (colour), test (one full frame, timed), render (RGBA frames and a clip, then check), check (frame count, none missing, black or too dark, transparent background, safe area, edges, every beat within 1 frame of its word). --cut wide renders the same scene as a 16:9 cut. Local Blender only; never downloads anything. |
| `kit blender-fit` | Which shots of the visual plan earn Blender and which stay code: BLENDER (a physical hero that must turn, refract, splash, burst or come apart), CODE (text, UI, charts, diagrams, lists, maps, anything that must stay sharp and editable) or EITHER, with reasons, warnings and a suggested recipe. --apply sets only high-confidence shots the author left alone and keeps visual-plan.json.bak. |
| `kit canva` | The kit side of the Canva connector. brief writes the exact Canva format, pixel size, safe area, brand and words; import validates the exported file (exact size, not blank, under 8 MB), copies it into build/canva/, records its provenance and for a cover runs kit cover --image; status lists what is on record. Claude designs and exports in Canva itself with the canva-design skill. |
| `kit variants` | The hook multiplier: 2 to 5 openings over one ad body, each a sibling reel with only the opening sentences changed, ranked in variants.md (hook score, ladder rungs, near duplicates, a body that no longer follows its hook). Never voices or renders, never overwrites. |
| `kit resize` | The ad resizer: a 4:5 or 1:1 placement is a crop of the 9:16 final. Says which shots and texts the crop would cut and where to build them; --declare adds the placement to reel.json so every check holds the shots to it; --render cuts the file. Writes resize-report.md. |
| `kit localize` | The ad localizer: prepare makes a sibling reel in another language with a translation brief (protected items, counts, cues, length budget, glyphs); check compares the translation against the rules. It never translates. |
| `kit look` | The visual critic: prepare makes contact sheets and a brief for a fresh image-reading reviewer, record stores the reviewer findings tied to the exact video, status says what is open. kit verify has a look row. |
| `kit look prepare` | The visual critic, step one: contact sheets of every cut, beat and quarter point (build/look/sheet-NN.jpg), objective checks (text contrast, crowding, margins, pops, stutter) and a checklist brief for a fresh image-reading reviewer. |
| `kit look record` | Validates and stores the reviewer findings (severity, category, area, fix) in build/look.json, tied to the exact video; refuses a review of another video. |
| `kit look status` | Whether the current video has a visual review, how many critical, major and minor findings are open, and the first thing to fix. |
| `kit fix candidates` | Best of N drafts instead of one draft rewritten round after round: init makes build/candidates/c1..cN, each draft gets its own cold read and blind judge started together, status scores them all, pick copies the best (script, plan, cold read, judgment) into the reel. |
| `kit fix final` | The final-stage loop: the finished video's mechanical checks (qa, verify, gate_qa, mix, final fact check) plus the fresh review as one work order (build/fix-brief-final.md), a ledger of rounds, PASS at a fresh review of 80 or more, NEXT with the one thing to do, or CONVERGED after 5 rounds or 3 with no gain. Never records Gate C. |
| `kit fix build` | The build-stage self-fixing loop: verify plus the visual review as a work order (build/fix-brief-build.md), snapshots of the shot files, best round kept, PASS, NEXT or CONVERGED (restore-best). Never hands the problem back to the owner. |
| `kit pick` | Which style fits this reel: reads the topic, the script shape, the brand and the format (no face, constant motion) and the brand own numbers, prints the best three of the 23 styles with reasons, which are ruled out and why, and how sure it is. kit start --topic does the same and starts the reel. |
| `kit fix` | The self-fixing script loop: scores the script as it is, writes a work order (build/fix-brief.md) from the weakest criteria, the blind judge's fix and the cold reader's unclear lines, snapshots every round, remembers the best version and names the next step (lint, cold read, blind judge or rewrite). PASS, NEXT or CONVERGED (restore the best and go on after 6 rounds or 3 rounds with no gain). It never hands the problem back to the owner and never uses an owner-only override. |
| `kit connectors` | Which outside tool does which job at each stage (voice, shots, music, covers, research, posting, feedback), or the kit's own code when none is connected. Given a reel: its planned non-code shots against what is connected, and its spend against the brand ceiling. Exit 1 on a problem. |
| `kit spend` | The money ledger of one reel for paid connector jobs: record a quote or a real cost, list them, and check a job against the brand per-reel ceiling (GO or ASK). It never buys anything. Writes build/spend.json. |
| `kit learn` | The feedback loop: joins what each posted reel was made with (hook, style, pace, plan, sound, score) to its numbers in brand/insights.csv and writes brand/learnings.md and learnings.json for the hook, script and plan stages. Says too few to conclude under 8 reels; patterns are hints, never causes. |
| `kit trace` | After a build, checks the video against the visual plan on the words: each beat HIT, EARLY, LATE or MISSED with its offset, a change at every cut, the hook, still stretches per shot, the action in its zone, and how often random moments would hit. PASS needs no error, 70 percent of beats on time and 20 points more than chance. Writes build/trace.json. |
| `kit plan` | The visual plan (reels/<slug>/visual-plan.json). init drafts the shots, word ranges, times, stressed words and the script plan visuals from the voice; you write the creative fields. check runs every rule (coverage, shot length, cards, beats on spoken words, the hook, the ask, the concept, cues, assets, no-face hero, change rate), prints PASS or FAIL and writes build/plan-check.json. scaffold writes code stubs for the style and never overwrites a file. brief writes a builder brief for the shots you name (or --solo for all of them): the shot cards, the hand-off from the shots either side, the names list, the files to write and the check loop. --refresh-times after a re-voice keeps what you wrote. |
| `kit animatic` | Draws the checked visual plan as a wireframe video with your voice, plus a sheet with one still per shot, so you see timing and layout at Gate B. Problems show in red. |
| `kit direct` | Voice direction for a script: lists every marker (*stress*, {pause 0.3}, {slow}..{/slow}, {say "BAY-gul"}Bagel{/say}), flags problems such as an unbalanced marker or too many stressed words, and prints the text each voice provider will be sent. Markers never change the Gate A fingerprint. |
| `kit hook` | Takes a batch of candidate hooks apart and ranks them: the ladder (steps, problem, outcome, time frame), whether the first sentence lands inside 5 seconds, tension, the viewer, weak openers and numbers that are not in your cleared facts. Says the next rung to add. Writes build/hooks.md. |
| `kit start` | Starts a new reel folder in a style (any style from kit styles) with a script and a first custom shot. Only inside a set-up brand folder. |
| `kit host` | Links the brand's sticker host into the reel and names any pose the reel needs that the set does not have (--check). |
| `kit frames` | Takes still frames at chosen moments, plus a contact sheet, to look at before rendering. |
| `kit render` | Renders a half-size draft, or the final 1080x1920 video with --final. |
| `kit pace` | Checks the reel keeps moving and finds still stretches. |
| `kit effort` | Checks the reel was built for this script, not from ready-made pieces. |
| `kit lint` | Checks the shot rules: lengths, cuts on words, rhythm, first-frame motion. |
| `kit qa` | Checks the final file: size, loudness, black or frozen frames, text safe zone, sync. --placement 4:5 or 1:1 checks a placement file (build/qa-4x5.json). |
| `kit budget` | Checks the script fits the ElevenLabs credits left, before Gate A (--left shows just the account). |
| `kit script` | Checks a script makes sense heard once: the announced count against the items (any plural, once the items are numbered), long sentences, jargon, spoken menu paths, loops that must be paid off in this reel or in a named next episode, and seconds from your own pace. Writes build/script-lint.md. |
| `kit score` | Gate A for a draft, with no Claude Code. Give it a script file or a reel folder. It runs the lint, the human floor (default 70), the fact-check structure when facts.md is beside the script, and the retention score (bar 80: hook 25, open loop and payoff 20, pace 15, payoff 15, one viewer 10, clear aloud 10, call to action 5). Prints each check and PASS or FAIL. Exit 1 on fail. Add --json for a machine, --facts <file> to point at facts.md, --seconds 45 for the brief. Almost all of the retention score is measured by code; the judged part (build/script-judgment.json, written by /script-score) can add at most 10 points, needs a quote for each point that really appears in the script and a real cold read, and Gate A scores the reel again and refuses a review line it cannot back up. Writes build/script-score.json. This does not record Gate A: /script-score and /reel-factcheck still do. |
| `kit sources` | Checks a reel's research file (sources.json) and that every number, price, date, product name and superlative in the script rests on a verified source or a cleared fact, never stronger than the source says. pack writes the evidence pack; promote proposes facts.md rows without editing it. |
| `kit facts` | The mechanical half of the fact check, and records the fact-check verdict. |
| `kit present` | The one final card the owner reads before Gate C: the video, which gates were recorded by hand or by autopilot, any override and its reason, scores, verify, visual review, trace, sound cues, spend, files, the format and style with why, and an honest list of what is still under the bar. Writes PRESENT.md and never records a gate. |
| `kit named` | Lists the real names a reel mentions (a tool, a brand, a place, a book, a person), says which are cleared in brand/facts.md and writes a proposed facts row for each that is not. Names show as plain text, never a logo. |
| `kit gaps` | The ranked queue of what to build or fix next: the GAP and PART rows of the capability map, the brand own learnings, and checks that fail in 2 or more reels. --write puts it in brand/gaps.md. |
| `kit gate auto` | With brand.json autopilot.gates on, records Gate A or B itself (labelled AUTOPILOT) when every check passes; with autopilot.overrides on it may also record the script-score override after a converged kit fix loop. Never Gate C, never facts, rights, spend or posting. Off by default. |
| `kit gate` | Records an approval (A, B or C) and checks the final file has not changed since. |
| `kit measure` | Measures a video: cuts, words, loudness, silence, still stretches. |
| `kit calibrate` | Learns from your own Instagram numbers (needs 8 or more reels). |
| `kit predict` | Measured facts, plus a watch-time estimate once calibrated. |
| `kit licensed` | The brand's licensed assets from any source: add records a download (hash, credit, channels; generated-image and generated-video also take --tool, --prompt and an on-screen label that Gate C checks), list shows them, check <reel> verifies every asset a reel uses is recorded and unchanged (Gate C refuses a reel that fails), remove takes one out. |
| `kit sound` | Mixes the voice, effects and music (a licensed music bed is ducked under the voice). |
| `kit export` | Joins picture and sound into the finished mp4 for Instagram. --placement 4:5, 1:1 or all also cuts the feed placements into out/placements/, refused while a text would be cut. |
| `kit scene` | Scenes styles (the 20 that are a list of scenes, for example stick-figure-folk, comic, map, deep-zoom): list them, plan the scenes of a reel, check them, or make a preview voice that needs no key (list, plan, check, stand-in). |
| `kit suggest` | The optional outside tools, none required: the catalog with what each adds, what you have and how to connect it; --have, --none, --other save your answers in brand/brand.json; --dismiss silences a tip. Nothing is sent anywhere. |
| `kit cover` | Renders the reel's cover to out/cover.jpg at Meta's size, plus a sheet showing how it crops in the grid. --image <file> [--fit cover\|contain] builds it from a picture you made (a Blender still, a design from any tool). |
| `kit organize` | Files your reel folders by post date (reels/2026/11 November/November 12/<slug>) or back to reels/<slug>. Shows the moves first; --apply does them. |
| `kit tidy` | Frees disk space in posted reels: removes build files and unapproved exports, keeps the words and the approved video. Shows the list first; --apply deletes. |
| `kit live` | Serves the reel so you can watch it play in a browser. |

## Publisher commands (in a brand folder, after you set it up)

`node publisher/scripts/<script>.mjs`

| Command | What it does |
|---|---|
| `setup.mjs` | Writes the publisher's settings for this brand and prints the steps in order; deploy puts it online (it first counts the cron triggers other workers already use on the Cloudflare account, and tries once more on "This Worker does not exist"); secrets sends the tokens from your token files to Cloudflare without showing them (--dry-run first); subscribe asks Meta to send this account's comments and messages to the publisher, for keyword replies (--dry-run first); --url saves its address; check shows each platform and whether it is live. |
| `schedule.mjs` | Schedules an approved reel on the platforms in brand.json posting.platforms (every connected platform when it is empty; --platforms overrides it for one reel), at --at or, with --from-plan, at the time in the reel's plan.md row (--preview checks without uploading); status lists posts and comment replies; cancel <id> stops one. |
| `pull.mjs` | Brings back what went out: links, errors and automatic replies, for the dashboard and the reel's Posting lines. |
| `carousel.mjs` | An Instagram carousel that goes with a reel (slides in the reel's out/carousel/): files lists them and the checks, approve records the approver's yes with one fingerprint, schedule posts it at --at (--preview checks without uploading). |
| `forget.mjs` | Deletes what the publisher kept about one person, when they ask. |

## From the plugin the installer adds

| Command | What it does |
|---|---|
| `/hyperframes` | The HyperFrames plugin: an optional second engine (HTML scenes rendered to video). |

This file is made by `node setup/make-commands.mjs` from one list; edit the list there, not this file.
