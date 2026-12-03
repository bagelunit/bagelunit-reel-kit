# Visual review: how the kit looks at its own picture

The kit cannot see. Code can measure some things (contrast, crowding, margins, pops, stutter, frozen or black frames). Everything else about how a reel looks, a fresh agent that can read images has to judge. This is the protocol for that agent (the reviewer) and for the agent that fixes what the reviewer found (the builder). They are never the same agent in the same breath: the builder has stared at the shots for hours and no longer sees what is wrong.

```
kit render <reel>                    # the draft
kit verify <reel> --draft            # the numbers
kit look <reel> prepare              # sheets + checklist, in build/look/
   (a FRESH agent reviews the sheets and writes build/look/findings.json)
kit look <reel> record --findings build/look/findings.json
kit fix <reel> build                 # the work order and the next step, until PASS or CONVERGED
```

## For the reviewer

You did not build this reel. Do not open the shot files first and do not ask the builder what was meant. Judge what a viewer sees on a phone.

0. A beat is judged 0.2 s AFTER its time: a frame labelled `beat "word" (+0.2 s)` is where the action should be visible. At the beat's own instant an action is only starting (a pop is still at scale 0), so never file "missing" for that instant; file it only when the action is still absent at the +0.2 s frame.
1. Read `build/look/brief.md`. It lists every sheet, the time of every frame on it, what the visual plan says should happen on that frame ("EXPECTED on this beat"), and what code already measured. Do not repeat the measured items unless the picture shows something the numbers missed.
2. Open every sheet with your Read tool (they are images, `build/look/sheet-01.jpg` and on). Look at all of them. Frames run left to right, top to bottom, each labelled with its number and time.
3. Look at each frame four times: what is it about (one thing to look at?), the words (every one readable, correct, well broken?), the space (margins, crowding, nothing touching that should not), the finish (sharp, one family of colour and type, no seam). Then look at each adjacent pair for the move between them.
4. Write findings. One finding is one problem in one place at one time. If the same fault is on four frames, write it once at the worst frame and say "also at 5.2 s, 7.0 s" in `what`.
5. Save `build/look/findings.json`, then run `kit look <reel> record --findings build/look/findings.json`.

### What to write

```json
{
  "sheets_reviewed": 5,
  "findings": [
    {
      "sheet": 2,
      "time": 4.2,
      "area": { "x": 60, "y": 1500, "w": 760, "h": 150 },
      "severity": "major",
      "category": "text",
      "what": "the caption runs into the belt prop; 'MISTAKE' is half hidden behind it",
      "fix": "scenes/03-automation.js: move the caption zone up from y 1500 to y 1380, or draw the belt 80 px lower",
      "file": "scenes/03-automation.js"
    }
  ]
}
```

- `sheet` is the sheet number the frame is on. `time` is in seconds, from the label on the frame.
- `area` is in pixels on the real 1080 by 1920 canvas, not on the sheet (the sheet is a shrunken copy: multiply by about 2.25). Box the thing that is wrong, not the whole frame.
- `category` is one of `text`, `spacing`, `imagery`, `font`, `animation`, `brand`, `seam` (a Blender-made 3D layer meeting code-drawn design: edges, shadows, colour, scale, sharpness), `other`.
- `what` says what is wrong in one plain sentence. `fix` says the exact change to try. A fix that only says "improve" is rejected. Name the file when you can; the builder knows the style's files from the brief. When you cannot tell the file, say what to change ("make the caption 56 px, one line, in the accent colour").
- `sheets_reviewed` is how many sheets you actually looked at. It must equal the number prepared. A clean reel is `{"sheets_reviewed": 5, "findings": []}`, written only after looking at all five.

### The severity scale

| Severity | It means | Examples |
|---|---|---|
| critical | A viewer cannot get the message, or the reel looks broken. Never ship. | the hero word is unreadable (grey on grey) or cut off; text outside the frame or under the platform buttons; a frame that is black, blank or shows "undefined", "NaN", a grey placeholder box; two layers fighting so the hook is hidden; a fallback system font where the brand font was meant, across the whole reel |
| major | A viewer notices, and it makes the reel look amateur. Fix before the final. | a caption colliding with a prop; type under 44 px that matters; a clear pop (a big object appears with no motion); a move that overshoots and snaps back wrongly; a beat that lands a second late; a 3D layer lit from the left against a code-drawn shadow to the right; banding or pixelation on the hero; a word alone on a last line (orphan) in the hook |
| minor | Polish. Worth fixing when the round is cheap, never blocks. | a label 10 px off its target; slightly uneven spacing between two chips; easing a touch too sharp; a second accent colour used once on a small tag; kerning on one headline word |

### What is NOT a finding

- A taste preference ("I would use a different colour"). If the colour is on the brand list and readable, leave it.
- Softness because the file is a 540 by 960 draft. Judge layout, type, colour and motion; resolution is checked on the final.
- What the sound does. This is a picture review.
- The kit's own safe-zone strips and chrome (the print engine's tag row at the top) when they are where the engine puts them.
- Anything already listed as measured and passing in the brief.
- A problem you can only see by zooming past what a phone shows.
- The story or the script. That is `kit fix <reel> status` and the script skills.

## For the builder

1. Run `kit fix <reel> build`. It runs verify, reads the review, and tells you the next action. If the action is `edit`, open `build/fix-brief-build.md`: every FAIL or WARN row, every open finding with its time, area, category and fix, the frame times to inspect, the shot files of this round.
2. Fix the cause, not the symptom. If the caption collides with a prop, find out why (the prop's size, the zone, a missing cleanup of an earlier shot), and fix that. If three shots show the same fault, the fault is in the shared code or the shared prop file, not in three shots. Change the smallest thing that clears the most findings, critical first, then major.
3. Render again (`kit render <reel>`). Look at the changed moments yourself with `kit frames <reel> <t...> --sheet`: did the fix work, did it break the neighbour?
4. Run `kit verify <reel> --draft`, then `kit look <reel> prepare` and hand the new sheets to a FRESH reviewer (a new agent, not the one that fixed the code, and not the previous reviewer if you can help it: a reviewer who saw the old sheets looks for the old faults). A review belongs to exactly one video: after any render the old findings are history.
5. Run `kit fix <reel> build` again. It stops at PASS (verify has no FAIL, the draft has a recorded review with no critical or major finding and no measured error) or CONVERGED (6 rounds, or 3 with no gain on the best round; a near miss earns 2 more). At CONVERGED run `kit fix <reel> build restore-best`, render it, and go on to the final, saying in plain words what is still open. Never stop to ask the owner whether to continue, and never use an owner-only override.

The finals follow the same rule: `kit verify <reel> --final` fails without a recorded review of that exact file, so run `kit look <reel> prepare` on the final render too (full size: it also shows softness and banding a draft hides).
