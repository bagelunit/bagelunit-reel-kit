# BagelUnit Reel Kit: what changed

Newest first. To update a brand workspace to the latest kit, see "Updating" in `template/README.md`.


## 1.0.0 (2026-12-03)

**The first public release, as a clean 1.0.0.** The kit makes short vertical videos (reels, Shorts, TikToks) for any brand, in any niche: baking, fitness, money, travel, pets, a local shop, software, a craft. Nothing in it is tied to one topic. Earlier development builds are folded into this one version; the old numbers are gone. Small builds keep this number and carry a build stamp.

**One line makes a reel, and you decide if it is good.** In a brand folder, "make me a reel about X" runs `/make-reel`: research, one script draft that is linted and fact checked, the paid voice, the visual plan, the scenes, real sound, the technical checks, a caption and a cover. It then stops at `kit present`, one card with the video and what the kit measured. **There is no score and no automatic review**: you watch the reel and say yes (Gate C) or ask for a change. Autopilot (`autopilot.gates` in `brand.json`, on in a new brand folder) records Gates A and B itself when their checks pass. It never overrides anything and never records Gate C, posts, scrapes or spends beyond the reel's own voice.

**The gates.** Gate A needs a current fact check. Gate B needs the checked visual plan and its animatic. Gate C needs Gates A and B, a fact check, `kit qa` passing on the exact final file, licensed-asset rights, and your yes. Gate A carries the fingerprint of the approved words, so a voice is only paid for those words. `kit verify`, `kit pace`, `kit trace`, `kit effort` and `kit lint` stay as information on the `kit present` card; they never block or loop.

**Scripts and facts.** The script lint checks length, a tease line in the first 10 seconds, and shape (a cause line, a running example, names explained). The fact check clears every spoken number and real name against `brand/facts.md`, warns on red-flag claims (rankings, prices, roles, quotes, "first" and "only", round statistics) and has a skeptic pass. A story with invented characters sets `"fiction": true` in `reel.json`, so an invented name needs no cleared fact (a study, "scientists say" and every number are still checked).

**No shaking, ever.** No style makes a shaking or vibrating picture: camera shake, screen shake, trembling characters and rattling props are removed from every engine (the old calls are accepted and do nothing), and `kit qa` has a `shake` check that FAILS a final whose parts jump back and forth. A bug in the scene renderer is fixed too: it inspected the page before taking the screenshot of every third frame, so every third frame of a scene-style video came out a little different (labels blinking, shading shifting, a picture that seemed to vibrate).

**Voice.** Every reel uses a paid voice (ElevenLabs, Brian by default); the free built-in voice is never a fallback. `brand.json` voice speed, gap and voice are read.

**Each brand sees only its own connections.** Posting tokens live in files named for the brand (`instagram-<slug>.json` and the others), and a brand never sees another brand's on the same computer.

**Newer build (2026-12-09): privacy.**
- **The local inbox copy keeps 90 days.** `publisher/scripts/pull.mjs` leaves comments, mentions and messages older than 90 days out of `brand/publisher.json`, the same as the publisher keeps them online, and writes the file so only your user account can read it. Run a pull once after updating to tighten a file written by an older build.

**Newer build (2026-12-08): improvements found while making reels for a live brand.**
- **Scripts keep a question open.** A new story-loop check before Gate A (`docs/story-loop.md`): stakes in the first line, one big question by 5 seconds, a head fake, a re-hook about every 8 seconds, and an ask that follows from the answer. `kit script` now warns when about 10 seconds pass with nothing new, and checks the optional `peaks` and `novelty` in `script-plan.json`.
- **Hook devices in 3D (Depth).** An open-loop progress bar (`reel.json` `progress`) that fills as the reel plays and ticks off the questions it teased; `k.ui.proofCard`, the official page behind a claim with the line highlighted and a SOURCE badge; `k.ui.aiChat`, a realistic assistant chat screen. `kit plan check` notes a news, repo, demo or warning reel without a proof card, an open loop that never closes, and a loop ending that does not say how it returns to the start. Information only, never a gate.
- **Your own mascot in 3D.** `k.mascot()` loads the brand's own mascot from `brand/library/mascot/depth/mascot.js`, and falls back to the kit's buddy.
- **Toon World characters.** New options for your own characters: `messy` hair, thick brows, a beard colour and a fading beard, a logo on the chest, and `hairPath` for a hair shape of your own.
- **X in the publisher.** Post the reel on X, or post a text thread on X and Threads (`schedule.mjs --text-thread`, one post per paragraph, preview first). Sign in once with `node publisher/scripts/x-login.mjs`. A brand that wants text only on a platform lists it in `brand.json` -> `posting.text_only`.
- **Every field filled.** The scheduler prints every field of every platform and stops when a required one is empty (`docs/platform-fields.md`). YouTube gets the approved cover as its thumbnail, tags, a category, the language and every other field it takes.
- **A platform playbook** (`docs/platform-playbook.md`): what each platform rewards, when a reel is worth a post on X or Threads, and the checklist before scheduling.
- **Calls to action.** No default ask: each reel picks the one that fits what it gives the viewer, and neighbouring reels end differently. The first comment can be one real question.
- **Competitors measured fairly.** An account's normal is now worked out from its posts at least 3 days old, so a busy account's fresh posts no longer make older ones look like huge hits. The Telegram summary lists competitor breakouts from the last 2 days.
- **Watch scan.** `node scripts/watch-scan.mjs` reads every page the brand follows, adds the new headlines as unchecked leads (GitHub topics and trending pages too), and lists sources that failed so they can be replaced the same day.

