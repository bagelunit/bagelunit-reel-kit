#!/usr/bin/env python3
"""tracecheck.py: plan versus render. After a reel is BUILT, does the picture really do what visual-plan.json said, on the plan's own
clock? No key, no network; ffmpeg and numpy only.

  python3 tracecheck.py <reel> [video.mp4] [--json] [--no-write]
  python3 tracecheck.py --selftest

Default video: the newest of out/*.mp4, build/video.mp4 and build/draft.mp4 (a fresh draft is traced, not an old final).
Refuses in plain words when the reel has no visual-plan.json or nothing is rendered. Times come from build/words.json the way
`kit plan check` computes them (never typed seconds); without words.json the plan's own t0, t1 and t are used and the report says so.

How it looks: the video is read at 20 frames a second, grey, at 108x192 (one pixel is 10x10 on the 1080x1920 canvas, and a
540x960 draft maps the same way), cut into an 18x32 grid of blocks (60x60 px on the canvas, the grid kit qa uses). Each block's
change is its mean absolute difference over the last 0.1 s. NEWS in a shot is change above twice the block's own usual change in
that shot (its 75th percentile) plus 3 grey levels, so what moves all shot long (a presenter acting, a figure walking, a drifting
backdrop, grain) is not news and a thing landing on a quiet block is. The CHANGE at a moment is the mean news of the 8 blocks with
the most. Caption boxes (kind "caption" in build/text_boxes.json or build/scene_boxes.json) are left out while they are on screen:
a caption that pops on every word is not the plan's action.

  beats    every beat (the stressed word's start t) must change the picture ON the word: the largest change from t-0.10 to t+0.40 s
           must clear the shot's own typical change (its median) by a ratio and an absolute floor (HIT_RATIO, HIT_FLOOR). When the
           only clear change sits 0.10 to 0.70 s before the word it is EARLY, 0.40 to 0.70 s after it is LATE, else MISSED.
           A beat counts as on time when it is HIT or EARLY by 0.25 s or less. For comparison the report gives the share of random
           moments in the same shots that would clear the same bar (a busy picture hits often by chance).
  cuts     every shot boundary after the first needs a clear change within 0.3 s of the shot's t0 (a cut, whip, wipe, push or
           something new landing), against the change around it (1.5 s either side).
  liveness the kit's own still rule (kit qa, tools/qa.py: 0.1 s samples, a 0.3 s window is still when the frame's mean change is
           under 0.5 or no block of an 18x32 grid changes by 2 or more; film grain alone is still): per shot the share of still
           windows and the longest still stretch. The end hold (reel.json "tail", else the engine's default) may stand still.
  hook     the first 0.3 s is not a flat or blank frame (some contrast, and edges that survive the 18x32 block grid, so grain is not
           content), and something moves within the first 0.7 s (kit qa's motion reading).
  zone     (best effort) where the shot's news mostly happens (the 3x3 blocks with the most, averaged over the shot) should
           overlap the plan's zone band: top y 250-700, middle 700-1250, lower 1250-1620, full 250-1620.
  dead end the last shot does not freeze before the end hold.

Findings: ERROR a cut with no change, a flat first frame AND nothing moving in 0.7 s, a shot still for more than 1.2 s, fewer than
70 percent of beats on time; WARN a missed, early or late beat, a zone mismatch, a still stretch of 0.6 to 1.2 s, a flat first
frame or a slow first move on its own, the last shot freezing before the hold. Result PASS when there is no ERROR (so at least 70
percent of beats on time), else FAIL (exit 1). Writes build/trace.json {ok, result, video, video_sha256, plan_sha256, beats_total,
beats_hit, beats_missed, hit_rate, shots: [{id, t0, t1, still_longest, zone_ok}], findings: [{level, kind, shot, word, t,
message}], checked_at} unless --no-write; --json prints it.
"""
import datetime
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore                                       # noqa: E402
from qa import MOTION_FLOOR, MOTION_RUN, MOTION_BLOCK_FLOOR, end_hold   # noqa: E402  the kit's one still rule and end hold

TOOL = 'trace'
PLAN_FILE = 'visual-plan.json'
OUT_FILE = 'trace.json'

FPS = 20                     # samples a second
W, H = 108, 192              # analysis picture: 1 px = 10x10 px of the 1080x1920 canvas
BLOCK = 6                    # px of the analysis picture per block: an 18x32 grid of 60x60 canvas px (the grid kit qa uses)
GX, GY = W // BLOCK, H // BLOCK
LAG = 2                      # change is measured over 0.1 s (two samples), so a style animating on twos still reads
TOPK = 8                     # change = mean of the 8 blocks that changed most (about 1.4 percent of the picture)
BLOCK_USUAL = 75             # a block's usual change in a shot: this percentile of its change over the shot ...
BLOCK_TIMES = 2.0            # ... and only change above this many times it, plus BLOCK_GRAIN, is news (a drifting texture swings
BLOCK_GRAIN = 3.0            # between half and one and a half times its usual; a thing landing on a quiet block is 10 to 100 times it)

