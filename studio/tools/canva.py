#!/usr/bin/env python3
"""canva.py: the kit side of the Canva connector (kit canva). Claude calls the Canva connector itself (the skill /canva-design lists the exact
calls); this tool makes the two ends exact so nothing is guessed and nothing is asked:

  python3 canva.py brief  <reel> [--kind cover|slide|ad-4x5|ad-1x1] [--text "line one|line two"] [--json]
  python3 canva.py import <reel> --file <exported png|jpg> [--kind cover] [--design-id D...] [--url https://...] [--brand-kit id] [--note "what was edited"] [--no-cover] [--json]
  python3 canva.py status <reel> [--json]

brief  writes <reel>/build/canva-brief.md: the Canva format and exact pixel size for the kind of picture, the safe area, the brand colours,
       fonts and handle from brand.json, the words that go on it (from the cover brief or --text), what to avoid, the standing brand-kit choice
       (brand.json tools.canva.brand_kit_id and on_brand: the owner's one yes, so Claude never asks again), and the export settings.
import validates the exported file (a PNG or JPG, the exact size, not blank, under 8 MB, 9:16 for a cover), copies it into
       <reel>/build/canva/<kind>-<n>.<ext>, writes build/canva.json (design id, brand kit, exported time, SHA-256, brief hash) so the
       provenance is on record, and for a cover runs  kit cover --image  on it. A file that fails any rule is refused with the reason, and the
       skill fixes the design and exports again.
status shows what is on record for the reel.
Everything is local; this tool never calls Canva and never downloads anything.
"""
import datetime
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'canva'
KINDS = {
    'cover':   {'canva_format': 'Instagram Story (1080 x 1920 px, vertical)', 'w': 1080, 'h': 1920, 'safe': 'x 35..1045, y 285..1635 (the 3:4 grid crop and the feed square never cut it); biggest line 80 px or taller',
                'what': 'the reel cover'},
    'slide':   {'canva_format': 'Instagram Story (1080 x 1920 px, vertical)', 'w': 1080, 'h': 1920, 'safe': 'x 60..960, y 250..1620; text 44 px or taller', 'what': 'a vertical slide or still'},
    'ad-4x5':  {'canva_format': 'Instagram Post, portrait (1080 x 1350 px)', 'w': 1080, 'h': 1350, 'safe': 'x 60..960, y 150..1200; text 44 px or taller', 'what': 'a 4:5 ad image'},
    'ad-1x1':  {'canva_format': 'Instagram Post, square (1080 x 1080 px)', 'w': 1080, 'h': 1080, 'safe': 'x 60..960, y 100..980; text 44 px or taller', 'what': 'a square ad image'},
}
MAX_BYTES = 8 * 1024 * 1024


def probe(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,codec_name', '-of', 'json', str(path)],
                       capture_output=True, text=True)
    try:
        s = json.loads(r.stdout)['streams'][0]
        return int(s['width']), int(s['height']), s.get('codec_name', '')
    except (ValueError, KeyError, IndexError):
        return None


def blank(path):
    """True when the picture is one flat colour (a failed export). Needs ffmpeg; None when it cannot tell."""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-vf', 'scale=32:32,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], capture_output=True)
    if r.returncode != 0 or not r.stdout:
        return None
    b = r.stdout
    return max(b) - min(b) < 6


def brand_info(project):
    root = kitcore.brand_root(project)
    bj = kitcore.read_json(root / 'brand' / 'brand.json', {}) if root else {}
    bj = bj if isinstance(bj, dict) else {}
    tools = bj.get('tools') if isinstance(bj.get('tools'), dict) else {}
    cv = tools.get('canva') if isinstance(tools.get('canva'), dict) else {}
    return bj, cv


def cover_words(project, override):
    if override:
        return [x.strip() for x in str(override).split('|') if x.strip()]
    for name in ('cover-brief.md', 'build/cover-brief.md'):
        f = Path(project) / name
        if f.is_file():
            lines = [l.strip(' -*\t') for l in f.read_text(encoding='utf-8').splitlines() if l.strip().startswith(('-', '*', '1', '2', '3'))]
            return [re.sub(r'^\d+[.)]\s*', '', l) for l in lines[:3] if l]
    return []


