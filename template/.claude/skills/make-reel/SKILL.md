---
name: make-reel
description: >
  Make a whole reel from one line, with no questions: research, one good script draft, the paid voice, the visual plan,
  the scenes, the sound, the file check and the final fact check, ending with the finished video, its caption and cover and one
  honest card (kit present) for the person to watch and decide. Use on /make-reel, or when the user says "make me a reel about ...", "make a reel", "build the whole thing",
  "one line reel". It never posts and never records Gate C; the only things it can stop for are a missing voice key and a missing brand folder.
user-invokable: true
argument-hint: "<what the reel is about, in one line>"
metadata:
  author: BagelUnit
  version: "1.0.0"
---

# Make a reel from one line

The user gives one line. You do the rest, in this order, without asking questions. Every stage is a command and a check. There is no score and no review stage: the person watches the finished reel and decides. Gates A and B record themselves (autopilot, `brand/brand.json` autopilot.gates, on in a new brand folder). Gate C and posting are the owner's yes and are never done here.

Work inside the brand folder (a copy of `template/`). If there is none, the one thing to do first is `/brand-setup`.

## The stages
1. **Read.** `brand/brand.json`, `brand/facts.md`, `brand/learnings.md` if it exists. Take the one line as the topic. Pick format and style from the brand's defaults (`kit styles`); do not ask.
2. **Script.** Read `playbook/script-rules.md` in the engine first. Then `/script-plan`, `/viral-hook-writer`, and write ONE good draft. It has a tease line in its first 10 seconds and pays it off. `kit script` must pass; `kit facts <reel> check` and `/reel-factcheck` clear what it states. Use only facts from `brand/facts.md`.
   A story with invented characters (a robot named Mochi): set `"fiction": true` in the reel's `reel.json`, so an invented name is not treated as a real-world claim. A real person, brand or place is never fiction; a study, "scientists say" and every spoken number are still checked.
   Numbers: the fact check clears every spoken number ("three", "two") against `brand/facts.md`. With a new brand whose facts table is empty, write the script with ordinals ("First mistake") and no cardinals, and no statistics; a reel with no claims can pass. Never clear a facts row yourself.
3. **Gate A.** `kit gate <reel> auto --gate A`. It records itself once the script fact check is a current PASS, before any voice credit is spent.
4. **Voice.** The voice is always a paid one (`kit voice`, ElevenLabs). No key yet: stop and say exactly how to connect it (`SETUP.md` section 3). That is the only stop. After the voice, the words never change (`kit verify` has a `voice` row that shows if `script.txt` drifts).
5. **Plan.** After any script edit run `kit script <reel> --sync-plan` (it re-points `script-plan.json` at the words that are still spoken and adds a missing payoff beat). Then `kit plan <reel> init`, fill the creative fields, `kit plan <reel> check`, `kit animatic`. Gate B: `kit gate <reel> auto --gate B`.
6. **Build.** `kit plan <reel> scaffold`, write the scenes, cuts on words (`timeline.js`). `kit render --final`. `kit lint`, `kit trace` and `kit pace` are information only: look at what they flag and fix what is worth fixing, once. No loops.
7. **Sound.** `kit export`, then the real-sound step. If the real-sound tools are not installed it keeps the kit's own sound and says so; carry on.
8. **Final checks, on the exact final file.** `kit qa`, `gate_qa`, and the final fact check with a fresh re-read. Any rebuild means these run again.
9. **Hand over.** Caption and hashtags (`/caption-and-hashtags`, at most 5, one ask), the cover (`kit cover <reel>`: with no `cover.html` it uses the hook's last frame; a designed `cover.html` is better), then `kit present <reel>`: the finished video, what the kit measured and flagged (information only), what passed, and the honest list of what did not. Say where the files are. Stop there: the person watches the reel and decides, and that yes is Gate C.

## Never
- Record Gate C, post, schedule or reply to anyone. The owner says yes to the presented final.
- Clear a facts row or use an owner override.
- Use the free built-in voice, or spend on anything but the reel's own voice take.
- Ask a question in the middle of a run. Choose, note the choice on the final card, and go on.
- Loop, rebuild or redraft to chase a number. There is no score to reach.
