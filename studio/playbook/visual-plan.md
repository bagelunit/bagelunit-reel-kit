# The visual plan (Gate B)

The visual plan decides what the viewer sees on every word, before any shot code is written. It is a file, `reels/<slug>/visual-plan.json`, that tools can read, check, draw as an animatic and turn into code stubs. `STORYBOARD.md` stays for notes; the plan is the source of truth for Gate B.

```
kit plan <reel> init        draft the plan from script.txt, build/words.json and script-plan.json (structure only)
kit plan <reel> check       validate it; writes build/plan-check.json
kit animatic <reel>         render build/animatic.mp4 (with the voice) and build/animatic-sheet.jpg from the plan
kit plan <reel> scaffold    write shot-file stubs for the reel's style from the plan (never over a file that exists)
```

Order: script (Gate A) and voice, then `init`, fill the creative fields, `check`, `animatic`, show the animatic and sheet at Gate B, then `scaffold` and build. Gate B refuses until `check` has passed for this exact plan and the animatic is as new as the plan.

## What the tools fill and what you write

`init` fills structure only: the shot cuts, the word indices and times, the stressed words and the cue times, and the plan beat's visual where one matches. It drafts each `idea` as the shot's spoken words, and `check` refuses that draft until you rewrite it as one idea in your own words. It never invents the creative part. These fields start empty and `check` flags every one until you write it: `concept`, each shot's `idea`, `hero`, `zone`, `beats[].action`, `alive`, `camera`.

## Schema (version 1)

```json
{
  "version": 1,
  "style": "print",
  "concept": {
    "world": "one physical object, machine or place whose behaviour IS the argument, and why it fits",
    "props": ["3 to 6 things invented from THIS script"],
    "wow": ["one per section"],
    "test": "why this frame could not sit in someone else's reel"
  },
  "shots": [
    {
      "id": "01-hook",
      "name": "short label",
      "words": [0, 12],
      "t0": 0.0, "t1": 3.2,
      "idea": "one idea in one sentence",
      "hero": "the one thing the viewer looks at",
      "zone": "top | middle | lower | full",
      "on_stage": ["what is already there and stays"],
      "beats": [
        { "word": "thumb", "index": 7, "t": 1.2, "action": "what enters or changes on this word" }
      ],
      "alive": ["each element's idle life: ticks, sways, types, blinks, floats"],
      "camera": "push | drift | kick | cut | whip | hold-with-drift, and on which word",
      "new_props": ["invented props this shot needs as new code"],
      "tool": "code",
      "asset": "",
      "sound": ["whoosh at the cut", "stamp on the hit"],
      "visual": "the script plan beat's visual this shot carries"
    }
  ]
}
```