# calibrated on synthetic reels (boxes landing on exact words, 0.5 s late, a drifting frame, grain only) and on real renders
# (a Print starter, a stick-figure-folk starter and a filled Print reel); see setup/test-trace.mjs
HIT_RATIO = 2.0              # a beat's change must be at least this many times the shot's median change
HIT_FLOOR = 6.0              # ... and this much above it (news, grey levels): grain and idle motion read 0 to 2, text writing on
                             # 7 to 15, a card or box landing 40 to 100
HIT_WINDOW = (-0.10, 0.40)   # the change belongs to the word when it comes from 0.10 s before it to 0.40 s after it
NEAR = 0.70                  # a clear change farther than this from the word is not counted as the beat's at all
ON_TIME = 0.25               # an early change this close still counts as on time
CUT_WINDOW = 0.30            # a cut needs a clear change within this of the shot's t0
CUT_CONTEXT = 1.5            # the change a cut is compared with: 1.5 s either side
CUT_SETTLE = 0.15            # after a cut the first 0.15 s belongs to the cut, not to the shot's typical level
PASS_RATE = 0.70             # share of beats on time for a PASS
LIFT = 0.20                  # ... and it must beat the chance rate (random moments clearing the same bar) by this much
CHANCE_CEILING = 0.80        # at or above this chance rate the trace cannot tell timing from luck: a warning, not a verdict
STILL_WARN, STILL_ERROR = 0.6, 1.2
HOOK_FLAT_STD = 4.0          # a first frame with less contrast than this (std, grey levels) is flat: grain alone reads about 1.5
HOOK_FLAT_EDGE = 0.6         # ... or with less edge than this between neighbouring blocks (a smooth gradient, a blank card): one
                             # 120 px square on a plain frame reads about 2.5, grain about 0.3
HOOK_MOVE = 0.7
ZONE_FLOOR = 0.3             # a shot whose busiest area has less news than this above its typical block is too quiet to place
ZONES = {'top': (250, 700), 'middle': (700, 1250), 'lower': (1250, 1620), 'full': (250, 1620)}
CAPTION_KINDS = {'caption', 'subtitle', 'captions'}


def newest_video(project, given=None):
    """The video to trace: the one given, else the newest of out/*.mp4 (temporary *.tmp.* left out), build/video.mp4 and
    build/draft.mp4, or None."""
    if given:
        return Path(given)
    found = [f for f in (project / 'out').glob('*.mp4') if '.tmp.' not in f.name] if (project / 'out').is_dir() else []
    found += [f for f in (project / 'build' / 'video.mp4', project / 'build' / 'draft.mp4') if f.is_file()]
    return max(found, key=lambda f: f.stat().st_mtime) if found else None


# -- measuring the video ---------------------------------------------------------------------------------------------

def decode(video):
    """Grey frames (n, H, W) uint8 at FPS, area-scaled."""
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(video), '-an', '-vf',
                          f'fps={FPS},scale={W}:{H}:flags=area,format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
    n = len(raw) // (W * H)
    return np.frombuffer(raw[:n * W * H], np.uint8).reshape(n, H, W)


def block_mean(a):
    """(..., H, W) -> (..., GY, GX) block means."""
    return a.reshape(*a.shape[:-2], GY, BLOCK, GX, BLOCK).mean(axis=(-3, -1))


