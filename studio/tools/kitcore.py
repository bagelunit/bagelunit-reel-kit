"""Shared plumbing for the kit's Python tools: where settings live, how keys are found, flags, ffmpeg helpers,
word-timing files. Every tool imports this module, so behaviour stays the same everywhere.

Settings folder: ~/.config/bagelunit-reels/ (falls back to ~/.config/susanoo-reels/, the folder used before the rename, until setup copies it over)
  config.json        saved defaults (voice, theme, brand, host, AI plan)
  elevenlabs.key     one line, the ElevenLabs API key (or the ELEVENLABS_API_KEY environment variable)
  openai.key         one line, only if you voice with OpenAI
Keys are only read, never printed.
"""
import json, os, re, subprocess, sys
from pathlib import Path

_NEW_CFG = Path.home() / '.config' / 'bagelunit-reels'
_OLD_CFG = Path.home() / '.config' / 'susanoo-reels'   # migration fallback: the folder used before the BagelUnit rename (2026-11-08)
HOME_CFG = _NEW_CFG if _NEW_CFG.is_dir() or not _OLD_CFG.is_dir() else _OLD_CFG
KIT_ROOT = Path(__file__).resolve().parent.parent          # the studio/ folder

KEY_ENV = {'elevenlabs': 'ELEVENLABS_API_KEY', 'openai': 'OPENAI_API_KEY'}

VOICE_DEFAULTS = {'provider': 'elevenlabs', 'model': 'eleven_v4', 'speed': 1.05, 'gap': 0.28,
                  'stability': 0.45, 'similarity': 0.8, 'style': 0.2}


class Flags:
    """argv reader: positional args plus --name value / --switch."""
    def __init__(self, argv=None):
        self.argv = list(sys.argv[1:] if argv is None else argv)

    def get(self, name, fallback=None):
        tag = '--' + name
        if tag not in self.argv:
            return fallback
        i = self.argv.index(tag)
        nxt = self.argv[i + 1] if i + 1 < len(self.argv) else None
        return nxt if nxt is not None and not nxt.startswith('--') else True

    def on(self, name):
        return ('--' + name) in self.argv

    def positional(self):
        out, skip = [], False
        for i, a in enumerate(self.argv):
            if skip:
                skip = False
                continue
            if a.startswith('--'):
                nxt = self.argv[i + 1] if i + 1 < len(self.argv) else None
                skip = nxt is not None and not nxt.startswith('--')
                continue
            out.append(a)
        return out


def fail(tool, msg):
    sys.exit(f'{tool}: {msg}')


def read_json(path, fallback=None):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return fallback


def saved_settings():
    return read_json(HOME_CFG / 'config.json', {}) or {}


def store_settings(data):
    HOME_CFG.mkdir(parents=True, exist_ok=True)
    (HOME_CFG / 'config.json').write_text(json.dumps(data, indent=2), encoding='utf-8')


def api_key(provider, tool='kit'):
    env = KEY_ENV[provider]
    if os.environ.get(env):
        return os.environ[env].strip()
    for candidate in (HOME_CFG / f'{provider}.key', Path.home() / '.config' / provider / 'key'):
        if candidate.is_file():
            return candidate.read_text(encoding='utf-8').strip()
    fail(tool, f'no {provider} API key found. Set {env}, or save the key as one line in {HOME_CFG / (provider + ".key")} (see SETUP.md).')


def has_key(provider):
    return bool(os.environ.get(KEY_ENV[provider])) or (HOME_CFG / f'{provider}.key').is_file() \
        or (Path.home() / '.config' / provider / 'key').is_file()


def key_ready(provider):
    """True when a non-empty key is saved for the provider (environment variable or key file). Reads the key only to see that it is
    not blank (an empty elevenlabs.key is what setup leaves for the user to fill in); it is never printed or returned."""
    if (os.environ.get(KEY_ENV[provider]) or '').strip():
        return True
    for candidate in (HOME_CFG / f'{provider}.key', Path.home() / '.config' / provider / 'key'):
        try:
            if candidate.is_file() and candidate.read_text(encoding='utf-8').strip():
                return True
        except OSError:
            pass
    return False


