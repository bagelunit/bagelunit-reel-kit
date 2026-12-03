#!/usr/bin/env node
// BagelUnit Reel Kit: build the commands reference from one list.
//
//   node setup/make-commands.mjs            writes COMMANDS.md and docs/commands.csv (opens in Excel)
//   node setup/make-commands.mjs --pdf      also writes docs/commands.pdf (needs the kit installed: it uses its browser)
//   node setup/make-commands.mjs --check    fails if a skill or engine command has no entry, or COMMANDS.md is stale (CI)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const version = fs.readFileSync(path.join(REPO, 'VERSION'), 'utf8').trim();

// [command, what it does, where you type it]
const GROUPS = [
  ['Get started (once per computer)', 'Type these in a terminal in the kit folder, or ask Claude Code there to run them.', [
    ['bash setup/install.sh', 'Installs the kit on a Mac or Linux computer: checks the programs it needs, installs the reel engine, the sound library and the plugins. Safe to run again; run it after every kit update.', 'terminal, kit folder'],
    ['node setup/install.mjs', 'The same installer, for Windows (it works on every system).', 'terminal, kit folder'],
    ['/brand-setup', 'The first command after installing: makes your brand\'s own folder (named <brand>-reels) and asks about your brand.', 'Claude Code, kit folder'],
    ['node setup/new-brand.mjs <folder>', 'Makes a new brand folder from the command line, for example ~/Reels/acme (it becomes acme-reels).', 'terminal, kit folder'],
    ['node setup/sync-template.mjs <brand folder>', 'Shows what a kit update would change in a brand folder (replaced, merged, conflicts); add --apply to do it. Your edits to kit files are merged, not lost. /kit-update does this for you.', 'terminal, kit folder'],
  ]],
  ['Set up and keep up to date', 'Type these in Claude Code inside a brand folder.', [
    ['/brand-setup', 'Sets up the brand (name, handle, colours, logo, fonts, presenter, voice, call to action) or changes it later.', 'brand folder'],
    ['/sticker-host', 'Makes your sticker host, a cartoon of you or your mascot for Print reels: a base pose from one photo, then a starter 10, then any pose a reel needs (new, add <pose>, check <reel>, status).', 'brand folder'],
    ['/logo-library', 'Adds and checks the logos and app icons your reels show: finds the brand\'s own artwork (it asks before downloading anything), records the rights, puts the SVG in a reel, and blocks posting a reel whose logos are not approved. The kit ships no logos.', 'brand folder'],
    ['/suggested-tools', 'Shows the optional outside tools (voice, music, 3D, generated video, design), asks which you have as clickable questions (with "none of these"), saves your answers, and walks you through connecting each one. None are required.'],
    ['/generated-shots', 'Makes and records an AI-generated shot for a reel with any tool (Higgsfield is one we suggest): labelled on screen, used by asset id, never carrying the story.'],
    ['/radar', 'The content format radar flow: scan the tracked accounts, tag each winner format and hook in your own words, pick the gap that wins while few use it, brief the hook and script stages, post as a trial and read it after 72 hours.'],
    ['/canva-design', 'With the Canva connector, Claude designs a cover, slide or ad image itself, exports it at the exact size, downloads it into the reel folder, imports it with kit canva import, checks the crop and redoes it, and can edit it in place (add text or shapes, move, recolour, resize). The brand kit is the owner\'s one standing choice in brand.json.'],
    ['/thumbnail-design', 'Takes a cover brief to Canva, Adobe or a Blender still (any tool works), saves the picture in the brand folder and puts it on the reel with kit cover --image.'],
    ['/licensed-assets', 'Records music, sound effects, stock video, motion graphics and LUTs you downloaded by hand from any source, such as Uppbeat (the kit ships none), says what each does in a reel, and checks them before Gate C. Nothing licensed is ever committed.', 'brand folder'],
    ['/kit-update', 'Checks for a newer kit, shows what changed, updates this folder without touching your brand or reels (your edits to kit files are merged in, conflicts are left beside the file as .kit-new), and updates the engine too.', 'brand folder'],
  ]],
  ['Instagram skills (research, writing, planning)', 'Ready-made Instagram skills in every brand folder.', [
    ['/ig-audit', 'Post-mortem on what you posted: which reels worked, why, and what to stop making.', 'brand folder'],
    ['/ig-caption', 'Writes the Instagram caption (first line, body, one ask, search terms, hashtags) and lints it.', 'brand folder'],
    ['/ig-carousel', 'Builds a carousel: the cover, slide-by-slide copy and the 1080x1350 files.', 'brand folder'],
    ['/ig-comment', 'Writes comments on other people\'s posts that read as a person with an opinion.', 'brand folder'],
    ['/ig-dm', 'Writes DMs that get replies: keyword delivery, first message, collab pitch and follow-ups.', 'brand folder'],
    ['/ig-human', 'Strips the machine fingerprint out of a draft (dashes, AI words) and scores how human it reads.', 'brand folder'],
    ['/ig-plan', 'Builds the week: what to post, which format, when, and who to engage with.', 'brand folder'],
    ['/ig-profile', 'Scores an Instagram profile out of 100 and rewrites the parts that lose points.', 'brand folder'],
    ['/ig-reel', 'Writes a reel from a raw idea: hook options off 26 formulas, script, on-screen text and a timed beat sheet.', 'brand folder'],
    ['/ig-repurpose', 'Turns one long asset (video, podcast, newsletter, call) into a week of reels and carousels.', 'brand folder'],
    ['/ig-reply', 'Drafts replies to the comments under your own posts, worth-answering first.', 'brand folder'],
    ['/ig-story', 'Writes the day\'s Stories: the frame-by-frame sequence and the one that moves people to DMs.', 'brand folder'],
    ['/ig-viral', 'Finds the reels working in your niche, ranks them by how far each beat its own account, and builds a swipe file.', 'brand folder'],
  ]],
  ['Make a reel', 'The main command, plus the steps it uses. Claude picks the right one; you can also type it.', [
    ['/bagelunit-reels', 'Makes a reel: type it with your topic. Script, voice, animated shots, self-checks and the final mp4, with three approvals on the way.', 'brand folder'],
    ['/viral-hook-writer', 'Writes hooks (the first 1 to 3 seconds) for a reel.', 'brand folder'],
    ['/hook-mining', 'Makes new hooks from a file of hooks that already worked, keeping what made them work.', 'brand folder'],
    ['/ab-hook-tester', 'A/B tests a reel\'s hook: two clearly different versions, each approved, posted as Instagram trial reels, compared on one number; add record to save the winner.', 'brand folder'],
    ['/blender-shot', 'Makes a short 3D shot in Blender for a reel, of anything (a product, a box or can with a label, a phone showing a screen capture, 3D text, a model): writes it from a brief, renders one still, looks at it, fixes it, then renders a transparent clip to place over the reel. Needs Blender (optional).', 'brand folder'],
    ['/script-research', 'Researches a reel\'s topic before the script: the viewer\'s questions, then sources (your cleared facts, official pages, then reputable press), each claim saved with its page, the date read and a quote of 25 words at most. Ends with an evidence pack for /script-plan and facts.md rows for you to clear.', 'brand folder'],
    ['/script-plan', 'Plans a script before it is written: one viewer, one promise, and a beat outline where every promise has a payoff and every list item a so-what. Checks the outline by code. Writes no script.', 'brand folder'],
    ['/script-coldread', 'A fresh reader who hears only the spoken words says what the reel is about, who it is for, what to do, what it promised and whether it delivered, and which lines made no sense.', 'brand folder'],
    ['/script-score', 'Scores a script out of 100 in a fresh context that did not write it. The bar is 80 on retention: hook 25, open loop and payoff 20, pace 15, payoff 15, one viewer 10, clear aloud 10, call to action 5. The human score is a floor (default 70), and the fact check is a hard pass or fail. Records the line Gate A reads. Run kit score first.', 'brand folder'],
    ['/reel-scripter', 'Turns an idea or a hook into a full 30 to 45 second script.', 'brand folder'],
    ['/reel-builder', 'Turns an idea into a ready-to-shoot plan (lines, on-screen text, scenes), without rendering.', 'brand folder'],
    ['/humanizer', 'Rewrites a script, caption or reply so it sounds like you, not like AI, and checks the brand\'s banned words.', 'brand folder'],
  ]],
  ['Check before you post', 'Run on every reel; Claude runs them at the approvals.', [
    ['/reel-factcheck', 'Checks every claim against its source, before the voice is made and again on the final.', 'brand folder'],
    ['/reel-review', 'Reviews a draft or final against the kit\'s quality bar and writes a one-line verdict.', 'brand folder'],
    ['/reel-predict', 'Measures a reel and, once 8 or more posted reels have numbers, estimates where viewers may drop off.', 'brand folder'],
  ]],
  ['Finish and post', '', [
    ['/caption-and-hashtags', 'Writes the caption in three blocks: the caption, up to 5 hashtags picked from what has worked for you, and a line of search keywords. Uses only cleared facts.', 'brand folder'],
    ['/make-reel', 'One line in, a finished reel out: research, three script drafts with the best kept, the paid voice, plan, scenes, sound, every check, both reviews, then one honest card. No questions on the way; it never posts and never records Gate C.', 'brand folder'],
    ['/reel-loop', 'The self-improving loop: reads what your trial reels did (skip rate, watch time), says what to change, makes the next reel from it and takes it to you for approval, until one breaks out. Never posts by itself.', 'brand folder'],
    ['/cover-thumbnail-brief', 'Writes the cover text and the brief for a cover that stops the scroll.', 'brand folder'],
    ['/reel-repurpose', 'Turns an approved reel into its TikTok and YouTube Shorts versions (captions, titles, a check of where each app\'s buttons sit), a carousel and a blog post.', 'brand folder'],
    ['/reel-posting', 'Gets an approved reel posted: a posting card for posting by hand, or scheduling it through the kit\'s publisher on Instagram, your Facebook Page, Threads, YouTube Shorts and TikTok (dry run first), and setting that up step by step.', 'brand folder'],
    ['/db', 'Opens your dashboard in the browser, redrawn from your files first. Add refresh to pull your account numbers first, or live to watch it on your Wi-Fi as it changes. Posts nothing.', 'brand folder'],
    ['/content-calendar', 'Your content calendar and dashboard: every reel from idea to posted, what needs you, the four agents, followers and trends. Add plan to fill the next weeks, days to set your posting days and times (any number a day), how-often for a suggestion of how often to post from accounts like yours, what you can keep up and your own numbers, best-times for the hours to post at (from your own posts, when your audience is online and, as weak evidence, the winners of the accounts you track; it moves the times in the plan on your yes), competitors to track other accounts (what they post, what beats their own normal, what the winners share), ideas for post ideas drawn from what is working for them, watch for a section on the news pages, release notes or changelogs you follow (watch add to pick them, watch rename to give it your own name), host to view it on your Wi-Fi or online (Netlify suggested), connect instagram, connect facebook or connect threads for your numbers on each, connect telegram for a phone summary, auto to refresh by itself, all for every brand on one page. Posts nothing.', 'brand folder'],
  ]],
  ['Research and plan', '', [
    ['/comment-mining', 'Reads your comments and DMs for the questions and words your audience uses, and turns them into ideas.', 'brand folder'],
    ['/reel-sources', 'Finds reference material: what people in your niche ask, reels to study, the top posts for a hashtag (Meta\'s API), and a reel downloaded for study.', 'brand folder'],
    ['/account-audit', 'Finds the reels that beat an account\'s own median (yours or a competitor\'s), by arithmetic. Reads competitors through Meta\'s official API when Instagram is connected with Unified Login.', 'brand folder'],
    ['/reel-analyzer', 'Breaks down a reel you supply: hook, structure, pacing and visuals.', 'brand folder'],
    ['/going-viral', 'The strategy: pick the goal, the emotion behind it, then the hook and the angle.', 'brand folder'],
    ['/virality', 'Plans or reviews a reel so it gets watched, or explains why a post flopped.', 'brand folder'],
  ]],
  ['After posting', '', [
    ['/analytics-readout', 'Type it with your numbers a day or more after posting: adds them to brand/insights.csv and says in plain words what to make more of.', 'brand folder'],
    ['/comment-responder', 'Lists the comments and DMs waiting for you and answers, hides or sends a private reply, one at a time after your yes. Also sets up an automatic keyword reply in your publisher, off until tested.', 'brand folder'],
    ['/content-factory', 'The opt-in autopilot that runs the whole loop, one reel at a time, only as far as your permissions allow.', 'brand folder'],
  ]],
  ['Engine commands (Claude runs these for you)', 'node ~/.claude/skills/bagelunit-reels/tools/kit.mjs <command> reels/<slug>', [
    ['kit styles', 'Lists every bagelunit style (23: Print, 3D, Talking head and 20 more) with what each is for; with a style name, its details.', 'engine'],
    ['/visual-plan', 'Plans what the viewer sees on every word before code: concept card, a card per shot, the tool per shot, kit plan check until PASS, the animatic, Gate B, then the code stubs.', 'brand folder'],
    ['kit verify', 'One command, one verdict for a built reel: every check for its style kind in one table (render freshness, plan check, pace, effort, lint, scene check, trace, motion, text, frozen, black, and spec, loudness and sync on a final), the first fix and its re-check command. Writes build/verify.json.', 'engine'],
    ['kit soundplan', 'Turns the sound lines of the visual plan ("pop @ten", "whoosh @cut", "stamp @mistakes -3") into cues on those words, checks them (known names, the word is spoken in that shot, a hit in the first 1.5 s, big hits not too close, no empty stretches) and writes build/sfx.plan.json, which the sound step adds to the engine\'s cues. Writes build/soundplan.json.', 'engine'],
    ['kit format', 'What the reel is for: organic explainer, paid ad, UGC-style, product promo, motion design or static post. Picks the format from the brief, prints the section timeline for the length with each section\'s job, the rules, the compliance notes, and what builds it in code, in Blender or needs from outside. Writes format-brief.md for a reel.', 'engine'],
    ['kit radar', 'The content format radar: scores each reel of the accounts you track against its own account median (2 times a winner, 5 times a breakout), sorts the winners by format, shows the formats that win while few accounts use them, and writes a brief for the hook and script stages. Reads brand/research only; never calls anything or posts.', 'engine'],
    ['kit blender', 'A Blender shot for a visual-plan shot with tool blender, staged so nothing expensive runs before you look: plan (each beat word mapped to a clip frame, the render time measured on one test frame), clay (grey clay still), still (colour), test (one full frame, timed), render (RGBA frames and a clip, then check), check (frame count, none missing, black or too dark, transparent background, safe area, edges, every beat within 1 frame of its word). --cut wide renders the same scene as a 16:9 cut. Local Blender only; never downloads anything.', 'engine'],
    ['kit blender-fit', 'Which shots of the visual plan earn Blender and which stay code: BLENDER (a physical hero that must turn, refract, splash, burst or come apart), CODE (text, UI, charts, diagrams, lists, maps, anything that must stay sharp and editable) or EITHER, with reasons, warnings and a suggested recipe. --apply sets only high-confidence shots the author left alone and keeps visual-plan.json.bak.', 'engine'],
    ['kit canva', 'The kit side of the Canva connector. brief writes the exact Canva format, pixel size, safe area, brand and words; import validates the exported file (exact size, not blank, under 8 MB), copies it into build/canva/, records its provenance and for a cover runs kit cover --image; status lists what is on record. Claude designs and exports in Canva itself with the canva-design skill.', 'engine'],
    ['kit variants', 'The hook multiplier: 2 to 5 openings over one ad body, each a sibling reel with only the opening sentences changed, ranked in variants.md (hook score, ladder rungs, near duplicates, a body that no longer follows its hook). Never voices or renders, never overwrites.', 'engine'],
    ['kit resize', 'The ad resizer: a 4:5 or 1:1 placement is a crop of the 9:16 final. Says which shots and texts the crop would cut and where to build them; --declare adds the placement to reel.json so every check holds the shots to it; --render cuts the file. Writes resize-report.md.', 'engine'],
    ['kit localize', 'The ad localizer: prepare makes a sibling reel in another language with a translation brief (protected items, counts, cues, length budget, glyphs); check compares the translation against the rules. It never translates.', 'engine'],
    ['kit look', 'The visual critic: prepare makes contact sheets and a brief for a fresh image-reading reviewer, record stores the reviewer findings tied to the exact video, status says what is open. kit verify has a look row.', 'engine'],
    ['kit look prepare', 'The visual critic, step one: contact sheets of every cut, beat and quarter point (build/look/sheet-NN.jpg), objective checks (text contrast, crowding, margins, pops, stutter) and a checklist brief for a fresh image-reading reviewer.', 'engine'],
    ['kit look record', 'Validates and stores the reviewer findings (severity, category, area, fix) in build/look.json, tied to the exact video; refuses a review of another video.', 'engine'],
    ['kit look status', 'Whether the current video has a visual review, how many critical, major and minor findings are open, and the first thing to fix.', 'engine'],
    ['kit fix candidates', 'Best of N drafts instead of one draft rewritten round after round: init makes build/candidates/c1..cN, each draft gets its own cold read and blind judge started together, status scores them all, pick copies the best (script, plan, cold read, judgment) into the reel.', 'engine'],
    ['kit fix final', 'The final-stage loop: the finished video\'s mechanical checks (qa, verify, gate_qa, mix, final fact check) plus the fresh review as one work order (build/fix-brief-final.md), a ledger of rounds, PASS at a fresh review of 80 or more, NEXT with the one thing to do, or CONVERGED after 5 rounds or 3 with no gain. Never records Gate C.', 'engine'],
    ['kit fix build', 'The build-stage self-fixing loop: verify plus the visual review as a work order (build/fix-brief-build.md), snapshots of the shot files, best round kept, PASS, NEXT or CONVERGED (restore-best). Never hands the problem back to the owner.', 'engine'],
    ['kit pick', 'Which style fits this reel: reads the topic, the script shape, the brand and the format (no face, constant motion) and the brand own numbers, prints the best three of the 23 styles with reasons, which are ruled out and why, and how sure it is. kit start --topic does the same and starts the reel.', 'engine'],
    ['kit fix', 'The self-fixing script loop: scores the script as it is, writes a work order (build/fix-brief.md) from the weakest criteria, the blind judge\'s fix and the cold reader\'s unclear lines, snapshots every round, remembers the best version and names the next step (lint, cold read, blind judge or rewrite). PASS, NEXT or CONVERGED (restore the best and go on after 6 rounds or 3 rounds with no gain). It never hands the problem back to the owner and never uses an owner-only override.', 'engine'],
    ['kit connectors', 'Which outside tool does which job at each stage (voice, shots, music, covers, research, posting, feedback), or the kit\'s own code when none is connected. Given a reel: its planned non-code shots against what is connected, and its spend against the brand ceiling. Exit 1 on a problem.', 'engine'],
    ['kit spend', 'The money ledger of one reel for paid connector jobs: record a quote or a real cost, list them, and check a job against the brand per-reel ceiling (GO or ASK). It never buys anything. Writes build/spend.json.', 'engine'],
    ['kit learn', 'The feedback loop: joins what each posted reel was made with (hook, style, pace, plan, sound, score) to its numbers in brand/insights.csv and writes brand/learnings.md and learnings.json for the hook, script and plan stages. Says too few to conclude under 8 reels; patterns are hints, never causes.', 'engine'],
    ['kit trace', 'After a build, checks the video against the visual plan on the words: each beat HIT, EARLY, LATE or MISSED with its offset, a change at every cut, the hook, still stretches per shot, the action in its zone, and how often random moments would hit. PASS needs no error, 70 percent of beats on time and 20 points more than chance. Writes build/trace.json.', 'engine'],
    ['kit plan', 'The visual plan (reels/<slug>/visual-plan.json). init drafts the shots, word ranges, times, stressed words and the script plan visuals from the voice; you write the creative fields. check runs every rule (coverage, shot length, cards, beats on spoken words, the hook, the ask, the concept, cues, assets, no-face hero, change rate), prints PASS or FAIL and writes build/plan-check.json. scaffold writes code stubs for the style and never overwrites a file. brief writes a builder brief for the shots you name (or --solo for all of them): the shot cards, the hand-off from the shots either side, the names list, the files to write and the check loop. --refresh-times after a re-voice keeps what you wrote.', 'engine'],
    ['kit animatic', 'Draws the checked visual plan as a wireframe video with your voice, plus a sheet with one still per shot, so you see timing and layout at Gate B. Problems show in red.', 'engine'],
    ['kit direct', 'Voice direction for a script: lists every marker (*stress*, {pause 0.3}, {slow}..{/slow}, {say "BAY-gul"}Bagel{/say}), flags problems such as an unbalanced marker or too many stressed words, and prints the text each voice provider will be sent. Markers never change the Gate A fingerprint.', 'engine'],
    ['kit hook', 'Takes a batch of candidate hooks apart and ranks them: the ladder (steps, problem, outcome, time frame), whether the first sentence lands inside 5 seconds, tension, the viewer, weak openers and numbers that are not in your cleared facts. Says the next rung to add. Writes build/hooks.md.', 'engine'],
    ['kit start', 'Starts a new reel folder in a style (any style from kit styles) with a script and a first custom shot. Only inside a set-up brand folder.', 'engine'],
    ['kit host', 'Links the brand\'s sticker host into the reel and names any pose the reel needs that the set does not have (--check).', 'engine'],
    ['kit frames', 'Takes still frames at chosen moments, plus a contact sheet, to look at before rendering.', 'engine'],
    ['kit render', 'Renders a half-size draft, or the final 1080x1920 video with --final.', 'engine'],
    ['kit pace', 'Checks the reel keeps moving and finds still stretches.', 'engine'],
    ['kit effort', 'Checks the reel was built for this script, not from ready-made pieces.', 'engine'],
    ['kit lint', 'Checks the shot rules: lengths, cuts on words, rhythm, first-frame motion.', 'engine'],
    ['kit qa', 'Checks the final file: size, loudness, black or frozen frames, text safe zone, sync. --placement 4:5 or 1:1 checks a placement file (build/qa-4x5.json).', 'engine'],
    ['kit budget', 'Checks the script fits the ElevenLabs credits left, before Gate A (--left shows just the account).', 'engine'],
    ['kit script', 'Checks a script makes sense heard once: the announced count against the items (any plural, once the items are numbered), long sentences, jargon, spoken menu paths, loops that must be paid off in this reel or in a named next episode, and seconds from your own pace. Writes build/script-lint.md.', 'engine'],
    ['kit score', 'Gate A for a draft, with no Claude Code. Give it a script file or a reel folder. It runs the lint, the human floor (default 70), the fact-check structure when facts.md is beside the script, and the retention score (bar 80: hook 25, open loop and payoff 20, pace 15, payoff 15, one viewer 10, clear aloud 10, call to action 5). Prints each check and PASS or FAIL. Exit 1 on fail. Add --json for a machine, --facts <file> to point at facts.md, --seconds 45 for the brief. Almost all of the retention score is measured by code; the judged part (build/script-judgment.json, written by /script-score) can add at most 10 points, needs a quote for each point that really appears in the script and a real cold read, and Gate A scores the reel again and refuses a review line it cannot back up. Writes build/script-score.json. This does not record Gate A: /script-score and /reel-factcheck still do.', 'engine'],
    ['kit sources', 'Checks a reel\'s research file (sources.json) and that every number, price, date, product name and superlative in the script rests on a verified source or a cleared fact, never stronger than the source says. pack writes the evidence pack; promote proposes facts.md rows without editing it.', 'engine'],
    ['kit facts', 'The mechanical half of the fact check, and records the fact-check verdict.', 'engine'],
    ['kit present', 'The one final card the owner reads before Gate C: the video, which gates were recorded by hand or by autopilot, any override and its reason, scores, verify, visual review, trace, sound cues, spend, files, the format and style with why, and an honest list of what is still under the bar. Writes PRESENT.md and never records a gate.', 'engine'],
    ['kit named', 'Lists the real names a reel mentions (a tool, a brand, a place, a book, a person), says which are cleared in brand/facts.md and writes a proposed facts row for each that is not. Names show as plain text, never a logo.', 'engine'],
    ['kit gaps', 'The ranked queue of what to build or fix next: the GAP and PART rows of the capability map, the brand own learnings, and checks that fail in 2 or more reels. --write puts it in brand/gaps.md.', 'engine'],
    ['kit gate auto', 'With brand.json autopilot.gates on, records Gate A or B itself (labelled AUTOPILOT) when every check passes; with autopilot.overrides on it may also record the script-score override after a converged kit fix loop. Never Gate C, never facts, rights, spend or posting. Off by default.', 'engine'],
    ['kit gate', 'Records an approval (A, B or C) and checks the final file has not changed since.', 'engine'],
    ['kit measure', 'Measures a video: cuts, words, loudness, silence, still stretches.', 'engine'],
    ['kit calibrate', 'Learns from your own Instagram numbers (needs 8 or more reels).', 'engine'],
    ['kit predict', 'Measured facts, plus a watch-time estimate once calibrated.', 'engine'],
    ['kit licensed', 'The brand\'s licensed assets from any source: add records a download (hash, credit, channels; generated-image and generated-video also take --tool, --prompt and an on-screen label that Gate C checks), list shows them, check <reel> verifies every asset a reel uses is recorded and unchanged (Gate C refuses a reel that fails), remove takes one out.', 'engine'],
    ['kit sound', 'Mixes the voice, effects and music (a licensed music bed is ducked under the voice).', 'engine'],
    ['kit export', 'Joins picture and sound into the finished mp4 for Instagram. --placement 4:5, 1:1 or all also cuts the feed placements into out/placements/, refused while a text would be cut.', 'engine'],
    ['kit scene', 'Scenes styles (the 20 that are a list of scenes, for example stick-figure-folk, comic, map, deep-zoom): list them, plan the scenes of a reel, check them, or make a preview voice that needs no key (list, plan, check, stand-in).', 'engine'],
    ['kit suggest', 'The optional outside tools, none required: the catalog with what each adds, what you have and how to connect it; --have, --none, --other save your answers in brand/brand.json; --dismiss silences a tip. Nothing is sent anywhere.', 'engine'],
    ['kit cover', 'Renders the reel\'s cover to out/cover.jpg at Meta\'s size, plus a sheet showing how it crops in the grid. --image <file> [--fit cover|contain] builds it from a picture you made (a Blender still, a design from any tool).', 'engine'],
    ['kit organize', 'Files your reel folders by post date (reels/2026/11 November/November 12/<slug>) or back to reels/<slug>. Shows the moves first; --apply does them.', 'engine'],
    ['kit tidy', 'Frees disk space in posted reels: removes build files and unapproved exports, keeps the words and the approved video. Shows the list first; --apply deletes.', 'engine'],
    ['kit live', 'Serves the reel so you can watch it play in a browser.', 'engine'],
  ]],
  ['Publisher commands (in a brand folder, after you set it up)', 'node publisher/scripts/<script>.mjs', [
    ['setup.mjs', 'Writes the publisher\'s settings for this brand and prints the steps in order; deploy puts it online (it first counts the cron triggers other workers already use on the Cloudflare account, and tries once more on "This Worker does not exist"); secrets sends the tokens from your token files to Cloudflare without showing them (--dry-run first); subscribe asks Meta to send this account\'s comments and messages to the publisher, for keyword replies (--dry-run first); --url saves its address; check shows each platform and whether it is live.', 'publisher'],
    ['schedule.mjs', 'Schedules an approved reel on the platforms in brand.json posting.platforms (every connected platform when it is empty; --platforms overrides it for one reel), at --at or, with --from-plan, at the time in the reel\'s plan.md row (--preview checks without uploading); status lists posts and comment replies; cancel <id> stops one.', 'publisher'],
    ['pull.mjs', 'Brings back what went out: links, errors and automatic replies, for the dashboard and the reel\'s Posting lines.', 'publisher'],
    ['carousel.mjs', 'An Instagram carousel that goes with a reel (slides in the reel\'s out/carousel/): files lists them and the checks, approve records the approver\'s yes with one fingerprint, schedule posts it at --at (--preview checks without uploading).', 'publisher'],
    ['forget.mjs', 'Deletes what the publisher kept about one person, when they ask.', 'publisher'],
  ]],
  ['From the plugin the installer adds', '', [
    ['/hyperframes', 'The HyperFrames plugin: an optional second engine (HTML scenes rendered to video).', 'brand folder'],
  ]],
];

