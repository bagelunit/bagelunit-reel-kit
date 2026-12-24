#!/usr/bin/env python3
"""Final QA: does the finished file meet the spec a platform and a viewer expect? Uses only ffmpeg and ffprobe (plus numpy).

  python3 tools/qa.py <project> [video.mp4] [--only motion,shake,text,frozen,black] [--no-write] [--placement 4:5|1:1]
                                                (default video: newest out/*.mp4, else build/video.mp4, else build/draft.mp4)

One line per check, each PASS, WARN, FAIL or SKIPPED; then  QA: PASS  or  QA: FAIL  (exit code 1 on FAIL). WARN does not fail.
The same facts are written to build/qa.json so a reviewer can read them, with the file checked ("video", "file") and its
SHA-256 ("sha256"): Gate C (tools/gate.py) accepts a QA only for the very file it approves.
  --only a,b   run just these checks (any of spec, loudness, black, frozen, motion, shake, text, sync), in the usual order. A partial run
               never writes build/qa.json: a file whose spec, loudness or sync was not checked must not look like a full PASS to Gate
               C. kit verify uses --only motion,shake,text,frozen,black on a draft (540x960, no final sound), which spec, loudness and sync
               would fail by design.
  --no-write   print the checks but leave build/qa.json as it is (kit verify on the final, so the QA Gate C reads stays the one
               kit qa wrote).
  --placement  a feed placement cut from the final (tools/placements.py, kit export --placement): 4:5 or 1:1. Without a video it
               checks the file build/placements.json records for it; a video recorded there is known without the flag. The spec
               wants that placement's size (1080x1350, 1080x1080), the text check uses its text area (studio/aspects.json), and the
               result goes to build/qa-4x5.json or build/qa-1x1.json: build/qa.json stays the main final's, for Gate C.
  A reel that declares several placements (reel.json "placements") has its text checked against the safe box of all of them
  (tools/kitcore.py safe_box), so the final is shown to survive every crop. Without "placements" the safe zone is as below.

  spec       1080x1920, 30 fps, h264 video + aac audio, length within 1 s of audio/vo.mp3 (when it exists), size 0.2 to 250 MB
  loudness   integrated LUFS (ebur128): PASS -15..-9, WARN inside -16..-8, FAIL outside; true peak must be <= -1 dBTP
  black      black stretches longer than 0.5 s, listed with times (FAIL)
  frozen     frozen stretches longer than 0.5 s, listed with times (FAIL). The end hold is not counted: the last `tail` seconds
             (reel.json "tail", else the engine's own default: print 0.8, depth 1.0, talking and scene styles 0.6) may stand still.
  motion     no still moments (local addition): the picture is compared every 0.1 s, and any 0.3 s stretch (3 samples in a row) whose average
             pixel change is under 0.5 of 255, or in which no block of an 18x32 grid changes by 2 or more (film grain alone does not count as motion), is listed. WARN by default; FAIL when the reel (reel.json "motion": "constant") or its brand
             (brand/brand.json qa.motion: "constant") asks for constant motion, as the no-face explainer does. The end hold is not counted.
  shake      the picture never shakes or vibrates (tools/shakecheck.py): pixels that flip back and forth frame after frame (a camera or
             screen shake, a trembling character, a hopping label) FAIL. A move must go one way (an eased push or pan), never back and forth.
  text       text size and safe zone, from build/text_boxes.json: [{"t0": s, "t1": s, "x": px, "y": px, "w": px, "h": px,
             "label": "...", "kind": "..."}] on the 1080x1920 canvas, either as a list or as {"source", "seconds", "boxes": [...]}.
             `kit render` writes it for print, depth and talking reels (tools/ontext.mjs): the page is read every 0.1 s, a box is
             the median of the sampled boxes over a text's life (an entrance or a shake does not decide it). x, y, w, h are what is drawn
             (the ink, for canvas text; the text's own box, for page text) and decide the safe zone; "size" is the font's own box
             (about 1.2 times the font size, so 40 px type is about 48), and decides the 44 px minimum when it is there, else h does. Only text the page draws flat on
             the frame has a box: text drawn inside a 3D scene (depth) is not measured, and the PASS line says so. Boxes of kind
             "chrome" and "readout" (the print engine's own chapter tag, handle and readout tag, drawn in a row at the top on purpose) and boxes on screen for under
             0.3 s (a counter rolling, a piece flying through) are counted but not judged. Boxes
             from a render of a different length than the video, or no boxes at all, give SKIPPED. No other build file holds text
             boxes (build/motion_mask.json lists regions to ignore, not text), so without that file this check is SKIPPED, never PASS.
             Scene-style reels (local addition): when there is no text_boxes.json but kit render wrote build/scene_boxes.json
             (the resting boxes the style's engine reports through S.inspect, every drawn item, not only text), the safe zone
             is checked on those boxes with the styles repo's 6 px slack; text size is not, since the engine reports boxes,
             not font sizes, so only a text-like box shorter than 40 px is a failure. Modes never write scene_boxes.json, so nothing changes for them.
  sync       first word start in build/words.json vs the first audible sound in the final audio, within 80 ms
             (SKIPPED when words.json is missing). The audio may carry effects or music: read a WARN as "listen".
"""
import json, re, subprocess, sys
from pathlib import Path

