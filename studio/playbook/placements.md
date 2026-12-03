# Placements: one reel, cut for 9:16, 4:5 and 1:1

A reel is made for the full phone screen (9:16, 1080x1920). The same video can also run as a feed post: 4:5 (1080x1350, the tall feed post on Instagram and Facebook) or 1:1 (1080x1080, the square). The kit makes those by **cropping** the finished 9:16 video, not by laying the reel out again.

## The design

Every engine already draws the whole 1080x1920 stage. So a feed placement is just the middle of it:

| placement | file | the part of the 9:16 picture it keeps | where text must sit (in 9:16 pixels) |
|---|---|---|---|
| 9:16 | 1080x1920 | all of it | x 60 to 960, y 250 to 1620 (the kit's safe zone) |
| 4:5 | 1080x1350 | y 285 to 1635 (the middle 1350) | x 60 to 1020, y 345 to 1575 |
| 1:1 | 1080x1080 | y 420 to 1500 (the middle 1080) | x 60 to 1020, y 500 to 1400 |

The text area is the crop with a margin inside it: 60 px all round for 4:5, 80 px at the top and 100 px at the bottom for 1:1 (a square feed post sits close to the account name above it and the buttons below it). The numbers live in one file, `studio/aspects.json`, which both the Python and the JavaScript tools read.

Because it is a crop, backgrounds extend by themselves and text keeps its size. What a crop cannot do is move anything: a headline at y 300 is simply cut off in the square. So the shots are built from the start so that everything that matters sits where every crop keeps it.

## When to use it

- A paid ad that runs in the feed as well as in Reels and Stories.
- A reel you also want to post as a feed video.
- Not for a reel that only ever runs full screen: leave `placements` out and nothing changes.

Decide before the build, at the plan. A reel built for 9:16 alone usually has a headline near the top or a caption near the bottom that the square cuts.

## Why 1:1 is tight

The square keeps only the middle 1080 px of the 1920. With its margins, text has y 500 to 1400: 900 px, about two thirds of the 9:16 safe zone (1370 px). The top 250 px and the bottom 520 px of the 9:16 frame are gone. That is where a reel usually puts its opening headline and its captions. 4:5 is easier: it keeps the middle 1350 px and text has y 345 to 1575.

## Declare the placements

In `reel.json`:

```json
"placements": ["9:16", "4:5", "1:1"]
```

(or `kit resize <reel> --aspect 4:5 --declare`, which adds it for you). 9:16 is always made; it is the main final. Without `placements`, or with only `["9:16"]`, every tool behaves exactly as before.

Once a reel declares feed placements, every tool that knows the safe area uses the **safe box**: the part every declared placement keeps. With 4:5 it is x 60 to 960, y 345 to 1575; with 1:1 (alone or with 4:5) it is x 60 to 960, y 500 to 1400. The x range stays 60 to 960 because the 9:16 final still has the platform buttons on the right.

- `kit plan check` and the builder briefs map the zones into the safe box (with 1:1: top 500 to 796, middle 796 to 1157, lower 1157 to 1400) and say so in the hard rules.
- `kit animatic` draws the crop edges and the safe box, and the hero boxes inside it.
- `kit scene check` (the template styles) checks every scene against the safe box.
- `kit qa`, `kit verify` and `kit look` check every text box against it.
- `kit trace` checks each shot's action against the mapped zones.

## How to build shots that survive every crop

- Keep every word the viewer must read inside the safe box. Backgrounds, textures and decoration should still fill the whole 1080x1920 frame, so nothing looks empty in 9:16.
- Captions: put them inside the box. In the print style, set `reel.json` `"captions": {"y": ...}` (the headline's first baseline); the pill caption sits at y 1040 by default, which every crop keeps.
- The print style's own chapter tag and handle sit at the top (y about 130): they drop out of a feed crop whole, which is fine. If the feed file needs the handle, put it in the shot.
- A hero that moves (a slide in, a camera push) should stay inside the box for the time it matters. A text box on screen for under 0.3 s is not judged.
- In 1:1, plan fewer, bigger things: the frame is short, so a stack of three cards becomes two.
- Depth: text drawn inside the 3D scene is not measured by the kit, so look at the frames of each crop yourself.

## The commands

```
kit resize <reel> --aspect 4:5 [--declare]        which shots and texts the crop would cut, and where to build them
kit plan <reel> check                              the plan, with the zones mapped into the safe box
kit render <reel> --final  and  kit export <reel>  the 9:16 final, as always
kit export <reel> --placement all                  the final, then out/placements/<name>-4x5.mp4 and <name>-1x1.mp4
kit qa <reel> --placement 4:5                      the 4:5 file: 1080x1350, loudness, sync, text; writes build/qa-4x5.json
kit verify <reel> --final                          adds a placements row for a reel that declares them
```

Before it crops, `kit export --placement` (and `kit resize --render`) checks every text box that is on screen for 0.3 s or more against the placement's text area. If one would be cut, that placement is refused with the shot, the time, the box and the fix ("move it inside y 500..1400"), and nothing is written for it. `--force` crops anyway and the record says so. Without any text-box data (no full `kit render` yet) it refuses too, because nothing shows the text survives.

What is written:

- `out/placements/<name>-4x5.mp4` and `out/placements/<name>-1x1.mp4`: 1080 wide, the same frame rate, H.264 high, yuv420p, the audio copied from the final. They sit in their own folder on purpose: Gate C, `kit qa`, `kit verify`, `kit trace` and the publisher all read "the newest file in out/", which must stay the 9:16 final. A placement file never replaces it.
- `build/placements.json`: each file with its SHA-256, its crop, and the SHA-256 of the final it was cut from.
- `build/qa-4x5.json`, `build/qa-1x1.json`: the QA of each placement file. `build/qa.json` stays the main final's, which Gate C reads.

The `kit verify --final` row: PASS when every declared placement has a file cut from this final after it was made and passed by `kit qa`; WARN when one is missing or not checked yet (or was cut with `--force`); FAIL when one is older than the final, was cut from another file, has changed since, or fails `kit qa`. After a new final, cut the placements again.

## What it does not do

- It is one composition, cropped. A native re-layout, a different composition per placement (the hero higher for 4:5, bigger type for 1:1, its own cut per shot), is still future work.
- It does not move or resize text for you. The checks tell you where; the shot code moves it.
- Gate C approves the 9:16 final. The placement files are cut from that exact file and recorded with its fingerprint; post them by hand or through your ad platform.
