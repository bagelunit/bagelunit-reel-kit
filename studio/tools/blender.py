#!/usr/bin/env python3
"""blender.py: a Blender shot for a reel, staged and proven by numbers (kit blender). Local Blender only: nothing is downloaded and no
outside service is called.

  python3 blender.py <reel> plan   [--shot <id>] [--recipe <id>] [--fps 30] [--size WxH] [--no-measure] [--json]
  python3 blender.py <reel> clay   [--shot <id>] [--frame N] [--cut wide]
  python3 blender.py <reel> still  [--shot <id>] [--frame N] [--cut wide] [--force]
  python3 blender.py <reel> test   [--shot <id>] [--frame N] [--cut wide]
  python3 blender.py <reel> render [--shot <id>] [--cut wide] [--clip webm|mov|none] [--force]
  python3 blender.py <reel> check  [--shot <id>] [--cut wide] [--json]
  python3 blender.py recipes [--json]

Which shots: every shot in visual-plan.json with "tool": "blender", or the one named by --shot. A shot card may carry "recipe" (an id in
studio/blender/recipes) and "params" (subject, finish, text, turn, ... see studio/blender/RECIPES.md); without a recipe the one
blender-fit suggests is used. --recipe overrides both.

The word-to-frame contract: the clip starts on the shot's cut (the same moment the code shot starts: at most 0.1 s before the cut word;
for a scenes style, the scene's own start, so the overlay sits at "at": 0). Frame 0 of the clip is that moment, and a beat word at t
lands on frame round((t - clip start) * fps). The recipe makes its move peak or land on those frames.

Stages (each writes its own numbered file in <reel>/build/3d/<shot>/, and each is its own Blender run that starts from the saved
scene.blend, so a later stage never redoes an earlier one):
  plan     params.json + cues.json; the staged steps; the render time, measured on one full test frame (02-test.png) when Blender is here
  clay     00-clay.png   plain grey clay: shape, light and framing, nearly free
  still    01-still.png  the colour still, small and quick (needs the clay of this build first)
  test     02-test.png   ONE frame at full size and quality, timed: the cost of the full render
  render   frames/0000.png ... (RGBA) and clip.webm (clip.mov for a scenes style), then check (needs clay, still and test first)
  check    report.json: the frame count equals the plan, none missing, none empty or black or too dark, the background is transparent
           and the subject covers a sane share of it, the subject stays inside the safe area (x 60..960, y 250..1620) and off the frame
           edge, and every beat word's frame is within 1 frame of where the move peaks. Exit 1 on FAIL.
--cut wide renders the same scene as a 16:9 cut beside the vertical one (frames-wide/, clip-wide.*), framed to the same subject.
Without Blender (not found, or BLENDER_PATH pointing nowhere) plan still runs and every render stage refuses politely: keep the shot in
code and say so in the plan. Every path stays inside the reel folder.
"""
import hashlib
import importlib.util
import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

BL = kitcore.KIT_ROOT / 'blender'
LIB = BL / 'lib'
RECIPES = BL / 'recipes'
sys.path.insert(0, str(LIB))
import beat               # noqa: E402

TOOL = 'blender'
W, H = 1080, 1920
SAFE = (60, 250, 960, 1620)                                   # x0, y0, x1, y1 in the 1080x1920 frame
ZONE_BOX = {'full': (60, 250, 900, 1370), 'top': (60, 250, 900, 450), 'middle': (60, 700, 900, 550), 'lower': (60, 1250, 900, 370)}
SHOT_ID = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$')
MODEL_EXT = ('.glb', '.gltf', '.obj', '.fbx')
LEAD = 0.1
# the picture checks (0..1 of the frame, luminance 0..1)
VISIBLE_A, SOLID_A = 6, 153                                   # alpha above 6 counts as drawn; at or above 153 as the solid subject
BLACK_LUM, DARK_LUM = 0.03, 0.10
COVER_MIN, BG_MAX = 0.02, 0.95
MISSING_MSG = ('Blender is not on this computer{why}. The kit never downloads it. Install it yourself (blender.org; on a Mac '
               '`brew install --cask blender`) or set BLENDER_PATH to the Blender program. Until then keep this shot in code and say so '
               'in the plan (the shot card\'s note: "Blender missing: drawn in code").')


def say(msg=''):
    print(msg, flush=True)


def fail(msg, code=1):
    print(f'{TOOL}: {msg}', flush=True)
    sys.exit(code)


# ── Blender on this computer ──────────────────────────────────────────────────────────────────────────────────────────────────
def find_blender():
    """(path, how) or (None, why). BLENDER_PATH wins when it is set: if it points nowhere, Blender counts as missing (it never falls
    back past a wrong override). Then `blender` on PATH, then the usual app folders."""
    env = os.environ.get('BLENDER_PATH')
    if env is not None and env.strip():
        p = Path(env.strip()).expanduser()
        if p.suffix == '.app':
            p = p / 'Contents' / 'MacOS' / 'Blender'
        if p.is_file() and os.access(p, os.X_OK):
            return str(p), 'BLENDER_PATH'
        return None, f' (BLENDER_PATH is set to "{env}", which is not a Blender program)'
    w = shutil.which('blender')
    if w:
        return w, 'PATH'
    for c in ('/Applications/Blender.app/Contents/MacOS/Blender', str(Path.home() / 'Applications/Blender.app/Contents/MacOS/Blender'),
              r'C:\Program Files\Blender Foundation\Blender\blender.exe'):
        if Path(c).is_file() and os.access(c, os.X_OK):
            return c, 'app'
    return None, ''


