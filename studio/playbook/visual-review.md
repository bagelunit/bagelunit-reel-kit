# Looking at the frames: what to check by eye

The kit measures some things (contrast, crowding, margins, pops, stutter, frozen or black frames) and shows them under "Measured" and "Flagged by the kit" on `kit present`. Those numbers are information only. Everything else about how a reel looks is for a person to judge: you, or the builder looking at the frames. Nothing here is scored or recorded, and nothing blocks. The person who watches the finished reel decides if they like it (Gate C).

Look at a draft with `kit frames <reel> <t...> --sheet` (a sheet of stills), then judge what a viewer sees on a phone.

## What to look at

Look at each frame four times:

1. **What is it about?** One thing to look at, not three.
2. **The words.** Every one readable, correct and well broken. Nothing in the bottom 300 px or the right 120 px, where the app covers it.
3. **The space.** Margins, crowding, nothing touching that should not.
4. **The finish.** Sharp, one family of colour and type, no seam where a 3D layer meets code-drawn design (edges, shadows, colour, scale).

Then look at each pair of neighbouring frames for the move between them.

## Reading the frames

- A beat is judged 0.2 s after its time. At the beat's own instant an action is only starting (a pop is still at scale 0), so only worry when the action is still missing 0.2 s later.
- A 540 by 960 draft is soft on purpose. Judge layout, type, colour and motion on a draft, and softness and banding on the final at full size.
- Judge the picture only. Sound is a separate listen.

## What is worth fixing

| Size of problem | Examples |
|---|---|
| Fix before anything else | the hero word is unreadable (grey on grey) or cut off; text outside the frame or under the app buttons; a frame that is black, blank or shows "undefined", "NaN" or a grey placeholder box; two layers fighting so the hook is hidden; a fallback system font where the brand font was meant |
| Fix before the final | a caption colliding with a prop; type under 44 px that matters; a big object that appears with no motion; a beat that lands a second late; a 3D layer lit from the left against a code-drawn shadow to the right; banding or pixelation on the hero; a lone word on the last line of the hook |
| Polish when cheap | a label 10 px off its target; slightly uneven spacing between two chips; easing a touch too sharp; a second accent colour used once on a small tag |

Not a problem: a taste preference ("I would use a different colour") when the colour is on the brand list and readable, and anything you can only see by zooming past what a phone shows.

## Fixing

Fix the cause, not the symptom. If a caption collides with a prop, find out why (the prop's size, the zone, a missing cleanup of an earlier shot). If three shots show the same fault, the fault is in the shared code or the shared prop file, not in three shots. Change the smallest thing that clears the most problems, the worst first. Render again, look at the changed moments with `kit frames`, and check the neighbours did not break. Then give the person the draft to watch.
