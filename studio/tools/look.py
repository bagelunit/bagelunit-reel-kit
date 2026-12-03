#!/usr/bin/env python3
"""look.py: the visual critic (kit look). The kit cannot see, so this tool does the two things code can do and sets up the one thing it
cannot. Code measures what is measurable (text contrast, crowding, margins, pops, stutter). A FRESH agent that can read images (Claude's
Read tool) judges the rest from contact sheets this tool makes, and records its findings here. No network, no key, no model.

  python3 look.py <reel> prepare [--video f] [--per-sheet 6] [--json]
  python3 look.py <reel> record --findings <file.json> [--video f]
  python3 look.py <reel> status [--video f] [--json]

prepare   picks the video (as kit verify does: the newest of out/*.mp4, build/video.mp4 and build/draft.mp4, or --video), samples frames
          at the first frame, every cut and 0.05 s after it, 0.2 s after every cut, every beat of visual-plan.json (sampled 0.2 s AFTER the beat's time, where its action has landed), the quarter points
          and the last frame; writes readable contact sheets build/look/sheet-NN.jpg (3 columns, 6 frames a sheet by default, 9 at most;
          each frame is wide enough to read 44 px type) and build/look/brief.md, the checklist for the fresh reviewer (the time of every
          frame, what the plan says should happen there, the objective measurements listed as "already measured", the categories, the
          finding format). It also runs the objective checks and saves them to build/look/prepare.json.
record    validates the reviewer's findings file and stores build/look.json {video, video_sha256, reviewed_at, sheets_reviewed, findings,
          counts, objective}. Refused: an unknown severity or category, an area outside 1080x1920, an empty fix, a time outside the video,
          a sheet that does not exist, a review whose sheets were prepared from another video than the current one.
status    whether the current video has a recorded review, how many critical, major and minor findings are open, and the first thing to
          fix. Exit 1 when a critical or major finding or an objective error is open, else 0.

The findings file is {"sheets_reviewed": N, "findings": [{"sheet": 2, "time": 4.2, "area": {"x":60,"y":900,"w":600,"h":120},
"severity": "major", "category": "text", "what": "...", "fix": "...", "file": "scenes/03-x.js"}]} (a bare list also works; an empty
review must say how many sheets it looked at). severity: critical | major | minor. category: text, spacing, imagery, font, animation,
brand, seam, other. A finding belongs to one video: a new render makes every finding of the old one history, and the new video needs
its own look. Objective checks (deterministic, numpy and ffmpeg only):
  contrast  text boxes of build/text_boxes.json (the boxes kit qa judges): WCAG-style luminance contrast of the text against its local
            background, under 4.5:1 for body text and 3:1 for text of 44 px or more is a warning, under 2:1 an error
  crowding  text boxes on screen at once (6 or more warns, 9 or more is an error) and boxes drawn over each other
  margins   a text box inside the platform safe zone strips (qa's numbers) warns, one within 24 px of the frame edge is an error
  pops      a hard picture jump that is not at a cut of the plan or shot list (a thing that appears or vanishes without moving)
  stutter   per shot: frames that did not move between moving frames (judder) and frames that jump between calm ones (jerk), per second
"""
import datetime
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'look'
W, H = 1080, 1920
SAFE = dict(top=250, bottom=300, left=60, right=120)     # the kit's one safe zone (qa.py uses the same numbers)
EDGE_ERR = 24
SEVERITIES = ('critical', 'major', 'minor')
CATEGORIES = ('text', 'spacing', 'imagery', 'font', 'animation', 'brand', 'seam', 'other')
SAMPLE_GAP = 0.08          # frames closer than this are one frame
PER_SHEET_MAX = 9
CONTRAST_BODY, CONTRAST_LARGE, CONTRAST_ERR, LARGE_PX = 4.5, 3.0, 2.0, 44
FLEETING = 0.3
CROWD_WARN, CROWD_ERR = 6, 9
POP_FRAC, POP_ERR_FRAC, POP_NEAR_CUT = 0.15, 0.5, 0.2
STUTTER_WARN, STUTTER_ERR, STUTTER_FLOOR = 0.08, 0.20, 0.6
GRID_W, GRID_H, GRID_FPS = 90, 160, 30
OBJ_FILE = 'prepare.json'


# -- small helpers -----------------------------------------------------------------------------------------------------------
def now():
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def rel(project, p):
    try:
        return Path(p).resolve().relative_to(Path(project).resolve()).as_posix()
    except ValueError:
        return str(p)


def pick(project, flags):
    """(video path or None, why). Uses verify.py's picker so both tools judge the same file."""
    import verify
    given = flags.get('video')
    return verify.pick_video(project, None, given if given and given is not True else None)


def duration_of(video):
    return kitcore.media_length(video)


def plan_shots(project):
    plan = kitcore.read_json(project / 'visual-plan.json', None)
    rows = plan.get('shots') if isinstance(plan, dict) else None
    return [s for s in (rows or []) if isinstance(s, dict) and isinstance(s.get('t0'), (int, float))]


def known_cuts(project):
    """Cuts the reel says it has: visual-plan.json shot starts and build/shots.json starts. Sorted, no duplicates."""
    cuts = [float(s['t0']) for s in plan_shots(project)]
    data = kitcore.read_json(project / 'build' / 'shots.json', None)
    rows = data.get('shots') if isinstance(data, dict) else data
    for s in rows or []:
        if isinstance(s, dict):
            for k in ('t0', 'start', 't'):
                if isinstance(s.get(k), (int, float)):
                    cuts.append(float(s[k]))
                    break
    return sorted({round(c, 2) for c in cuts if c > 0.05})


