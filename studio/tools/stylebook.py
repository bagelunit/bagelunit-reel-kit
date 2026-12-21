#!/usr/bin/env python3
"""stylebook.py: a brand's own styles (kit style). The kit's styles are a starting set, not a limit: a brand keeps as many styles
of its own as it wants, in brand/styles/<id>/, each one directed by the owner in words, borrowed from a reference, saved from a
reel that worked, or invented by the assistant. A style is a saved LOOK (the palette, the one light and its falloff, the lens, the
texture, the type, the motion, the sound of the place and of a hit: studio/playbook/directing.md) plus the code that draws it, plus
a small test reel that shows it. Only styles the owner approved from their own frames are offered for new reels by default.
No key, no network; it only reads and writes inside the brand folder.

  python3 stylebook.py new <id> [--name "Night Counter"] [--base custom|depth] [--from-reel reels/<slug>]
                                [--made-by owner|ai|reference] [--from "a link or what was asked"] [--for "what it suits"]
  python3 stylebook.py list [--json]
  python3 stylebook.py show <id>
  python3 stylebook.py check <id> [--json]
  python3 stylebook.py frames <id>
  python3 stylebook.py approve <id> [--note "why"]
  python3 stylebook.py use <id> <reel folder>            (kit start <reel> --style <id> runs this)
  python3 stylebook.py --selftest
  every command takes --brand <folder>; without it the brand folder is found from where you are

brand/styles/<id>/ is itself a small reel the kit can render, so a style is never judged from words:
  style.json     id, name, base (the kit style it is built on: custom, the blank 2D stage, or depth, the 3D one), made_by, from, for,
                 tools (code, blender, generated, clip), direction (the look), status (draft or approved), used_by
  look.js        (custom) the look every reel in this style starts from: its palette, type, captions, finish and parts kit.
                 A 3D style keeps its shared parts in look3d.js. assets/ (fonts, images, rendered plates) travels with it.
  script.txt, cuts.json or visual-plan.json, shots/   the test reel: three shots or more, written for this look, never the kit's example
  frames/        sheet.jpg (what the owner looks at) and measures.json (what the render shows: information, never a score)

  new       makes the folder. --from-reel saves the look of a reel that exists (its look file, its shots as the test reel, and its
            plan's direction); otherwise it starts from the base style's starter, which is a worked example to replace.
  check     what a style needs before it can be approved: every decision of the look written (the same rules as a plan's
            direction), a real dark and a real light, what it is for, three test shots or more, its own look and shots (not the kit's
            example), and frames rendered from the files as they are now. WARN when its palette is almost another style's.
  frames    renders the test reel: a sheet of stills (frames/sheet.jpg) and a draft, measured the way kit director measures
            (light range, dead areas, the seconds that move). Needs the kit's browser.
  approve   records the owner's yes. Only after they have looked at frames/sheet.jpg; refused while check has an error.
  use       starts a reel in the style: the base style's page, the style's look file and assets, reel.json pointing at the
            style. kit plan init then fills the plan's direction from the style, so the look is already decided and the reel only
            decides its place, its shots and its beats.
"""
import datetime
import filecmp
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402
import director           # noqa: E402

TOOL = 'style'
BASES = {'custom': ['look.js', 'assets'], 'depth': ['look3d.js', 'assets']}      # what travels into a reel, per base style
TEST_FILES = ('index.html', 'reel.json', 'script.txt', 'cuts.json', 'cuts.js', 'visual-plan.json', 'look.js', 'look3d.js')
SOURCE_GLOBS = ('look.js', 'look3d.js', 'cuts.json', 'cuts.js', 'visual-plan.json', 'script.txt', 'shots/*.js', 'shots/**/*.js')
ID_RX = re.compile(r'^[a-z0-9][a-z0-9-]{1,40}$')
MIN_SHOTS = 3
CLOSE_PALETTE = 40          # two palettes whose three colours are all within this (of 441) read as the same look


def say(msg=''):
    print(msg)


def today():
    return datetime.date.today().isoformat()


def kit_styles():
    reg = kitcore.read_json(kitcore.KIT_ROOT / 'styles' / 'STYLES.json', {}) or {}
    return {s.get('id') for s in reg.get('styles', []) if isinstance(s, dict)}