from kitcore import resolve_reel, Flags, fail, load_words, media_length, pcm, read_json, reel_settings, file_sha256, brand_root
from kitcore import multi_placement, normalise_placement, placement_ids, placement_info, placement_tag, placements, safe_margins, text_area

TOOL = 'qa'
SAFE = dict(top=250, bottom=300, left=60, right=120)   # px kept clear of text on a 1080x1920 canvas: the kit's one safe zone (the bottom 300 px and the right 120 px are the platforms' caption bar and buttons; scripts/qa/reel_qa.py and scenes.mjs use the same numbers)
MIN_TEXT_H = 44                                    # a text box shorter than this is hard to read on a phone
FLEETING = 0.3                                     # a text on screen for less than this (s) is not judged: it passes too fast to read
MIN_STILL = 0.5                                    # black or frozen for longer than this (s) is reported
SYNC_LIMIT = 0.080
SCENE_EDGE = 60                                    # scene styles: the right edge that still fails (the old 60 px side); the 120 px strip inside it is a note
SCENE_TEXT_KINDS = {'text', 'label', 'caption', 'headline', 'subtitle', 'kicker', 'tag', 'lower-third', 'banner', 'callout', 'balloon', 'hud', 'title'}   # boxes the scene engines report as drawn text
SCENE_MIN_TEXT_H = 40                              # a text box shorter than this is clearly too small to read on a phone (the modes' bar is 44 on the font's own box)
SCENE_SLACK = 6                                    # px; scene-style boxes (S.inspect) get the styles repo tester's tolerance
MOTION_FLOOR = 0.5                                 # mean luma change per 0.1 s sample (0 to 255) under which the picture counts as still
MOTION_RUN = 3                                     # samples in a row (0.3 s) that make a still moment
MOTION_BLOCK_FLOOR = 2.0                           # the largest block change (0 to 255, 18x32 grid) under which the picture counts as still: film grain alone reads 1
TAIL_DEFAULT = {'print': 0.8, 'depth': 1.0, 'talking': 0.6, 'custom': 0.8}   # the engines' own end hold when reel.json has no "tail" (scene styles 0.6)


def end_hold(project):
    """Seconds of end hold the engine adds after the last word (reel.json "tail", else the engine's default)."""
    cfg = reel_settings(project)
    try:
        return max(0.0, float(cfg.get('tail', TAIL_DEFAULT.get(cfg.get('style'), 0.6))))
    except (TypeError, ValueError):
        return 0.6


def constant_motion(project):
    """True when the reel or its brand asks for constant motion (reel.json "motion": "constant", or brand.json qa.motion: "constant")."""
    if str(reel_settings(project).get('motion', '')).lower() == 'constant':
        return True
    root = brand_root(project)
    cfg = read_json(root / 'brand' / 'brand.json', {}) if root else {}
    qa = cfg.get('qa') if isinstance(cfg, dict) else None
    return isinstance(qa, dict) and str(qa.get('motion', '')).lower() == 'constant'


