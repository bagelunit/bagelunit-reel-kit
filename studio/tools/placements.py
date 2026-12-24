#!/usr/bin/env python3
"""placements.py: feed placements of a finished reel, made by cropping the 9:16 final (kit export --placement, kit resize --render).

  python3 placements.py <reel> check  [--placement 4:5|1:1|all] [--json]
  python3 placements.py <reel> crop   --placement 4:5|1:1|all [--force] [--video out/<name>.mp4]
  python3 placements.py <reel> status [--json]

Every engine renders the full 1080x1920 stage. A 4:5 placement is the middle 1080x1350 of it (y 285..1635) and a 1:1 placement the
middle 1080x1080 (y 420..1500), so backgrounds extend by themselves; the table is studio/aspects.json (tools/kitcore.py reads it).
What a crop cannot do is move text: text that sits outside a placement's text area (its crop minus its margins: 4:5 y 345..1575,
1:1 y 500..1400, x 60..1020, in 9:16 pixels) is cut or lost. So before cropping, every text box on screen for 0.3 s or more
(build/text_boxes.json from kit render, else the text-like boxes of build/scene_boxes.json) is checked against that area, and a
placement with a box outside it is REFUSED with the shot, the time, the box and the fix ("move it inside y A..B"), unless --force.
The engine's own chrome (the print chapter tag and handle row at the top) may drop out of a crop whole; it is refused only when the
crop edge cuts through it. A reel that declares its placements (reel.json "placements": ["9:16", "4:5", "1:1"]) is checked against
the same area by kit qa, kit plan, kit trace, kit animatic and kit scene check while it is built, so it survives every crop.

  check   the box check only, nothing written. Exit 1 when a placement would be refused.
  crop    the check, then ffmpeg crops the final (out/<name>.mp4, else the newest out/*.mp4) to out/placements/<name>-4x5.mp4 and
          out/placements/<name>-1x1.mp4: 1080 wide, the same fps, h264 high yuv420p, the audio copied. A placement file never
          replaces the main final and lives in out/placements/ so every tool that reads "the newest out/*.mp4" (Gate C, kit qa, kit
          verify, kit trace, the publisher) still sees the 9:16 final. Each file is recorded in build/placements.json with its SHA-256
          and the SHA-256 of the final it was cut from. Exit 1 when any placement was refused (the others are still made).
  status  what build/placements.json holds, and whether each file is still current.

Then  kit qa <reel> out/placements/<name>-4x5.mp4  (or kit qa <reel> --placement 4:5) checks it at 1080x1350 and writes
build/qa-4x5.json; build/qa.json stays the main final's. kit verify --final adds a placements row for a reel that declares them.
Exit 2 when it cannot run (not a reel, no final, an unknown placement, no ffmpeg).
"""
import datetime
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'placements'
RECORD = 'placements.json'
SOURCE = 'kit placements (tools/placements.py)'
FLEETING = 0.3            # s: text on screen for less than this is not judged (as kit qa)
SCENE_SLACK = 6           # px: scene-style boxes get the styles repo tester's tolerance (as kit qa)
ENGINE_KINDS = ('chrome', 'readout')
SCENE_TEXT_KINDS = {'text', 'label', 'caption', 'headline', 'subtitle', 'kicker', 'tag', 'lower-third', 'banner', 'callout', 'balloon', 'hud', 'title'}


def refuse(msg, code=2):
    print(f'{TOOL}: {msg}', file=sys.stderr)
    sys.exit(code)


def now():
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()


def rel(project, p):
    try:
        return Path(p).resolve().relative_to(Path(project).resolve()).as_posix()
    except ValueError:
        return str(p)


def reel_name(project):
    return str(kitcore.reel_settings(project).get('name') or Path(project).name)


def feed_ids():
    return [p for p in kitcore.placement_ids() if p != '9:16']


def parse_arg(value, project):
    """--placement value -> [ids]: 'all' is the reel's declared feed placements (every feed placement when it declares none)."""
    if value in (None, True, ''):
        raise ValueError(f'--placement takes {", ".join(feed_ids())} or all')
    s = str(value).strip().lower()
    if s == 'all':
        declared = [p for p in kitcore.placements(project) if p != '9:16']
        return declared or feed_ids()
    out = []
    for part in [x.strip() for x in s.split(',') if x.strip()]:
        pid = kitcore.normalise_placement(part)
        if not pid or pid == '9:16':
            raise ValueError(f'--placement: "{part}" is not a feed placement (the kit has {", ".join(feed_ids())}, or all; 9:16 is the main final)')
        if pid not in out:
            out.append(pid)
    if not out:
        raise ValueError(f'--placement takes {", ".join(feed_ids())} or all')
    return out