def brand_of(flags):
    given = flags.get('brand')
    start = Path(given).expanduser() if isinstance(given, str) else Path.cwd()
    root = start if (start / 'brand' / 'brand.json').is_file() else kitcore.brand_root(start)
    if not root:
        kitcore.fail(TOOL, f'{start} is not inside a brand folder (no brand/brand.json above it). Styles of your own live in a brand '
                           'folder: open Claude Code there, or pass --brand <folder>')
    return Path(root)


def styles_dir(brand):
    return Path(brand) / 'brand' / 'styles'


def read_style(folder):
    d = kitcore.read_json(Path(folder) / 'style.json', None)
    return d if isinstance(d, dict) else None


def all_styles(brand):
    """[(id, folder, style.json)] for every style of the brand, by name."""
    root = styles_dir(brand)
    out = []
    for f in sorted(root.iterdir()) if root.is_dir() else []:
        d = read_style(f) if f.is_dir() else None
        if d:
            out.append((f.name, f, d))
    return out


def find(brand, sid):
    folder = styles_dir(brand) / sid
    d = read_style(folder)
    if not d:
        have = ', '.join(i for i, _, _ in all_styles(brand)) or 'none yet'
        kitcore.fail(TOOL, f'this brand has no style "{sid}" (it has: {have}). Make one: kit style new {sid}')
    return folder, d


