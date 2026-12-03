#!/usr/bin/env python3
"""resize.py: the ad resizer (kit resize). Checks a reel against another placement, 9:16, 4:5 or 1:1, declares the placements a reel
is built for, and with --render cuts the placement from the finished 9:16 final. Writes <reel>/resize-report.md; --declare also
writes reel.json "placements"; --render also writes out/placements/<name>-4x5.mp4 (or -1x1) and build/placements.json. Local files
only, no network, no key.

  python3 resize.py <reel> --aspect 4:5|1:1|9:16 [--json] [--declare] [--render [--force]]

How a placement is made (studio/aspects.json, studio/playbook/placements.md): every engine renders the full 1080x1920 stage, and a
feed placement is a crop of the finished picture, so backgrounds extend by themselves and nothing is squeezed (text keeps its size).
  9:16  1080x1920  the whole frame; text inside x 60..960, y 250..1620 (the kit's one safe zone)
  4:5   1080x1350  the middle of it, y 285..1635; text inside y 345..1575, x 60..1020 of the 9:16 frame (60 px margins)
  1:1   1080x1080  the middle of it, y 420..1500; text inside y 500..1400, x 60..1020 of the 9:16 frame (80 px top, 100 px bottom)
What a crop cannot do is move anything: a hero or a text outside the placement's text area is cut or lost in that file.

How a shot is judged. The visual plan gives every shot a hero zone: top, middle, lower or full, as y bands on the 1080x1920 frame
(top 250..700, middle 700..1250, lower 1250..1620, full 250..1620; a reel that already declares feed placements has them mapped into
the safe box of all of them). Against the placement's text area a band is inside (fits), cut (part of it is in the crop's margin or
past its edge) or outside (entirely cropped away). "build it in" is the band the zone takes when the reel declares this placement
(kit resize <reel> --aspect 4:5 --declare): build the hero there and it survives the crop. With build/text_boxes.json (kit render on
the whole reel) or build/scene_boxes.json every text on screen for 0.3 s or more is judged the same way, by the shot on screen at
its time, with the exact fix ("move it inside y A..B"); without them only the hero zones are judged.

  --declare  writes "placements" into reel.json: what it lists already, plus 9:16 and this aspect. From then on kit plan, qa, look,
             trace, animatic and scene check hold every shot to the safe box of all of them.
  --render   after the check, cuts the placement from the final (tools/placements.py crop): refused while any text would be cut,
             unless --force. Needs the 9:16 final (kit export) first.

Exit code 0 when every shot and text fits the placement (always true for 9:16 on a plan that passes kit plan check), 1 when one is
cut or outside, or --render was refused, 2 when it cannot run (no visual-plan.json, an unknown aspect).
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402
import placements as pl   # noqa: E402

TOOL = 'resize'
SRC_W, SRC_H = 1080, 1920


def _aspects():
    """{id: {w, h, safe: (x0, y0, x1, y1) in the placement's own frame, crop: (x, y, w, h) in 9:16 pixels}} from studio/aspects.json."""
    out = {}
    for pid in kitcore.placement_ids():
        p = kitcore.placement_info(pid)
        c, m = p['crop'], p['margin']
        out[pid] = {'w': p['size'][0], 'h': p['size'][1], 'safe': (m['left'], m['top'], c['w'] - m['right'], c['h'] - m['bottom']),
                    'crop': (c['x'], c['y'], c['w'], c['h'])}
    return out


ASPECTS = _aspects()
ZONE_BANDS = kitcore.zone_bands()          # the 9:16 zones; a reel's own are kitcore.zone_bands(<reel>)


def refuse(msg):
    print(f'{TOOL}: {msg}', file=sys.stderr)
    sys.exit(2)


def safe_area(aspect):
    """The placement's text area in its own frame."""
    x0, y0, x1, y1 = ASPECTS[aspect]['safe']
    return {'x0': x0, 'y0': y0, 'x1': x1, 'y1': y1, 'width': x1 - x0, 'height': y1 - y0}


def verdict(y0, y1, area_y0, area_y1, crop_y0, crop_y1):
    """inside / cut / outside: where a band y0..y1 (9:16 pixels) sits against a placement's text area and its crop."""
    if y1 <= crop_y0 or y0 >= crop_y1:
        return 'outside'
    return 'inside' if y0 >= area_y0 and y1 <= area_y1 else 'cut'


def build_ids(cfg, aspect):
    """The placements the reel would declare with this aspect: what it declares now, plus 9:16 and the aspect."""
    have = kitcore.placements(cfg)
    return [p for p in kitcore.placement_ids() if p in have or p in ('9:16', aspect)]


def analyse(reel, aspect):
    plan = kitcore.read_json(reel / 'visual-plan.json')
    if not isinstance(plan, dict) or not isinstance(plan.get('shots'), list):
        refuse(f'{reel.name} has no valid visual-plan.json: run kit plan {reel.name} init and fill the shot cards first (the resizer judges the plan\'s hero zones)')
    cfg = kitcore.read_json(reel / 'reel.json', {}) or {}
    ax0, ay0, ax1, ay1 = kitcore.text_area(aspect)
    cx, cy, cw, ch = ASPECTS[aspect]['crop']
    now_bands = kitcore.zone_bands(cfg)                            # where the reel's zones are now
    ids = build_ids(cfg, aspect)
    target = kitcore.zone_bands(ids=ids)                           # where they go once this aspect is declared
    tbox = kitcore.safe_box(ids=ids)
    shots = []
    for s in plan['shots']:
        if not isinstance(s, dict):
            continue
        zone = str(s.get('zone') or '').strip().lower()
        t0 = s.get('t0') if isinstance(s.get('t0'), (int, float)) else None
        t1 = s.get('t1') if isinstance(s.get('t1'), (int, float)) else None
        row = {'id': str(s.get('id') or '?'), 't0': t0, 't1': t1, 'hero': str(s.get('hero') or ''), 'zone': zone, 'texts': [], 'captions': []}
        if zone in now_bands:
            b0, b1 = now_bands[zone]
            row.update({'band': [b0, b1], 'in_crop': verdict(b0, b1, ay0, ay1, cy, cy + ch), 'build_band': list(target[zone])})
        else:
            row.update({'band': None, 'in_crop': 'unknown', 'build_band': None})
        shots.append(row)
    src = pl.source_video(reel)
    dur = pl.probe(src).get('seconds') if src and src.is_file() else None
    boxes, box_src, _ = pl.load_boxes(reel)
    text = pl.check(reel, aspect, dur) if boxes else None
    by_id = {r['id']: r for r in shots}
    unplaced = []
    for pr in (text['problems'] if text else []):
        if 't' not in pr:                      # stale or missing data: said once, not per shot
            continue
        sid = str(pr.get('where') or '')
        sid = sid[5:] if sid.startswith('shot ') else None
        item = {'label': pr['label'], 'kind': pr['kind'], 't': round(pr['t'], 2), 'box': [round(v) for v in pr['box']], 'level': pr['level'], 'why': pr['why']}
        if sid in by_id:
            (by_id[sid]['captions'] if pr['kind'] == 'caption' else by_id[sid]['texts']).append(item)
        else:
            unplaced.append(item)
    for r in shots:
        problems = []
        if r['zone'] not in now_bands:
            problems.append(('plan', f'zone "{r["zone"]}" is not top, middle, lower or full: kit plan check already refuses it'))
        elif r['in_crop'] == 'outside':
            problems.append(('outside', f'hero zone {r["zone"]} (y {r["band"][0]} to {r["band"][1]}) is outside the {aspect} crop (y {cy} to {cy + ch}): '
                                        f'build the hero inside y {r["build_band"][0]} to {r["build_band"][1]}'))
        elif r['in_crop'] == 'cut':
            problems.append(('move', f'hero zone {r["zone"]} (y {r["band"][0]} to {r["band"][1]}) runs past the {aspect} text area (y {ay0} to {ay1}): '
                                     f'build the hero inside y {r["build_band"][0]} to {r["build_band"][1]}'))
        for t in r['texts'] + r['captions']:
            problems.append(('outside' if t['level'] == 'outside' else 'move', t['why']))
        r['problems'] = [{'level': a, 'message': m} for a, m in problems]
        r['status'] = ('outside' if any(a == 'outside' for a, _ in problems) else 'move' if any(a == 'move' for a, _ in problems)
                       else 'plan' if problems else 'ok')
    general = [pr['why'] for pr in (text['problems'] if text else []) if 't' not in pr]
    return {'reel': reel.name, 'aspect': aspect, 'frame': [ASPECTS[aspect]['w'], ASPECTS[aspect]['h']], 'safe_area': safe_area(aspect),
            'crop': {'x': cx, 'y': cy, 'w': cw, 'h': ch}, 'text_area_9x16': {'x0': ax0, 'y0': ay0, 'x1': ax1, 'y1': ay1},
            'declared': kitcore.placements(cfg), 'build_for': ids, 'build_box': {'x0': tbox[0], 'y0': tbox[1], 'x1': tbox[2], 'y1': tbox[3]},
            'text_data': bool(boxes), 'text_source': box_src or None, 'text_boxes': len(boxes), 'text_judged': text['judged'] if text else 0,
            'text_general': general, 'text_notes': text['notes'] if text else [], 'unplaced_texts': unplaced,
            'reel_size': cfg.get('size'), 'shots': shots,
            'summary': {k: sum(1 for r in shots if r['status'] == k) for k in ('ok', 'move', 'outside', 'plan')}}


def engine_notes(rep):
    a = rep['aspect']
    c = rep['crop']
    size = rep['reel_size']
    L = ['## What the crop does, and what it does not', '',
         f'Every engine renders the full 1080x1920 stage, and the {a} file is the middle {c["w"]}x{c["h"]} of the finished 9:16 final '
         f'(y {c["y"]} to {c["y"] + c["h"]}), cut by `kit export <reel> --placement {a}` (or this tool with --render): ffmpeg crops the picture, '
         'the audio is copied, the 9:16 final is never replaced, and build/placements.json records the file with its SHA-256 and the final\'s. '
         'Backgrounds extend by themselves; nothing is squeezed, so text keeps its size. Before cutting, every text box is checked and a '
         'placement that would cut one is refused with the fix.',
         '', 'What it does not do:',
         '- It does not move anything. A hero or a text outside the text area above is cut in that file: the shot has to be built inside it in '
         'the 9:16 render (declare the placement and kit plan, qa, look, trace, animatic and scene check hold every shot to it).',
         '- It is one composition for every placement. A native re-layout (a different composition per placement: a hero that moves up '
         'for 4:5, bigger type for 1:1, a different crop per shot) is still future work: session.mjs (the 1080x1920 viewport), kit.mjs '
         'render (the encoder size), scenes.mjs (`W`, `H`), and the print and depth engines\' absolute 1080x1920 layouts would all have to '
         'read the size from reel.json'
         + (f' (this reel sets "size": {json.dumps(size)}, which is ignored).' if size else '.'),
         '- 1:1 is tight: only the middle 1080 px of the 1920 survive, so a 9:16 that also has to work square keeps everything that '
         'matters in y 500 to 1400 and the captions inside it too (print: reel.json captions.y).',
         '- The engine\'s own chrome (the print chapter tag and handle at the top, y about 130) drops out of a feed crop whole. That is on purpose; '
         'put the handle in the shot if the feed file needs it.', '']
    return L


def render_md(rep):
    a = rep['aspect']
    sa, ta, bb = rep['safe_area'], rep['text_area_9x16'], rep['build_box']
    L = [f"# Resize check: {rep['reel']} for {a}", '']
    if a == '9:16':
        L.append('Frame 1080x1920, safe area x 60 to 960, y 250 to 1620: the kit\'s own placement, no crop.')
    else:
        L.append(f"Frame {rep['frame'][0]}x{rep['frame'][1]}: the middle of the 9:16 picture (y {rep['crop']['y']} to {rep['crop']['y'] + rep['crop']['h']}). "
                 f"Text must sit inside x {ta['x0']} to {ta['x1']}, y {ta['y0']} to {ta['y1']} of the 9:16 frame (x {sa['x0']} to {sa['x1']}, y {sa['y0']} to "
                 f"{sa['y1']} of the {a} file). Nothing is squeezed: text keeps its size.")
    L.append('')
    if len(rep['declared']) > 1:
        L.append(f"This reel declares {', '.join(rep['declared'])} (reel.json \"placements\"), so its shots are built inside the safe box of all of them.")
    elif a != '9:16':
        L.append(f"This reel declares only 9:16. `kit resize {rep['reel']} --aspect {a} --declare` adds {a}: every shot is then built inside "
                 f"x {bb['x0']} to {bb['x1']}, y {bb['y0']} to {bb['y1']} and the checks hold it there.")
    L += ['', f"{rep['summary']['ok']} shot(s) fit, {rep['summary']['move']} have something cut by the crop or its margin, {rep['summary']['outside']} have "
          f"something cropped away" + ('' if rep['text_data'] else '. No build/text_boxes.json or build/scene_boxes.json: only the hero zones are judged '
                                       '(run kit render on the whole reel for the on-screen text and the captions)') + '.', '',
          f'| shot | hero | zone (y on 9:16) | in the {a} crop | build it in | status |', '|---|---|---|---|---|---|']
    for r in rep['shots']:
        band = f"{r['zone']} ({r['band'][0]} to {r['band'][1]})" if r.get('band') else (r['zone'] or '-')
        build = f"y {r['build_band'][0]} to {r['build_band'][1]}" if r.get('build_band') else '-'
        L.append(f"| {r['id']} | {r['hero'][:40] or '-'} | {band} | {r['in_crop']} | {build} | {r['status']} |")
    L += ['', '## What to fix, shot by shot', '']
    any_p = False
    for r in rep['shots']:
        for p in r['problems']:
            L.append(f"- {r['id']} ({p['level']}): {p['message']}")
            any_p = True
    for t in rep['unplaced_texts']:
        L.append(f"- (no shot of the plan at {t['t']} s): {t['why']}")
        any_p = True
    for g in rep['text_general']:
        L.append(f'- text check: {g}')
        any_p = True
    if not rep['text_data'] and a != '9:16':
        lower = rep['shots'] and kitcore.zone_bands(ids=rep['build_for'])['lower']
        L.append(f"- captions (assumed, no text boxes): wherever they sit they must be inside y {ta['y0']} to {ta['y1']} for {a}"
                 + (f"; a reel built for {', '.join(rep['build_for'])} keeps its lower zone in y {lower[0]} to {lower[1]}" if lower else '')
                 + ' (print: reel.json captions.y)')
        any_p = True
    if not any_p:
        L.append('Nothing: every shot fits' + (f', and {rep["text_judged"]} text box(es) sit inside the {a} text area' if rep['text_data'] else '') + '.')
    for n in rep['text_notes'][:6]:
        L.append(f'- note: {n}')
    L.append('')
    if a != '9:16':
        L += engine_notes(rep)
    return '\n'.join(L) + '\n'


def declare(reel, aspect):
    """Write reel.json "placements": what it lists now (known ids), plus 9:16 and the aspect. Returns the new list."""
    path = reel / 'reel.json'
    cfg = kitcore.read_json(path, None)
    if not isinstance(cfg, dict):
        refuse(f'{path} is not valid JSON, so "placements" was not written')
    new = build_ids(cfg, aspect)
    cfg['placements'] = new
    path.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding='utf-8')
    return new


def main(argv):
    f = kitcore.Flags(argv)
    pos = f.positional()
    if not pos or f.on('help'):
        print(__doc__)
        return 2
    aspect = f.get('aspect')
    aspect = kitcore.normalise_placement(aspect) if isinstance(aspect, str) else None
    if aspect not in ASPECTS:
        given = f.get('aspect')
        refuse('--aspect must be one of ' + ', '.join(ASPECTS) + (f' (got {given})' if isinstance(given, str) else ''))
    reel = kitcore.resolve_reel(pos[0])
    if not reel.is_dir() or not (reel / 'reel.json').is_file():
        refuse(f'{reel} is not a reel (no reel.json)')
    notes = []
    if f.on('declare'):
        if aspect == '9:16':
            notes.append('--declare: 9:16 is always delivered (the main final); nothing to add')
        else:
            notes.append(f'reel.json "placements" is now {json.dumps(declare(reel, aspect))}: kit plan, qa, look, trace, animatic and scene check '
                         f'now hold every shot to x {kitcore.safe_box(reel)[0]}..{kitcore.safe_box(reel)[2]}, y {kitcore.safe_box(reel)[1]}..{kitcore.safe_box(reel)[3]}')
    rep = analyse(reel, aspect)
    md = render_md(rep)
    (reel / 'resize-report.md').write_text(md, encoding='utf-8')
    if f.on('json'):
        print(json.dumps(rep, indent=2, ensure_ascii=False))
    else:
        print(md)
        print(f'written: {reel / "resize-report.md"}')
    for n in notes:
        print(n, file=sys.stderr if f.on('json') else sys.stdout)
    bad = rep['summary']['move'] + rep['summary']['outside'] + rep['summary']['plan'] + len(rep['unplaced_texts']) + len(rep['text_general'])
    if f.on('render'):
        out = sys.stderr if f.on('json') else sys.stdout
        if aspect == '9:16':
            print('--render: 9:16 is the main final (kit export makes it); nothing to cut', file=out)
            return 1 if bad else 0
        src = pl.source_video(reel)
        if not src or not src.is_file():
            print('--render: no final to crop yet: run kit render <reel> --final and kit export <reel> first', file=out)
            return 1
        stdout = sys.stdout
        sys.stdout = out                                           # keep --json output clean
        try:
            ok, msg, _ = pl.crop_one(reel, aspect, src, force=f.on('force'))
        finally:
            sys.stdout = stdout
        print(msg, file=out)
        return 0 if ok and not (bad and not f.on('force')) else 1
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