def brief(project, kind, text):
    spec = KINDS[kind]
    bj, cv = brand_info(project)
    colors = bj.get('colors') if isinstance(bj.get('colors'), dict) else {}
    fonts = bj.get('fonts') if isinstance(bj.get('fonts'), dict) else {}
    words = cover_words(project, text)
    cfg = kitcore.read_json(Path(project) / 'reel.json', {}) or {}
    handle = bj.get('handle') or (cfg.get('brand') or {}).get('handle') or ''
    on_brand, kit_id = bool(cv.get('on_brand')), str(cv.get('brand_kit_id') or '')
    L = [f'# Canva brief: {spec["what"]} for {Path(project).name}', '',
         f'Format: {spec["canva_format"]}. Export PNG at exactly {spec["w"]} x {spec["h"]} px.',
         f'Safe area for words: {spec["safe"]}.', '', '## Words on the picture (exactly these, spelled as written)', '']
    L += [f'- {w}' for w in words] or ['- (none given: write 3 to 5 words from the reel\'s hook; never invent a claim; only cleared facts)']
    L += ['', '## Brand', '',
          f'- Brand kit: {"use brand kit " + kit_id + " (the owner\'s standing choice, no need to ask)" if on_brand and kit_id else "none set: use the brand colours below by name; run list-brand-kits once, pick the kit whose name matches the brand, and save it in brand.json tools.canva.brand_kit_id with on_brand true"}',
          f'- Theme colours from brand.json: background {colors.get("background") or "(not set)"}, ink {colors.get("ink") or "(not set)"}, accent {colors.get("accent") or "(not set)"}, theme {colors.get("theme") or "(not set)"}',
          f'- Fonts: display {fonts.get("display") or "(not set)"}, body {fonts.get("body") or "(not set)"}', f'- Handle (small, bottom of the safe area): {handle or "(not set)"}',
          '', '## Rules', '',
          '- One idea, one hero element, one accent colour. The biggest text is the hook, readable at thumbnail size.',
          '- No other brand\'s logos, no real people, no invented numbers or claims.',
          '- Keep every word inside the safe area above; leave the bottom 300 px and right 120 px clear.',
          '- Label an AI-generated picture where the platform requires it.', '',
          '## Canva calls (the skill /canva-design has the full steps)', '',
          '1. create-design with brief = this file\'s Words and Brand parts in plain sentences, format as above' + (f', brand_kit_id {kit_id}' if on_brand and kit_id else '') + '.',
          '2. Poll get-create-design-async-job as its polling_policy says until the design is ready.',
          '3. get-export-formats, then export-design type png with width and height exactly as above.',
          '4. Download the returned URL into build/canva/ in this reel, then `kit canva import <reel> --file <it> --design-id <id> --kind ' + kind + '`.']
    return '\n'.join(L) + '\n'


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def do_import(project, flags):
    kind = flags.get('kind') if flags.get('kind') and flags.get('kind') is not True else 'cover'
    if kind not in KINDS:
        kitcore.fail(TOOL, f'--kind takes one of: {", ".join(KINDS)}')
    f = flags.get('file')
    if not f or f is True:
        kitcore.fail(TOOL, 'import needs --file <the exported png or jpg>')
    src = Path(f).expanduser()
    src = src if src.is_absolute() else (Path.cwd() / src)
    problems = []
    if not src.is_file():
        kitcore.fail(TOOL, f'no such file: {src}')
    spec = KINDS[kind]
    ext = src.suffix.lower()
    if ext not in ('.png', '.jpg', '.jpeg'):
        problems.append(f'the file is {ext or "not an image"}: export PNG (or JPG) from Canva')
    size = src.stat().st_size
    if size > MAX_BYTES:
        problems.append(f'{size / 1048576:.1f} MB is over the 8 MB cover limit: export a PNG at the exact size, or a JPG')
    wh = probe(src)
    if wh is None:
        problems.append('the file could not be read as a picture (a failed export or a web page was saved): export again and download the file itself')
    else:
        w, h, _ = wh
        if (w, h) != (spec['w'], spec['h']):
            problems.append(f'it is {w} x {h} px and a {kind} must be exactly {spec["w"]} x {spec["h"]}: export with width and height set (export-design format width and height)')
        elif blank(src):
            problems.append('the picture is one flat colour (an empty design or a failed export): check the design and export again')
    if problems:
        print('canva: refused:\n' + '\n'.join('  - ' + p for p in problems))
        return 1
    d = Path(project) / 'build' / 'canva'
    d.mkdir(parents=True, exist_ok=True)
    n = 1 + len([p for p in d.glob(f'{kind}-*') if p.suffix.lower() in ('.png', '.jpg', '.jpeg')])
    dest = d / f'{kind}-{n}{".jpg" if ext == ".jpeg" else ext}'
    dest.write_bytes(src.read_bytes())
    rec = kitcore.read_json(Path(project) / 'build' / 'canva.json', {}) or {}
    rec = rec if isinstance(rec, dict) else {}
    bf = Path(project) / 'build' / 'canva-brief.md'
    item = {'kind': kind, 'file': str(dest.relative_to(project)), 'sha256': sha(dest), 'width': spec['w'], 'height': spec['h'],
            'design_id': flags.get('design-id') if flags.get('design-id') and flags.get('design-id') is not True else '',
            'canva_url': flags.get('url') if flags.get('url') and flags.get('url') is not True else '',
            'brand_kit_id': flags.get('brand-kit') if flags.get('brand-kit') and flags.get('brand-kit') is not True else '',
            'note': flags.get('note') if flags.get('note') and flags.get('note') is not True else '',
            'brief_sha256': sha(bf) if bf.is_file() else '', 'imported_at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')}
    rec.setdefault('items', []).append(item)
    rec['licence_note'] = 'Made in Canva by the brand. Any stock photo, illustration or template element inside the design follows Canva\'s content licence for the owner\'s plan: check it before commercial use and record any third-party element with kit licensed add.'
    (Path(project) / 'build' / 'canva.json').write_text(json.dumps(rec, indent=2) + '\n', encoding='utf-8')
    out = {'imported': item['file'], 'sha256': item['sha256'], 'cover': None}
    if kind == 'cover' and not flags.on('no-cover'):
        r = subprocess.run(['node', str(HERE / 'kit.mjs'), 'cover', str(project), '--image', str(dest)], capture_output=True, text=True)
        out['cover'] = {'ok': r.returncode == 0, 'output': (r.stdout + r.stderr).strip()[-600:]}
    if flags.on('json'):
        print(json.dumps(out, indent=2))
    else:
        print(f'canva: imported {item["file"]} ({spec["w"]} x {spec["h"]}), provenance in build/canva.json')
        if out['cover']:
            print(out['cover']['output'])
    return 0 if not out['cover'] or out['cover']['ok'] else 1


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if len(pos) < 2 or pos[0] not in ('brief', 'import', 'status'):
        print(__doc__)
        return 2
    verb, project = pos[0], kitcore.resolve_reel(pos[1])
    if not project.is_dir():
        kitcore.fail(TOOL, f'{pos[1]} is not a reel folder')
    if verb == 'brief':
        kind = flags.get('kind') if flags.get('kind') and flags.get('kind') is not True else 'cover'
        if kind not in KINDS:
            kitcore.fail(TOOL, f'--kind takes one of: {", ".join(KINDS)}')
        body = brief(project, kind, flags.get('text') if flags.get('text') and flags.get('text') is not True else '')
        (project / 'build').mkdir(parents=True, exist_ok=True)
        (project / 'build' / 'canva-brief.md').write_text(body, encoding='utf-8')
        print(body)
        print('(build/canva-brief.md)')
        return 0
    if verb == 'import':
        return do_import(project, flags)
    rec = kitcore.read_json(project / 'build' / 'canva.json', {}) or {}
    items = rec.get('items') if isinstance(rec, dict) else []
    if flags.on('json'):
        print(json.dumps({'items': items or []}, indent=2))
        return 0
    if not items:
        print('canva: nothing imported for this reel yet (kit canva brief, then the skill /canva-design)')
        return 0
    for it in items:
        print(f'  {it["kind"]:<8} {it["file"]}  design {it.get("design_id") or "(not recorded)"}  {it["imported_at"][:16]}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
