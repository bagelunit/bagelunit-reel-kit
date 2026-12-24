---
name: make-reel
description: >
  Make a whole reel from one line, with no questions: research, one good script draft, the paid voice, the visual plan,
  the scenes, the sound, the file check and the final fact check, ending with the finished video, its caption and cover and one
  honest card (kit present), and publishes it when full auto is on. Use on /make-reel, or when the user says "make me a reel about ...", "make a reel", "build the whole thing",
  "one line reel". With autopilot.final and autopilot.post on (the default) it records Gate C and schedules the post with no approvals; the only things it can stop for are a missing voice key and a missing brand folder.
user-invokable: true
argument-hint: "<what the reel is about, in one line>"
metadata:
  author: BagelUnit
  version: "1.0.0"
---

# Make a reel from one line

The user gives one line. You do the rest, in this order, without asking questions. Every stage is a command and a check. There is no score and no review stage: the person watches the finished reel and decides. `brand/brand.json` -> `autopilot` decides who says yes (all three on in a new brand folder): `gates` records Gates A and B, `final` records Gate C, `post` publishes. With a switch on, never ask for that approval. With one off, leave that step to the owner.

Work inside the brand folder (a copy of `template/`). If there is none, the one thing to do first is `/brand-setup`.

## The stages
1. **Read.** `brand/brand.json`, `brand/facts.md`, `brand/learnings.md` if it exists. Take the one line as the topic. Pick format and style without asking: first the brand's own approved styles (`kit style list`), then the kit's (`kit styles`, `kit pick`), choosing the look that fits this topic and differs from the brand's last reels. When none fits, invent one: follow `/style-maker` steps 1 to 4 without its question, make the reel in it (`kit start reels/<slug> --style <id>`), and say on the final card that it was made in a new style. With full auto on, approve it (`kit style approve <id>`) once its check passes and you have looked at its frames; otherwise it stays a draft the owner can keep or drop.
2. **Script.** Read `playbook/script-rules.md` in the engine first. Then `/script-plan`, `/viral-hook-writer`, and write ONE good draft. It has a tease line in its first 10 seconds and pays it off. `kit script` must pass; `kit facts <reel> check` and `/reel-factcheck` clear what it states. Use only facts from `brand/facts.md`.
   A story with invented characters (a robot named Mochi): set `"fiction": true` in the reel's `reel.json`, so an invented name is not treated as a real-world claim. A real person, brand or place is never fiction; a study, "scientists say" and every spoken number are still checked.
   Numbers: the fact check clears every spoken number ("three", "two") against `brand/facts.md`. With a new brand whose facts table is empty, write the script with ordinals ("First mistake") and no cardinals, and no statistics; a reel with no claims can pass. Never clear a facts row yourself.
3. **Gate A.** `kit gate <reel> auto --gate A`. It records itself once the script fact check is a current PASS, before any voice credit is spent.
4. **Voice.** The voice is always a paid one (`kit voice`, ElevenLabs). No key yet: stop and say exactly how to connect it (`SETUP.md` section 3). That is the only stop. After the voice, the words never change (`kit verify` has a `voice` row that shows if `script.txt` drifts).
5. **Plan.** After any script edit run `kit script <reel> --sync-plan` (it re-points `script-plan.json` at the words that are still spoken and adds a missing payoff beat). Then `kit plan <reel> init`, fill the creative fields, then the direction, which is where a reel stops looking cheap: read `playbook/directing.md` in the engine and decide the place, the one light and what is dark, the lens, the layers of every shot, each beat's wind-up, follow-through and ease, each hit's sound and the quiet before the payoff. Decide every one for THIS script; a blank, or a word like cinematic or smooth, is a default and `check` refuses it. Then `kit plan <reel> check`, `kit animatic`. Gate B: `kit gate <reel> auto --gate B`.
6. **Build.** `kit plan <reel> scaffold`, write the scenes, cuts on words (`timeline.js`). Build the direction as written: every move through the shared moves (`act` for the wind-up and the ease, `follow` for what carries on, `squash` for contact), every shot lit from the plan's one light with the rest falling off, the frame filled to its edges. `kit render --final`. `kit director`, `kit lint`, `kit trace` and `kit pace` are information only: look at what they flag and fix what is worth fixing, once. No loops.
6b. **Sound plan.** `kit soundplan <reel>`: the beats' own sounds become cues, and the plan's silence becomes a quiet before its word.
7. **Sound.** `kit export`, then the real-sound step. If the real-sound tools are not installed it keeps the kit's own sound and says so; carry on.
8. **Final checks, on the exact final file.** `kit qa`, `gate_qa`, and the final fact check with a fresh re-read. Any rebuild means these run again.
9. **Hand over.** Caption and hashtags (`/caption-and-hashtags`, at most 5, one ask), the cover (`kit cover <reel>`: with no `cover.html` it uses the hook's last frame; a designed `cover.html` is better), then `kit present <reel>`: the finished video, what the kit measured and flagged (information only), what passed, and the honest list of what did not. With `autopilot.final` off, stop here: the person watches the reel and that yes is Gate C.
10. **Gate C (`autopilot.final` on).** `python3 scripts/qa/gate_qa.py <slug>`, then `kit gate <reel> auto --gate C`. If a check fails, fix what it names, rebuild, rerun stage 8 and try again. Never use a skip flag. If it still fails after two fixes, do not publish: say what failed.
11. **Publish (`autopilot.post` on, Gate C recorded).** If `approvals.md` already has a `Scheduled` line for this file, stop. Run `node publisher/scripts/schedule.mjs reels/<slug> --from-plan --yes` when the reel's row in `brand/plan.md` has a future date and time, else `--now --yes`. Fill any field it says is empty and run it again. No publisher connected: finish, and say in one line that `/reel-posting` sets it up once. Publisher in dry run: say clearly that nothing was published. Then say where it went and when.

## Never
- Record Gate C or publish when that `autopilot` switch is off, or reply to anyone.
- Ask for an approval that a switch already gives.
- Clear a facts row or use an owner override.
- Use the free built-in voice, or spend on anything but the reel's own voice take.
- Ask a question in the middle of a run. Choose, note the choice on the final card, and go on.
- Loop, rebuild or redraft to chase a number. There is no score to reach.