def need_blender():
    path, why = find_blender()
    if not path:
        say(f'{TOOL}: ' + MISSING_MSG.format(why=why))
        sys.exit(2)
    return path


# ── recipes ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def recipe_ids():
    return sorted(p.stem for p in RECIPES.glob('*.py') if not p.name.startswith('_'))


def recipe_meta(rid):
    path = RECIPES / f'{rid}.py'
    if not path.is_file():
        return None
    spec = importlib.util.spec_from_file_location('recipe_meta_' + rid.replace('-', '_'), str(path))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)                              # recipes import bpy only inside build(), so this is safe outside Blender
    return dict(getattr(mod, 'META', {}) or {}, id=rid)


# ── the reel and its shots ────────────────────────────────────────────────────────────────────────────────────────────────────
def is_scene_style(style):
    reg = kitcore.read_json(kitcore.KIT_ROOT / 'styles' / 'STYLES.json', {}) or {}
    for s in reg.get('styles', []):
        if s.get('id') == style:
            return s.get('kind') == 'scenes'
    return False


def hex6(v):
    h = str(v or '').strip().lstrip('#')
    return h.upper() if re.fullmatch(r'[0-9A-Fa-f]{6}', h) else None


def colours(reel_dir, cfg, prm):
    """Brand colours: params "colors" > reel.json theme > brand.json colors > the kit's Print look."""
    out = {'paper': 'FBF5E6', 'ink': '15110E', 'accent': 'E23B2E'}
    root = kitcore.brand_root(reel_dir)
    brand = kitcore.read_json(root / 'brand' / 'brand.json', {}) if root else {}
    bc = (brand or {}).get('colors') or {}
    for k, src in (('paper', 'background'), ('ink', 'ink'), ('accent', 'accent')):
        if hex6(bc.get(src)):
            out[k] = hex6(bc.get(src))
    th = cfg.get('theme') if isinstance(cfg.get('theme'), dict) else {}
    for k in ('paper', 'ink', 'accent'):
        if hex6(th.get(k)):
            out[k] = hex6(th.get(k))
    for k, v in ((prm.get('colors') or {}) if isinstance(prm.get('colors'), dict) else {}).items():
        if k in out and hex6(v):
            out[k] = hex6(v)
    return out


def cut_at(words, i):
    if i <= 0:
        return 0.0
    s, prev_e = float(words[i]['s']), float(words[i - 1]['e'])
    return round(min(s, max(s - LEAD, prev_e)), 3)


def end_at(words, i1, tail):
    if i1 + 1 < len(words):
        return cut_at(words, i1 + 1)
    return round(float(words[-1]['e']) + tail, 3)


def scene_start(words, i, fps):
    """Where a scenes style cuts into a scene whose narration starts at word i: in the middle of the gap after the word before, on a
    frame (tools/scenes.mjs timeScenes)."""
    if i <= 0:
        return 0.0
    prev_e, s = float(words[i - 1]['e']), float(words[i]['s'])
    t = (prev_e + s) / 2 if s >= prev_e else s
    return math.floor(t * fps + 0.5) / float(fps)               # rounds half up, as Math.round does in scenes.mjs


def inside(base, p):
    try:
        Path(p).resolve().relative_to(Path(base).resolve())
        return True
    except ValueError:
        return False


class Reel:
    def __init__(self, folder):
        self.dir = Path(folder).resolve()
        if not (self.dir / 'reel.json').is_file():
            fail(f'{folder} has no reel.json, so it is not a reel folder')
        self.cfg = kitcore.reel_settings(self.dir)
        self.plan = kitcore.read_json(self.dir / 'visual-plan.json', None)
        self.words = [w for w in kitcore.load_words(self.dir) if isinstance(w, dict) and str(w.get('w', '')).strip()]
        t = self.cfg.get('tail')
        self.tail = float(t) if isinstance(t, (int, float)) and not isinstance(t, bool) and t >= 0 else 0.0
        self.style = str((self.plan or {}).get('style') or self.cfg.get('style') or 'print')
        self.scenes = is_scene_style(self.style)

    def shots(self, only=None):
        if not isinstance(self.plan, dict) or not isinstance(self.plan.get('shots'), list):
            fail(f'no visual-plan.json with shots in {self.dir}: write the visual plan first (kit plan <reel> init)')
        shots = [s for s in self.plan['shots'] if isinstance(s, dict)]
        if only:
            pick = [s for s in shots if str(s.get('id')) == only]
            if not pick:
                fail(f'no shot "{only}" in visual-plan.json (shots: {", ".join(str(s.get("id")) for s in shots)})')
            return pick
        pick = [s for s in shots if str(s.get('tool') or '').strip().lower() == 'blender']
        if not pick:
            fail('no shot in visual-plan.json has "tool": "blender". Name one with --shot <id>, or run kit blender-fit <reel> to see which '
                 'shots Blender would earn its place in')
        return pick


