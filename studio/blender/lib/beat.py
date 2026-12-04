# beat.py: the word-to-frame contract, in plain Python (no Blender), so the kit tool, the recipes and the tests share one copy.
#
# The beat grid of a reel is its spoken words (build/words.json). A Blender shot starts on its cut word (the shot's first word),
# so frame 0 of the clip is that word's start. A beat word at time t lands on frame round((t - clip_start) * fps). Every recipe
# makes its move LAND or PEAK on those frames: the envelope below is 1.0 exactly on a cue frame and lower on every other frame,
# and the waypoint progress reaches its next waypoint exactly on a cue frame (the move lands on the word, never parks).
import math


def word_frame(t, clip_start, fps=30):
    """The clip frame a word at reel time t lands on (0 is the clip's first frame)."""
    return int(math.floor((float(t) - float(clip_start)) * fps + 0.5))


def clip_frames(t0, t1, fps=30):
    """How many frames a shot from t0 to t1 needs (at least 1)."""
    return max(1, int(math.floor((float(t1) - float(t0)) * fps + 0.5)))


def envelope(f, cues, attack=4, decay=9):
    """A punch per cue: rises over `attack` frames, is exactly 1.0 on the cue frame, then rings down over about `decay` frames.
    Unique peak: the frame before and the frame after are always lower, so the peak frame IS the cue frame."""
    best = 0.0
    for c in cues:
        d = f - c
        if -attack <= d < 0:
            v = ((attack + d) / float(attack + 1)) ** 2
        elif d == 0:
            v = 1.0
        elif 0 < d <= decay * 3:
            v = math.exp(-3.0 * d / float(decay)) * 0.82
        else:
            v = 0.0
        best = max(best, v)
    return best


def peaks(values, floor=0.5):
    """Frames where values has a strict local maximum at or above floor (the measured beat frames)."""
    out = []
    n = len(values)
    for i, v in enumerate(values):
        if v < floor:
            continue
        left = values[i - 1] if i > 0 else -1e9
        right = values[i + 1] if i + 1 < n else -1e9
        if v > left and v >= right:
            out.append(i)
    return out


def _ease(u):
    u = max(0.0, min(1.0, u))
    return u * u * u * (u * (u * 6 - 15) + 10)


def waypoints(n, cues, glide=0.3):
    """Progress 0..1 over n frames that reaches an equal step on every cue frame and eases into it (it lands on the word).
    glide (0..1) keeps a little constant speed in the mix so the move never fully stops between words (the camera never parks).
    Without cues it is one eased move from 0 to 1."""
    marks = sorted(set(c for c in cues if 0 < c < n - 1))
    knots = [0] + marks + [n - 1]
    steps = len(knots) - 1
    out = []
    for f in range(n):
        k = 0
        while k < steps - 1 and f > knots[k + 1]:
            k += 1
        a, b = knots[k], knots[k + 1]
        u = (f - a) / float(max(1, b - a))
        local = (1 - glide) * _ease(u) + glide * max(0.0, min(1.0, u))
        out.append((k + local) / float(steps))
    return out


def burst_time(f, cue, fps=30):
    """Seconds since the cue frame (negative before it): particle and impact recipes are pure functions of this."""
    return (f - cue) / float(fps)