**Windows.** The kit's Python tools print UTF-8, and the tests run on Mac, Linux and Windows.

- **A reel from an idea.** Script, voice, animated scenes, technical checks and an mp4, in three styles: Print, 3D and Talking head (your own camera take, cut clean). A sticker host (a cartoon of you or your mascot) can act on screen.
- **19 scene styles on top of the three.** Besides Print, 3D and Talking head, a reel can be made in any of 19 more looks, each a set of ready scene templates: Anime, Dusty Archive, Toon World, Mini Chronicle, Skyline Rush, Comic, Doodle World, Clean Shapes, Origin Story, Inked Body, Tiny Cube World, Map, Brush Strokes, Icon Signal, Pixel World, Stick Figure Folk, Paper Theatre, Bedtime Story and Marker Board. `kit scene list` shows them, `kit start reels/<slug> --style <id>` starts a reel in one. Scenes open on real content instead of a blank flash. A 10-second sample of every look is in `docs/samples/`.
- **A brand folder per brand.** `/brand-setup` makes it and asks the brand questions: name, handle, colours, logo, fonts, presenter, voice, call to action, how often to post, and the niche (topic, audience, search phrases, steady hashtags).
- **Captions and hashtags tailored to the niche.** The caption, up to 5 hashtags from what has worked for the brand, and a keyword line, checked before approval.
- **Three approvals you control.** Script, visual plan and final video, each a clickable question. A fact check runs before the script and before the final. There is no score: you watch the finished reel and decide.
- **A logo library.** Add other companies' marks with their rights recorded, and a reel can only show the ones you approved.
- **A content calendar and dashboard.** Every reel from idea to posted, what needs you, open posting slots, followers and trends, competitors and post ideas from what is working for them.
- **Posting through your own publisher.** Instagram, a Facebook Page, Threads, YouTube Shorts and TikTok, dry run first, only after your yes for each reel and its time.
- **Comment replies and DMs.** Answer comments and send DMs one at a time after your yes, or set up a keyword auto-reply that you test first, with a follow check. Automatic replies need Meta's approval of your app, which takes days to weeks and cannot be sped up; until then you send each DM by hand, and the guides say exactly what Meta asks for.
- **Instagram skills.** Thirteen ready-made skills for reels, captions, carousels, stories, comments, replies, DMs, profile scoring, weekly plans, audits, repurposing and a humanizer (`/ig-reel`, `/ig-caption` and so on).
- **Comment-to-DM, as Meta really works.** Optional button cards for the follow gate (Follow me, I'm following, Open the link), with a fallback to a chip and then plain text. The guides now say what Meta's review actually asks for: the Tech Provider step, one submission for every permission, test calls, the sections, the screen-recording upload problem, and the setting that lets Instagram share messages.
- **Research and learning.** Audit an account, mine comments for questions, mine hooks, study a reel, and a loop that reads what posted reels did and changes one thing in the next.
- **Web setup done for you.** Claude does each setup step on a website in your browser; you log in, paste secrets into the file it opens and click the last Delete.
- **One-step updates.** `/kit-update` shows what changed, updates the workspace and then the engine.

**Safe by default.** Nothing posts, sends or scrapes without your permission, only facts you have cleared appear in a video, and keys, renders, audio and photos of people stay out of the repo.

**To start:** run `bash setup/install.sh` (Windows: `node setup/install.mjs`), then type `/brand-setup`.