- `words` are indices into `build/words.json`, inclusive. Shots run in order, cover every word with no gap and no overlap, and `t0`/`t1` come from the words (never typed seconds; `check` recomputes them and `init` writes them for convenience). A shot starts on its first word's start (the first shot at 0) and ends where the next one starts. The last shot ends at the last word plus the reel's `tail` (0 when `reel.json` has none; the animatic adds 0.6 s so the end is visible).
- A beat is a stressed word: `index` is a word inside the shot, `t` is that word's start, and `action` is what the picture does on it. The word must be spoken in the shot.
- `zone` is where the hero sits inside the safe area (x 60 to 960, y 250 to 1620): `top` y 250 to 700, `middle` y 700 to 1250, `lower` y 1250 to 1620, `full` the whole safe area. Any other value is not inside the safe area: `check` errors and the animatic draws that hero in red in the bottom strip.
- `sound` is a list of notes and cue lines. A line `"<name> @<word>"` (`"pop @ten"`, `"stamp @mistakes -3"` for 3 dB down, `"whoosh @cut"` for the shot's first word, `"ten#2"` for the second time a word is spoken) is a real cue: `kit soundplan <reel>` checks it and writes `build/sfx.plan.json`, and the sound step and the real-sound step add those cues to the engine's cut sounds (a planned cue replaces an automatic one within 0.2 s). A line with no `@` is only a note. Names: whoosh swoosh pop click tick type cash stamp thud boom impact shimmer riser.
- `tool` is `code` (the style's own drawing, the default and the norm), `blender` (a 3D clip made with `/blender-shot`), `generated` (an AI shot, recorded with `/generated-shots`) or `clip` (a licensed or own clip). Anything but `code` names its `asset` and is shown at Gate B with what it costs.

## What `check` enforces

| Rule | Level |
|---|---|
| The file is valid and `style` matches `reel.json` | error |
| Shots cover words 0 to the last word, in order, with no gap or overlap | error |
| A shot is 1.0 to 5.0 s: warn under 1.0 or over 5.0 s, error under 0.8 or over 8 s. A scenes style runs best at 2.5 to 8 s a scene, so plan its shots in that band (`kit scene plan` notes shorter scenes) | error / warn |
| Every shot has `idea`, `hero`, `zone`, `camera` and at least one `alive` item | error |
| Every shot has at least one beat, and about one beat for every 1.2 s of the shot | error / warn |
| Every beat word is spoken inside its shot; `t` matches the word's start | error |
| Beats in a shot are at least 0.25 s apart (they must be readable) | warn |
| The hook: the first shot has a beat within its first 1.5 s and a non-empty `visual` | error |
| The last shot carries the ask | warn |
| No three shots in a row with the same `zone` and the same `hero` | warn |
| The concept is complete: a world, 3 to 6 props, a wow, a test | error |
| Every script-plan beat's `cue` word appears as a beat in the shot that speaks it | error |
| A non-`code` tool names an `asset` | error |
| In a no-face reel (`presenter: false` or constant motion) no hero is the presenter | error |
| The plan's changes per second (beats plus cuts) is at least 0.8 over the whole reel | warn |

`check` prints each finding, the summary (shots, average shot length, beats per second, tools used) and PASS or FAIL, and writes `build/plan-check.json`: `{ "result": "PASS" | "FAIL", "ok": true | false, "plan_sha256": <SHA-256 of the bytes of visual-plan.json>, "shots", "errors", "warnings", "summary", "checked_at" }`, so Gate B can tell the checked plan from a changed one.

## The animatic

`kit animatic` draws the plan as a wireframe video with the real voice under it, in the style's palette: for every shot a labelled hero box in its zone, the idea, the spoken words appearing on time, each beat's action popping in on its word, the cuts on their words, a timecode and a progress bar, and the safe zone drawn so a hero outside it is obvious. It is deterministic (a pure function of time). It is a plan, not a preview of the finished look: its job is to let you see the timing, the pace and the layout before any code exists. `build/animatic-sheet.jpg` is one still per shot with its idea and beats, and `build/animatic.json` records `{ plan_sha256, rendered_at, video, video_sha256, seconds }` so Gate B can tell which plan the video was drawn from. The caption sits in the lower middle for every style.

## Scaffold

`kit plan <reel> scaffold` writes the code skeleton from the plan so the build follows it: for a shot style the timeline cuts and a shot file per shot with each beat as a word cue (`wordAt`, `at`) and the plan's actions as comments; for a scenes style the `scenes.json` entries and a shot file per scene with `V.at` cues. It never overwrites an existing file. `kit start` already writes a starter `timeline.js`, `cuts.js` and `scenes.json`, so scaffold writes the plan's version beside it (`timeline.plan.js`, `cuts.plan.js`, `scenes.plan.json`) and prints the `mv` command that swaps it in. It refuses a plan that has errors in its coverage or its beat words. A style that has no scaffold yet (talking) says so.

## Hook devices (optional, information only)
Add a `devices` list to `visual-plan.json` for what the reel uses. `kit plan check` reports on them and never blocks.
- `proof-card`: the standard shot for news, repo, demo and warning reels. Use `k.ui.proofCard(g, w, h, t - shot.t0, { host, path, heading, quote, at })` to show the official page, the exact line highlighted and a SOURCE badge. The quote and URL must match `sources.json`.
- `open-loop-bar`: a progress bar with flags that fills as the reel plays and teases open questions. List `devices.open_loops: [{ label, opens_shot, closes_shot }]` and set `reel.json` `progress: { flags: [word, ...], loops: [{ label, open, close }], name }`. Every loop must be closed by a later shot.
- `loop-ending`: the last shot's visual says how the final frame leads back to the first.