def write_style(folder, d):
    folder.mkdir(parents=True, exist_ok=True)
    (folder / 'style.json').write_text(json.dumps(d, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    (folder / 'STYLE.md').write_text(style_md(d), encoding='utf-8')


def style_md(d):
    """The style in plain words, for a person: written from style.json every time it changes."""
    di = d.get('direction') if isinstance(d.get('direction'), dict) else {}
    pal = di.get('palette') if isinstance(di.get('palette'), dict) else {}
    light = di.get('light') if isinstance(di.get('light'), dict) else {}
    snd = di.get('sound') if isinstance(di.get('sound'), dict) else {}
    g = lambda v: director.text_of(v) or '(not decided yet)'
    appr = d.get('approved') if isinstance(d.get('approved'), dict) else {}
    L = [f'# {d.get("name") or d.get("id")}', '',
         f'A style of this brand (`{d.get("id")}`), built on the kit\'s `{d.get("base")}` style. Written by `kit style` from `style.json`; edit that file, not this one.', '',
         f'- **Status:** {d.get("status", "draft")}' + (f', approved {appr.get("date")}' + (f' ({appr.get("note")})' if appr.get('note') else '') if d.get('status') == 'approved' else ''),
         f'- **For:** {g(d.get("for"))}',
         f'- **Made by:** {g(d.get("made_by"))}' + (f', from {d.get("from")}' if d.get('from') else ''),
         f'- **Made with:** {", ".join(d.get("tools") or ["code"])}', '',
         '## The look', '',
         f'- **Palette:** dark {g(pal.get("dark"))}, light {g(pal.get("light"))}, accent {g(pal.get("accent"))}',
         f'- **Light:** {g(light.get("key"))}. Away from it: {g(light.get("falloff"))}',
         f'- **Lens:** {g(di.get("lens"))}',
         f'- **Texture:** {g(di.get("texture"))}',
         f'- **Type:** {g(di.get("type"))}',
         f'- **Motion:** {g(di.get("motion"))}',
         f'- **Sound:** the place sounds like {g(snd.get("world"))}; a hit sounds like {g(snd.get("contact"))}', '',
         'Its frames are in `frames/sheet.jpg`. Start a reel in it: `kit start reels/<slug> --style ' + str(d.get('id')) + '`.']
    used = d.get('used_by') or []
    if used:
        L += ['', '## Reels made in it', ''] + [f'- {u}' for u in used]
    return '\n'.join(L) + '\n'


def empty_look():
    d = director.empty_direction()
    return {'palette': d['palette'], 'light': d['light'], 'lens': '', 'texture': '', 'type': '', 'motion': '',
            'sound': {'world': '', 'contact': ''}}


def look_of_plan(plan):
    """The part of a plan's direction that is the look (not the place, the silence or the peak, which belong to one reel)."""
    d = plan.get('direction') if isinstance(plan, dict) and isinstance(plan.get('direction'), dict) else {}
    out = empty_look()
    for k in ('lens', 'texture', 'type', 'motion'):
        out[k] = director.text_of(d.get(k))
    for k in ('palette', 'light'):
        if isinstance(d.get(k), dict):
            out[k] = {kk: director.text_of(d[k].get(kk)) for kk in out[k]}
    snd = d.get('sound') if isinstance(d.get('sound'), dict) else {}
    out['sound'] = {'world': director.text_of(snd.get('world')), 'contact': director.text_of(snd.get('contact'))}
    return out


def copy_tree(src, dst):
    for f in src.rglob('*'):
        if f.is_file() and '__pycache__' not in f.parts and f.name != '.DS_Store':
            to = dst / f.relative_to(src)
            to.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, to)


# -- new -------------------------------------------------------------------------------------------------------------------

def cmd_new(brand, flags, args):
    if not args:
        kitcore.fail(TOOL, 'which style? kit style new <id>, for example kit style new night-counter')
    sid = args[0]
    if not ID_RX.match(sid):
        kitcore.fail(TOOL, f'"{sid}" cannot be a style id: use lower-case letters, digits and "-" (it becomes a folder name)')
    if sid in kit_styles():
        kitcore.fail(TOOL, f'"{sid}" is one of the kit\'s own styles. Give your style its own name')
    folder = styles_dir(brand) / sid
    if folder.exists():
        kitcore.fail(TOOL, f'{folder} already exists. kit style show {sid} says what it holds')
    reel = None
    if isinstance(flags.get('from-reel'), str):
        reel = kitcore.resolve_reel(flags.get('from-reel'))
        if not (reel / 'reel.json').is_file():
            kitcore.fail(TOOL, f'{flags.get("from-reel")} is not a reel folder (no reel.json)')
    base = str(kitcore.reel_settings(reel).get('style')) if reel else str(flags.get('base') if isinstance(flags.get('base'), str) else 'custom')
    if base not in BASES:
        kitcore.fail(TOOL, f'a style of your own is built on the kit\'s custom style (a blank 2D stage) or depth (3D), not "{base}"'
                           + ('. Save the look of a reel made in one of those' if reel else ': --base custom or --base depth'))
    folder.mkdir(parents=True)
    look = empty_look()
    if reel:
        for name in TEST_FILES:
            if (reel / name).is_file():
                shutil.copy2(reel / name, folder / name)
        for sub in ('shots', 'assets'):
            if (reel / sub).is_dir():
                copy_tree(reel / sub, folder / sub)
        if (reel / 'build' / 'words.json').is_file():                 # the test reel keeps the reel's timing; never its voice or renders
            (folder / 'build').mkdir(exist_ok=True)
            shutil.copy2(reel / 'build' / 'words.json', folder / 'build' / 'words.json')
        look = look_of_plan(kitcore.read_json(reel / 'visual-plan.json', {}) or {})
    else:
        starter = kitcore.KIT_ROOT / 'styles' / base / 'starter'
        copy_tree(starter, folder)
    cfg = kitcore.read_json(folder / 'reel.json', {}) or {}
    cfg.update({'style': base, 'name': sid})
    (folder / 'reel.json').write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    made = flags.get('made-by') if flags.get('made-by') in ('owner', 'ai', 'reference') else ('owner' if reel else 'ai')
    d = {'id': sid, 'name': flags.get('name') if isinstance(flags.get('name'), str) else sid.replace('-', ' ').title(), 'base': base,
         'made_by': made, 'from': flags.get('from') if isinstance(flags.get('from'), str) else (f'the reel {reel.name}' if reel else ''),
         'for': flags.get('for') if isinstance(flags.get('for'), str) else '', 'tools': ['code'], 'direction': look, 'status': 'draft',
         'created': today(), 'used_by': []}
    write_style(folder, d)
    ensure_readme(brand)
    rel = folder.relative_to(brand)
    say(f'style: {rel} made ({d["name"]}, on the kit\'s {base} style, a draft).')
    if reel:
        say(f'  it holds the look of {reel.name}: its look file, its shots as the test reel and its plan\'s direction.')
    else:
        say(f'  it holds the kit\'s {base} starter as a worked example. Replace it: write this style\'s look in '
            f'{"look.js" if base == "custom" else "look3d.js and its shots"}, and three test shots or more of its own.')
    say(f'next: write the look in {rel}/style.json "direction" (studio/playbook/directing.md), then  kit style frames {sid}  and  kit style check {sid}.')
    return 0


README = """# Your styles

The kit's styles are a starting set, not a limit. Every folder here is a style of this brand: a saved look (the palette, the one
light, the lens, the texture, the type, the motion, the sound) plus the code that draws it and a small test reel that shows it.

- Make one: `/style-maker` (from your own words, from a reel you like, from a reel of yours that worked, or let the assistant invent one).
- See them: `kit style list`. Look at one: open its `frames/sheet.jpg`, read its `STYLE.md`.
- Use one: `kit start reels/<slug> --style <id>`. The reel starts with the look already decided.
- Only styles you approved from their frames are offered for new reels. `kit style approve <id>` records your yes.

Renders made while testing a style (`build/`, `stills/`) are not kept in git.
"""


def ensure_readme(brand):
    f = styles_dir(brand) / 'README.md'
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(README, encoding='utf-8')


# -- check -----------------------------------------------------------------------------------------------------------------

def shot_ids(folder, base):
    plan = kitcore.read_json(folder / 'visual-plan.json', None)
    if isinstance(plan, dict) and isinstance(plan.get('shots'), list) and plan['shots']:
        return [str(s.get('id')) for s in plan['shots'] if isinstance(s, dict)]
    cuts = kitcore.read_json(folder / 'cuts.json', None)
    if isinstance(cuts, list) and cuts:
        return [str(c.get('id')) for c in cuts if isinstance(c, dict)]
    return sorted(p.stem for p in (folder / 'shots').glob('*.js')) if (folder / 'shots').is_dir() else []


def sources(folder):
    out = set()
    for pat in SOURCE_GLOBS:
        out |= {p for p in folder.glob(pat) if p.is_file()}
    return sorted(out)


def run_check(brand, sid):
    """-> (findings [{level, rule, message}], facts). The requirements a style meets before the owner is asked to approve it."""
    folder, d = find(brand, sid)
    out = []
    add = lambda level, rule, shot, msg: out.append({'level': level, 'rule': rule, 'message': msg})
    base = str(d.get('base'))
    if d.get('id') != sid:
        add('ERROR', 'file', None, f'style.json says its id is "{d.get("id")}" but the folder is {sid}: make them the same')
    if base not in BASES:
        add('ERROR', 'file', None, f'"base" is "{base}": a style is built on custom or depth')
        return out, {'folder': folder, 'style': d}
    look = d.get('direction') if isinstance(d.get('direction'), dict) else None
    if not look:
        add('ERROR', 'direction', None, 'style.json has no "direction": write the look (palette, light, lens, texture, type, motion, sound)')
    else:
        fillers = sorted(set(director.check_look(look, add)))
        if fillers:
            add('WARN', 'says-nothing', None, f'these words decide nothing, cut them and say what happens instead: {", ".join(fillers[:8])}')
    what = director.text_of(d.get('for'))
    if not what or director.says_nothing(what):
        add('ERROR', 'for', None, 'no "for": say what kind of reel this style suits (a topic, a shape of story), so it is picked for the right ones')
    # its own work, not the kit's example
    starter = kitcore.KIT_ROOT / 'styles' / base / 'starter'
    look_file = folder / BASES[base][0]
    if base == 'custom':
        if not look_file.is_file():
            add('ERROR', 'own-work', None, 'there is no look.js: a custom style is its look file (the palette, the type and the parts every shot draws with)')
        elif (starter / 'look.js').is_file() and filecmp.cmp(look_file, starter / 'look.js', shallow=False):
            add('ERROR', 'own-work', None, 'look.js is still the kit\'s example look, unchanged: write this style\'s own palette and parts')
    ids = shot_ids(folder, base)
    files = [folder / 'shots' / f'{i}.js' for i in ids]
    missing = [f.name for f in files if not f.is_file()]
    if len(ids) < MIN_SHOTS:
        add('ERROR', 'test-reel', None, f'the test reel has {len(ids)} shot(s): a style is shown in {MIN_SHOTS} or more (a wide, a close and a detail), '
            'so the look is seen at every distance')
    if missing:
        add('ERROR', 'test-reel', None, f'the test reel names shots that have no file: {", ".join(missing[:6])}')
    same = [f.name for f in files if f.is_file() and (starter / 'shots' / f.name).is_file() and filecmp.cmp(f, starter / 'shots' / f.name, shallow=False)]
    if same and len(same) == len([f for f in files if f.is_file()]):
        add('ERROR', 'own-work', None, 'every test shot is still the kit\'s example, unchanged: write test shots that show THIS look')
    # frames, rendered from the files as they are now
    sheet = folder / 'frames' / 'sheet.jpg'
    src = sources(folder)
    newest = max((p.stat().st_mtime for p in src), default=0)
    if not sheet.is_file():
        add('ERROR', 'frames', None, f'no frames yet: a style is judged from its picture, never from its words. Render them: kit style frames {sid}')
    elif sheet.stat().st_mtime + 1 < newest:
        late = max(src, key=lambda p: p.stat().st_mtime)
        add('ERROR', 'frames', None, f'the frames are older than {late.relative_to(folder)}: render them again (kit style frames {sid}) so what is '
            'approved is what is there')
    # not another style of this brand under a new name
    for oid, _, other in all_styles(brand):
        if oid == sid:
            continue
        dist = director.palette_distance((look or {}).get('palette'), (other.get('direction') or {}).get('palette'))
        if dist is not None and dist < CLOSE_PALETTE:
            add('WARN', 'same-look', None, f'its palette is almost the one of your style "{oid}": change the look, or keep one of the two')
    measures = kitcore.read_json(folder / 'frames' / 'measures.json', None)
    return out, {'folder': folder, 'style': d, 'shots': ids, 'measures': measures if isinstance(measures, dict) else None}


def measure_lines(m):
    if not m:
        return []
    L = [f'  light: the brightest and darkest areas are {m.get("light_min")} to {m.get("light_max")} of 255 apart across its shots (under 90 a frame is evenly lit)',
         f'  dead areas: {m.get("dead_windows", 0)} of {m.get("windows", 0)} stretches have a quarter of the frame or more where nothing changes',
         f'  movement: something moves in {m.get("moving_share")} % of its seconds']
    return L


def cmd_check(brand, flags, args):
    if not args:
        kitcore.fail(TOOL, 'which style? kit style check <id>')
    findings, facts = run_check(brand, args[0])
    errors = [f for f in findings if f['level'] == 'ERROR']
    if flags.on('json'):
        print(json.dumps({'ok': not errors, 'style': args[0], 'status': facts['style'].get('status', 'draft'), 'findings': findings,
                          'shots': facts.get('shots', []), 'measures': facts.get('measures')}, indent=1, ensure_ascii=False))
        return 0 if not errors else 1
    d = facts['style']
    say(f'# Style check: {d.get("name")} ({args[0]}, on {d.get("base")}, {d.get("status", "draft")})')
    for f in findings:
        say(f'{f["level"]:<5} {f["rule"]}: {f["message"]}')
    if facts.get('measures'):
        say('what its test render shows (information: there is no score, the owner looks at the frames):')
        for line in measure_lines(facts['measures']):
            say(line)
    if errors:
        say(f'{len(errors)} thing(s) to finish before the owner is asked.')
        return 1
    say(f'Ready to show. Open {facts["folder"].relative_to(brand)}/frames/sheet.jpg with the owner; on their yes:  kit style approve {args[0]}'
        if d.get('status') != 'approved' else 'Complete, and approved.')
    return 0


# -- frames ----------------------------------------------------------------------------------------------------------------

def draft_length(folder):
    """The test reel's length: from build/words.json, else the same draft clock the custom stage uses for a script with no voice."""
    words = [w for w in kitcore.load_words(folder) if isinstance(w, dict)]
    tail = kitcore.reel_settings(folder).get('tail')
    tail = float(tail) if isinstance(tail, (int, float)) and not isinstance(tail, bool) else 0.8
    if words:
        return float(words[-1]['e']) + tail
    raw = (folder / 'script.txt').read_text(encoding='utf-8') if (folder / 'script.txt').is_file() else ''
    text = ' '.join(l.strip() for l in raw.splitlines() if l.strip() and not l.strip().startswith(('#', '//', '[')))
    t = 0.12
    for w in text.split():
        core = re.sub(r"[^\w']+", '', w.lower())
        t += 1 / 2.7 + max(0, len(core) - 6) * 0.03 + (0.35 if re.search(r'[.?!]$', w) else 0.15 if re.search(r'[,;:]$', w) else 0)
    return max(2.0, t + tail)


def measure_render(video):
    """What the test render shows, in 2 s stretches: the light range, the dead areas and the seconds that move."""
    np = director._np()
    frames = director.read_frames(video)
    step = 2 * director.FPS
    lights, dead, n = [], 0, 0
    for a in range(0, max(1, len(frames) - step // 2), step):
        seg = frames[a:a + step]
        if len(seg) < 4:
            continue
        n += 1
        lights.append(director.light_of(seg[len(seg) // 2])[0])
        if director.band_runs(director.dead_bands(seg), director.DEAD_BANDS):
            dead += 1
    secs, still, moving = director.still_seconds(frames)
    return {'video': Path(video).name, 'seconds': round(len(frames) / director.FPS, 2), 'windows': n,
            'light_min': round(min(lights)) if lights else None, 'light_max': round(max(lights)) if lights else None,
            'dead_windows': dead, 'still_seconds': still, 'moving_share': moving}


def cmd_frames(brand, flags, args):
    if not args:
        kitcore.fail(TOOL, 'which style? kit style frames <id>')
    folder, d = find(brand, args[0])
    kit = str(HERE / 'kit.mjs')
    length = draft_length(folder)
    n = 8
    times = sorted({round(min(length - 0.15, max(0.2, length * (k + 0.5) / n)), 2) for k in range(n)})
    r = subprocess.run(['node', kit, 'frames', str(folder), *[str(t) for t in times], '--out', 'style', '--sheet'], capture_output=True, text=True)
    text = (r.stdout or '') + (r.stderr or '')
    sheet = folder / 'stills' / 'style' / 'sheet.jpg'
    if r.returncode != 0 or not sheet.is_file():
        say(text.strip()[-800:])
        kitcore.fail(TOOL, 'the test reel did not render (the lines above say why; a setup problem: node tools/checkup.mjs)')
    bad = [l for l in text.splitlines() if re.search(r'error while drawing|draw failed|build failed|did not load', l)]
    (folder / 'frames').mkdir(exist_ok=True)
    shutil.copy2(sheet, folder / 'frames' / 'sheet.jpg')
    say(f'style: frames/sheet.jpg written ({len(times)} stills across {length:.1f} s).')
    for l in bad[:6]:
        say('  problem while drawing: ' + l.strip()[:200])
    r2 = subprocess.run(['node', kit, 'render', str(folder)], capture_output=True, text=True)
    draft = folder / 'build' / 'draft.mp4'
    if r2.returncode == 0 and draft.is_file():
        try:
            m = measure_render(draft)
            (folder / 'frames' / 'measures.json').write_text(json.dumps(m, indent=1) + '\n', encoding='utf-8')
            say('what the test render shows (information only):')
            for line in measure_lines(m):
                say(line)
        except SystemExit as e:                                      # numpy or ffmpeg missing: the frames are still there
            say(f'  not measured: {e}')
    else:
        say('  the draft did not render, so nothing was measured: ' + ((r2.stdout or '') + (r2.stderr or '')).strip().splitlines()[-1][:200])
    say(f'next: LOOK at {folder.relative_to(brand)}/frames/sheet.jpg, fix what is weak, then  kit style check {args[0]}.')
    return 1 if bad else 0


# -- approve, list, show ---------------------------------------------------------------------------------------------------

def cmd_approve(brand, flags, args):
    if not args:
        kitcore.fail(TOOL, 'which style? kit style approve <id>')
    findings, facts = run_check(brand, args[0])
    errors = [f for f in findings if f['level'] == 'ERROR']
    if errors:
        say(f'style: {args[0]} cannot be approved yet ({len(errors)} thing(s) to finish):')
        for f in errors:
            say(f'  {f["rule"]}: {f["message"]}')
        return 1
    d = facts['style']
    d['status'] = 'approved'
    d['approved'] = {'date': today(), **({'note': flags.get('note')} if isinstance(flags.get('note'), str) else {})}
    write_style(facts['folder'], d)
    say(f'style: {d.get("name")} ({args[0]}) is approved. Start a reel in it:  kit start reels/<slug> --style {args[0]}')
    return 0


def cmd_list(brand, flags, args):
    rows = all_styles(brand)
    if flags.on('json'):
        print(json.dumps([{'id': i, 'name': d.get('name'), 'base': d.get('base'), 'status': d.get('status', 'draft'), 'for': d.get('for', ''),
                           'made_by': d.get('made_by', ''), 'used_by': d.get('used_by') or []} for i, _, d in rows], indent=1, ensure_ascii=False))
        return 0
    if not rows:
        say('This brand has no styles of its own yet. The kit\'s styles are a starting set, not a limit: make one with /style-maker '
            '(from your words, from a reel you like, from a reel of yours, or let the assistant invent one), or  kit style new <id>.')
        return 0
    say(f'your styles ({len(rows)}):')
    for i, _, d in rows:
        used = d.get('used_by') or []
        say(f'  {i:<22} {d.get("status", "draft"):<9} on {d.get("base"):<7} {director.text_of(d.get("for"))[:70]}'
            + (f'   (last used: {used[-1]})' if used else ''))
    say('start a reel in one:  kit start reels/<slug> --style <id>      look at one:  kit style show <id>')
    return 0


def cmd_show(brand, flags, args):
    if not args:
        kitcore.fail(TOOL, 'which style? kit style show <id>')
    folder, d = find(brand, args[0])
    say(style_md(d).rstrip())
    say(f'\nfolder: {folder.relative_to(brand)}   frames: ' + ('frames/sheet.jpg' if (folder / 'frames' / 'sheet.jpg').is_file() else 'none yet (kit style frames ' + args[0] + ')'))
    return 0


# -- use: start a reel in a style ------------------------------------------------------------------------------------------

def cmd_use(brand, flags, args):
    if len(args) < 2:
        kitcore.fail(TOOL, 'usage: kit style use <id> <reel folder>   (kit start <reel> --style <id> does this for you)')
    folder, d = find(brand, args[0])
    reel = Path(args[1]).expanduser().resolve()
    base = str(d.get('base'))
    reel.mkdir(parents=True, exist_ok=True)
    starter = kitcore.KIT_ROOT / 'styles' / base / 'starter'
    kept, wrote = [], []
    page = reel / 'index.html'
    if page.exists():
        kept.append('index.html')
    else:
        shutil.copy2(starter / 'index.html', page)
        wrote.append('index.html')
    for name in BASES.get(base, []):
        src = folder / name
        if not src.exists():
            continue
        if (reel / name).exists():
            kept.append(name)
        elif src.is_dir():
            copy_tree(src, reel / name)
            wrote.append(name + '/')
        else:
            shutil.copy2(src, reel / name)
            wrote.append(name)
    if not (reel / 'script.txt').exists():
        (reel / 'script.txt').write_text('# Write the script here, then voice it (the words time every shot).\n', encoding='utf-8')
        wrote.append('script.txt')
    else:
        kept.append('script.txt')
    cfg = kitcore.read_json(reel / 'reel.json', {}) or {}
    base_cfg = kitcore.read_json(folder / 'reel.json', {}) or {}
    for k in ('tail', 'presenter', 'captions'):
        if k in base_cfg and k not in cfg:
            cfg[k] = base_cfg[k]
    cfg.update({'style': base, 'name': cfg.get('name') or reel.name, 'look': {'style': d.get('id'), 'name': d.get('name')}})
    cfg.setdefault('cta', {'keyword': '', 'text': ''})
    (reel / 'reel.json').write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    for sub in ('build', 'audio', 'stills', 'out', 'assets', 'shots'):
        (reel / sub).mkdir(exist_ok=True)
    used = [u for u in (d.get('used_by') or []) if u != reel.name] + [reel.name]
    d['used_by'] = used[-50:]
    write_style(folder, d)
    say(f'new reel in your style {d.get("name")} ({d.get("id")}, on {base}): {reel}')
    if d.get('status') != 'approved':
        say(f'note: this style is still a draft (the owner has not approved its frames). Show them first: kit style frames {d.get("id")}, kit style check {d.get("id")}.')
    if kept:
        say('kept what was already there: ' + ', '.join(kept))
    say('next: write script.txt and voice it; kit plan init then fills the plan\'s direction from the style, and you decide the place, '
        'the shots and the beats.')
    return 0


def direction_for(reel_dir):
    """(look, style name) of the brand style a reel was started in (reel.json "look": {"style": id}), or (None, None)."""
    cfg = kitcore.reel_settings(reel_dir)
    look = cfg.get('look') if isinstance(cfg.get('look'), dict) else {}
    sid = director.text_of(look.get('style'))
    brand = kitcore.brand_root(reel_dir)
    if not sid or not brand:
        return None, None
    d = read_style(styles_dir(brand) / sid)
    if not d or not isinstance(d.get('direction'), dict):
        return None, None
    return d['direction'], d.get('name') or sid


# -- self test -------------------------------------------------------------------------------------------------------------

def selftest():
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        brand = Path(tmp) / 'acme-reels'
        (brand / 'brand').mkdir(parents=True)
        (brand / 'brand' / 'brand.json').write_text(json.dumps({'name': 'Acme'}), encoding='utf-8')
        f = kitcore.Flags(['--brand', str(brand)])
        import io, contextlib
        with contextlib.redirect_stdout(io.StringIO()):
            assert cmd_new(brand, kitcore.Flags(['--name', 'Night Counter']), ['night-counter']) == 0
        folder = styles_dir(brand) / 'night-counter'
        d = read_style(folder)
        assert d['base'] == 'custom' and d['status'] == 'draft' and (folder / 'look.js').is_file() and (folder / 'STYLE.md').is_file()
        assert (styles_dir(brand) / 'README.md').is_file() and brand_of(f) == brand
        found, _ = run_check(brand, 'night-counter')
        rules = {x['rule'] for x in found if x['level'] == 'ERROR'}
        assert {'direction', 'palette', 'for', 'own-work', 'frames'} <= rules, rules
        # write the look, make it its own, give it frames: then it can be approved
        d['direction'] = {'palette': {'dark': '#0b1220', 'light': '#f6e7c8', 'accent': '#e2412b'},
                          'light': {'key': 'a green banker\'s lamp at the left of the counter', 'falloff': 'blue-black, the wall barely there'},
                          'lens': 'low over the counter, the wall soft', 'texture': 'oiled wood, brass, cream paper, a still grain',
                          'type': 'heavy grotesque on a dark plate, the spoken word in ink red', 'motion': 'everything has weight; the lens only glides',
                          'sound': {'world': 'a quiet room, a clock, snow on glass', 'contact': 'rubber and wood on paper, one low thump'}}
        d['for'] = 'one job done properly: a tool, a habit, a small ritual'
        write_style(folder, d)
        (folder / 'look.js').write_text((folder / 'look.js').read_text() + '\n// this style\'s own\n')
        for s in (folder / 'shots').glob('*.js'):
            s.write_text(s.read_text() + '\n// this style\'s own\n')
        found, _ = run_check(brand, 'night-counter')
        assert {x['rule'] for x in found if x['level'] == 'ERROR'} == {'frames'}, found
        with contextlib.redirect_stdout(io.StringIO()):
            assert cmd_approve(brand, f, ['night-counter']) == 1
        (folder / 'frames').mkdir()
        (folder / 'frames' / 'sheet.jpg').write_bytes(b'jpg')
        import os, time
        later = time.time() + 5
        os.utime(folder / 'frames' / 'sheet.jpg', (later, later))
        assert not [x for x in run_check(brand, 'night-counter')[0] if x['level'] == 'ERROR']
        with contextlib.redirect_stdout(io.StringIO()):
            assert cmd_approve(brand, kitcore.Flags(['--note', 'the owner said yes to the sheet']), ['night-counter']) == 0
        assert read_style(folder)['status'] == 'approved' and 'approved' in (folder / 'STYLE.md').read_text()
        # a reel started in it gets the look file and points at the style; the plan's direction comes from the style
        reel = brand / 'reels' / 'first'
        with contextlib.redirect_stdout(io.StringIO()):
            assert cmd_use(brand, f, ['night-counter', str(reel)]) == 0
        cfg = json.loads((reel / 'reel.json').read_text())
        assert cfg['style'] == 'custom' and cfg['look']['style'] == 'night-counter' and (reel / 'look.js').is_file() and (reel / 'index.html').is_file()
        assert not list((reel / 'shots').glob('*.js')) and read_style(folder)['used_by'] == ['first']
        look, name = direction_for(reel)
        assert name == 'Night Counter' and look['light']['key'].startswith('a green banker')
        # a second style with almost the same palette is noticed
        with contextlib.redirect_stdout(io.StringIO()):
            assert cmd_new(brand, kitcore.Flags([]), ['night-two']) == 0
        d2 = read_style(styles_dir(brand) / 'night-two')
        d2['direction'] = dict(d['direction'], palette={'dark': '#0c1322', 'light': '#f5e6c7', 'accent': '#e3422c'})
        write_style(styles_dir(brand) / 'night-two', d2)
        assert any(x['rule'] == 'same-look' for x in run_check(brand, 'night-two')[0])
        assert [i for i, _, _ in all_styles(brand)] == ['night-counter', 'night-two']
        try:
            cmd_new(brand, kitcore.Flags([]), ['print'])
            raise AssertionError('a kit style id was accepted')
        except SystemExit:
            pass
    print('stylebook.py selftest: ok')
    return 0


def main(argv):
    if '--selftest' in argv:
        return selftest()
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    cmds = {'new': cmd_new, 'list': cmd_list, 'show': cmd_show, 'check': cmd_check, 'frames': cmd_frames, 'approve': cmd_approve, 'use': cmd_use}
    if not pos or pos[0] not in cmds:
        print(__doc__)
        return 2
    return cmds[pos[0]](brand_of(flags), flags, pos[1:])


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