def reel_settings(project):
    return read_json(Path(project) / 'reel.json', {}) or {}


def reel_seconds(project, default=45.0):
    """How long this reel is meant to run: reel.json "seconds" when it is a number from 5 to 180, else the default (45). The script lint and
    the script score judge pace and length against it, so a 15 s reel is not judged as a 45 s one."""
    v = reel_settings(project).get('seconds')
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and 5 <= v <= 180 else float(default)


# the brand's own voice choices (brand/brand.json "voice"): which provider, the built-in voice's settings, a user-supplied command
BRAND_VOICE_KEYS = ('provider', 'command', 'local_engine', 'local_voice', 'local_rate', 'local_model', 'chunk_chars', 'timings',
                    'speed', 'gap', 'voice_id', 'voice_name', 'model')   # speed, gap, voice_id, voice_name, model: the brand's tempo and voice, found ignored on the first one-line run
OWN_PROVIDERS = ('local', 'command', 'auto')


def brand_voice(project):
    """The voice choices a brand folder's brand.json holds (only BRAND_VOICE_KEYS, only non-empty), or {} outside a brand folder."""
    root = brand_root(project)
    cfg = read_json(root / 'brand' / 'brand.json', {}) if root else {}
    voice = (cfg or {}).get('voice') if isinstance(cfg, dict) else None
    return {k: v for k, v in (voice or {}).items() if k in BRAND_VOICE_KEYS and v not in ('', None)} if isinstance(voice, dict) else {}


def voice_settings(project):
    """Voice options, lowest priority first: built-in defaults < saved config < the brand's brand.json "voice" < the reel's own
    reel.json. The reel's "elevenlabs" is what the kit copies from the template, so it does not override a brand that chose
    its own provider (local, command or auto); a CLI --provider does."""
    opts = dict(VOICE_DEFAULTS)
    opts.update(saved_settings().get('voice') or {})
    brand = brand_voice(project)
    opts.update(brand)
    reel = reel_settings(project)
    opts.update(reel.get('voice') or {})
    if brand.get('provider') in OWN_PROVIDERS and (reel.get('voice') or {}).get('provider') in (None, '', 'elevenlabs'):
        opts['provider'] = brand['provider']
    if reel.get('language') and not (reel.get('voice') or {}).get('language'):
        opts['language'] = reel['language']               # the reel's language also sets the voice accent
    return opts


def media_length(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                         capture_output=True, text=True).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return 0.0


def ffmpeg(args, tool='kit', **kw):
    done = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *args], capture_output=True, text=True, **kw)
    if done.returncode != 0:
        fail(tool, 'ffmpeg failed: ' + (done.stderr or '').strip()[-700:])
    return done


