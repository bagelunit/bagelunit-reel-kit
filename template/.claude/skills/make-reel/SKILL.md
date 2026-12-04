---
name: make-reel
description: >
  Make a whole reel from one line, with no questions: research, three script drafts with the best kept, the paid voice, the visual plan,
  the scenes, the sound, every check, the visual review and the reel review, ending with the finished video, its caption and cover and one
  honest card (kit present). Use on /make-reel, or when the user says "make me a reel about ...", "make a reel", "build the whole thing",
  "one line reel". It never posts and never records Gate C; the only things it can stop for are a missing voice key and a missing brand folder.
user-invokable: true
argument-hint: "<what the reel is about, in one line>"
metadata:
  author: BagelUnit
  version: "1.0.0"
---

# Make a reel from one line

The user gives one line. You do the rest, in this order, without asking questions. Every stage is a command and a check; a failing check is a work order, not a stop sign. Gates A and B record themselves (autopilot, `brand/brand.json` autopilot.gates, on in a new brand folder). Gate C and posting are the owner's yes and are never done here.

Work inside the brand folder (a copy of `template/`). If there is none, the one thing to do first is `/brand-setup`.

## The stages
1. **Read.** `brand/brand.json`, `brand/facts.md`, `brand/learnings.md` if it exists. Take the one line as the topic. Pick format and style from the brand's defaults (`kit styles`); do not ask.
2. **Script.** Read `playbook/script-rules.md` in the engine first. Then `/script-plan`, `/viral-hook-writer`, and WRITE THREE DRAFTS that differ in the thesis or the running example (`kit fix <reel> candidates init 3`). Every draft has a tease line in its first 10 seconds and pays it off. Start one fresh cold reader and one fresh blind judge per draft, all at once; `kit fix <reel> candidates status`, then `candidates pick`. `kit script` must pass; `kit facts <reel> check` and `/reel-factcheck` clear what it states. Use only facts from `brand/facts.md`.
   A story with invented characters (a robot named Mochi): set `"fiction": true` in the reel's `reel.json`, so an invented name is not treated as a real-world claim. A real person, brand or place is never fiction; a study, "scientists say" and every spoken number are still checked.
   Numbers: the fact check clears every spoken number ("three", "two") against `brand/facts.md`. With a new brand whose facts table is empty, write the script with ordinals ("First mistake") and no cardinals, and no statistics; a reel with no claims can pass. Never clear a facts row yourself.
3. **Gate A.** `kit gate <reel> auto --gate A`. The script has to score the bar (80) before any voice credit is spent. If three drafts all end under it, take the best, say so on the final card, and go on; never ask.
4. **Voice.** The voice is always a paid one (`kit voice`, ElevenLabs). No key yet: stop and say exactly how to connect it (`SETUP.md` section 3). That is the only stop. After the voice, the words never change (`kit verify` has a `voice` row that fails if `script.txt` drifts).
5. **Plan.** After any script edit run `kit script <reel> --sync-plan` (it re-points `script-plan.json` at the words that are still spoken and adds a missing payoff beat). Then `kit plan <reel> init`, fill the creative fields, `kit plan <reel> check`, `kit animatic`. Gate B: `kit gate <reel> auto --gate B`.
6. **Build.** `kit plan <reel> scaffold`, write the scenes, cuts on words (`timeline.js`). `kit render --final`, `kit lint`, `kit trace`, `kit pace`. `kit fix <reel> build` for the picture loop.
7. **Sound.** `kit export`, then the real-sound step. If the real-sound tools are not installed it keeps the kit's own sound and says so; carry on.
8. **Final checks, on the exact final file.** `kit qa`, `gate_qa`, `kit verify --final`, the final fact check with a fresh re-read, `kit look` (a fresh agent reads the sheets), `/reel-review` (a fresh agent scores it). Any rebuild means these run again. `kit fix <reel> final` is the one work order.
9. **Stop the loops.** The build and final loops stop after `autopilot.max_rounds` rounds (default 2), or sooner when a round gains nothing. Then restore the best build, and say plainly what is still under the bar. Never ask the owner to carry on the loop.
10. **Hand over.** Caption and hashtags (`/caption-and-hashtags`, at most 5, one ask), the cover (`kit cover <reel>`: with no `cover.html` it uses the hook's last frame; a designed `cover.html` is better), then `kit present <reel>`: the finished video, the scores, what passed, and the honest list of what did not. Say where the files are. Stop.

## Never
- Record Gate C, post, schedule or reply to anyone. The owner says yes to the presented final.
- Clear a facts row, use an owner override that is not autopilot's, or change the bar.
- Use the free built-in voice, or spend on anything but the reel's own voice take.
- Ask a question in the middle of a run. Choose, note the choice on the final card, and go on.
- Rebuild a reel again and again to chase a score. The caps in stage 9 are the rule.