def derivative_path(project, pid):
    return Path(project) / 'out' / 'placements' / f'{reel_name(project)}-{kitcore.placement_tag(pid)}.mp4'


def source_video(project):
    """The main 9:16 final: out/<name>.mp4, else the newest out/*.mp4 (never a file in out/placements/)."""
    own = Path(project) / 'out' / f'{reel_name(project)}.mp4'
    return own if own.is_file() else kitcore.newest_out(project)


def load_record(project):
    data = kitcore.read_json(Path(project) / 'build' / RECORD, None)
    if not isinstance(data, dict) or not isinstance(data.get('placements'), dict):
        data = {'source': SOURCE, 'placements': {}}
    return data


def placement_of_file(project, video):
    """The placement id a video file was recorded as in build/placements.json, or None."""
    try:
        want = Path(video).resolve()
    except OSError:
        return None
    for pid, rec in load_record(project)['placements'].items():
        if isinstance(rec, dict) and rec.get('file') and (Path(project) / rec['file']).resolve() == want:
            return pid
    return None


# -- the box check ---------------------------------------------------------------------------------------------------------
def load_boxes(project):
    """(boxes, source, seconds): build/text_boxes.json, else the text-like boxes of build/scene_boxes.json (as kit qa reads them)."""
    raw = kitcore.read_json(Path(project) / 'build' / 'text_boxes.json', None)
    seconds = None
    if isinstance(raw, dict):
        seconds = raw.get('seconds')
        raw = raw.get('boxes')
    if isinstance(raw, list) and raw:
        return [b for b in raw if isinstance(b, dict)], 'build/text_boxes.json', seconds
    sc = kitcore.read_json(Path(project) / 'build' / 'scene_boxes.json', None)
    if isinstance(sc, list) and sc:
        return [b for b in sc if isinstance(b, dict) and b.get('kind') in SCENE_TEXT_KINDS], 'build/scene_boxes.json', None
    return [], '', None


def plan_shots(project):
    plan = kitcore.read_json(Path(project) / 'visual-plan.json', None)
    out = []
    for s in (plan.get('shots') if isinstance(plan, dict) and isinstance(plan.get('shots'), list) else []):
        if isinstance(s, dict) and isinstance(s.get('t0'), (int, float)) and isinstance(s.get('t1'), (int, float)):
            out.append((str(s.get('id') or '?'), float(s['t0']), float(s['t1'])))
    return out


def where(b, shots):
    """The shot (or scene) a box belongs to, by the middle of its time on screen."""
    if b.get('scene') is not None:
        return f'scene {b.get("scene")}'
    try:
        mid = (float(b.get('t0', 0)) + float(b.get('t1', 0))) / 2
    except (TypeError, ValueError):
        return 'shot ?'
    for sid, t0, t1 in shots:
        if t0 - 0.05 <= mid < t1 + 0.05:
            return f'shot {sid}'
    return 'no shot in the plan'


def num(b, k):
    try:
        return float(b.get(k, 0) or 0)
    except (TypeError, ValueError):
        return 0.0