def shot_job(reel, s, args):
    """Everything a stage needs for one shot: the params.json it writes, the folder, the placement, the cue frames."""
    sid = str(s.get('id') or '')
    if not SHOT_ID.match(sid):
        fail(f'shot id "{sid}" cannot be a folder name: use letters, digits, dots, dashes and underscores')
    d = reel.dir / 'build' / '3d' / sid
    if not inside(reel.dir, d):
        fail(f'shot folder {d} would leave the reel folder')
    words = reel.words
    if not words:
        fail(f'no build/words.json in {reel.dir}: voice the script first; every frame of the shot comes from the words')
    rng = s.get('words')
    if not (isinstance(rng, list) and len(rng) == 2 and all(isinstance(x, int) for x in rng) and 0 <= rng[0] <= rng[1] < len(words)):
        fail(f'shot {sid}: "words" must be [first, last] indices inside build/words.json (0 to {len(words) - 1}); got {rng}')
    i0, i1 = rng
    fps = int(args.get('fps') or 30)
    t0, t1 = cut_at(words, i0), end_at(words, i1, reel.tail)
    align = 'cut'
    if reel.scenes:
        t0, align = scene_start(words, i0, fps), 'scene'
    n = beat.clip_frames(t0, t1, fps)
    prm = dict(s.get('params') or {}) if isinstance(s.get('params'), dict) else {}
    rid = args.get('recipe') or s.get('recipe') or prm.get('recipe')
    source = 'the command line' if args.get('recipe') else ('the shot card' if (s.get('recipe') or prm.get('recipe')) else 'blender-fit')
    fit = None
    if not rid or not prm.get('subject'):
        import blenderfit
        fit = blenderfit.rate(s)
        rid = rid or fit.get('recipe') or blenderfit.suggest_recipe(blenderfit.card_text(s)['idea'] + ' ' + blenderfit.card_text(s)['hero'])
        prm.setdefault('subject', fit.get('subject') or blenderfit.suggest_subject(str(s.get('hero') or '')))
    if rid not in recipe_ids():
        fail(f'shot {sid}: no recipe "{rid}" (have: {", ".join(recipe_ids())})')
    meta = recipe_meta(rid) or {}
    cues = []
    for b in s.get('beats') or []:
        if not isinstance(b, dict) or not isinstance(b.get('index'), int) or not (0 <= b['index'] < len(words)):
            continue
        t = float(words[b['index']]['s'])
        cues.append({'word': str(words[b['index']]['w']), 'index': b['index'], 't': round(t, 3), 'frame': beat.word_frame(t, t0, fps),
                     'action': str(b.get('action') or '')})
    cues.sort(key=lambda c: c['frame'])
    zone = str(s.get('zone') or 'full').strip().lower()
    if reel.scenes:
        place = (0, 0, W, H)
    elif isinstance(prm.get('place'), dict):
        p = prm['place']
        place = tuple(int(p.get(k, 0)) for k in ('x', 'y', 'w', 'h'))
    else:
        place = ZONE_BOX.get(zone, ZONE_BOX['full'])
    size = args.get('size') or prm.get('size')
    if size:
        m = re.fullmatch(r'(\d{2,5})x(\d{2,5})', str(size))
        if not m:
            fail(f'--size must look like 1080x1920 (got {size})')
        rw, rh = int(m.group(1)), int(m.group(2))
    else:
        rw, rh = place[2], place[3]
    rw, rh = max(16, rw // 2 * 2), max(16, rh // 2 * 2)
    model = prm.get('model')
    if model:
        mp = (reel.dir / str(model)).resolve()
        if not inside(reel.dir, mp) or mp.suffix.lower() not in MODEL_EXT or not mp.is_file():
            fail(f'shot {sid}: params.model "{model}" must be a .glb, .gltf, .obj or .fbx file inside the reel folder')
        model = str(mp)
    seed = prm.get('seed')
    if not isinstance(seed, int):
        seed = int(hashlib.sha1(sid.encode('utf-8')).hexdigest()[:6], 16) % 100000
    text = prm.get('text') or (str(s.get('hero') or '') if rid == 'text-extrude' else None)
    own = {k: v for k, v in prm.items() if k not in ('colors', 'place', 'size', 'model', 'seed', 'samples', 'engine', 'recipe')}
    if text:
        own['text'] = text
    P = {'recipe': rid, 'shot': sid, 'fps': fps, 'frames': n, 'width': rw, 'height': rh, 'cues': [c['frame'] for c in cues if 0 <= c['frame'] < n],
         'colors': colours(reel.dir, reel.cfg, prm), 'seed': seed, 'samples': int(prm.get('samples', 32)), 'params': own, 'code': code_hash()}
    if prm.get('engine') in ('eevee', 'cycles'):
        P['engine'] = prm['engine']
    if model:
        P['model'] = model
    cue_doc = {'shot': sid, 'recipe': rid, 'fps': fps, 'align': align, 'clip_start': round(t0, 3), 'clip_end': round(t1, 3), 'frames': n,
               'cut_word': {'index': i0, 'word': str(words[i0]['w']), 't': round(float(words[i0]['s']), 3)},
               'place': {'x': place[0], 'y': place[1], 'w': place[2], 'h': place[3]}, 'zone': zone, 'cues': cues, 'style': reel.style,
               'frames_dir': f'build/3d/{sid}/frames', 'pattern': '%04d.png'}
    if reel.scenes:
        cue_doc['overlay'] = {'file': f'build/3d/{sid}/clip.mov', 'at': 0}
    return {'id': sid, 'dir': d, 'P': P, 'cues': cues, 'cue_doc': cue_doc, 'meta': meta, 'recipe_source': source, 'place': place,
            't0': t0, 't1': t1, 'fps': fps, 'n': n, 'fit': fit, 'zone': zone}


def code_hash():
    """A fingerprint of the engine's Blender code (lib and recipes): a changed recipe rebuilds the scene even when the params did not change."""
    h = hashlib.sha256()
    for p in sorted(list(LIB.glob('*.py')) + list(RECIPES.glob('*.py'))):
        h.update(p.name.encode('utf-8'))
        h.update(p.read_bytes())
    return h.hexdigest()[:12]


def sha_of(P):
    return hashlib.sha256(json.dumps(P, sort_keys=True).encode('utf-8')).hexdigest()[:16]


def write_if_changed(path, data):
    text = json.dumps(data, indent=1, sort_keys=True) + '\n'
    if not path.is_file() or path.read_text(encoding='utf-8') != text:
        path.write_text(text, encoding='utf-8')


def prepare(job):
    job['dir'].mkdir(parents=True, exist_ok=True)
    write_if_changed(job['dir'] / 'params.json', job['P'])
    write_if_changed(job['dir'] / 'cues.json', job['cue_doc'])
    return sha_of(job['P'])


# ── running a stage ───────────────────────────────────────────────────────────────────────────────────────────────────────────
def run_stage(bl, job, stage, extra=()):
    cmd = [bl, '-b', '--factory-startup', '-noaudio', '-P', str(LIB / 'stage.py'), '--', '--stage', stage, '--dir', str(job['dir']), *extra]
    t = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True)
    secs = time.time() - t
    out = (r.stdout or '') + (r.stderr or '')
    if r.returncode != 0 or 'BB ERROR' in out or 'Traceback' in out:
        tail = '\n'.join([ln for ln in out.splitlines() if ln.strip()][-18:])
        fail(f'the {stage} stage of shot {job["id"]} failed in Blender:\n{tail}')
    return secs