def still_moments(video, hold_from):
    """[(start, end)] of stretches of at least MOTION_RUN samples (0.1 s apart) in which the picture is still. Two readings of
    the change between samples, and a stretch is still when EITHER says so: the mean luma change of the whole frame (under
    MOTION_FLOOR: one small spinner on a frozen frame is still) and the largest change in any one block of an 18x32 grid
    (under MOTION_BLOCK_FLOOR: film grain changes every pixel a little but no block much, so grain alone is still)."""
    def series(flt, key):
        out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(video), '-an', '-vf',
                              flt + ',tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.' + key + ':file=-',
                              '-f', 'null', '-'], capture_output=True, text=True).stdout
        return [float(x) for x in re.findall(key + r'=([\d.]+)', out)]
    mean = series('fps=10,scale=108:192', 'YAVG')
    block = series('fps=10,scale=18:32:flags=area', 'YMAX')
    vals = mean
    # a style that animates on twos repeats every other frame, so judge the average over 0.3 s, not one sample
    still = [False] * len(vals)
    for i in range(1, len(vals) - MOTION_RUN + 1):             # sample 0 has nothing before it to compare with
        if sum(mean[i:i + MOTION_RUN]) / MOTION_RUN < MOTION_FLOOR or (len(block) == len(mean) and sum(block[i:i + MOTION_RUN]) / MOTION_RUN < MOTION_BLOCK_FLOOR):
            for j in range(i, i + MOTION_RUN):
                still[j] = True
    runs, start = [], None
    for i, flag in enumerate(still + [False]):
        t = i / 10.0
        if flag and start is None:
            start = t - 0.1                                      # sample i is the change from 0.1 s before
        elif not flag and start is not None:
            if start < hold_from:
                end = min(t, hold_from)
                if runs and start <= runs[-1][1] + 1e-6:
                    runs[-1] = (runs[-1][0], end)
                else:
                    runs.append((start, end))
            start = None
    return runs, len(vals)


def newest_video(project, given):
    if given:
        return Path(given)
    outs = [f for f in (project / 'out').glob('*.mp4') if '.tmp.' not in f.name] if (project / 'out').is_dir() else []
    if outs:
        return max(outs, key=lambda f: f.stat().st_mtime)
    for f in (project / 'build' / 'video.mp4', project / 'build' / 'draft.mp4'):
        if f.exists():
            return f
    return None


def probe(video):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(video)],
                         capture_output=True, text=True).stdout
    try:
        return json.loads(out)
    except ValueError:
        return {}


def fps_of(stream):
    try:
        a, b = stream.get('avg_frame_rate', '0/1').split('/')
        return float(a) / float(b) if float(b) else 0.0
    except ValueError:
        return 0.0


def run_filter(video, flt, audio=False):
    """Run an ffmpeg analysis filter and return its log text (stderr)."""
    cmd = ['ffmpeg', '-hide_banner', '-nostats', '-i', str(video)]
    cmd += ['-vn', '-af', flt] if audio else ['-an', '-vf', flt]
    return subprocess.run(cmd + ['-f', 'null', '-'], capture_output=True, text=True).stderr


def spans(text, start_re, end_re):
    """Pair up start/end log values into [(start, end)]."""
    out = []
    for m in re.finditer(start_re + r'.*?' + end_re, text, re.S):
        a, b = float(m.group(1)), float(m.group(2))
        if b - a > MIN_STILL:
            out.append((a, b))
    return out


def fmt_spans(items):
    return ', '.join(f'{a:.2f}-{b:.2f}s' for a, b in items[:10]) + (' ...' if len(items) > 10 else '')


CHECKS = ('spec', 'loudness', 'black', 'frozen', 'motion', 'shake', 'text', 'sync')