def check(project, pid, duration=None):
    """{ok, placement, area, crop, judged, problems: [..], notes: [..], source}. A problem is a box that would be cut or lost."""
    p = kitcore.placement_info(pid)
    ax0, ay0, ax1, ay1 = kitcore.text_area(pid)
    c = p['crop']
    cy0, cy1 = c['y'], c['y'] + c['h']
    multi = kitcore.safe_box(project)
    boxes, src, seconds = load_boxes(project)
    shots = plan_shots(project)
    res = {'placement': pid, 'area': [ax0, ay0, ax1, ay1], 'crop': [c['x'], c['y'], c['w'], c['h']], 'source': src, 'judged': 0,
           'problems': [], 'notes': [], 'ok': True}
    if not boxes:
        res['ok'] = False
        res['problems'].append({'why': 'no text-box data: build/text_boxes.json (kit render on the whole reel writes it) or build/scene_boxes.json '
                                       '(a scene style\'s kit render), so no crop can be shown to keep the text. Run kit render <reel> --final, '
                                       'kit export, then crop again (or --force to crop unchecked)'})
        return res
    if isinstance(seconds, (int, float)) and duration and abs(seconds - duration) > 1.0:
        res['ok'] = False
        res['problems'].append({'why': f'{src} is from a render of {seconds:.1f} s but the final is {duration:.1f} s: render the whole reel again '
                                       '(kit render <reel> --final, kit export) so the text it checks is the text in the final (or --force)'})
        return res
    slack = SCENE_SLACK if src.endswith('scene_boxes.json') else 0
    fix_area = f'y {ay0}..{ay1}' + ('' if (ax0, ax1) == (60, 1020) else f', x {ax0}..{ax1}')
    keep_all = f'; y {multi[1]}..{multi[3]} keeps it inside every placement the reel declares' if (multi[1], multi[3]) != (ay0, ay1) and len(kitcore.placements(project)) > 1 else ''
    for b in boxes:
        t0, t1 = num(b, 't0'), num(b, 't1')
        if t1 - t0 < FLEETING - 1e-6:
            continue
        x, y, w, h = num(b, 'x'), num(b, 'y'), num(b, 'w'), num(b, 'h')
        if w <= 0 or h <= 0:
            continue
        kind = str(b.get('kind') or 'text')
        label = str(b.get('label') or '')[:40]
        at = where(b, shots)
        tag = f'{at} at {t0:.2f} s, {kind} "{label}" (box x {x:.0f}..{x + w:.0f}, y {y:.0f}..{y + h:.0f})'
        out_crop = y + h <= cy0 or y >= cy1
        cut = not out_crop and (y < cy0 or y + h > cy1)
        if kind in ENGINE_KINDS:
            if cut:
                res['problems'].append({'t': t0, 'box': [x, y, w, h], 'kind': kind, 'label': label, 'where': at, 'level': 'cut',
                                        'why': f'{tag}: the {pid} crop edge (y {cy0} or {cy1}) cuts through the engine\'s own tag: move it fully inside or outside y {cy0}..{cy1}'})
            elif out_crop:
                res['notes'].append(f'{tag}: the engine\'s {kind} drops out of the {pid} crop whole' + (' (the reel\'s own number: is it needed in the feed?)' if kind == 'readout' else ''))
            continue
        res['judged'] += 1
        inside = x >= ax0 - slack and y >= ay0 - slack and x + w <= ax1 + slack and y + h <= ay1 + slack
        if inside:
            continue
        level = 'outside' if out_crop else 'cut'
        if out_crop:
            what = f'is outside the {pid} crop (y {cy0}..{cy1}): it would be lost'
        elif cut:
            what = f'is cut by the {pid} crop edge (y {cy0}..{cy1})'
        elif y < ay0 - slack or y + h > ay1 + slack:
            what = f'sits in the {pid} top or bottom margin (text area y {ay0}..{ay1})'
        else:
            what = f'runs past the {pid} side margin (x {ax0}..{ax1})'
        fix = (f'make it smaller: it is {h:.0f} px tall and the {pid} text area is {ay1 - ay0} px' if h > ay1 - ay0
               else f'move it inside {fix_area}{keep_all}')
        res['problems'].append({'t': t0, 'box': [x, y, w, h], 'kind': kind, 'label': label, 'where': at, 'level': level, 'why': f'{tag} {what}: {fix}'})
    res['ok'] = not res['problems']
    return res


def show_check(res):
    pid = res['placement']
    if res['ok']:
        print(f'{pid}: OK, {res["judged"]} text box(es) from {res["source"]} inside the {pid} text area y {res["area"][1]}..{res["area"][3]}')
    else:
        print(f'{pid}: REFUSED, {len(res["problems"])} problem(s)')
        for pr in res['problems'][:12]:
            print(f'  - {pr["why"]}')
        if len(res['problems']) > 12:
            print(f'  ... and {len(res["problems"]) - 12} more')
    for n in res['notes'][:6]:
        print(f'  note: {n}')


# -- the crop ----------------------------------------------------------------------------------------------------------------
def probe(video):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(video)], capture_output=True, text=True).stdout
    try:
        info = json.loads(out)
    except ValueError:
        return {}
    vs = next((s for s in info.get('streams', []) if s.get('codec_type') == 'video'), {})
    au = next((s for s in info.get('streams', []) if s.get('codec_type') == 'audio'), None)
    return {'w': vs.get('width'), 'h': vs.get('height'), 'fps': vs.get('avg_frame_rate'), 'audio': au is not None,
            'seconds': float(info.get('format', {}).get('duration') or 0)}