def built(job, sha):
    b = kitcore.read_json(job['dir'] / 'build.json', {}) or {}
    return b.get('params_sha') == sha and (job['dir'] / 'scene.blend').is_file()


def ensure_build(bl, job, sha):
    if built(job, sha):
        return False
    secs = run_stage(bl, job, 'build')
    t = kitcore.read_json(job['dir'] / 'timing.json', {}) or {}
    t['build_seconds'] = round(secs, 2)
    (job['dir'] / 'timing.json').write_text(json.dumps(t, indent=1), encoding='utf-8')
    b = kitcore.read_json(job['dir'] / 'build.json', {}) or {}
    say(f'  built the scene ({secs:.1f} s): beats keyed on frames {b.get("keyed_beats")} for cue frames {b.get("cues")}')
    return True


def stage_ok(job, stage, sha, sfx=''):
    rec = kitcore.read_json(job['dir'] / f'stage-{stage}{sfx}.json', None)
    return bool(rec) and rec.get('build') == sha


def cut_flags(args):
    return ['--cut', 'wide'] if args.get('cut') == 'wide' else []


def sfx_of(args):
    return '-wide' if args.get('cut') == 'wide' else ''


def estimate(job, sha):
    rec = kitcore.read_json(job['dir'] / 'stage-test.json', None)
    if rec and rec.get('build') == sha and rec.get('seconds'):
        per = float(rec['seconds'])
        return per, per * job['n'], 'measured on one full test frame (an upper bound: the first frame also compiles the shaders)'
    spf = float(job['meta'].get('sec_per_frame_1080', 0.4)) * (job['P']['width'] * job['P']['height']) / (1080.0 * 1080.0) * job['P']['samples'] / 32.0
    if job['P']['params'].get('finish') == 'glass' or job['P'].get('engine') == 'cycles':
        spf *= 6                                                  # Cycles (glass): about six times EEVEE on the measured machine
    return spf, spf * job['n'], 'a rough guess from the recipe (run kit blender <reel> test to measure it)'


# ── plan ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def cmd_plan(reel, args):
    jobs = [shot_job(reel, s, args) for s in reel.shots(args.get('shot'))]
    bl, why = find_blender()
    rows = []
    for job in jobs:
        sha = prepare(job)
        measured = False
        if bl and not args.get('no-measure') and not stage_ok(job, 'test', sha):
            ensure_build(bl, job, sha)
            run_stage(bl, job, 'test')
            measured = True
        per, total, how = estimate(job, sha)
        rows.append((job, per, total, how, measured))
    if args.get('json'):
        say(json.dumps({'reel': str(reel.dir), 'blender': bl, 'shots': [{
            'shot': j['id'], 'recipe': j['P']['recipe'], 'recipe_from': j['recipe_source'], 'frames': j['n'], 'fps': j['fps'],
            'clip_start': j['cue_doc']['clip_start'], 'clip_end': j['cue_doc']['clip_end'], 'align': j['cue_doc']['align'],
            'size': [j['P']['width'], j['P']['height']], 'place': j['cue_doc']['place'], 'cues': j['cues'],
            'seconds_per_frame': round(per, 3), 'render_seconds': round(total, 1), 'estimate': how, 'dir': str(j['dir'])} for j, per, total, how, _ in rows]}, indent=1))
        return 0
    rel = reel.dir.name
    for job, per, total, how, measured in rows:
        P, c = job['P'], job['cue_doc']
        say(f'blender plan: {rel}, shot {job["id"]}: recipe {P["recipe"]} (from {job["recipe_source"]}), subject {P["params"].get("subject", "-")}')
        say(f'  clip {c["clip_start"]:.2f} to {c["clip_end"]:.2f} s ({job["n"]} frames at {job["fps"]} fps), starting on the cut word "{c["cut_word"]["word"]}"'
            + (' (a scenes style: the clip starts on the scene\'s own start, overlay at 0)' if reel.scenes else ''))
        say(f'  {P["width"]}x{P["height"]} px, placed at x {job["place"][0]} y {job["place"][1]} size {job["place"][2]}x{job["place"][3]} (zone {job["zone"]})')
        if job['cues']:
            say('  beats (word -> frame): ' + '; '.join(f'"{q["word"]}" {q["t"]:.2f} s -> frame {q["frame"]}' for q in job['cues']))
        else:
            say('  beats: none in the card: the move lands 40 percent in (add beats so it lands on a word)')
        base = f'kit blender {rel}'
        say('  steps (look before you spend):')
        for stage, out, what in (('clay', '00-clay.png', 'plain grey clay: shape, light and framing'), ('still', '01-still.png', 'the colour still, small'),
                                 ('test', '02-test.png', 'one frame at full size and quality, timed'),
                                 ('render', f'frames/0000.png..{job["n"] - 1:04d}.png + clip.{"mov" if reel.scenes else "webm"}', 'the full RGBA sequence, then check'),
                                 ('check', 'report.json', 'frame count, picture, alpha, safe area, edges, beats')):
            say(f'    {base} {stage} --shot {job["id"]}  ->  build/3d/{job["id"]}/{out}  ({what})')
        say(f'  render time: about {total:.0f} s ({per:.2f} s a frame x {job["n"]}), {how}' + (' [just measured]' if measured else ''))
        say('  cost: free (your own computer). A rented GPU is optional and only by quote through kit spend, never automatic.')
        if reel.scenes:
            say(f'  scenes.json: give the scene "overlay": {{"file": "build/3d/{job["id"]}/clip.mov", "at": 0}} (ProRes 4444 keeps its alpha in the overlay)')
        else:
            say(f'  in the {reel.style} shot: blenderLayer(T, K, t, {{ shot: \'{job["id"]}\', x: {job["place"][0]}, y: {job["place"][1]}, w: {job["place"][2]}, h: {job["place"][3]} }})'
                if reel.style == 'print' else f'  in the custom shot: const clip = await S.plate(\'{job["id"]}\') in build(), then clip.draw(t) inside a layer in draw()'
                if reel.style == 'custom' else f'  in the depth shot: await blenderPlane(k, shot, {{ id: \'{job["id"]}\' }}) in build()')
    if not bl:
        say(f'note: ' + MISSING_MSG.format(why=why))
    return 0