def detected_cuts(video):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(video), '-an', '-vf',
                        "select='gt(scene,0.3)',showinfo", '-f', 'null', '-'], capture_output=True, text=True)
    return sorted({round(float(t), 2) for t in re.findall(r'pts_time:(-?[\d.]+)', p.stderr) if float(t) > 0.05})


def load_boxes(project):
    """(boxes, source): the text boxes kit qa judges. text_boxes.json first, else the text-like scene boxes."""
    raw = kitcore.read_json(project / 'build' / 'text_boxes.json', None)
    if isinstance(raw, dict):
        raw = raw.get('boxes')
    if isinstance(raw, list) and raw:
        return [b for b in raw if isinstance(b, dict)], 'build/text_boxes.json'
    sc = kitcore.read_json(project / 'build' / 'scene_boxes.json', None)
    kinds = {'text', 'label', 'caption', 'headline', 'subtitle', 'kicker', 'tag', 'lower-third', 'banner', 'callout', 'balloon', 'hud', 'title'}
    if isinstance(sc, list) and sc:
        return [b for b in sc if isinstance(b, dict) and b.get('kind') in kinds], 'build/scene_boxes.json'
    return [], ''


def judged(boxes):
    out = []
    for b in boxes:
        if b.get('kind') in ('chrome', 'readout'):
            continue
        t0, t1 = b.get('t0', 0), b.get('t1', b.get('t0', 0) + 1)
        if t1 - t0 < FLEETING - 1e-6:
            continue
        out.append(b)
    return out


# -- objective checks --------------------------------------------------------------------------------------------------------
def frame_rgb(video, t, w=540, h=960):
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{max(0.0, t):.3f}', '-i', str(video), '-frames:v', '1',
                          '-vf', f'scale={w}:{h}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    if len(raw) < w * h * 3:
        return None
    return np.frombuffer(raw[:w * h * 3], np.uint8).reshape(h, w, 3)


def luminance(rgb):
    import numpy as np
    c = rgb.astype(np.float32) / 255.0
    c = np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]


def crop_contrast(rgb, box, scale):
    """WCAG-style contrast ratio between the text and the background inside a box, or None when it cannot be judged.
    The two are told apart by splitting the box's luminance at the middle of its range; the smaller side is the text."""
    import numpy as np
    x0, y0 = int(max(0, box['x'] * scale - 3)), int(max(0, box['y'] * scale - 3))
    x1, y1 = int(min(rgb.shape[1], (box['x'] + box['w']) * scale + 3)), int(min(rgb.shape[0], (box['y'] + box['h']) * scale + 3))
    if x1 - x0 < 6 or y1 - y0 < 6:
        return None
    lum = luminance(rgb[y0:y1, x0:x1]).ravel()
    lo, hi = float(np.percentile(lum, 2)), float(np.percentile(lum, 98))
    mid = (lo + hi) / 2
    a, b = lum[lum <= mid], lum[lum > mid]
    if a.size < 4 or b.size < 4:
        return 1.0                                  # one flat colour: text the colour of its background is not visible
    la, lb = float(np.median(a)), float(np.median(b))
    fg, bg = (la, lb) if a.size < b.size else (lb, la)
    return (max(fg, bg) + 0.05) / (min(fg, bg) + 0.05)


def check_contrast(project, video, boxes, src):
    name = 'contrast'
    use = judged(boxes)
    if not use:
        return {'name': name, 'status': 'SKIPPED', 'detail': 'no text boxes (kit render writes build/text_boxes.json), so contrast was not measured', 'items': []}
    scale = 540 / W
    cache, items = {}, []
    for b in use:
        t = (b.get('t0', 0) + b.get('t1', b.get('t0', 0) + 1)) / 2
        key = round(t, 1)
        if key not in cache:
            cache[key] = frame_rgb(video, key)
        rgb = cache[key]
        if rgb is None:
            continue
        r = crop_contrast(rgb, b, scale)
        if r is None:
            continue
        size = b.get('size', b.get('h', 0))
        need = CONTRAST_LARGE if size >= LARGE_PX else CONTRAST_BODY
        if r < need:
            items.append({'time': round(key, 2), 'level': 'error' if r < CONTRAST_ERR else 'warn', 'ratio': round(r, 2), 'need': need,
                          'label': str(b.get('label', ''))[:40],
                          'area': {'x': int(b['x']), 'y': int(b['y']), 'w': int(b['w']), 'h': int(b['h'])}})
    errs = sum(i['level'] == 'error' for i in items)
    status = 'FAIL' if errs else 'WARN' if items else 'PASS'
    detail = (f'{len(items)} of {len(use)} text boxes under the contrast bar; first {items[0]["time"]}s "{items[0]["label"]}" '
              f'{items[0]["ratio"]}:1 (needs {items[0]["need"]}:1)') if items else f'{len(use)} text boxes, every one at least {CONTRAST_LARGE}:1 (large) or {CONTRAST_BODY}:1 against its background'
    return {'name': name, 'status': status, 'detail': detail, 'items': items, 'source': src}