def measure(frames):
    """Everything the checks read, from the grey frames:
       blocks  (n, GY, GX) mean absolute change inside each block over the last 0.1 s (0 for the first LAG samples)
       mean10, block10  the kit qa readings at 10 a second: the frame's mean change and the largest block-mean change
       first   (std, edge) of each frame in the first 0.3 s: contrast of the picture, mean step between neighbouring blocks"""
    import numpy as np
    f = frames.astype(np.int16)
    n = len(f)
    blocks = np.zeros((n, GY, GX), np.float32)
    for i in range(LAG, n):
        blocks[i] = block_mean(np.abs(f[i] - f[i - LAG]).astype(np.float32))
    ten = f[::FPS // 10]
    mean10 = [0.0] + [float(np.abs(ten[i] - ten[i - 1]).mean()) for i in range(1, len(ten))]
    bm = block_mean(ten.astype(np.float32))
    block10 = [0.0] + [float(np.abs(bm[i] - bm[i - 1]).max()) for i in range(1, len(ten))]
    first = []
    for i in range(min(n, int(0.3 * FPS) + 1)):
        x = f[i].astype(np.float32)
        g = block_mean(x)
        edge = (np.abs(np.diff(g, axis=0)).mean() + np.abs(np.diff(g, axis=1)).mean()) / 2
        first.append((float(x.std()), float(edge)))
    return {'blocks': blocks, 'mean10': mean10, 'block10': block10, 'first': first, 'n': n}


def caption_mask(project, n, duration):
    """(n, GY, GX) bool, True where a caption box is on screen (padded 60 px and 0.15 s), and a note saying where it came from."""
    import numpy as np
    mask = np.zeros((n, GY, GX), bool)
    boxes, src = [], None
    tb = kitcore.read_json(project / 'build' / 'text_boxes.json', None)
    if isinstance(tb, dict):
        secs = tb.get('seconds')
        if isinstance(secs, (int, float)) and abs(secs - duration) > 1.0:
            return mask, f'captions NOT masked: build/text_boxes.json is from a render of {secs:.1f} s, this video is {duration:.1f} s'
        tb = tb.get('boxes')
    if isinstance(tb, list) and tb:
        boxes, src = [b for b in tb if isinstance(b, dict) and b.get('kind') in CAPTION_KINDS], 'build/text_boxes.json'
    else:
        sb = kitcore.read_json(project / 'build' / 'scene_boxes.json', None)
        if isinstance(sb, list) and sb:
            boxes, src = [b for b in sb if isinstance(b, dict) and b.get('kind') in CAPTION_KINDS], 'build/scene_boxes.json'
    if src is None:
        return mask, 'captions not masked (no build/text_boxes.json or scene_boxes.json): a caption popping on a word counts as change'
    if not boxes:
        return mask, f'no caption boxes in {src}'
    pad, cell = 60, 1080 / GX               # the caption's pill and shadow reach past the text's own box
    for b in boxes:
        try:
            t0, t1 = float(b.get('t0', 0)) - 0.15, float(b.get('t1', 0)) + 0.15 + LAG / FPS
            x, y, w, h = (float(b.get(k, 0)) for k in ('x', 'y', 'w', 'h'))
        except (TypeError, ValueError):
            continue
        c0, c1 = max(0, int((x - pad) // cell)), min(GX, int((x + w + pad) // cell) + 1)
        r0, r1 = max(0, int((y - pad) // cell)), min(GY, int((y + h + pad) // cell) + 1)
        i0, i1 = max(0, int(t0 * FPS)), min(n, int(t1 * FPS) + 1)
        mask[i0:i1, r0:r1, c0:c1] = True
    return mask, f'{len(boxes)} caption box(es) from {src} left out while on screen'


def change_series(blocks, mask=None, base_idx=None):
    """Per sample: the mean of the TOPK largest block changes (masked blocks left out). With base_idx (the samples of a shot), each
    block's own usual change over those samples (BLOCK_TIMES times its BLOCK_USUAL percentile, plus BLOCK_GRAIN) is taken off first,
    so what keeps moving all shot long (a presenter's idle acting, a stick figure walking, a drifting backdrop) neither hides a thing
    that lands on the word nor passes for one.
    Returns (series, per-block excess (n, GY, GX))."""
    import numpy as np
    n = len(blocks)
    b = blocks.reshape(n, -1).astype(np.float32, copy=True)
    if mask is not None:
        b[mask.reshape(n, -1)] = 0.0
    if base_idx is not None and len(base_idx):
        b = np.maximum(0.0, b - BLOCK_TIMES * np.percentile(b[base_idx], BLOCK_USUAL, axis=0)[None, :] - BLOCK_GRAIN)
    k = min(TOPK, b.shape[1])
    series = np.sort(b, axis=1)[:, -k:].mean(axis=1) if n else np.zeros(0)
    return series, b.reshape(n, GY, GX)


def samples_between(n, a, b):
    """Indices of the samples whose change lies in [a, b)."""
    return [i for i in range(LAG, n) if a <= sample_time(i) < b]


def sample_time(i):
    """The moment a change at sample i happened. Sample i compares the frame at i/FPS with the one 0.1 s before; the first sample
    that shows a sudden change is the first one after it, so the change came in the 1/FPS before i/FPS: its middle."""
    return i / FPS - 0.5 / FPS


# -- the decisions (pure functions, so --selftest can run them on made-up numbers) ------------------------------------

def bar(base):
    """The change a beat or a cut must reach, given the typical change around it."""
    return max(base * HIT_RATIO, base + HIT_FLOOR)


def median_between(change, a, b):
    import numpy as np
    vals = [change[i] for i in range(len(change)) if a <= sample_time(i) < b and i >= LAG]
    return float(np.median(vals)) if vals else 0.0


def beat_status(change, t, base, lo, hi):
    """-> (status, offset_s or None, peak, ratio). change is the per-sample series; base the shot's median; [lo, hi) the part of the
    reel the beat may use (its shot). HIT when the strongest clear change from t-0.10 to t+0.40 s is there; else the clear change
    nearest the word within 0.70 s: EARLY before, LATE after; else MISSED."""
    need = bar(base)
    best_hit, near = None, None
    first, last = max(LAG, int((t - NEAR) * FPS) - 1), min(len(change), int((t + NEAR) * FPS) + 3)
    for i in range(first, last):
        ts = sample_time(i)
        if not (lo <= ts < hi) or abs(ts - t) > NEAR + 1e-9:
            continue
        v = change[i]
        if v < need:
            continue
        d = ts - t
        if HIT_WINDOW[0] - 1e-9 <= d <= HIT_WINDOW[1] + 1e-9:
            if best_hit is None or v > best_hit[1]:
                best_hit = (d, v)
        elif near is None or abs(d) < abs(near[0]) - 1e-9:
            near = (d, v)
    ratio = lambda v: round(float(v) / base, 1) if base > 1e-6 else None
    if best_hit:
        return 'HIT', round(best_hit[0], 3), float(best_hit[1]), ratio(best_hit[1])
    if near:
        return ('EARLY' if near[0] < 0 else 'LATE'), round(near[0], 3), float(near[1]), ratio(near[1])
    win = [change[i] for i in range(LAG, len(change)) if lo <= sample_time(i) < hi
           and HIT_WINDOW[0] <= sample_time(i) - t <= HIT_WINDOW[1]]
    peak = float(max(win)) if win else 0.0
    return 'MISSED', None, peak, ratio(peak)


def on_time(status, offset):
    return status == 'HIT' or (status == 'EARLY' and offset is not None and offset >= -ON_TIME - 1e-9)


def still_windows(mean10, block10):
    """kit qa's still rule (tools/qa.py still_moments) on the 10-a-second readings: -> per window start i (the change from sample
    i-1 to i+MOTION_RUN-1) True when that 0.3 s is still, and per sample True when it lies in a still window."""
    n = len(mean10)
    win = [False] * n
    flag = [False] * n
    for i in range(1, n - MOTION_RUN + 1):
        if sum(mean10[i:i + MOTION_RUN]) / MOTION_RUN < MOTION_FLOOR or sum(block10[i:i + MOTION_RUN]) / MOTION_RUN < MOTION_BLOCK_FLOOR:
            win[i] = True
            for j in range(i, i + MOTION_RUN):
                flag[j] = True
    return win, flag


def still_runs(flag, hold_from):
    """[(start, end)] still stretches in seconds (sample i at 10 a second covers i/10 - 0.1 to i/10), cut at the end hold."""
    runs, start = [], None
    for i, f in enumerate(list(flag) + [False]):
        t = i / 10.0
        if f and start is None:
            start = t - 0.1
        elif not f and start is not None:
            if start < hold_from:
                end = min(t, hold_from)
                if runs and start <= runs[-1][1] + 1e-6:
                    runs[-1] = (runs[-1][0], end)
                else:
                    runs.append((start, end))
            start = None
    return runs


def clip_runs(runs, a, b):
    return [(max(x, a), min(y, b)) for x, y in runs if min(y, b) - max(x, a) > 1e-6]


def zone_of(heat):
    """heat (GY, GX) average change per block over a shot -> (y0, y1) on the canvas of the 3x3 area with the most change, and how far
    it stands above the shot's typical block; None when nothing stands out (a quiet shot, or one where everything moves alike)."""
    import numpy as np
    p = np.pad(heat, 1)
    s = sum(p[r:r + GY, c:c + GX] for r in range(3) for c in range(3)) / 9.0
    r, c = np.unravel_index(int(np.argmax(s)), s.shape)
    level = float(s[r, c] - np.median(s))             # above the shot's background (a drifting backdrop moves everywhere)
    if level < ZONE_FLOOR:
        return None, level
    cell = 1920 / GY
    return (max(0.0, (r - 1) * cell), min(1920.0, (r + 2) * cell)), level


def zone_ok(zone, span, bands=None):
    band = (bands or ZONES).get(str(zone or '').strip().lower())
    if not band or span is None:
        return None
    return bool(span[0] < band[1] and span[1] > band[0])


# -- the plan --------------------------------------------------------------------------------------------------------

def plan_shots(project, plan, duration):
    """[{id, t0, t1, zone, beats: [{word, index, t}]}] on the words' clock (like kit plan check), and whether the words were used."""
    try:
        import plan as P
    except ImportError:                                             # pragma: no cover
        P = None
    words = [w for w in kitcore.load_words(project) if isinstance(w, dict) and str(w.get('w', '')).strip()]
    tail = P.reel_tail(kitcore.reel_settings(project)) if P else 0.0
    out, used_words = [], bool(words) and P is not None
    for k, s in enumerate(plan.get('shots') or []):
        if not isinstance(s, dict):
            continue
        sid = str(s.get('id') or f'shot {k + 1}')
        rng = s.get('words')
        t0 = t1 = None
        if used_words and isinstance(rng, list) and len(rng) == 2 and all(isinstance(x, int) for x in rng) and 0 <= rng[0] <= rng[1] < len(words):
            t0, t1 = P.cut_at(words, rng[0]), P.end_at(words, rng[1], tail)
        else:
            try:
                t0, t1 = float(s.get('t0')), float(s.get('t1'))
            except (TypeError, ValueError):
                continue
        beats = []
        for b in s.get('beats') or []:
            if not isinstance(b, dict):
                continue
            ix = b.get('index')
            if used_words and isinstance(ix, int) and 0 <= ix < len(words):
                t = float(words[ix]['s'])
            else:
                try:
                    t = float(b.get('t'))
                except (TypeError, ValueError):
                    continue
            beats.append({'word': str(b.get('word') or (words[ix]['w'] if used_words and isinstance(ix, int) and 0 <= ix < len(words) else '?')),
                          'index': ix, 't': round(t, 3), 'action': str(b.get('action') or '')})
        out.append({'id': sid, 't0': round(t0, 3), 't1': round(t1, 3), 'zone': s.get('zone'), 'beats': beats})
    if out:
        out[0]['t0'] = 0.0
        out[-1]['plan_t1'] = out[-1]['t1']
        out[-1]['t1'] = round(max(out[-1]['t1'], duration), 3)     # the render runs to its end hold
    return out, used_words


# -- the trace -------------------------------------------------------------------------------------------------------

def trace(project, video):
    import numpy as np
    raw = (project / PLAN_FILE).read_bytes()
    plan = json.loads(raw.decode('utf-8'))
    duration = kitcore.media_length(video)
    frames = decode(video)
    if len(frames) < FPS:
        kitcore.fail(TOOL, f'could not read the picture of {video.name} (under one second of frames)')
    duration = duration or len(frames) / FPS
    m = measure(frames)
    del frames
    mask, mask_note = caption_mask(project, m['n'], duration)
    bands = kitcore.zone_bands(project) if kitcore.multi_placement(project) else ZONES   # a reel with feed placements: zones inside every crop
    n = m['n']
    shots, used_words = plan_shots(project, plan, duration)
    if not shots:
        kitcore.fail(TOOL, f'{PLAN_FILE} has no shots to trace: run  kit plan <reel> init  and fill it')
    hold = end_hold(project)
    hold_from = max(0.0, duration - hold)
    win10, flag10 = still_windows(m['mean10'], m['block10'])
    runs = still_runs(flag10, hold_from)
    findings, beats_out, shots_out = [], [], []
    chance = [0, 0]                                     # random moments in the shots that would clear the same bar: [on time, tried]

    def add(level, kind, shot, word, t, message):
        findings.append({'level': level, 'kind': kind, 'shot': shot, 'word': word, 't': None if t is None else round(t, 2), 'message': message})

    plan_end = shots[-1]['plan_t1']
    if plan_end - duration > 1.0 or duration - plan_end > 3.0:
        add('WARN', 'length', None, None, None, f'the video is {duration:.1f} s but the plan runs to {plan_end:.1f} s: is this the render '
            'of this plan and this voice? Render again, or run  kit plan <reel> init --refresh-times  after a re-voice')

    for k, s in enumerate(shots):
        t0, t1 = s['t0'], s['t1']
        body_lo = t0 + CUT_SETTLE if k else 0.0
        hi = t1 - 0.05 if k < len(shots) - 1 else duration + 1
        body_hi = min(t1, hold_from) if k == len(shots) - 1 and hold_from > body_lo + 0.3 else t1
        body = samples_between(n, body_lo, body_hi)
        change, excess = change_series(m['blocks'], mask, body)
        base = median_between(change, body_lo, body_hi)
        t = body_lo + 0.1
        while t < hi - HIT_WINDOW[1]:
            st, off, _, _ = beat_status(change, t, base, body_lo, hi)
            chance[0] += on_time(st, off)
            chance[1] += 1
            t += 0.1
        for b in s['beats']:
            t = b['t']
            lo = (t0 - CUT_WINDOW) if (k and t - t0 < 0.2) else body_lo   # a beat on the cut may be carried by the cut itself
            status, off, peak, ratio = beat_status(change, t, base, lo, hi)
            beats_out.append({'shot': s['id'], 'word': b['word'], 't': t, 'status': status,
                              'offset_ms': None if off is None else int(round(off * 1000)), 'peak': round(float(peak), 1),
                              'base': round(base, 1), 'ratio': ratio})
            w = b['word']
            if status == 'MISSED':
                add('WARN', 'beat', s['id'], w, t, f'the beat on "{w}" at {t:.2f} s did not change the picture (strongest change '
                    f'{peak:.1f} against the shot\'s usual {base:.1f}): add the action on that word'
                    + (f' ({b["action"]})' if b['action'] else '') + ', a thing landing or a clear move, not idle motion')
            elif status in ('EARLY', 'LATE') and not on_time(status, off):
                when = 'after' if off > 0 else 'before'
                add('WARN', 'beat', s['id'], w, t, f'the beat on "{w}" at {t:.2f} s fired {abs(off):.2f} s {when} the word ({status}): '
                    f'move that action\'s cue onto the word "{w}" in the shot file')
        # cuts
        if k:
            ctx_idx = [i for i in range(LAG, n) if CUT_WINDOW < abs(sample_time(i) - t0) <= CUT_CONTEXT]
            cchange, _ = change_series(m['blocks'], mask, ctx_idx)
            cbase = float(np.median(cchange[ctx_idx])) if ctx_idx else 0.0
            near = [cchange[i] for i in range(LAG, n) if abs(sample_time(i) - t0) <= CUT_WINDOW]
            peak = float(max(near)) if near else 0.0
            if peak < bar(cbase):
                add('ERROR', 'cut', s['id'], None, t0, f'nothing changes at the cut into {s["id"]} at {t0:.2f} s (strongest change {peak:.1f} '
                    f'against {cbase:.1f} around it): cut, whip, wipe or push on that word, or land something new')
        # liveness
        a, b_ = t0, min(t1, hold_from)
        mine = clip_runs(runs, a, b_)
        longest = max((y - x for x, y in mine), default=0.0)
        starts = [i for i in range(1, len(win10)) if a - 1e-6 <= (i - 1) / 10.0 and (i - 1) / 10.0 + 0.3 <= b_ + 1e-6]
        share = (sum(1 for i in starts if win10[i]) / len(starts)) if starts else 0.0
        if longest > STILL_ERROR:
            add('ERROR', 'still', s['id'], None, mine[0][0] if mine else t0, f'{s["id"]} stands still for {longest:.1f} s '
                f'({", ".join(f"{x:.1f}-{y:.1f} s" for x, y in mine if y - x >= STILL_WARN)}): give every element its idle life '
                '(ticks, sways, types, blinks) and a camera drift')
        elif longest >= STILL_WARN - 1e-6:
            x, y = max(mine, key=lambda r: r[1] - r[0])
            add('WARN', 'still', s['id'], None, x, f'{s["id"]} stands still for {longest:.1f} s ({x:.1f}-{y:.1f} s): add idle motion or a slow drift there')
        # zone
        heat = excess[body].mean(axis=0) if body else np.zeros((GY, GX))   # where the shot's events happen (idle motion taken off)
        span, level = zone_of(heat)
        zok = zone_ok(s['zone'], span, bands)
        if zok is False:
            add('WARN', 'zone', s['id'], None, t0, f'most of the change in {s["id"]} is at y {span[0]:.0f}-{span[1]:.0f}, outside its '
                f'zone "{s["zone"]}" (y {bands[str(s["zone"]).strip().lower()][0]}-{bands[str(s["zone"]).strip().lower()][1]}): move the '
                'hero there, or quiet what moves elsewhere, or fix the plan\'s zone')
        shots_out.append({'id': s['id'], 't0': t0, 't1': t1, 'beats': len(s['beats']), 'base': round(base, 1),
                          'still_share': round(share, 2), 'still_longest': round(longest, 2), 'zone': s['zone'],
                          'action_y': [round(span[0]), round(span[1])] if span else None, 'zone_ok': zok})

    # the hook
    flat = all(sd < HOOK_FLAT_STD or ed < HOOK_FLAT_EDGE for sd, ed in m['first']) if m['first'] else True
    moving = [i for i in range(1, len(m['mean10'])) if i / 10.0 <= HOOK_MOVE + 1e-6
              and m['mean10'][i] >= MOTION_FLOOR and m['block10'][i] >= MOTION_BLOCK_FLOOR]
    first_move = moving[0] / 10.0 if moving else None
    sid0 = shots[0]['id']
    if flat and first_move is None:
        add('ERROR', 'hook', sid0, None, 0.0, f'the first frame is flat (no contrast, no edges) and nothing moves in the first {HOOK_MOVE} s: '
            'open on the hero already on screen and move it on the first word')
    elif flat:
        add('WARN', 'hook', sid0, None, 0.0, 'the first frame is flat or blank (it is the thumbnail and the first look): open on the hero, '
            'not an empty background or a fade from black')
    elif first_move is None:
        add('WARN', 'hook', sid0, None, 0.0, f'nothing moves in the first {HOOK_MOVE} s: make something happen on the first word')

    # dead end: the last shot freezing before the end hold
    last = shots[-1]
    tail_runs = [r for r in clip_runs(runs, last['t0'], hold_from) if r[1] >= hold_from - 0.11 and r[1] - r[0] >= 0.5 - 1e-6]
    if tail_runs and hold_from > last['t0']:
        x, y = tail_runs[-1]
        add('WARN', 'dead-end', last['id'], None, x, f'the last shot freezes from {x:.1f} s, {y - x:.1f} s before the end hold at '
            f'{hold_from:.1f} s: keep the ask moving (a pulse, a tick, the counter) until the hold')

    total = len(beats_out)
    hit = sum(1 for b in beats_out if on_time(b['status'], None if b['offset_ms'] is None else b['offset_ms'] / 1000))
    missed = sum(1 for b in beats_out if b['status'] == 'MISSED')
    rate = hit / total if total else 1.0
    chance_rate = chance[0] / chance[1] if chance[1] else None
    if total and rate < PASS_RATE:
        add('ERROR', 'beats', None, None, None, f'only {hit} of {total} beats ({rate:.0%}) change the picture on their word (the bar is '
            f'{PASS_RATE:.0%}): put each plan action on its word cue')
    elif total and chance_rate is not None:
        # a busy picture clears the beat bar by luck: a pass has to beat what random moments in the same shots would score
        if chance_rate >= CHANCE_CEILING:
            add('WARN', 'beats', None, None, None, f'{chance_rate:.0%} of random moments in these shots clear the same bar, so this picture is too busy '
                'for the trace to tell timed beats from luck: judge the beats by looking at the frames')
        elif rate - chance_rate < LIFT:
            add('ERROR', 'beats', None, None, None, f'{hit} of {total} beats ({rate:.0%}) are on their word, but {chance_rate:.0%} of random moments in the '
                f'same shots clear the same bar: that is luck, not timing (a pass needs at least {LIFT:.0%} more than chance). Make each action '
                'a clear event on its word')
    if not total:
        add('WARN', 'beats', None, None, None, 'the plan has no beats, so nothing was timed against the words')
    ok = not any(f['level'] == 'ERROR' for f in findings)
    try:
        rel = video.resolve().relative_to(project.resolve()).as_posix()
    except ValueError:
        rel = str(video)
    order = {'ERROR': 0, 'WARN': 1}
    findings.sort(key=lambda f: (order.get(f['level'], 2), f['t'] if f['t'] is not None else -1))
    return {'ok': ok, 'result': 'PASS' if ok else 'FAIL', 'video': rel, 'video_sha256': kitcore.file_sha256(video),
            'plan_sha256': hashlib.sha256(raw).hexdigest(), 'seconds': round(duration, 2), 'end_hold': hold,
            'clock': 'build/words.json' if used_words else 'the plan file (no build/words.json)', 'captions': mask_note,
            'beats_total': total, 'beats_hit': hit, 'beats_missed': missed, 'hit_rate': round(rate, 3),
            'chance_rate': round(chance_rate, 3) if chance_rate is not None else None,
            'hook': {'flat_first_frame': flat, 'first_move_s': first_move},
            'beats': beats_out, 'shots': shots_out, 'findings': findings,
            'thresholds': {'hit_ratio': HIT_RATIO, 'hit_floor': HIT_FLOOR, 'hit_window': list(HIT_WINDOW), 'near': NEAR,
                           'cut_window': CUT_WINDOW, 'still_warn': STILL_WARN, 'still_error': STILL_ERROR, 'pass_rate': PASS_RATE},
            'checked_at': datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()}


def report(project, r):
    p = print
    p(f'# Plan vs render trace: {project.name}')
    p(f'video {r["video"]} ({r["seconds"]:.1f} s, end hold {r["end_hold"]:.1f} s); clock: {r["clock"]}; {r["captions"]}')
    p('')
    p('Beats (change = the strongest change on the word; usual = the shot\'s median change)')
    p(f'  {"shot":<16} {"word":<14} {"t":>6}  {"status":<7} {"offset":>8}  {"change":>6} {"usual":>6}')
    for b in r['beats']:
        off = '' if b['offset_ms'] is None else f'{b["offset_ms"]:+d} ms'
        p(f'  {b["shot"][:16]:<16} {b["word"][:14]:<14} {b["t"]:>5.2f}s  {b["status"]:<7} {off:>8}  {b["peak"]:>6.1f} {b["base"]:>6.1f}')
    p('')
    p('Shots (still = share of 0.3 s windows that are still, kit qa\'s rule; action = where the change mostly is, canvas y)')
    p(f'  {"shot":<16} {"t0":>6} {"t1":>6}  {"still":>5} {"longest":>8}  {"action y":>11}  {"zone":<7} ok')
    for s in r['shots']:
        ay = f'{s["action_y"][0]}-{s["action_y"][1]}' if s['action_y'] else 'quiet'
        zk = {True: 'yes', False: 'NO', None: '-'}[s['zone_ok']]
        p(f'  {s["id"][:16]:<16} {s["t0"]:>6.2f} {s["t1"]:>6.2f}  {s["still_share"]:>5.0%} {s["still_longest"]:>7.1f}s  {ay:>11}  {str(s["zone"] or "-"):<7} {zk}')
    p('')
    if r['findings']:
        p('Findings')
        for f in r['findings']:
            p(f'  {f["level"]:<5} {f["kind"]:<8} {f["message"]}')
        p('')
    hook = r['hook']
    p(f'hook: first frame {"FLAT" if hook["flat_first_frame"] else "has content"}, first move at '
      + (f'{hook["first_move_s"]:.1f} s' if hook['first_move_s'] is not None else f'none in {HOOK_MOVE} s'))
    if r.get('chance_rate') is not None:
        p(f'for comparison: {r["chance_rate"]:.0%} of random moments in the same shots clear the same bar (a busy picture hits often by '
          'chance; beats well above that are timed, beats near it are luck)')
    errors = sum(1 for f in r['findings'] if f['level'] == 'ERROR')
    warns = sum(1 for f in r['findings'] if f['level'] == 'WARN')
    p(f'beats on time {r["beats_hit"]} of {r["beats_total"]} ({r["hit_rate"]:.0%}, bar {PASS_RATE:.0%}), missed {r["beats_missed"]}; '
      f'{errors} error(s), {warns} warning(s): {r["result"]}')


# -- selftest --------------------------------------------------------------------------------------------------------

def selftest():
    import numpy as np
    fails = []

    def ok(cond, msg):
        if not cond:
            fails.append(msg)

    n = 6 * FPS
    rng = np.random.default_rng(1)
    quiet = 1.0 + rng.random(n) * 0.5                     # grain-level change everywhere
    ev = quiet.copy()
    for t in (1.0, 2.5, 4.0):                              # a card lands on each word: two samples (0.1 s) of strong change
        i = min(range(n), key=lambda j: abs(sample_time(j) - t))
        ev[i] = ev[i + 1] = 40.0
    base = float(np.median(ev))
    ok(base < 2, f'median ignores the events ({base})')
    for t in (1.0, 2.5, 4.0):
        st, off, peak, _ = beat_status(ev, t, base, 0, 6)
        ok(st == 'HIT' and abs(off) <= 0.06, f'event on the word is a HIT ({t}: {st} {off})')
    st, off, _, _ = beat_status(ev, 2.0, base, 0, 6)
    ok(st == 'LATE' and abs(off - 0.5) <= 0.06 and not on_time(st, off), f'0.5 s late is LATE ({st} {off})')
    st, off, _, _ = beat_status(ev, 3.0, base, 0, 6)
    ok(st == 'EARLY' and abs(off + 0.45) <= 0.06 and not on_time(st, off), f'0.5 s early is EARLY ({st} {off})')
    st, off, _, _ = beat_status(ev, 1.2, base, 0, 6)
    ok(st == 'EARLY' and on_time(st, off), f'0.15 s early still counts on time ({st} {off})')
    st, _, _, _ = beat_status(ev, 1.0, base, 1.2, 6)
    ok(st == 'MISSED', f'a change outside the shot is not the beat\'s ({st})')
    st, _, _, _ = beat_status(quiet, 2.0, float(np.median(quiet)), 0, 6)
    ok(st == 'MISSED', f'grain alone is MISSED ({st})')
    drift = 12.0 + rng.random(n)                            # constant strong motion: never above its own median by the bar
    st, _, _, _ = beat_status(drift, 2.0, float(np.median(drift)), 0, 6)
    ok(st == 'MISSED', f'constant motion is not a hit ({st})')
    ok(bar(0.0) == HIT_FLOOR and bar(20.0) == 40.0, 'bar: the floor on a quiet shot, the ratio on a busy one')
    ok(on_time('HIT', 0.35) and not on_time('LATE', 0.45) and not on_time('MISSED', None), 'on_time')
    # the still rule: 1.5 s of nothing between motion
    mean10 = [2.0] * 10 + [0.1] * 15 + [2.0] * 10
    block10 = [5.0] * 10 + [0.5] * 15 + [5.0] * 10
    win, flag = still_windows(mean10, block10)
    runs = still_runs(flag, 10.0)
    ok(len(runs) == 1 and abs(runs[0][0] - 0.9) < 1e-6 and abs(runs[0][1] - 2.5) < 1e-6, f'still run 0.9-2.5 ({runs})')
    ok(still_runs(flag, 1.5) == [(0.9, 1.5)], 'the end hold cuts a still run')
    grain_mean, grain_block = [1.4] * 20, [1.0] * 20            # grain: the frame changes a little, no block by 2
    ok(all(still_windows(grain_mean, grain_block)[1][1:-1]), 'grain alone is still (the block reading)')
    ok(clip_runs([(0.5, 2.0)], 1.0, 3.0) == [(1.0, 2.0)], 'clip_runs')
    heat = np.zeros((GY, GX))
    heat[5:8, 8:11] = 20.0                                       # change at rows 5-7: y 300-480 on the canvas
    span, level = zone_of(heat)
    ok(span and span[0] <= 300 and span[1] >= 480 and zone_ok('top', span) and not zone_ok('lower', span), f'zone top ({span})')
    ok(zone_ok('full', span) and zone_ok('nowhere', span) is None, 'zone full and unknown')
    ok(zone_of(np.zeros((GY, GX)))[0] is None, 'a quiet shot has no zone')
    b = np.zeros((3, GY, GX), np.float32)
    b[1, 0, 0] = 50
    msk = np.zeros((3, GY, GX), bool)
    msk[1, 0, 0] = True
    ok(change_series(b)[0][1] > 5 and change_series(b, msk)[0][1] == 0, 'a masked caption block does not count')
    steady = np.full((40, GY, GX), 12.0, np.float32)                  # every block moves the same all shot (a drift) ...
    steady[20, 10, 5] = 60.0                                          # ... and one thing lands
    ser, _ = change_series(steady, None, list(range(LAG, 40)))
    ok(ser[5] < 1 and ser[20] > 3, f'a block\'s usual change is taken off, the landing stays ({ser[5]:.1f}, {ser[20]:.1f})')
    wobble = (20 + 15 * np.sin(np.arange(40)[:, None, None] * 1.3 + np.arange(GY * GX).reshape(1, GY, GX))).astype(np.float32)
    ser, _ = change_series(wobble, None, list(range(LAG, 40)))      # a texture whose change swings 5 to 35 in every block
    ok(float(ser.max()) < 1, f'a drifting texture never makes news ({float(ser.max()):.1f})')
    if fails:
        print('trace selftest FAILED:\n  ' + '\n  '.join(fails))
        return 1
    print('trace selftest: ok')
    return 0


def main(argv):
    if '--selftest' in argv:
        return selftest()
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if not pos:
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not project.is_dir():
        kitcore.fail(TOOL, f'{pos[0]} is not a reel folder')
    if not (project / PLAN_FILE).is_file():
        kitcore.fail(TOOL, f'{project.name} has no {PLAN_FILE}, so there is no plan to trace: run  kit plan <reel> init , fill the shot '
                     'cards, and build the reel first')
    try:
        json.loads((project / PLAN_FILE).read_text(encoding='utf-8'))
    except (ValueError, UnicodeDecodeError):
        kitcore.fail(TOOL, f'{PLAN_FILE} is not valid JSON: run  kit plan <reel> check  and fix it first')
    video = newest_video(project, pos[1] if len(pos) > 1 else None)
    if not video or not video.exists():
        kitcore.fail(TOOL, 'nothing rendered yet, so there is nothing to trace: run  kit render <reel>  (a draft is enough) first')
    r = trace(project, video)
    if not flags.on('no-write'):
        (project / 'build').mkdir(parents=True, exist_ok=True)
        (project / 'build' / OUT_FILE).write_text(json.dumps(r, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if flags.on('json'):
        print(json.dumps(r, indent=2, ensure_ascii=False))
    else:
        report(project, r)
        if not flags.on('no-write'):
            print(f'(build/{OUT_FILE})')
    return 0 if r['ok'] else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