# ── stages ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def frame_flag(args):
    return ['--frame', str(int(args['frame']))] if args.get('frame') not in (None, True) else []


def cmd_stage(reel, args, stage):
    bl = need_blender()
    sfx = sfx_of(args)
    for s in reel.shots(args.get('shot')):
        job = shot_job(reel, s, args)
        sha = prepare(job)
        ensure_build(bl, job, sha)
        if stage == 'still' and not args.get('force') and not stage_ok(job, 'clay', sha, sfx):
            fail(f'look at the clay first: kit blender {reel.dir.name} clay --shot {job["id"]} (or --force)')
        secs = run_stage(bl, job, stage, frame_flag(args) + cut_flags(args))
        name = {'clay': '00-clay', 'still': '01-still', 'test': '02-test'}[stage] + sfx + '.png'
        say(f'{stage}: build/3d/{job["id"]}/{name} ({secs:.1f} s with Blender starting). LOOK at it before the next stage.')
        if stage == 'test':
            per, total, how = estimate(job, sha)
            say(f'  the full render: about {total:.0f} s ({per:.2f} s a frame x {job["n"]} frames), {how}')
    return 0


def encode(job, kind, sfx):
    d = job['dir']
    src = str(d / f'frames{sfx}' / '%04d.png')
    if kind == 'none':
        return None
    out = d / f'clip{sfx}.{kind}'
    if kind == 'webm':
        args = ['-c:v', 'libvpx-vp9', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuva420p', '-pix_fmt', 'yuva420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-b:v', '0', '-crf', '28', '-auto-alt-ref', '0', '-row-mt', '1']
    else:
        args = ['-c:v', 'prores_ks', '-profile:v', '4444', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuva444p10le', '-pix_fmt', 'yuva444p10le', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709']
    r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-framerate', str(job['fps']), '-start_number', '0', '-i', src, *args, str(out)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        say(f'  note: ffmpeg could not write {out.name}: {(r.stderr or "").strip()[-300:]} (the PNG frames are still there)')
        return None
    return out


def cmd_render(reel, args):
    bl = need_blender()
    sfx = sfx_of(args)
    worst = 0
    for s in reel.shots(args.get('shot')):
        job = shot_job(reel, s, args)
        sha = prepare(job)
        ensure_build(bl, job, sha)
        if not args.get('force'):
            missing = [st for st in ('clay', 'still', 'test') if not stage_ok(job, st, sha, sfx)]
            if missing:
                fail(f'shot {job["id"]}: look before the full render: run {", ".join(f"kit blender {reel.dir.name} {m} --shot {job["id"]}" for m in missing)} '
                     f'and look at each picture (or --force)')
        fdir = job['dir'] / f'frames{sfx}'
        if fdir.is_dir():
            for p in fdir.glob('*.png'):
                p.unlink()
        secs = run_stage(bl, job, 'frames', cut_flags(args))
        kind = args.get('clip') or ('mov' if reel.scenes else 'webm')
        if kind not in ('webm', 'mov', 'none'):
            fail('--clip must be webm, mov or none')
        clip = encode(job, kind, sfx)
        say(f'render: build/3d/{job["id"]}/frames{sfx}/ ({job["n"]} frames, {secs:.1f} s)' + (f', {clip.name}' if clip else ''))
        worst = max(worst, check_shot(reel, job, args))
    return worst


# ── check ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def decode_frames(paths, w, h):
    """Yield (path, rgba bytes) of each PNG, scaled down to w x h with area averaging (ffmpeg, one process per run of frames)."""
    for p in paths:
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
                           capture_output=True)
        yield p, (r.stdout if r.returncode == 0 and len(r.stdout) == w * h * 4 else None)