const rows = GROUPS.flatMap(([g, , items]) => items.map(([c, w, where]) => ({ group: g, cmd: c, what: w, where })));

function markdown() {
  const out = [`# BagelUnit Reel Kit commands`, '',
    `Every command in the kit (version ${version}) and what it does. Also as a [PDF](docs/commands.pdf) and a [spreadsheet](docs/commands.csv) (opens in Excel).`, '',
    'Most of the time you only need four: `/brand-setup`, `/bagelunit-reels` with your topic, `/analytics-readout` with your numbers, and `/kit-update`.', ''];
  for (const [g, note, items] of GROUPS) {
    out.push(`## ${g}`, '');
    if (note) out.push(note.startsWith('node ') ? `\`${note}\`` : note, '');
    out.push('| Command | What it does |', '|---|---|');
    for (const [c, w] of items) out.push(`| \`${c}\` | ${w.replace(/\|/g, '\\|')} |`);
    out.push('');
  }
  out.push('This file is made by `node setup/make-commands.mjs` from one list; edit the list there, not this file.', '');
  return out.join('\n');
}

function csv() {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  return ['Group,Command,What it does,Where you type it', ...rows.map((r) => [r.group, r.cmd, r.what, r.where].map(q).join(','))].join('\r\n') + '\r\n';
}

