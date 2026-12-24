#!/usr/bin/env python3
"""Motion check: something moves every second.

Usage: python3 scripts/qa/motion_check.py <slug|path.mp4> [--fps 10] [--json]

Samples the video at --fps, downscaled and grey, and for every second measures
the share of the picture that changes between frames (pixels that move more
than 10 grey levels). A second is STILL when less than 1.5% of the picture
changes on average, and SLOW when less than 4% does. Captions alone usually
change under 1.5%, so a still second means only text (or nothing) moved.

It prints each still or slow stretch with its time, the share of seconds that
move, and the longest still run. Information, not a gate. A good target is no still second and
no slow run longer than 2 seconds.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

W, H = 180, 320
STILL, SLOW, LEVEL = 1.5, 4.0, 10


def find_video(arg):
    p = Path(arg)
    if p.suffix == ".mp4" and p.exists():
        return p
    for d in [Path("reels") / arg, *Path("reels").glob(f"*/*/*/{arg}")]:
        v = d / "out" / f"{arg}.mp4"
        if v.exists():
            return v
    sys.exit(f"no video found for {arg}")


def frames(path, fps):
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-i", str(path), "-vf",
           f"fps={fps},scale={W}:{H},format=gray", "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, capture_output=True, stdin=subprocess.DEVNULL).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.int16)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    fps = 10
    if "--fps" in sys.argv:
        fps = int(sys.argv[sys.argv.index("--fps") + 1])
        args = [a for a in args if a != str(fps)]
    if not args:
        sys.exit(__doc__)
    video = find_video(args[0])
    f = frames(video, fps)
    changed = (np.abs(np.diff(f, axis=0)) > LEVEL).mean(axis=(1, 2)) * 100
    secs = []
    for s in range(int(np.ceil(len(changed) / fps))):
        chunk = changed[s * fps:(s + 1) * fps]
        if len(chunk):
            secs.append(float(chunk.mean()))
    label = ["still" if v < STILL else "slow" if v < SLOW else "moving" for v in secs]
    runs, cur = [], None
    for i, l in enumerate(label + ["end"]):
        if cur and (l != cur[0]):
            runs.append((cur[0], cur[1], i))
            cur = None
        if l in ("still", "slow") and cur is None:
            cur = (l, i)
    still_n = label.count("still")
    slow_n = label.count("slow")
    longest = max([e - b for k, b, e in runs if k == "still"], default=0)
    out = {"video": str(video), "seconds": len(secs), "still": still_n, "slow": slow_n,
           "moving_share": round(100 * label.count("moving") / max(len(secs), 1)),
           "longest_still": longest,
           "runs": [{"kind": k, "from": b, "to": e} for k, b, e in runs],
           "per_second": [round(v, 2) for v in secs]}
    if "--json" in sys.argv:
        print(json.dumps(out))
        return
    print(f"{video.name}: {len(secs)} s, moving {out['moving_share']}%, "
          f"still {still_n} s, slow {slow_n} s, longest still run {longest} s")
    for k, b, e in runs:
        if e - b >= 1:
            print(f"  {k:5} {b:>3}s to {e:>3}s")


if __name__ == "__main__":
    main()