def overlap_frac(a, b):
    ix = max(0, min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x']))
    iy = max(0, min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y']))
    small = min(a['w'] * a['h'], b['w'] * b['h'])
    return (ix * iy) / small if small > 0 else 0.0


def check_crowding(boxes, duration):
    use = judged(boxes)
    if not use:
        return {'name': 'crowding', 'status': 'SKIPPED', 'detail': 'no text boxes to count', 'items': []}
    items, worst = [], (0, 0.0)
    t = 0.0
    while t < duration:
        live = [b for b in use if b.get('t0', 0) <= t < b.get('t1', b.get('t0', 0) + 1)]
        if len(live) > worst[0]:
            worst = (len(live), t)
        t += 0.1
    if worst[0] >= CROWD_WARN:
        items.append({'time': round(worst[1], 2), 'level': 'error' if worst[0] >= CROWD_ERR else 'warn', 'count': worst[0],
                      'what': f'{worst[0]} text boxes on screen at once'})
    seen = set()
    for i, a in enumerate(use):
        for b in use[i + 1:]:
            t0, t1 = max(a.get('t0', 0), b.get('t0', 0)), min(a.get('t1', 1), b.get('t1', 1))
            if t1 - t0 < FLEETING:
                continue
            if overlap_frac(a, b) > 0.25:
                key = (str(a.get('label'))[:20], str(b.get('label'))[:20])
                if key in seen:
                    continue
                seen.add(key)
                items.append({'time': round((t0 + t1) / 2, 2), 'level': 'warn', 'what': f'text boxes "{key[0]}" and "{key[1]}" are drawn over each other',
                              'area': {'x': int(min(a['x'], b['x'])), 'y': int(min(a['y'], b['y'])), 'w': int(max(a['x'] + a['w'], b['x'] + b['w']) - min(a['x'], b['x'])),
                                       'h': int(max(a['y'] + a['h'], b['y'] + b['h']) - min(a['y'], b['y']))}})
    errs = sum(i['level'] == 'error' for i in items)
    return {'name': 'crowding', 'status': 'FAIL' if errs else 'WARN' if items else 'PASS',
            'detail': '; '.join(i['what'] + f' at {i["time"]}s' for i in items[:3]) if items else f'at most {worst[0]} text boxes at once, none drawn over each other',
            'items': items}


def check_margins(boxes, safe=SAFE):
    """safe: the margins of the frame text keeps clear of (the kit's one safe zone; for a reel that declares feed placements, the
    safe box of all of them, kitcore.safe_margins)."""
    use = judged(boxes)
    if not use:
        return {'name': 'margins', 'status': 'SKIPPED', 'detail': 'no text boxes to place', 'items': []}
    items = []
    for b in use:
        x, y, w, h = b.get('x', 0), b.get('y', 0), b.get('w', 0), b.get('h', 0)
        edge = min(x, y, W - (x + w), H - (y + h))
        strips = [n for n, bad in (('top', y < safe['top']), ('bottom', y + h > H - safe['bottom']), ('left', x < safe['left']), ('right', x + w > W - safe['right'])) if bad]
        if edge < EDGE_ERR or strips:
            items.append({'time': round(b.get('t0', 0), 2), 'level': 'error' if edge < EDGE_ERR else 'warn', 'label': str(b.get('label', ''))[:40],
                          'what': (f'"{str(b.get("label", ""))[:30]}" is {max(edge, 0):.0f} px from the frame edge' if edge < EDGE_ERR
                                   else f'"{str(b.get("label", ""))[:30]}" is inside the {"/".join(strips)} platform strip' if safe is SAFE
                                   else f'"{str(b.get("label", ""))[:30]}" is outside the {"/".join(strips)} edge of the safe box every placement keeps'),
                          'area': {'x': int(x), 'y': int(y), 'w': int(w), 'h': int(h)}})
    errs = sum(i['level'] == 'error' for i in items)
    return {'name': 'margins', 'status': 'FAIL' if errs else 'WARN' if items else 'PASS',
            'detail': (f'{len(items)} of {len(use)} text boxes in a margin; first {items[0]["time"]}s {items[0]["what"]}') if items
            else f'{len(use)} text boxes, all inside the safe zone and clear of the frame edge', 'items': items}


def grid_frames(video):
    return kitcore.grey_frames(video, GRID_W, GRID_H, fps=GRID_FPS)


def segments(cuts, duration):
    pts = [0.0] + [c for c in cuts if 0 < c < duration] + [duration]
    return list(zip(pts[:-1], pts[1:]))


def check_pops(frames, cuts, have_cuts):
    import numpy as np
    if len(frames) < 4:
        return {'name': 'pops', 'status': 'SKIPPED', 'detail': 'too few frames to compare', 'items': []}
    if not have_cuts:
        return {'name': 'pops', 'status': 'SKIPPED', 'items': [],
                'detail': 'no visual-plan.json or build/shots.json to say where the cuts are, so a pop cannot be told from a cut (write the plan: kit plan)'}
    frac = np.array([0.0] + [float((np.abs(frames[i] - frames[i - 1]) > 30).mean()) for i in range(1, len(frames))])
    items, i, n = [], 1, len(frac)
    while i < n:
        if frac[i] < POP_FRAC:
            i += 1
            continue
        j = i
        while j + 1 < n and frac[j + 1] >= POP_FRAC:
            j += 1
        peak = float(frac[i:j + 1].max())
        before = float(frac[max(0, i - 3):i].max()) if i > 0 else 0.0
        after = float(frac[j + 1:j + 4].max()) if j + 1 < n else 0.0
        t = i / GRID_FPS
        if j - i < 2 and before < POP_FRAC * 0.4 and after < POP_FRAC * 0.4 and not any(abs(t - c) <= POP_NEAR_CUT for c in cuts):
            items.append({'time': round(t, 2), 'level': 'error' if peak >= POP_ERR_FRAC else 'warn', 'changed': round(peak, 2),
                          'what': f'{peak * 100:.0f}% of the picture changes in one frame at {t:.2f} s, and no cut is planned there'})
        i = j + 1
    errs = sum(x['level'] == 'error' for x in items)
    return {'name': 'pops', 'status': 'FAIL' if errs else 'WARN' if items else 'PASS',
            'detail': '; '.join(x['what'] for x in items[:3]) if items else 'no abrupt jump away from a planned cut', 'items': items}


def check_stutter(frames, cuts, duration):
    import numpy as np
    if len(frames) < 12:
        return {'name': 'stutter', 'status': 'SKIPPED', 'detail': 'too few frames to measure', 'items': []}
    e = np.array([0.0] + [float(np.abs(frames[i] - frames[i - 1]).mean()) for i in range(1, len(frames))])
    items, measured = [], 0
    for a, b in segments(cuts, duration):
        ia, ib = int((a + 0.25) * GRID_FPS), min(len(e) - 1, int((b - 0.1) * GRID_FPS))
        if ib - ia < int(0.6 * GRID_FPS):
            continue
        seg = e[ia:ib]
        med = float(np.median(seg))
        if med < STUTTER_FLOOR:
            continue
        measured += 1
        judder = sum(1 for k in range(1, len(seg) - 1) if seg[k] < 0.12 * med and seg[k - 1] > 0.5 * med and seg[k + 1] > 0.5 * med)
        jerk = sum(1 for k in range(1, len(seg) - 1) if seg[k] > 3 * med and seg[k - 1] < 1.5 * med and seg[k + 1] < 1.5 * med)
        rate = (judder + jerk) / len(seg)
        if rate >= STUTTER_WARN:
            items.append({'time': round(a + 0.25, 2), 'level': 'error' if rate >= STUTTER_ERR else 'warn', 'rate': round(rate, 3),
                          'judder': judder, 'jerk': jerk, 'span': [round(a, 2), round(b, 2)],
                          'what': f'{judder} frozen and {jerk} jumping frames in the shot {a:.1f}-{b:.1f} s ({rate * 100:.0f}% of its frames): the motion is not smooth'})
    errs = sum(x['level'] == 'error' for x in items)
    return {'name': 'stutter', 'status': 'FAIL' if errs else 'WARN' if items else ('PASS' if measured else 'SKIPPED'),
            'detail': '; '.join(x['what'] for x in items[:2]) if items else (f'{measured} moving shot(s) measured, motion is smooth' if measured else 'no shot moves enough to measure'),
            'items': items}


def objective(project, video, duration):
    boxes, src = load_boxes(project)
    safe = kitcore.safe_margins(project) if kitcore.multi_placement(project) else SAFE   # a reel with feed placements: the box every crop keeps
    checks = [check_contrast(project, video, boxes, src), check_crowding(boxes, duration), check_margins(boxes, safe)]
    try:
        frames = grid_frames(video)
        have = known_cuts(project)
        cuts = have or detected_cuts(video)
        checks += [check_pops(frames, have, bool(have)), check_stutter(frames, cuts, duration)]
    except ImportError:
        checks += [{'name': n, 'status': 'SKIPPED', 'detail': 'numpy is not installed', 'items': []} for n in ('pops', 'stutter')]
    errors = sum(i['level'] == 'error' for c in checks for i in c['items'])
    warns = sum(i['level'] == 'warn' for c in checks for i in c['items'])
    return {'checks': checks, 'errors': errors, 'warnings': warns}


# -- sampling and sheets -----------------------------------------------------------------------------------------------------
BEAT_SETTLE = 0.2


def beat_sample_time(shot, beat):
    t = float(beat['t']) + BEAT_SETTLE
    end = shot.get('t1')
    return min(t, float(end) - 0.05) if isinstance(end, (int, float)) and end - 0.05 > float(beat['t']) else float(beat['t'])


def sample_times(project, video, duration):
    """[(t, why)]: first frame, every cut (+0.05 and +0.2 s), every beat (+0.2 s, the action has landed), quarter points, last frame."""
    want = [(0.0, 'first frame')]
    plan = plan_shots(project)
    cuts = known_cuts(project) or detected_cuts(video)
    for c in cuts:
        want += [(c + 0.05, 'cut'), (c + 0.2, '0.2 s after the cut')]
    for s in plan:
        for b in s.get('beats') or []:
            if isinstance(b, dict) and isinstance(b.get('t'), (int, float)):
                # the frame AT a beat's time is the instant its action starts (a pop is still at scale 0): judge it BEAT_SETTLE seconds later,
                # kept inside the shot
                want.append((beat_sample_time(s, b), f'beat "{b.get("word", "")}" (+{BEAT_SETTLE:g} s)'))
    for q in (0.25, 0.5, 0.75):
        want.append((duration * q, f'{int(q * 100)}% point'))
    want.append((max(0.0, duration - 0.12), 'last frame'))
    top = max(0.0, duration - 0.05)
    want = sorted(((min(max(t, 0.0), top), why) for t, why in want), key=lambda x: x[0])
    soft = ('first frame', 'last frame', '% point')
    merged = []                                  # [t, why]; when two samples are nearly one frame, a cut or a beat keeps its own time over a quarter point
    for t, why in want:
        if merged and t - merged[-1][0] < SAMPLE_GAP:
            if why not in merged[-1][1]:
                merged[-1][1] += ' + ' + why
            if any(k in merged[-1][1].split(' + ')[0] for k in soft) and not any(k in why for k in soft):
                merged[-1][0] = t
            continue
        merged.append([t, why])
    merged = [(round(t, 2), why) for t, why in merged]
    return merged, cuts


def plan_at(plan, t):
    for s in plan:
        if s['t0'] - 1e-6 <= t < (s.get('t1') or 1e9):
            beat = next((b for b in (s.get('beats') or []) if isinstance(b, dict) and isinstance(b.get('t'), (int, float)) and abs(beat_sample_time(s, b) - t) < 0.06), None)
            return s, beat
    return None, None


def grab(video, t, out, width):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.3f}', '-i', str(video), '-frames:v', '1', '-vf', f'scale={width}:-2', '-q:v', '2', str(out)],
                   capture_output=True)
    return Path(out).is_file()