function html() {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = GROUPS.map(([g, note, items]) => `<h2>${esc(g)}</h2>${note ? `<p class="note">${esc(note)}</p>` : ''}<table>${items.map(([c, w]) => `<tr><td class="c"><code>${esc(c)}</code></td><td>${esc(w)}</td></tr>`).join('')}</table>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#222;margin:0;font-size:10.5pt;line-height:1.35}
    h1{font-size:20pt;margin:0 0 4px} .sub{color:#666;margin:0 0 14px}
    h2{font-size:12.5pt;margin:16px 0 4px;border-bottom:2px solid #e4572e;padding-bottom:2px;break-after:avoid}
    .note{color:#555;margin:2px 0 6px;font-size:9.5pt} table{width:100%;border-collapse:collapse;break-inside:auto}
    tr{break-inside:avoid} td{border-bottom:1px solid #e6e2d8;padding:5px 6px;vertical-align:top}
    td.c{width:34%} code{font-family:Menlo,Consolas,monospace;font-size:9.5pt;background:#f4f1ea;padding:1px 4px;border-radius:3px}
    .top{background:#f4f1ea;padding:8px 10px;border-radius:6px;margin-bottom:6px}
  </style></head><body><h1>BagelUnit Reel Kit commands</h1><p class="sub">Version ${version}. Every command and what it does.</p>
  <p class="top">Most of the time you only need four: <code>/brand-setup</code>, <code>/bagelunit-reels</code> with your topic, <code>/analytics-readout</code> with your numbers, and <code>/kit-update</code>.</p>${body}</body></html>`;
}

async function pdf() {
  const where = [path.join(REPO, 'studio'), path.join(os.homedir(), '.claude', 'skills', 'bagelunit-reels')]
    .find((d) => fs.existsSync(path.join(d, 'node_modules', 'playwright')));
  if (!where) { console.error('PDF skipped: the kit\'s browser is not installed (run bash setup/install.sh first).'); process.exit(1); }
  const { chromium } = createRequire(path.join(where, 'package.json'))('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html(), { waitUntil: 'load' });
  await page.pdf({ path: path.join(REPO, 'docs', 'commands.pdf'), format: 'A4', margin: { top: '16mm', bottom: '16mm', left: '14mm', right: '14mm' },
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: `<div style="font-size:8px;color:#888;width:100%;text-align:center">BagelUnit Reel Kit ${version} · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>` });
  await browser.close();
  console.log('wrote docs/commands.pdf');
}

// Windows checkouts may turn line endings into CRLF; compare the text, not the line endings.
const lf = (t) => t.replace(/\r\n/g, '\n');

function check() {
  const problems = [];
  const listed = new Set(rows.map((r) => r.cmd));
  for (const dir of ['template/.claude/skills', '.claude/skills']) {
    for (const s of fs.readdirSync(path.join(REPO, dir))) if (!listed.has(`/${s}`)) problems.push(`skill ${dir}/${s} has no entry`);
  }
  const kit = fs.readFileSync(path.join(REPO, 'studio', 'tools', 'kit.mjs'), 'utf8');
  const block = kit.slice(kit.indexOf('const COMMANDS = {'));
  for (const m of block.matchAll(/^\s{2}([a-z]+): \[/gm)) if (!listed.has(`kit ${m[1]}`)) problems.push(`engine command kit ${m[1]} has no entry`);
  const now = fs.existsSync(path.join(REPO, 'COMMANDS.md')) ? fs.readFileSync(path.join(REPO, 'COMMANDS.md'), 'utf8') : '';
  if (lf(now) !== lf(markdown())) problems.push('COMMANDS.md is out of date: run node setup/make-commands.mjs');
  const csvNow = fs.existsSync(path.join(REPO, 'docs', 'commands.csv')) ? fs.readFileSync(path.join(REPO, 'docs', 'commands.csv'), 'utf8') : '';
  if (lf(csvNow) !== lf(csv())) problems.push('docs/commands.csv is out of date: run node setup/make-commands.mjs');
  if (problems.length) { console.error('Commands reference:\n  ' + problems.join('\n  ')); process.exit(1); }
  console.log(`Commands reference is complete (${rows.length} commands).`);
}

if (process.argv.includes('--check')) check();
else {
  fs.writeFileSync(path.join(REPO, 'COMMANDS.md'), markdown());
  fs.writeFileSync(path.join(REPO, 'docs', 'commands.csv'), csv());
  console.log(`wrote COMMANDS.md and docs/commands.csv (${rows.length} commands)`);
  if (process.argv.includes('--pdf')) await pdf();
}