def decode_sequence(d, n, w, h):
    """All n frames of d/%04d.png in ONE ffmpeg run (fast path, when none is missing)."""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-start_number', '0', '-i', str(d / '%04d.png'), '-frames:v', str(n),
                        '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], capture_output=True)
    size = w * h * 4
    data = r.stdout or b''
    return [data[i * size:(i + 1) * size] if len(data) >= (i + 1) * size else None for i in range(n)]


VIS = bytes(1 if i > VISIBLE_A else 0 for i in range(256))
SOL = bytes(1 if i >= SOLID_A else 0 for i in range(256))


def frame_stats(buf, w, h):
    """Numbers for one RGBA frame: drawn share, solid share, the solid subject's box (pixels), mean luminance of the solid subject,
    and whether the subject touches the frame edge."""
    a = buf[3::4]
    vis = a.translate(VIS).count(1) / float(w * h)
    sol_b = a.translate(SOL)
    solid = sol_b.count(1)
    if not solid:
        return {'visible': vis, 'solid': 0.0, 'box': None, 'lum': None, 'edge': False}
    rows = [y for y in range(h) if sol_b.find(1, y * w, (y + 1) * w) >= 0]
    x0 = min(sol_b.find(1, y * w, (y + 1) * w) - y * w for y in rows)
    x1 = max(sol_b.rfind(1, y * w, (y + 1) * w) - y * w for y in rows)
    y0, y1 = rows[0], rows[-1]
    edge = x0 == 0 or y0 == 0 or x1 == w - 1 or y1 == h - 1
    try:
        import numpy as np
        px = np.frombuffer(buf, np.uint8).reshape(-1, 4).astype(np.float32)
        m = px[:, 3] >= SOLID_A
        lum = float(((0.2126 * px[m, 0] + 0.7152 * px[m, 1] + 0.0722 * px[m, 2]) / 255.0).mean())
    except ImportError:
        tot, cnt = 0.0, 0
        for i in range(0, w * h, 3):
            if buf[i * 4 + 3] >= SOLID_A:
                tot += 0.2126 * buf[i * 4] + 0.7152 * buf[i * 4 + 1] + 0.0722 * buf[i * 4 + 2]
                cnt += 1
        lum = tot / cnt / 255.0 if cnt else 0.0
    return {'visible': vis, 'solid': solid / float(w * h), 'box': [x0, y0, x1, y1], 'lum': lum, 'edge': edge}


def ranges(frames):
    """[0, 1, 2, 7] -> '0-2, 7'."""
    out, run = [], []
    for f in sorted(frames):
        if run and f == run[-1] + 1:
            run.append(f)
        else:
            if run:
                out.append(f'{run[0]}-{run[-1]}' if len(run) > 1 else str(run[0]))
            run = [f]
    if run:
        out.append(f'{run[0]}-{run[-1]}' if len(run) > 1 else str(run[0]))
    return ', '.join(out)


