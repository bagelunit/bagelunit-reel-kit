#!/usr/bin/env python3
"""Does the picture shake or vibrate? (kit qa runs this as its "shake" check; ffmpeg and numpy only.)

  python3 tools/shakecheck.py <video.mp4> [--json]

A shaking picture is one whose parts jump back and forth, frame after frame: a camera shake, a screen shake, a character that
trembles, a label that hops left and right. The owner never wants one in a reel, so the kit measures it instead of trusting the
builder. The video is read at 30 frames a second, 135 x 240 gray, cut into 6 x 10 patches. For every patch the kit finds how far
the patch moved since the last frame (up to 3 reduced pixels, about 24 px of the real frame, in any direction). A patch VIBRATES
when its movement flips direction at least 3 times in 8 frames, and 6 or more patches vibrating together is a shake. A pan, a
push, a whip between shots, a cut, a flash or a fade moves one way (or jumps further than the search covers), so it is not a shake.

  PASS  nothing flagged                          WARN  something flagged, but under 0.4 s in one stretch and under 0.8 s in all
  FAIL  a stretch of 0.4 s or more, or 0.8 s or more flagged in all

Returns {"result", "seconds_flagged", "stretches": [[start, length, most patches vibrating]], "frames"}. SKIPPED (None) when the video cannot be read.
"""
import json
import subprocess
import sys

try:
    import numpy as np
except ImportError:                                   # pragma: no cover
    np = None

W, H, FPS = 135, 240, 30
FAIL_RUN = 0.4        # seconds in one stretch
FAIL_TOTAL = 0.8      # seconds in all


def read_frames(video):
    cmd = ['ffmpeg', '-v', 'error', '-i', str(video), '-vf', f'fps={FPS},scale={W}:{H},format=gray', '-f', 'rawvideo', '-']
    try:
        raw = subprocess.run(cmd, capture_output=True).stdout
    except OSError:
        return None
    n = len(raw) // (W * H)
    if n < 12:
        return None
    return np.frombuffer(raw[:n * W * H], dtype=np.uint8).reshape(n, H, W).astype(np.int16)


GH, GW, RANGE = 10, 6, 3         # patches (rows x columns) and the search range of a patch's movement, in reduced pixels
PATCH_FLIPS, PATCH_WIN, PATCHES = 3, 8, 6


def patch_shifts(f):
    """The (dx, dy) each patch moved between frames: shape (frames - 1, GH, GW); 0 where nothing clearly moved."""
    n = len(f)
    a, b = f[1:], f[:-1]
    hh, ww = (H - 2 * RANGE) // GH, (W - 2 * RANGE) // GW
    sads, shifts = [], []
    for dy in range(-RANGE, RANGE + 1):
        for dx in range(-RANGE, RANGE + 1):
            d = np.abs(a - np.roll(b, (dy, dx), axis=(1, 2)))[:, RANGE:H - RANGE, RANGE:W - RANGE]
            d = d[:, :hh * GH, :ww * GW].reshape(n - 1, GH, hh, GW, ww).sum(axis=(2, 4))
            sads.append(d)
            shifts.append((dx, dy))
    sads = np.stack(sads, axis=0)
    idx = np.argmin(sads, axis=0)
    zero = shifts.index((0, 0))
    trust = (sads[zero] - sads.min(axis=0)) > (sads[zero] * 0.25 + 200)      # a clear gain over "did not move"
    dxs = np.where(trust, np.array([x[0] for x in shifts])[idx], 0)
    dys = np.where(trust, np.array([x[1] for x in shifts])[idx], 0)
    return dxs, dys


def patch_runs(f):
    """How many patches vibrate at each frame -> integer array of length frames - 1."""
    dxs, dys = patch_shifts(f)

    def flips(x):
        r = np.zeros(x.shape, dtype=bool)
        r[1:] = x[1:] * x[:-1] < 0
        return r
    r = flips(dxs) | flips(dys)
    k = np.ones(PATCH_WIN)
    cols = [np.convolve(r[:, i, j].astype(float), k, mode='same') >= PATCH_FLIPS for i in range(GH) for j in range(GW)]
    return np.stack(cols, axis=1).sum(axis=1)


def merge(flagged, gap=4):
    """Boolean array -> list of [start_frame, end_frame), joining stretches less than gap frames apart."""
    out, i = [], 0
    while i < len(flagged):
        if flagged[i]:
            j = i
            while j < len(flagged) and flagged[j]:
                j += 1
            if out and i - out[-1][1] < gap:
                out[-1][1] = j
            else:
                out.append([i, j])
            i = j
        else:
            i += 1
    return out


def detect(video, hold_from=None):
    """-> dict, or None when numpy or the video is missing. hold_from: seconds from which the end hold starts (not judged)."""
    if np is None:
        return None
    f = read_frames(video)
    if f is None:
        return None
    counts = patch_runs(f)
    local = counts >= PATCHES
    if hold_from is not None:
        local[int(hold_from * FPS):] = False
    stretches = []
    for i, j in merge(local):
        stretches.append([round(i / FPS, 2), round((j - i) / FPS, 2), int(counts[i:j].max())])
    total = round(sum(x[1] for x in stretches), 2)
    longest = max([x[1] for x in stretches], default=0.0)
    result = 'FAIL' if (longest >= FAIL_RUN or total >= FAIL_TOTAL) else 'WARN' if stretches else 'PASS'
    return {'result': result, 'seconds_flagged': total, 'stretches': stretches, 'frames': int(len(f))}


def describe(r):
    if r['result'] == 'PASS':
        return 'the picture does not shake or vibrate'
    spans = ', '.join(f'{a:.1f}-{a + b:.1f}s' for a, b, _ in r['stretches'][:8]) + (' ...' if len(r['stretches']) > 8 else '')
    return (f'the picture shakes or vibrates for {r["seconds_flagged"]:g} s ({spans}): remove camera or screen shake, trembling and hopping '
            f'labels; a move must go one way (an eased push or pan), never back and forth')


def main(argv):
    if not argv or argv[0].startswith('--'):
        print(__doc__)
        return 2
    r = detect(argv[0])
    if r is None:
        print('SKIPPED: could not read the video (is ffmpeg and numpy installed?)')
        return 0
    if '--json' in argv:
        print(json.dumps(r, indent=2))
    else:
        print(f'{r["result"]}: {describe(r)}')
    return 1 if r['result'] == 'FAIL' else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