def make_sheet(frames, out, cols, width):
    """One jpg of the frames in order, left to right, top to bottom; with Pillow each cell is labelled with its number and time."""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        Image = None
    imgs = [(i, t, p) for i, t, p in frames if Path(p).is_file()]
    if not imgs:
        return False
    if Image is None:
        lst = Path(out).with_suffix('.txt')
        lst.write_text('\n'.join(f"file '{p}'" for _, _, p in imgs), encoding='utf-8')
        rows = (len(imgs) + cols - 1) // cols
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-vf', f'tile={cols}x{rows}:padding=6:color=white',
                            '-frames:v', '1', '-q:v', '2', str(out)], capture_output=True)
        lst.unlink(missing_ok=True)
        return r.returncode == 0 and Path(out).is_file()
    first = Image.open(imgs[0][2])
    cw, ch = first.size
    pad, strip = 8, 30
    rows = (len(imgs) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * (cw + pad) + pad, rows * (ch + strip + pad) + pad), 'white')
    d = ImageDraw.Draw(sheet)
    for k, (i, t, p) in enumerate(imgs):
        x, y = pad + (k % cols) * (cw + pad), pad + (k // cols) * (ch + strip + pad)
        d.text((x + 2, y + 6), f'#{i}   {t:.2f} s', fill='black')
        sheet.paste(Image.open(p).convert('RGB').resize((cw, ch)), (x, y + strip))
    sheet.save(out, quality=90)
    return True


def objective_lines(obj):
    out = []
    for c in obj['checks']:
        out.append(f'- **{c["name"]}** {c["status"]}: {c["detail"]}')
        for i in c['items'][:6]:
            a = i.get('area')
            out.append(f'  - {i["time"]} s {i["level"]}' + (f' at x{a["x"]} y{a["y"]} {a["w"]}x{a["h"]}' if a else '') + f': {i.get("what") or ("contrast " + str(i.get("ratio")) + ":1, needs " + str(i.get("need")) + ":1, " + i.get("label", ""))}')
    return out


def write_brief(project, video, duration, info, sheets, obj, per_sheet, cuts):
    brand = kitcore.brand_root(project)
    L = [f'# Visual review brief: {project.name}', '',
         f'Video: `{rel(project, video)}` ({info.get("w")}x{info.get("h")}, {duration:.1f} s). You are a FRESH reviewer: you did not build this reel.',
         'Open every sheet below with your Read tool (images), look at each frame, then write your findings. Read `playbook/visual-review.md` first '
         '(the protocol, the severity scale, what is not a finding).', '',
         'How to read a sheet: frames run left to right, top to bottom, each labelled `#N  time`. A frame is about 480 px wide, so type of 44 px (on '
         'the 1080 px canvas) is about 20 px tall in the image: if you cannot read it here, a viewer cannot read it on a phone. Coordinates in '
         'findings are ALWAYS on the 1080x1920 canvas, not the sheet.', '']
    if (info.get('w'), info.get('h')) != (1080, 1920):
        L += [f'Note: this is a draft ({info.get("w")}x{info.get("h")}). Softness from the lower resolution is not a finding; look at layout, type, colour and motion.', '']
    L += ['## Already measured by code (do not spend attention on these; add a finding only if the picture shows something the numbers missed)', ''] + objective_lines(obj) + ['']
    L += ['## Sheets', '']
    for s in sheets:
        L += [f'### Sheet {s["n"]}: `{s["file"]}`', '']
        for f in s['frames']:
            row = f'- #{f["index"]}  {f["t"]:.2f} s  ({f["why"]})'
            if f.get('shot'):
                row += f'  shot {f["shot"]}: {f.get("idea") or ""}'
            if f.get('beat'):
                row += f'  EXPECTED on this beat: {f["beat"]}'
            L.append(row)
        pairs = [(a, b) for a, b in zip(s['frames'], s['frames'][1:]) if 0 < b['t'] - a['t'] <= 0.3]
        if pairs:
            L += ['', 'Adjacent pairs (judge the move between them): ' + '; '.join(f'#{a["index"]}->#{b["index"]} ({b["t"] - a["t"]:.2f} s apart)' for a, b in pairs)]
        L.append('')
    L += ['## Checklist (every category, every sheet)', '',
          '- **text**: legible at phone size? 44 px or larger? contrast against what is behind it? sensible line breaks, no orphans (one word alone on a last line), no typos, no placeholder text ("undefined", "lorem", NaN)?',
          ('- **spacing**: margins and the safe zone (top 250, bottom 300, left 60, right 120 px), crowding, alignment, is the hero centred or placed on purpose, does a caption collide with a prop or another label?'
           if not kitcore.multi_placement(project) else
           f'- **spacing**: margins and the safe box of every placement this reel is cut to ({", ".join(kitcore.placements(project))}: x {kitcore.safe_box(project)[0]} to {kitcore.safe_box(project)[2]}, y {kitcore.safe_box(project)[1]} to {kitcore.safe_box(project)[3]}; studio/playbook/placements.md), crowding, alignment, is the hero centred or placed on purpose, does a caption collide with a prop or another label? Text outside that box is cut in the feed crops.'),
          '- **imagery**: blur, pixelation, banding in gradients, colours that are off-style or off-brand, lighting that does not match where a 3D layer meets code-drawn design, an empty grey box where an image should be?',
          '- **font**: one family per role, consistent weight, kerning that looks even, a fallback font showing (a serif where a sans was meant, a system font in a drawn label)?',
          '- **animation** (use the adjacent pairs): a pop (something appears or vanishes without moving), a jump, stutter, easing that feels wrong, a move that overshoots, a beat that lands late or not at all versus the EXPECTED text?',
          '- **brand**: the brand colours and logo used correctly' + (f' (see `{rel(project, brand / "brand" / "brand.json")}`)' if brand else '') + ', accent colour on one thing only?',
          '- **seam**: where a Blender-made 3D layer meets code-drawn design: edges, shadows, colour, scale and sharpness that do not match.', '',
          '## Write the findings', '',
          f'Save them as `{rel(project, project / "build" / "look" / "findings.json")}`, then run `kit look {project.name} record --findings build/look/findings.json`. '
          f'Say how many sheets you looked at ({len(sheets)} here).', '', '```json',
          json.dumps({'sheets_reviewed': len(sheets), 'findings': [{'sheet': 1, 'time': 1.2, 'area': {'x': 60, 'y': 900, 'w': 600, 'h': 120}, 'severity': 'major',
                                                                    'category': 'text', 'what': 'what is wrong, one plain sentence',
                                                                    'fix': 'the exact change to try, e.g. scenes/02-x.js: raise caption y from 1650 to 1560', 'file': 'scenes/02-x.js'}]}, indent=2),
          '```', '', 'An empty `findings` list is a valid review when the sheets are clean, but only with the right `sheets_reviewed`.', '']
    (project / 'build' / 'look' / 'brief.md').write_text('\n'.join(L), encoding='utf-8')


def prepare(project, flags):
    video, why = pick(project, flags)
    if not video:
        kitcore.fail(TOOL, f'{why}: render first (kit render {project.name})')
    for tool in ('ffmpeg', 'ffprobe'):
        if subprocess.run([tool, '-version'], capture_output=True).returncode != 0:
            kitcore.fail(TOOL, f'{tool} is missing; run the checkup (node tools/checkup.mjs)')
    import verify
    info = verify.probe(video)
    duration = info.get('seconds') or duration_of(video)
    per = flags.get('per-sheet')
    try:
        per = max(1, min(PER_SHEET_MAX, int(per))) if per and per is not True else 6
    except ValueError:
        per = 6
    width = 480 if per <= 6 else 400
    folder = project / 'build' / 'look'
    folder.mkdir(parents=True, exist_ok=True)
    for old in list(folder.glob('sheet-*.jpg')) + list(folder.glob('f-*.jpg')):
        old.unlink()
    times, cuts = sample_times(project, video, duration)
    plan = plan_shots(project)
    jobs = [(i + 1, t, folder / f'f-{i + 1:03d}.jpg') for i, (t, _) in enumerate(times)]
    with ThreadPoolExecutor(max_workers=4) as ex:
        list(ex.map(lambda j: grab(video, j[1], j[2], width), jobs))
    sheets = []
    for n, start in enumerate(range(0, len(jobs), per), 1):
        chunk = jobs[start:start + per]
        out = folder / f'sheet-{n:02d}.jpg'
        make_sheet(chunk, out, 3, width)
        fr = []
        for i, t, _ in chunk:
            shot, beat = plan_at(plan, t)
            fr.append({'index': i, 't': t, 'why': times[i - 1][1], 'shot': shot.get('id') if shot else None, 'idea': (shot or {}).get('idea'),
                       'beat': beat.get('action') if beat else None})
        sheets.append({'n': n, 'file': rel(project, out), 'frames': fr})
    for _, _, p in jobs:
        Path(p).unlink(missing_ok=True)
    obj = objective(project, video, duration)
    sha = kitcore.file_sha256(video)
    write_brief(project, video, duration, info, sheets, obj, per, cuts)
    rec = {'video': rel(project, video), 'video_sha256': sha, 'duration': round(duration, 3), 'prepared_at': now(), 'per_sheet': per,
           'sheets': sheets, 'objective': obj}
    (folder / OBJ_FILE).write_text(json.dumps(rec, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if flags.on('json'):
        print(json.dumps({'video': rec['video'], 'sheets': [s['file'] for s in sheets], 'frames': len(jobs), 'brief': rel(project, folder / 'brief.md'),
                          'objective': {'errors': obj['errors'], 'warnings': obj['warnings']}}, indent=2))
        return 0
    print(f'look: {project.name}: {len(jobs)} frames on {len(sheets)} sheet(s) from {rel(project, video)} ({duration:.1f} s)')
    for c in obj['checks']:
        print(f'  {c["status"]:<8} {c["name"]:<9} {c["detail"][:150]}')
    print(f'brief: {rel(project, folder / "brief.md")}')
    print('Next: a FRESH agent reads the brief and every sheet (Read tool), writes build/look/findings.json, then:  kit look '
          f'{project.name} record --findings build/look/findings.json')
    return 0


# -- record and status -------------------------------------------------------------------------------------------------------
def validate_findings(data, duration, nsheets):
    """(clean findings list, sheets_reviewed or None, list of problems)."""
    problems, claimed = [], None
    if isinstance(data, dict):
        claimed = data.get('sheets_reviewed')
        data = data.get('findings')
    if not isinstance(data, list):
        return [], claimed, ['the file must be a list of findings or {"sheets_reviewed": N, "findings": [...]}']
    if claimed is not None and not (isinstance(claimed, int) and not isinstance(claimed, bool) and claimed >= 0):
        problems.append('sheets_reviewed must be a whole number')
    elif claimed is None and not data:
        problems.append('an empty review must say how many sheets it looked at: {"sheets_reviewed": N, "findings": []}')
    elif isinstance(claimed, int) and claimed < nsheets:
        problems.append(f'the review says it looked at {claimed} sheet(s) but {nsheets} were prepared: look at every sheet')
    out = []
    for n, f in enumerate(data, 1):
        tag = f'finding {n}'
        if not isinstance(f, dict):
            problems.append(f'{tag}: not an object')
            continue
        bad = []
        if not (isinstance(f.get('sheet'), int) and not isinstance(f.get('sheet'), bool) and 1 <= f['sheet'] <= max(nsheets, 1)):
            bad.append(f'sheet must be a number from 1 to {nsheets}')
        t = f.get('time')
        if not isinstance(t, (int, float)) or isinstance(t, bool) or t < 0 or t > duration + 0.05:
            bad.append(f'time must be a second inside the video (0 to {duration:.1f})')
        a = f.get('area')
        if not (isinstance(a, dict) and all(isinstance(a.get(k), (int, float)) and not isinstance(a.get(k), bool) for k in 'xywh')):
            bad.append('area must be {x, y, w, h} in pixels')
        elif a['w'] <= 0 or a['h'] <= 0 or a['x'] < 0 or a['y'] < 0 or a['x'] + a['w'] > W + 0.5 or a['y'] + a['h'] > H + 0.5:
            bad.append(f'area {a["x"]},{a["y"]} {a["w"]}x{a["h"]} is outside the {W}x{H} frame')
        if f.get('severity') not in SEVERITIES:
            bad.append(f'severity "{f.get("severity")}" is not one of {", ".join(SEVERITIES)}')
        if f.get('category') not in CATEGORIES:
            bad.append(f'category "{f.get("category")}" is not one of {", ".join(CATEGORIES)}')
        if not (isinstance(f.get('what'), str) and len(f['what'].strip()) >= 3):
            bad.append('what is empty')
        if not (isinstance(f.get('fix'), str) and len(f['fix'].strip()) >= 3):
            bad.append('fix is empty: say the exact change to try')
        if bad:
            problems.append(f'{tag}: ' + '; '.join(bad))
        else:
            out.append({'sheet': f['sheet'], 'time': round(float(t), 2), 'area': {k: round(float(a[k]), 1) for k in 'xywh'}, 'severity': f['severity'],
                        'category': f['category'], 'what': f['what'].strip(), 'fix': f['fix'].strip(), **({'file': f['file']} if isinstance(f.get('file'), str) and f['file'] else {})})
    return out, claimed, problems


def record(project, flags):
    ff = flags.get('findings')
    if not ff or ff is True:
        kitcore.fail(TOOL, 'record needs --findings <file.json>')
    fp = Path(str(ff)).expanduser()
    if not fp.is_absolute() and not fp.is_file():
        fp = project / fp
    data = kitcore.read_json(fp, None)
    if data is None:
        kitcore.fail(TOOL, f'{ff} is missing or is not valid JSON')
    prep = kitcore.read_json(project / 'build' / 'look' / OBJ_FILE, None)
    if not isinstance(prep, dict):
        kitcore.fail(TOOL, f'no prepared sheets: run  kit look {project.name} prepare  first, then review them')
    video, why = pick(project, flags)
    if not video:
        kitcore.fail(TOOL, f'{why}: nothing to review')
    sha = kitcore.file_sha256(video)
    if prep.get('video_sha256') != sha:
        kitcore.fail(TOOL, f'refused: the sheets were prepared from another video than the current one ({rel(project, video)}). '
                     f'Run  kit look {project.name} prepare  on this video and review those sheets.')
    if isinstance(data, dict) and data.get('video_sha256') and data['video_sha256'] != sha:
        kitcore.fail(TOOL, 'refused: the findings file names another video (video_sha256 does not match the current video)')
    findings, claimed, problems = validate_findings(data, prep.get('duration') or duration_of(video), len(prep.get('sheets') or []))
    if problems:
        print(f'look: findings rejected ({len(problems)} problem(s)); nothing was recorded:')
        for p in problems[:20]:
            print('  - ' + p)
        return 1
    counts = {s: sum(f['severity'] == s for f in findings) for s in SEVERITIES}
    doc = {'video': rel(project, video), 'video_sha256': sha, 'reviewed_at': now(), 'sheets_reviewed': claimed if claimed is not None else len(prep.get('sheets') or []),
           'findings': findings, 'counts': counts, 'objective': prep.get('objective') or {'checks': [], 'errors': 0, 'warnings': 0}}
    (project / 'build').mkdir(parents=True, exist_ok=True)
    (project / 'build' / 'look.json').write_text(json.dumps(doc, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'look: recorded {len(findings)} finding(s) for {rel(project, video)}: {counts["critical"]} critical, {counts["major"]} major, {counts["minor"]} minor  (build/look.json)')
    nxt = first_fix(doc)
    print('first to fix: ' + nxt if nxt else 'Clean review. Next: kit verify ' + project.name)
    return 0


def first_fix(doc):
    rank = {s: i for i, s in enumerate(SEVERITIES)}
    fs = sorted(doc.get('findings') or [], key=lambda f: (rank.get(f['severity'], 9), f['time']))
    if fs:
        f = fs[0]
        return f'[{f["severity"]}] {f["time"]} s {f["category"]}: {f["what"]} | fix: {f["fix"]}' + (f' ({f["file"]})' if f.get('file') else '')
    errs = [(i, c['name']) for c in (doc.get('objective') or {}).get('checks', []) for i in c.get('items', []) if i.get('level') == 'error']
    if errs:
        i, name = errs[0]
        return f'[objective {name}] {i["time"]} s: ' + (i.get('what') or f'contrast {i.get("ratio")}:1 on "{i.get("label")}", needs {i.get("need")}:1')
    return ''


def review_state(project, video, sha=None):
    """The recorded review for THIS video. {state: none|stale|current, prepared, counts, errors, warnings, first_fix, doc}.
    stale = a review exists but for another video. Reads files only (verify.py and fixloop.py call this)."""
    sha = sha or (kitcore.file_sha256(video) if video else None)
    prep = kitcore.read_json(Path(project) / 'build' / 'look' / OBJ_FILE, None)
    prepared = isinstance(prep, dict) and bool(sha) and prep.get('video_sha256') == sha
    doc = kitcore.read_json(Path(project) / 'build' / 'look.json', None)
    base = {'state': 'none', 'prepared': prepared, 'counts': {s: 0 for s in SEVERITIES}, 'errors': 0, 'warnings': 0, 'first_fix': '', 'doc': None}
    if not isinstance(doc, dict) or not doc.get('video_sha256'):
        return base
    if doc.get('video_sha256') != sha:
        return {**base, 'state': 'stale'}
    obj = doc.get('objective') or {}
    return {'state': 'current', 'prepared': True, 'counts': {s: int((doc.get('counts') or {}).get(s, 0)) for s in SEVERITIES},
            'errors': int(obj.get('errors', 0)), 'warnings': int(obj.get('warnings', 0)), 'first_fix': first_fix(doc), 'doc': doc}


def verdict_of(st):
    c = st['counts']
    if st['state'] != 'current':
        return 'NONE'
    if c['critical'] or c['major'] or st['errors']:
        return 'FAIL'
    if c['minor'] or st['warnings']:
        return 'WARN'
    return 'PASS'


def status(project, flags):
    video, why = pick(project, flags)
    if not video:
        kitcore.fail(TOOL, f'{why}: render first')
    st = review_state(project, video)
    v = verdict_of(st)
    out = {'video': rel(project, video), 'state': st['state'], 'verdict': v, 'prepared': st['prepared'], 'counts': st['counts'],
           'objective': {'errors': st['errors'], 'warnings': st['warnings']}, 'first_fix': st['first_fix'],
           'next': (f'kit look {project.name} record --findings build/look/findings.json' if st['prepared'] else f'kit look {project.name} prepare') if st['state'] != 'current' else ''}
    if flags.on('json'):
        print(json.dumps(out, indent=2, ensure_ascii=False))
        return 1 if v == 'FAIL' else 0
    if st['state'] != 'current':
        print(f'look: no recorded visual review of {rel(project, video)}' + (' (the recorded one is for another video)' if st['state'] == 'stale' else '') + '.')
        print('Next: ' + (f'review the sheets in build/look/ (brief.md), then {out["next"]}' if st['prepared'] else out['next'] + ', review the sheets, kit look record'))
        return 0
    c = st['counts']
    print(f'look: {v}: {c["critical"]} critical, {c["major"]} major, {c["minor"]} minor finding(s) open; objective {st["errors"]} error(s), {st["warnings"]} warning(s)  ({rel(project, video)})')
    if st['first_fix']:
        print('first to fix: ' + st['first_fix'])
    return 1 if v == 'FAIL' else 0


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if len(pos) < 2 or pos[1] not in ('prepare', 'record', 'status'):
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not (project / 'reel.json').is_file():
        kitcore.fail(TOOL, f'{pos[0]} is not a reel folder (no reel.json)')
    return {'prepare': prepare, 'record': record, 'status': status}[pos[1]](project, flags)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