def crop_one(project, pid, source, force=False):
    """Crop the final to one placement. Returns (ok, message, record or None)."""
    info = probe(source)
    if (info.get('w'), info.get('h')) != (1080, 1920):
        return False, f'{pid}: {rel(project, source)} is {info.get("w")}x{info.get("h")}, not the 1080x1920 final (kit render --final, kit export)', None
    res = check(project, pid, info.get('seconds'))
    show_check(res)
    if not res['ok'] and not force:
        return False, f'{pid}: refused (fix the shots and render again, or --force to crop anyway)', None
    c = kitcore.placement_info(pid)['crop']
    dest = derivative_path(project, pid)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.stem + '.tmp.mp4')
    done = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(source), '-map', '0:v:0', '-map', '0:a?',
                           '-vf', f'crop={c["w"]}:{c["h"]}:{c["x"]}:{c["y"]},setsar=1,scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',
                           '-maxrate', '12M', '-bufsize', '24M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'copy',
                           '-movflags', '+faststart', str(tmp)], capture_output=True, text=True)
    if done.returncode != 0 or not tmp.is_file():
        tmp.unlink(missing_ok=True)
        return False, f'{pid}: ffmpeg failed: {(done.stderr or "").strip()[-400:]}', None
    os.replace(tmp, dest)
    got = probe(dest)
    rec = {'file': rel(project, dest), 'sha256': kitcore.file_sha256(dest), 'size': [got.get('w'), got.get('h')],
           'crop': {k: c[k] for k in ('x', 'y', 'w', 'h')}, 'fps': got.get('fps'), 'audio': got.get('audio'),
           'source_file': rel(project, source), 'source_sha256': kitcore.file_sha256(source), 'made_at': now(),
           'forced': bool(force and not res['ok']), 'checked': (f'{res["judged"]} text box(es) from {res["source"]} inside y {res["area"][1]}..{res["area"][3]}'
                                                                 if res['ok'] else f'FORCED past {len(res["problems"])} problem(s): ' + res['problems'][0]['why'][:200])}
    data = load_record(project)
    data['source'] = SOURCE
    data['placements'][pid] = rec
    (Path(project) / 'build').mkdir(parents=True, exist_ok=True)
    (Path(project) / 'build' / RECORD).write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    return True, (f'{pid}: {rec["file"]} ({got.get("w")}x{got.get("h")}, {got.get("seconds", 0):.1f} s, '
                  f'{"audio copied" if got.get("audio") else "no audio"}{", FORCED" if rec["forced"] else ""}); recorded in build/{RECORD}'), rec


# -- status and the kit verify row -------------------------------------------------------------------------------------------
def qa_of(project, pid):
    return kitcore.read_json(Path(project) / 'build' / f'qa-{kitcore.placement_tag(pid)}.json', None)


def state(project, final=None, final_sha=None):
    """[{placement, state, why, file}] for every feed placement the reel declares (or has on record). state: current, missing, stale,
    changed, other-source, qa-fail, qa-missing."""
    final = Path(final) if final else source_video(project)
    final_sha = final_sha or (kitcore.file_sha256(final) if final and final.is_file() else None)
    data = load_record(project)['placements']
    ids = [p for p in kitcore.placements(project) if p != '9:16'] + [p for p in feed_ids() if p in data and p not in kitcore.placements(project)]
    rows = []
    for pid in ids:
        rec = data.get(pid) if isinstance(data.get(pid), dict) else None
        f = Path(project) / rec['file'] if rec and rec.get('file') else None
        row = {'placement': pid, 'file': rec.get('file') if rec else None}
        if not rec or not f or not f.is_file():
            row.update(state='missing', why=f'no {pid} file yet: kit export <reel> --placement {pid}')
        elif final and final.is_file() and f.stat().st_mtime < final.stat().st_mtime:
            row.update(state='stale', why=f'{rec["file"]} is older than the final {rel(project, final)}: crop again (kit export <reel> --placement {pid})')
        elif kitcore.file_sha256(f) != rec.get('sha256'):
            row.update(state='changed', why=f'{rec["file"]} changed after it was made (its SHA-256 is not the recorded one): crop again')
        elif final_sha and rec.get('source_sha256') != final_sha:
            row.update(state='other-source', why=f'{rec["file"]} was cut from another file than the final {rel(project, final)}: crop again')
        else:
            qa = qa_of(project, pid)
            if isinstance(qa, dict) and qa.get('sha256') == rec.get('sha256') and qa.get('result') == 'PASS':
                row.update(state='current', why=f'{rec["file"]} cut from this final, kit qa PASS' + (' (FORCED past the text check)' if rec.get('forced') else ''))
            elif isinstance(qa, dict) and qa.get('sha256') == rec.get('sha256'):
                row.update(state='qa-fail', why=f'kit qa FAILS {rec["file"]}: kit qa <reel> {rec["file"]}')
            else:
                row.update(state='qa-missing', why=f'{rec["file"]} has no kit qa yet: kit qa <reel> {rec["file"]}')
        rows.append(row)
    return rows