def pcm(path, rate, extra=()):
    """Decode any audio/video to mono float32 samples at `rate`."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', *extra, '-i', str(path), '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-'],
                         capture_output=True).stdout
    import numpy as np
    return np.frombuffer(raw, np.float32).astype(np.float64)


def grey_frames(path, w, h, fps=10):
    """Decode a video to grey frames (n, h, w) as float32, `fps` per second."""
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-vf', f'fps={fps},scale={w}:{h},format=gray', '-f', 'rawvideo', '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32)


def load_words(project):
    return read_json(Path(project) / 'build' / 'words.json', []) or []


def write_words(project, words):
    """build/words.json ([{w, s, e}] on the final audio clock) plus the readable build/word_index.txt."""
    build = Path(project) / 'build'
    build.mkdir(parents=True, exist_ok=True)
    (build / 'words.json').write_text(json.dumps(words, ensure_ascii=False, indent=0), encoding='utf-8')
    rows = [f"{n:4d} {w['s']:7.2f} {w['e']:7.2f}  {w['w']}" for n, w in enumerate(words)]
    (build / 'word_index.txt').write_text('\n'.join(rows), encoding='utf-8')


def spoken_between(words, a, b, limit=70):
    return ' '.join(w['w'] for w in words if a - 0.05 <= w['s'] < b)[:limit]


QUOTES = str.maketrans({'“': None, '”': None, '"': None, '’': "'"})


def tidy_word(text):
    return text.translate(QUOTES)


def whisper_model(opts):
    """The ggml model whisper.cpp would use (opts["whisper_model"], then the kit's own folder, then the usual cache), or None."""
    models = [Path(opts['whisper_model']) if opts.get('whisper_model') else None, HOME_CFG / 'ggml-base.bin',
              Path.home() / '.cache/whisper-cpp/ggml-base.bin', Path.home() / '.cache/whisper-cpp/ggml-base.en.bin']
    return next((m for m in models if m and m.is_file()), None)


def whisper_available(opts):
    """Is a local word-timing step installed (whisper.cpp with a model, or faster-whisper)? The environment variable
    BAGELUNIT_VOICE_TIMINGS=estimated says no on purpose (a test, or a user who does not want Whisper run)."""
    import importlib.util, shutil
    if os.environ.get('BAGELUNIT_VOICE_TIMINGS') == 'estimated':
        return False
    if shutil.which('whisper-cli') and whisper_model(opts):
        return True
    try:
        return importlib.util.find_spec('faster_whisper') is not None
    except (ImportError, ValueError):
        return False


def whisper_words(audio, opts):
    """Word timings for any audio file: whisper.cpp (whisper-cli + a ggml model) if present, else faster-whisper."""
    import shutil
    audio = Path(audio)
    wav16 = audio.parent / 'w16.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(audio), '-ar', '16000', '-ac', '1', str(wav16)], check=True)
    lang = opts.get('language') or 'auto'
    cli = shutil.which('whisper-cli')
    model = whisper_model(opts)
    if cli and model:
        stem = audio.parent / 'whisper'
        subprocess.run([cli, '-m', str(model), '-f', str(wav16), '-ml', '1', '-sow', '-oj', '-l', lang, '-of', str(stem)],
                       capture_output=True, check=True)
        parts = json.loads(Path(str(stem) + '.json').read_text(encoding='utf-8'))['transcription']
        return [[p['text'].strip(), p['offsets']['from'] / 1000, p['offsets']['to'] / 1000] for p in parts if p['text'].strip()]
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit('words: word timings need Whisper. Install it with  pip3 install faster-whisper  (or brew install whisper-cpp). See SETUP.md.')
    segments, _ = WhisperModel('base', device='cpu', compute_type='int8').transcribe(
        str(wav16), word_timestamps=True, language=None if lang == 'auto' else lang)
    return [[w.word.strip(), w.start, w.end] for seg in segments for w in seg.words if w.word.strip()]


CJK_CHAR = re.compile(r'[぀-ヿ㐀-鿿가-힯]')


# ── where a reel folder is (same rules as the template's publisher/scripts/reels.mjs) ─────────────────────────────────
REEL_MARKERS = ('reel.json', 'approvals.md', 'script.txt', 'STORYBOARD.md')


def is_date_folder_name(n):
    return bool(re.fullmatch(r'\d{4}', n) or re.fullmatch(r'\d{2} [A-Za-z]+', n) or re.fullmatch(r'[A-Za-z]+ \d{1,2}', n))


def list_reels(brand):
    """Every reel folder under <brand>/reels: reels/<slug> or the dated reels/2026/11 November/November 12/<slug>.
    Returns [(slug, Path)] sorted by path. Folders starting with _ or . are skipped; a reel folder is not searched inside."""
    base, out = Path(brand) / 'reels', []

    def walk(d, depth):
        try:
            entries = sorted(d.iterdir())
        except OSError:
            return
        for e in entries:
            if not e.is_dir() or e.name.startswith(('_', '.')):
                continue
            if depth < 4 and is_date_folder_name(e.name) and not any((e / m).exists() for m in REEL_MARKERS):
                walk(e, depth + 1)
            else:
                out.append((e.name, e))
    if base.is_dir():
        walk(base, 0)
    return sorted(out, key=lambda t: t[1].relative_to(base).as_posix())


def find_reel(brand, slug):
    """The folder of the reel called slug (a slug, reels/<slug> or a dated path all work), or None."""
    s = [p for p in str(slug).replace('\\', '/').replace('`', '').split('/') if p.strip()]
    s = s[-1].strip() if s else ''
    if not s or s.startswith(('_', '.')):
        return None
    flat = Path(brand) / 'reels' / s
    if flat.is_dir():
        return flat
    hits = [p for n, p in list_reels(brand) if n == s]
    return hits[-1] if hits else None


def resolve_reel(arg, cwd=None):
    """What a person typed for a reel (a folder, reels/<slug>, or just the slug) -> its folder. A path that exists is used as
    it is; otherwise the slug is looked up in the nearest brand folder above the current folder, in reels/<slug> or in the
    dated folders. Falls back to the path as typed, so the tool's own "not a reel" message still shows what was typed."""
    base = Path(cwd) if cwd else Path.cwd()
    typed = (base / str(arg)).expanduser().resolve()
    if typed.is_dir():
        return typed
    for d in [base.resolve(), *base.resolve().parents]:
        if (d / 'brand' / 'brand.json').is_file():
            return (find_reel(d, arg) or typed).resolve()
    return typed


def resolve_in_reel(arg, cwd=None):
    """Like resolve_reel, for a file inside a reel (reels/<slug>/script.txt): the reel part is looked up when the path as typed
    does not exist."""
    base = Path(cwd) if cwd else Path.cwd()
    typed = (base / str(arg)).expanduser()
    if typed.exists():
        return typed
    return resolve_reel(typed.parent, cwd) / typed.name if str(typed.parent) not in ('', '.') else typed


def brand_root(path):
    """The brand folder above a reel or folder (the nearest one holding brand/brand.json), or None when there is none (the engine
    on its own, a bare test folder). Unlike brand_of it never guesses."""
    p = Path(path).resolve()
    return next((d for d in [p, *p.parents] if (d / 'brand' / 'brand.json').is_file()), None)


def brand_of(project):
    """The brand folder a reel sits in: the nearest folder above it holding brand/brand.json (as findBrand does in the dashboard
    scripts), so a reel in reels/<slug> and one in reels/2026/11 November/November 12/<slug> both find brand/facts.md. Falls back
    to two folders up (the flat layout) when no brand.json is found, so a bare test folder still works."""
    p = Path(project).resolve()
    for d in p.parents:
        if (d / 'brand' / 'brand.json').is_file():
            return d
    return p.parent.parent


# ── calm scene styles (Susanoo Studio, owner 2026-11-13) ─────────────────────────────────────────────────────────────────
# Slow by design (long camera moves, no slams). `kit pace` measures them but does not hold them to the busy bar, and
# /reel-review scores "Movement on the words" and "Pace and variety" against the calm bar for them. Add a style here only
# on the owner's say-so.
CALM_STYLES = {'deep-zoom'}


def is_calm(style):
    return str(style or '') in CALM_STYLES


# ── the score bar (owner rule 2026-11-11, bar lowered to 80 by the owner on 2026-12-03): anything scored must reach 80 or more, or it is redone and rechecked ──
MIN_SCORE = 80


def review_score(line):
    """The score in a /reel-review verdict line, on a 0 to 100 scale, or None. Reads "(92/100; ..." and the older "(4.3/5; ..."
    (4 out of 5 is 80)."""
    m = re.search(r'\((\d+(?:\.\d+)?)\s*/\s*(100|5)\b', str(line or ''))
    if not m:
        return None
    n, top = float(m.group(1)), int(m.group(2))
    return round(n * 100 / top, 1)


def spoken_hash(script_path):
    """A fingerprint of the spoken words of script.txt (notes removed, whitespace and case ignored), 12 hex characters, or None.
    A script review belongs to one text: the Gate A line carries this hash and Gate A refuses a review of other words."""
    import hashlib
    try:
        raw = Path(script_path).read_text(encoding='utf-8')
    except OSError:
        return None
    lines = [l.strip() for l in raw.splitlines() if l.strip() and not l.strip().startswith(('#', '//', '['))]
    try:                      # voice direction markers (*stress*, {pause 0.3}...) are not words: a direction-only change keeps the same fingerprint
        import direction
        lines = [direction.clean_line(l) for l in lines]
    except ImportError:
        pass
    return hashlib.sha256(re.sub(r'\s+', ' ', ' '.join(lines)).strip().lower().encode()).hexdigest()[:12]


def file_sha256(path):
    """The full SHA-256 of a file, as hex. Gate C, kit qa (build/qa.json "sha256") and the "[video <first 12>]" of a Review line
    all use this one fingerprint, so each names the exact file it saw."""
    import hashlib
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def newest_out(project):
    """The newest out/*.mp4 of a reel (the file Gate C approves), or None. Temporary files (*.tmp.*) are left out."""
    out = Path(project) / 'out'
    outs = [f for f in out.glob('*.mp4') if '.tmp.' not in f.name] if out.is_dir() else []
    return max(outs, key=lambda f: f.stat().st_mtime) if outs else None


def gate_a_problem(project):
    """Why voice credits may not be spent yet, or None. In a brand folder (one with brand/brand.json above the reel) the voice
    is paid for only after Gate A, and for the words that were approved: approvals.md needs a recorded Gate A line, and when a
    "Script review: ... [script <fingerprint>]" line exists its fingerprint must match script.txt as it is now. Outside a brand
    folder (the engine on its own) nothing is required."""
    p = Path(project).resolve()
    root = next((d for d in p.parents if (d / 'brand' / 'brand.json').is_file()), None)
    if root is None:
        return None
    try:
        text = (p / 'approvals.md').read_text(encoding='utf-8')
    except OSError:
        text = ''
    if not re.search(r'Gate A \(script\) approved', text):
        return 'Gate A (the script) is not recorded in approvals.md yet, and no voice credits are spent before it.'
    lines = re.findall(r'^\s*(?:[-*]\s*)?Script review:.*$', text, re.M)
    m = re.search(r'\[script ([0-9a-f]{12})\]', lines[-1]) if lines else None
    if m and m.group(1) != spoken_hash(p / 'script.txt'):
        return 'script.txt changed after Gate A (its review was for other words): run /script-score and record Gate A again.'
    return None


# ── placements (owner 2026-12-02): 9:16 is the stage, 4:5 and 1:1 are crops of the finished picture ───────────────────────
# One table for Python and JavaScript: studio/aspects.json (tools/aspects.mjs reads the same file). A reel lists its placements in
# reel.json "placements" (default ["9:16"]); with more than one, every tool that uses the safe area takes safe_box(project), the
# intersection of the text areas of every placement, so each shot survives every crop. With no "placements" (or only "9:16") every
# helper below returns the kit's one safe zone, x 60..960, y 250..1620, exactly as before. studio/playbook/placements.md.
_ASPECTS_FALLBACK = {      # used only when aspects.json cannot be read: the 9:16 stage alone, so a broken file never changes a reel
    'frame': {'w': 1080, 'h': 1920}, 'default': ['9:16'], 'order': ['9:16'],
    'zones': {'top': [250, 700], 'middle': [700, 1250], 'lower': [1250, 1620], 'full': [250, 1620]},
    'placements': {'9:16': {'tag': '9x16', 'name': 'full screen', 'size': [1080, 1920], 'crop': {'x': 0, 'y': 0, 'w': 1080, 'h': 1920},
                            'margin': {'top': 250, 'bottom': 300, 'left': 60, 'right': 120}}},
}
_ASPECTS = None


def aspects():
    """The placement table (studio/aspects.json), read once."""
    global _ASPECTS
    if _ASPECTS is None:
        data = read_json(KIT_ROOT / 'aspects.json', None)
        ok = isinstance(data, dict) and isinstance(data.get('placements'), dict) and '9:16' in data['placements'] \
            and isinstance(data.get('zones'), dict) and isinstance(data.get('frame'), dict)
        _ASPECTS = data if ok else _ASPECTS_FALLBACK
    return _ASPECTS


def placement_ids():
    return [p for p in aspects()['order'] if p in aspects()['placements']]


def placement_info(pid):
    return aspects()['placements'].get(pid)


def placement_tag(pid):
    p = placement_info(pid)
    return p['tag'] if p else str(pid).replace(':', 'x')


def normalise_placement(v):
    """'4:5', '4x5', '1:1', '1x1', '9:16' -> the id, or None."""
    s = str(v if v is not None else '').strip().lower().replace('x', ':', 1)
    return s if s in placement_ids() else None


def _cfg_of(project):
    return project if isinstance(project, dict) else reel_settings(project)


def placements(project):
    """The placements a reel is delivered in, in the kit's order, always starting with 9:16 (the main final): reel.json "placements"
    (default ["9:16"]). project is a reel folder or its reel.json as a dict. Unknown ids are left out (unknown_placements names them)."""
    raw = _cfg_of(project).get('placements')
    want = {normalise_placement(p) for p in raw} if isinstance(raw, list) else set()
    return ['9:16'] + [p for p in placement_ids() if p != '9:16' and p in want]


def unknown_placements(project):
    raw = _cfg_of(project).get('placements')
    return [str(p) for p in raw if not normalise_placement(p)] if isinstance(raw, list) else []


def multi_placement(project):
    return len(placements(project)) > 1


def text_area(pid):
    """(x0, y0, x1, y1): where text may sit for one placement, in 9:16 frame pixels (its crop minus its margins)."""
    p = placement_info(pid)
    if not p:
        raise ValueError(f'no placement "{pid}" (the kit has {", ".join(placement_ids())})')
    c, m = p['crop'], p['margin']
    return (c['x'] + m['left'], c['y'] + m['top'], c['x'] + c['w'] - m['right'], c['y'] + c['h'] - m['bottom'])


def safe_box(project=None, ids=None):
    """(x0, y0, x1, y1): the intersection of the text areas of the reel's placements (or of `ids`), 9:16 always included, in 9:16
    frame pixels. One placement (the default): (60, 250, 960, 1620), the kit's one safe zone."""
    ids = list(ids) if ids is not None else (placements(project) if project is not None else ['9:16'])
    if '9:16' not in ids:
        ids = ['9:16'] + ids
    boxes = [text_area(p) for p in ids]
    return (max(b[0] for b in boxes), max(b[1] for b in boxes), min(b[2] for b in boxes), min(b[3] for b in boxes))


def safe_margins(project=None, ids=None):
    """The safe box as margins of the 1080x1920 frame: {top, bottom, left, right} (the shape of qa.py's SAFE)."""
    x0, y0, x1, y1 = safe_box(project, ids)
    f = aspects()['frame']
    return dict(top=y0, bottom=f['h'] - y1, left=x0, right=f['w'] - x1)


def zone_bands(project=None, ids=None):
    """{top: (y0, y1), middle, lower, full}: the visual plan's zones mapped onto the safe box, each keeping its share of the 9:16
    safe height. One placement: top 250..700, middle 700..1250, lower 1250..1620, full 250..1620, as always."""
    import math
    base = text_area('9:16')
    _, y0, _, y1 = safe_box(project, ids)
    span = base[3] - base[1]

    def m(v):
        return int(math.floor(y0 + (v - base[1]) * (y1 - y0) / span + 0.5))
    return {z: (m(a), m(b)) for z, (a, b) in aspects()['zones'].items()}