def check_shot(reel, job, args):
    sfx = sfx_of(args)
    d = job['dir']
    fdir = d / f'frames{sfx}'
    P = kitcore.read_json(d / 'params.json', None)
    b = kitcore.read_json(d / 'build.json', {}) or {}
    rows, errors, warns = [], [], []

    def row(rule, ok, msg, level='ERROR'):
        rows.append({'rule': rule, 'ok': bool(ok), 'level': 'PASS' if ok else level, 'msg': msg})
        if not ok:
            (errors if level == 'ERROR' else warns).append(f'{rule}: {msg}')

    planned = job['n']
    if not fdir.is_dir():
        row('frames', False, f'no frames{sfx}/ folder: render first (kit blender {reel.dir.name} render --shot {job["id"]})')
        return finish(reel, job, rows, errors, warns, args, {})
    names = sorted(p.name for p in fdir.glob('*.png'))
    found = [int(n[:4]) for n in names if re.fullmatch(r'\d{4}\.png', n)]
    missing = [f for f in range(planned) if f not in set(found)]
    extra = [f for f in found if f >= planned]
    stale = P is None or P.get('frames') != planned or P.get('cues') != job['P']['cues']
    row('plan', not stale, 'the frames match the plan as it is now' if not stale else
        'the words or the plan changed since this render (frames or beat frames differ): run kit blender <reel> render again')
    row('frames', len(found) - len(extra) == planned and not extra,
        f'{len(found) - len(extra)} of {planned} frames' + (f', {len(extra)} extra (frames {ranges(extra)})' if extra else ''))
    row('missing', not missing, 'none missing' if not missing else f'missing frames {ranges(missing)}')
    if not found:
        return finish(reel, job, rows, errors, warns, args, {})
    # picture numbers, on a small copy of each frame
    first = fdir / f'{min(found):04d}.png'
    try:
        probe = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(first)],
                               capture_output=True, text=True).stdout.strip().split(',')
    except FileNotFoundError:
        probe = []
    try:
        fw, fh = int(probe[0]), int(probe[1])
    except (ValueError, IndexError):
        row('decode', False, f'ffprobe cannot read {first.name} (is ffmpeg installed?)')
        return finish(reel, job, rows, errors, warns, args, {})
    k = min(1.0, 270.0 / fw)
    sw, sh = max(2, int(round(fw * k))), max(2, int(round(fh * k)))
    keep = [f for f in found if f < planned]
    if not missing and keep == list(range(planned)):
        bufs = list(zip(keep, decode_sequence(fdir, planned, sw, sh)))
    else:
        bufs = [(int(p.name[:4]), buf) for p, buf in decode_frames([fdir / f'{f:04d}.png' for f in keep], sw, sh)]
    stats = {}
    for f, buf in bufs:
        stats[f] = frame_stats(buf, sw, sh) if buf else None
    bad = [f for f, st in stats.items() if st is None]
    row('decode', not bad, 'every frame decodes' if not bad else f'frames {ranges(bad)} do not decode (broken PNG)')
    st_ok = {f: st for f, st in stats.items() if st}
    empty = [f for f, st in st_ok.items() if st['visible'] == 0]
    black = [f for f, st in st_ok.items() if st['lum'] is not None and st['lum'] < BLACK_LUM]
    dark_ok = bool((P or {}).get('params', {}).get('dark_ok'))
    dark = [f for f, st in st_ok.items() if st['lum'] is not None and BLACK_LUM <= st['lum'] < DARK_LUM]
    lums = [st['lum'] for st in st_ok.values() if st['lum'] is not None]
    row('empty', not empty, 'no empty frame' if not empty else f'nothing drawn on frames {ranges(empty)}')
    row('black', not black, 'no black frame' if not black else f'the subject is black on frames {ranges(black)} (a light is off or the camera is inside something)')
    row('dark', not dark, (f'none too dark (darkest subject mean {min(lums):.2f})' if lums else 'no subject to measure') if not dark else
        f'too dark (subject mean under {DARK_LUM}) on frames {ranges(dark)}: lift the key light or use a lighter finish'
        + (' (params dark_ok: a dark product, accepted)' if dark_ok else ''), 'WARN' if dark_ok else 'ERROR')
    band = b.get('coverage') or [COVER_MIN, BG_MAX]
    full_frames = [f for f, st in st_ok.items() if st['visible'] > band[1]]
    solids = sorted(st['solid'] for st in st_ok.values())
    med = solids[len(solids) // 2] if solids else 0.0
    row('alpha', not full_frames, (f'background transparent (most covered frame {max(st["visible"] for st in st_ok.values()) * 100:.0f} %)' if st_ok else '-')
        if not full_frames else f'over {band[1] * 100:.0f} % of the frame is drawn on frames {ranges(full_frames)}: the background is not transparent (film_transparent off?)')
    row('coverage', med >= band[0], f'subject covers {med * 100:.1f} % of the frame (median), band {band[0] * 100:.0f} to {band[1] * 100:.0f} %'
        if med >= band[0] else f'the subject covers only {med * 100:.1f} % of the frame (under {band[0] * 100:.0f} %): it is too small or missing')
    # safe area and edges, after the frames a recipe allows to enter from the edge
    eo = b.get('edge_ok')
    from_f = 0 if eo in (None, False) else (planned if eo is True else int(eo) + 1)
    late = {f: st for f, st in st_ok.items() if f >= from_f and st['box']}
    wide = args.get('cut') == 'wide'
    place = (0, 0, fw, fh) if wide else job['place']
    safe = (fw * 0.05, fh * 0.05, fw * 0.95, fh * 0.95) if wide else SAFE
    if late:
        bx0 = min(st['box'][0] for st in late.values()) / sw
        by0 = min(st['box'][1] for st in late.values()) / sh
        bx1 = (max(st['box'][2] for st in late.values()) + 1) / sw
        by1 = (max(st['box'][3] for st in late.values()) + 1) / sh
        rx0, ry0 = place[0] + bx0 * place[2], place[1] + by0 * place[3]
        rx1, ry1 = place[0] + bx1 * place[2], place[1] + by1 * place[3]
        okk = rx0 >= safe[0] - 0.5 and ry0 >= safe[1] - 0.5 and rx1 <= safe[2] + 0.5 and ry1 <= safe[3] + 0.5
        row('safe', okk, f'subject x {rx0:.0f}..{rx1:.0f}, y {ry0:.0f}..{ry1:.0f} inside the safe area (x {safe[0]:.0f}..{safe[2]:.0f}, y {safe[1]:.0f}..{safe[3]:.0f})'
            if okk else f'subject reaches x {rx0:.0f}..{rx1:.0f}, y {ry0:.0f}..{ry1:.0f}: outside the safe area (x {safe[0]:.0f}..{safe[2]:.0f}, y {safe[1]:.0f}..{safe[3]:.0f}); '
            'place it smaller (params "place") or frame it wider')
        edge = [f for f, st in late.items() if st['edge']]
        if eo is True:
            row('edges', True, 'the recipe fills the frame on purpose (edge contact allowed)')
        else:
            row('edges', not edge, 'nothing cut off by the frame edge' + (f' (after frame {from_f - 1}, where the recipe enters from the edge)' if from_f else '')
                if not edge else f'the subject touches the frame edge (cut off) on frames {ranges(edge)}')
    # beats: the keyed peak (read back from the animated scene) and the pixel peak (the subject's size) against each word's frame
    keyed = b.get('keyed_beats') or []
    series = [st_ok[f]['solid'] if f in st_ok else 0.0 for f in range(planned)]
    beat_rows, off = [], []
    for q in job['cues']:
        fr = q['frame']
        if not 0 <= fr < planned:
            beat_rows.append({**q, 'keyed': None, 'pixel_peak': None, 'delta': None})
            off.append(f'"{q["word"]}" (frame {fr} is outside the clip)')
            continue
        near = [k2 for k2 in keyed if abs(k2 - fr) <= 1]
        pk = None
        for f2 in range(max(0, fr - 2), min(planned, fr + 3)):
            left = series[f2 - 1] if f2 > 0 else -1
            right = series[f2 + 1] if f2 + 1 < planned else -1
            if series[f2] > left and series[f2] >= right:
                pk = f2 if pk is None or abs(f2 - fr) < abs(pk - fr) else pk
        delta = min((k2 - fr for k2 in near), key=abs) if near else None
        beat_rows.append({**q, 'keyed': fr + delta if delta is not None else None, 'pixel_peak': pk, 'delta': delta})
        if delta is None:
            off.append(f'"{q["word"]}" frame {fr}: no peak within 1 frame (keyed peaks {keyed})')
    if job['cues']:
        row('beats', not off, '; '.join(f'"{r["word"]}" frame {r["frame"]} (keyed {r["keyed"]}, pixels {r["pixel_peak"] if r["pixel_peak"] is not None else "-"})'
                                         for r in beat_rows) if not off else 'beat off its word: ' + '; '.join(off))
        nopix = [r['word'] for r in beat_rows if r['pixel_peak'] is None and r['keyed'] is not None]
        if nopix:
            warns.append('beats: no swell of the subject seen in the pixels within 2 frames of ' + ', '.join(f'"{w}"' for w in nopix)
                         + ' (a turn can hide it; look at those frames)')
    else:
        warns.append('beats: the shot card has no beats, so nothing lands on a word')
    meas = b.get('measured') or {}
    if meas.get('landing_frame') is not None:                     # a simulated recipe measured its own landing (liquid-splash)
        hit, land = meas.get('liquid_contact_frame'), meas['landing_frame']
        row('landing', hit is not None and abs(hit - land) <= 1, f'the simulation lands on frame {hit} for beat frame {land}'
            if hit is not None and abs(hit - land) <= 1 else f'the simulation lands on frame {hit}, not the beat frame {land}: the physics '
            'missed after its corrections (a beat too early for a fall, or a subject too tall); move the beat or accept it', 'WARN')
    extra_info = {'frame_size': [fw, fh], 'measured_at': [sw, sh], 'beats': beat_rows, 'darkest': min(lums) if lums else None,
                  'subject_median': med, 'keyed_beats': keyed, 'series': [round(x, 4) for x in series]}
    return finish(reel, job, rows, errors, warns, args, extra_info)


def finish(reel, job, rows, errors, warns, args, extra):
    sfx = sfx_of(args)
    result = 'FAIL' if errors else 'PASS'
    rep = {'result': result, 'ok': not errors, 'shot': job['id'], 'recipe': job['P']['recipe'], 'fps': job['fps'], 'frames_planned': job['n'],
           'cut': args.get('cut') or 'vertical', 'clip_start': job['cue_doc']['clip_start'], 'rows': rows, 'errors': errors, 'warnings': warns,
           **extra, 'checked_at': time.strftime('%Y-%m-%dT%H:%M:%S')}
    job['dir'].mkdir(parents=True, exist_ok=True)
    (job['dir'] / f'report{sfx}.json').write_text(json.dumps(rep, indent=1), encoding='utf-8')
    if args.get('json'):
        say(json.dumps(rep, indent=1))
    else:
        say(f'blender check: {reel.dir.name}, shot {job["id"]} ({job["P"]["recipe"]}{", wide cut" if sfx else ""}), {job["n"]} frames at {job["fps"]} fps')
        for r in rows:
            say(f'  {r["level"]:<5} {r["rule"]:<9} {r["msg"]}')
        for w in warns:
            say(f'  note  {w}')
        say(f'result: {result} -> build/3d/{job["id"]}/report{sfx}.json')
    return 0 if not errors else 1


def cmd_check(reel, args):
    worst = 0
    for s in reel.shots(args.get('shot')):
        job = shot_job(reel, s, args)
        worst = max(worst, check_shot(reel, job, args))
    return worst


def cmd_recipes(as_json):
    metas = [recipe_meta(r) for r in recipe_ids()]
    if as_json:
        say(json.dumps(metas, indent=1))
        return 0
    for m in metas:
        say(f'{m["id"]:<15} {m.get("name", "")}: {m.get("good_for", "")}')
    return 0


def main(argv):
    f = kitcore.Flags(argv)
    pos = f.positional()
    if pos and pos[0] == 'recipes':
        return cmd_recipes(f.on('json'))
    if len(pos) < 2 or pos[1] not in ('plan', 'clay', 'still', 'test', 'render', 'check'):
        say(__doc__)
        return 1
    reel = Reel(kitcore.resolve_reel(pos[0]))
    args = {k: f.get(k) for k in ('shot', 'recipe', 'fps', 'size', 'frame', 'cut', 'clip')}
    args.update({k: f.on(k) for k in ('json', 'no-measure', 'force')})
    if args['fps'] not in (None, True):
        try:
            args['fps'] = int(args['fps'])
        except ValueError:
            fail('--fps must be a whole number (30 is the reel rate)')
        if not 12 <= args['fps'] <= 60:
            fail('--fps must be between 12 and 60')
    if args['cut'] not in (None, 'wide', 'vertical'):
        fail('--cut must be wide (or leave it out for the vertical cut)')
    if args['cut'] == 'vertical':
        args['cut'] = None
    cmd = pos[1]
    if cmd == 'plan':
        return cmd_plan(reel, args)
    if cmd in ('clay', 'still', 'test'):
        return cmd_stage(reel, args, cmd)
    if cmd == 'render':
        return cmd_render(reel, args)
    return cmd_check(reel, args)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