def main():
    argv = sys.argv[1:]
    no_write = '--no-write' in argv
    flags = Flags([a for a in argv if a != '--no-write'])   # a switch: never let it swallow the video path after it
    args = flags.positional()
    if not args:
        print(__doc__)
        raise SystemExit(1)
    only = flags.get('only')
    if only is True:
        fail(TOOL, f'--only needs a list of checks, e.g. --only motion,text,frozen,black (any of {", ".join(CHECKS)})')
    if only:
        picked = [c.strip().lower() for c in str(only).split(',') if c.strip()]
        unknown = [c for c in picked if c not in CHECKS]
        if unknown or not picked:
            fail(TOOL, f'--only: no check called {", ".join(unknown) or "(empty)"}; the checks are {", ".join(CHECKS)}')
        only = set(picked)
        no_write = True                          # a partial QA is never saved as the file's QA (Gate C reads build/qa.json)
    want = (lambda name: name in only) if only else (lambda name: True)
    project = resolve_reel(args[0])
    pid, want_wh, safe = None, (1080, 1920), SAFE          # the 9:16 final and the kit's one safe zone, unless a placement says otherwise
    asked = flags.get('placement')
    if asked is not None:
        pid = normalise_placement(asked) if asked is not True else None
        if not pid:
            fail(TOOL, f'--placement takes one of {", ".join(p for p in placement_ids() if p != "9:16")} (got {asked if asked is not True else "nothing"})')
        pid = None if pid == '9:16' else pid
    given = args[1] if len(args) > 1 else None
    if pid and not given:
        import placements as pl
        rec = pl.load_record(project)['placements'].get(pid) or {}
        f = project / rec['file'] if rec.get('file') else pl.derivative_path(project, pid)
        if not f.is_file():
            fail(TOOL, f'no {pid} placement file yet ({f.relative_to(project).as_posix()}): run  kit export {project.name} --placement {pid}  first')
        given = str(f)
    video = newest_video(project, given)
    if not video or not video.exists():
        fail(TOOL, 'nothing rendered yet: run  kit render <project>  and  kit export <project>  first')
    if pid is None and given and (project / 'build' / 'placements.json').is_file():
        import placements as pl
        pid = pl.placement_of_file(project, video)
        pid = None if pid == '9:16' else pid
    if pid:
        size = placement_info(pid)['size']
        want_wh = (size[0], size[1])
        ax0, ay0, ax1, ay1 = text_area(pid)                    # in 9:16 pixels, where the boxes of build/text_boxes.json are
        safe = dict(top=ay0, bottom=1920 - ay1, left=ax0, right=1080 - ax1)
    elif multi_placement(project):
        safe = safe_margins(project)
    info = probe(video)
    streams = info.get('streams', [])
    vs = next((s for s in streams if s.get('codec_type') == 'video'), None)
    au = next((s for s in streams if s.get('codec_type') == 'audio'), None)
    if not vs:
        fail(TOOL, f'{video.name} has no video stream')

    rows = []                                   # (name, status, text, facts)

    def add(name, status, text, **facts):
        rows.append({'check': name, 'status': status, 'text': text, **facts})

    # spec
    duration = float(info.get('format', {}).get('duration') or media_length(video))
    size_mb = video.stat().st_size / 1e6
    problems = []
    w, h, fps = vs.get('width'), vs.get('height'), fps_of(vs)
    if (w, h) != want_wh:
        problems.append(f'size {w}x{h} (want {want_wh[0]}x{want_wh[1]})')
    if abs(fps - 30) > 0.05:
        problems.append(f'{fps:.2f} fps (want 30)')
    if vs.get('codec_name') != 'h264':
        problems.append(f'video codec {vs.get("codec_name")} (want h264)')
    if not au:
        problems.append('no audio stream')
    elif au.get('codec_name') != 'aac':
        problems.append(f'audio codec {au.get("codec_name")} (want aac)')
    vo = project / 'audio' / 'vo.mp3'
    vo_len = media_length(vo) if vo.exists() else None
    if vo_len and abs(duration - vo_len) > 1.0:
        problems.append(f'length {duration:.1f}s vs voice {vo_len:.1f}s (more than 1 s apart)')
    if not 0.2 <= size_mb <= 250:
        problems.append(f'file size {size_mb:.1f} MB (want 0.2 to 250)')
    vo_note = f', voice {vo_len:.1f}s' if vo_len else ', no audio/vo.mp3 to compare length'
    desc = f'{w}x{h} {fps:.0f} fps {vs.get("codec_name")}+{au.get("codec_name") if au else "none"}, {duration:.1f}s{vo_note}, {size_mb:.1f} MB'
    if want('spec'):
        add('spec', 'FAIL' if problems else 'PASS', ('; '.join(problems) + ' | ' if problems else '') + desc,
            width=w, height=h, fps=round(fps, 3), vcodec=vs.get('codec_name'), acodec=au.get('codec_name') if au else None,
            duration=round(duration, 3), voice_length=round(vo_len, 3) if vo_len else None, size_mb=round(size_mb, 2))

    # loudness
    if not want('loudness'):
        pass
    elif au:
        log = run_filter(video, 'ebur128=peak=true', audio=True)
        summary = log[log.rfind('Summary:'):] if 'Summary:' in log else ''
        mi = re.search(r'I:\s+(-?[\d.]+) LUFS', summary)
        mp = re.search(r'True peak:.*?Peak:\s+(-?[\d.]+|-inf) dBFS', summary, re.S)
        if mi and mp:
            lufs = float(mi.group(1))
            tp = float('-inf') if mp.group(1) == '-inf' else float(mp.group(1))
            status, notes = 'PASS', []
            if not -15 <= lufs <= -9:
                status = 'WARN' if -16 <= lufs <= -8 else 'FAIL'
                notes.append('target -15 to -9')
            if tp > -1.0:
                status = 'FAIL'
                notes.append('true peak above -1 dBTP')
            add('loudness', status, f'{lufs:.1f} LUFS, true peak {tp:.1f} dBTP' + (f' ({"; ".join(notes)})' if notes else ''),
                lufs=lufs, true_peak_db=tp)
        else:
            add('loudness', 'FAIL', 'ffmpeg ebur128 gave no readable summary', lufs=None, true_peak_db=None)
    else:
        add('loudness', 'FAIL', 'no audio stream to measure', lufs=None, true_peak_db=None)

    # black and frozen
    if want('black'):
        log = run_filter(video, f'blackdetect=d={MIN_STILL}:pix_th=0.10')
        black = [(float(a), float(b)) for a, b in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', log)]
        add('black', 'FAIL' if black else 'PASS', f'{len(black)} black stretch(es) over {MIN_STILL}s: {fmt_spans(black)}' if black
            else f'no black frames longer than {MIN_STILL}s', stretches=[[a, b] for a, b in black])
    tail = end_hold(project)
    hold_from = max(0.0, duration - tail)               # the end hold may stand still: only what is frozen before it counts
    if want('frozen'):
        log = run_filter(video, f'freezedetect=n=-60dB:d={MIN_STILL}')
        starts = [float(x) for x in re.findall(r'freeze_start: ([\d.]+)', log)]
        ends = [float(x) for x in re.findall(r'freeze_end: ([\d.]+)', log)]
        frozen = [(a, min(ends[i] if i < len(ends) else duration, hold_from)) for i, a in enumerate(starts)]
        frozen = [(a, b) for a, b in frozen if b - a > MIN_STILL]
        hold_note = f' (the last {tail:.1f}s end hold is not counted)' if tail else ''
        add('frozen', 'FAIL' if frozen else 'PASS', f'{len(frozen)} frozen stretch(es) over {MIN_STILL}s: {fmt_spans(frozen)}{hold_note}' if frozen
            else f'no frozen frames longer than {MIN_STILL}s{hold_note}', stretches=[[a, b] for a, b in frozen], end_hold_s=tail)

    # motion: no still moments (local addition)
    strict = constant_motion(project)
    still, n_samples = still_moments(video, hold_from) if want('motion') else ([], -1)
    if n_samples == -1:
        pass
    elif n_samples < 5:
        add('motion', 'SKIPPED', 'could not read the picture changes from this file', stretches=[])
    else:
        bad = 'FAIL' if strict else 'WARN'
        rule = 'constant motion required' if strict else 'set "motion": "constant" in reel.json to make this a FAIL'
        add('motion', bad if still else 'PASS',
            f'{len(still)} still moment(s) of 0.3s or more: {fmt_spans(still)} ({rule})' if still
            else 'something moves in every 0.3 s' + (' (constant motion required)' if strict else ''),
            stretches=[[round(a, 2), round(b, 2)] for a, b in still], strict=strict, floor=MOTION_FLOOR)

    # shake: a picture that shakes or vibrates (never wanted)
    if want('shake'):
        try:
            import shakecheck
            sk = shakecheck.detect(video, hold_from)
        except Exception:
            sk = None
        if sk is None:
            add('shake', 'SKIPPED', 'could not measure shaking (numpy or the video is missing)', stretches=[])
        else:
            add('shake', sk['result'], shakecheck.describe(sk), stretches=sk['stretches'], seconds_flagged=sk['seconds_flagged'])

    # text size and safe zone
    raw_boxes = read_json(project / 'build' / 'text_boxes.json', None)
    render_seconds = None
    if isinstance(raw_boxes, dict):
        render_seconds = raw_boxes.get('seconds')
        raw_boxes = raw_boxes.get('boxes')
    boxes = raw_boxes
    scene_boxes = read_json(project / 'build' / 'scene_boxes.json', None) if not isinstance(boxes, list) or not boxes else None
    mode_style = reel_settings(project).get('style')
    where_note = ''                                          # only for a placement file or a reel that declares placements
    if pid:
        where_note = f' (the {pid} placement: its text area, x {safe["left"]}..{1080 - safe["right"]}, y {safe["top"]}..{1920 - safe["bottom"]} of the 9:16 frame)'
    elif safe is not SAFE:
        where_note = f' (safe box of every placement the reel declares, {", ".join(placements(project))}: x {safe["left"]}..{1080 - safe["right"]}, y {safe["top"]}..{1920 - safe["bottom"]})'
    if not want('text'):
        pass
    elif isinstance(boxes, list) and boxes and isinstance(render_seconds, (int, float)) and abs(render_seconds - duration) > 1.0:
        add('text', 'SKIPPED', f'build/text_boxes.json is from a render of {render_seconds:.1f}s but this video is {duration:.1f}s long, so the text was NOT checked (run kit render again)')
    elif isinstance(scene_boxes, list) and scene_boxes:
        k, bad, strip, small = SCENE_SLACK, [], [], []
        for b in scene_boxes:
            x, y, bw, bh = b.get('x', 0), b.get('y', 0), b.get('w', 0), b.get('h', 0)
            tag = f'{b.get("t0", 0):.1f}s {b.get("kind", "")} "{str(b.get("label", ""))[:24]}"'
            if y < safe['top'] - k or y + bh > 1920 - safe['bottom'] + k or x < safe['left'] - k or x + bw > 1080 - min(SCENE_EDGE, safe['right']) + k:
                bad.append(f'{tag} outside the safe zone')
            elif x + bw > 1080 - safe['right'] + k:
                strip.append(tag)
            if b.get('kind') in SCENE_TEXT_KINDS and 0 < bh < SCENE_MIN_TEXT_H:
                small.append(f'{tag} only {bh:.0f}px tall')
        # The scene styles were laid out for 60 px sides, before the right 120 px (the platforms' buttons) became the kit's rule.
        # Until the styles repo is re-laid out, something inside that strip is a note to look at, not a failure; top, bottom and left stay hard.
        note = (f'; {len(strip)} inside the right-hand button strip (x 960 to 1020; the styles predate the 120 px rule): ' + '; '.join(strip[:4]) if strip else '') + where_note
        bad += [f'{x}: text under {SCENE_MIN_TEXT_H} px tall' for x in small]
        add('text', 'FAIL' if bad else 'PASS', (f'{len(bad)} of {len(scene_boxes)} scene boxes: ' + '; '.join(bad[:6]) + note) if bad
            else f'{len(scene_boxes)} resting boxes from the scene engine (S.inspect) inside the safe zone, text boxes at least {SCENE_MIN_TEXT_H} px tall (the engine reports boxes, not font sizes, so this only catches text that is clearly too small){note}',
            boxes=len(scene_boxes), bad=bad, button_strip=strip, source='build/scene_boxes.json')
    elif not isinstance(boxes, list) or not boxes:
        add('text', 'SKIPPED', 'no text-box data (run kit render on the whole reel to write build/text_boxes.json), so text size and safe zone were NOT checked')
    else:
        bad, judged, fleeting = [], 0, 0
        for b in boxes:
            if b.get('kind') in ('chrome', 'readout'):      # the print engine's own tag row at the top: its place and size are the engine's
                continue
            if b.get('t1', 0) - b.get('t0', 0) < FLEETING - 1e-6:        # on screen for a blink (a rolling counter, a piece flying through): not read
                fleeting += 1
                continue
            judged += 1
            x, y, bw, bh = b.get('x', 0), b.get('y', 0), b.get('w', 0), b.get('h', 0)
            size = b.get('size', bh)           # the font's own box when the box is the drawn ink (a word like "of" is short but not small)
            why = []
            if size < MIN_TEXT_H:
                why.append(f'text {size:.0f}px tall < {MIN_TEXT_H}')
            if y < safe['top'] or y + bh > 1920 - safe['bottom'] or x < safe['left'] or x + bw > 1080 - safe['right']:
                why.append('outside the safe zone')
            if why:
                bad.append(f'{b.get("t0", 0):.1f}s "{str(b.get("label", ""))[:24]}" ' + ', '.join(why))
        skipped_chrome = len(boxes) - judged - fleeting
        note = (f' ({skipped_chrome} chrome tag box(es) not judged)' if skipped_chrome else '') + where_note + (f' ({fleeting} box(es) on screen under {FLEETING}s not judged)' if fleeting else '') + (' (text inside 3D scenes is not measured)' if mode_style == 'depth' else '')
        if not judged:
            add('text', 'SKIPPED', f'the only text boxes are the engine\'s own chrome tag or on screen for under {FLEETING}s ({len(boxes)}), so text size and safe zone were NOT checked', boxes=len(boxes), bad=[])
        else:
            add('text', 'FAIL' if bad else 'PASS', (f'{len(bad)} of {judged} boxes: ' + '; '.join(bad[:6]) + note) if bad
                else f'{judged} text boxes inside the safe zone and tall enough{note}', boxes=judged, bad=bad)

    # audio / video sync
    words = load_words(project) if want('sync') else None
    if not want('sync'):
        pass
    elif not words:
        add('sync', 'SKIPPED', 'build/words.json is missing, so audio/video sync was NOT checked')
    elif not au:
        add('sync', 'FAIL', 'no audio stream to compare with the first word')
    else:
        import numpy as np
        rate = 16000
        x = pcm(video, rate)
        hop = rate // 100
        n = len(x) // hop
        rms = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(axis=1) + 1e-12)
        db = 20 * np.log10(rms)
        loud = np.flatnonzero(db > -35)
        if len(loud) == 0:
            add('sync', 'FAIL', 'the final audio is silent (nothing above -35 dBFS)')
        else:
            onset, first = loud[0] / 100, float(words[0]['s'])
            gap = onset - first
            add('sync', 'PASS' if abs(gap) <= SYNC_LIMIT else 'FAIL',
                f'first word at {first:.3f}s, first audible sound at {onset:.3f}s, off by {gap * 1000:+.0f} ms (limit {SYNC_LIMIT * 1000:.0f})',
                first_word=first, first_audio=round(onset, 3), offset_ms=round(gap * 1000))

    for r in rows:
        print(f'{r["status"]:<8} {r["check"]:<9} {r["text"]}')
    failed = any(r['status'] == 'FAIL' for r in rows)
    result = 'FAIL' if failed else 'PASS'
    print(f'QA: {result}' + (f'  ({pid} placement: build/qa-{placement_tag(pid)}.json)' if pid else '') + ('  (some checks were skipped)' if any(r['status'] == 'SKIPPED' for r in rows) else '')
          + (f'  (only {", ".join(c for c in CHECKS if c in only)}: a partial QA, not the file\'s QA)' if only else '')
          + ('  (build/qa.json not written)' if no_write else ''))
    if no_write:
        sys.exit(1 if failed else 0)
    build = project / 'build'
    build.mkdir(parents=True, exist_ok=True)
    try:
        file = video.resolve().relative_to(project.resolve()).as_posix()
    except ValueError:
        file = str(video)
    if pid:                                                  # a placement's QA never replaces the main final's (Gate C reads build/qa.json)
        (build / f'qa-{placement_tag(pid)}.json').write_text(json.dumps({'video': video.name, 'file': file, 'sha256': file_sha256(video), 'result': result,
                                                                         'placement': pid, 'checks': rows}, indent=2, ensure_ascii=False), encoding='utf-8')
        sys.exit(1 if failed else 0)
    (build / 'qa.json').write_text(json.dumps({'video': video.name, 'file': file, 'sha256': file_sha256(video), 'result': result,
                                               'checks': rows}, indent=2, ensure_ascii=False), encoding='utf-8')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