def verify_row(project, final, final_sha):
    """(status, detail) for kit verify --final, or None when the reel declares no feed placement (the row is not shown)."""
    if not kitcore.multi_placement(project):
        return None
    rows = state(project, final, final_sha)
    rows = [r for r in rows if r['placement'] in kitcore.placements(project)]
    bad = [r for r in rows if r['state'] in ('stale', 'changed', 'other-source', 'qa-fail')]
    soft = [r for r in rows if r['state'] in ('missing', 'qa-missing')]
    forced = [r for r in rows if r['state'] == 'current' and 'FORCED' in r['why']]
    if bad:
        return 'FAIL', '; '.join(f'{r["placement"]} {r["state"]}: {r["why"]}' for r in bad)
    if soft or forced:
        return 'WARN', '; '.join(f'{r["placement"]} {r["state"]}: {r["why"]}' for r in soft + forced)
    return 'PASS', f'{", ".join(r["placement"] for r in rows)}: each cut from this final after it was made, kit qa PASS'


# -- the command line --------------------------------------------------------------------------------------------------------
def main(argv):
    f = kitcore.Flags(argv)
    pos = f.positional()
    if len(pos) < 2 or f.on('help') or pos[1] not in ('check', 'crop', 'status'):
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not (project / 'reel.json').is_file():
        refuse(f'{pos[0]} is not a reel (no reel.json)')
    for u in kitcore.unknown_placements(project):
        print(f'note: reel.json "placements" lists "{u}", which the kit does not know (it has {", ".join(kitcore.placement_ids())}); it is ignored')
    action = pos[1]
    if action == 'status':
        rows = state(project)
        if f.on('json'):
            print(json.dumps({'placements': kitcore.placements(project), 'safe_box': list(kitcore.safe_box(project)), 'rows': rows}, indent=2))
            return 0
        print(f'placements: {", ".join(kitcore.placements(project))}  (safe box x {kitcore.safe_box(project)[0]}..{kitcore.safe_box(project)[2]}, '
              f'y {kitcore.safe_box(project)[1]}..{kitcore.safe_box(project)[3]})')
        for r in rows:
            print(f'  {r["placement"]:<5} {r["state"]:<13} {r["why"]}')
        if not rows:
            print('  no feed placement declared or on record (reel.json "placements", or kit resize <reel> --aspect 4:5 --declare)')
        return 0
    try:
        ids = parse_arg(f.get('placement', 'all' if action == 'check' else None), project)
    except ValueError as e:
        refuse(str(e))
    if action == 'check':
        src = source_video(project)
        dur = probe(src).get('seconds') if src else None
        results = [check(project, pid, dur) for pid in ids]
        if f.on('json'):
            print(json.dumps(results, indent=2, ensure_ascii=False))
        else:
            for r in results:
                show_check(r)
        return 0 if all(r['ok'] for r in results) else 1
    for tool in ('ffmpeg', 'ffprobe'):
        if subprocess.run([tool, '-version'], capture_output=True).returncode != 0:
            refuse(f'{tool} is missing; run the checkup (node tools/checkup.mjs)')
    given = f.get('video')
    source = (Path(given) if Path(str(given)).is_absolute() else project / str(given)) if isinstance(given, str) else source_video(project)
    if not source or not Path(source).is_file():
        refuse('no final to crop: run kit render <reel> --final and kit export <reel> first')
    if Path(source).resolve().parent.name == 'placements':
        refuse(f'{rel(project, source)} is a placement file; crop the 9:16 final (out/<name>.mp4)')
    refused = 0
    for pid in ids:
        ok, msg, _ = crop_one(project, pid, Path(source), force=f.on('force'))
        print(msg)
        refused += 0 if ok else 1
    if not refused:
        print(f'next: kit qa <reel> --placement {ids[0]}' + (' (and the others)' if len(ids) > 1 else '') + '; the 9:16 final stays out/' + Path(source).name)
    return 1 if refused else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
