#!/usr/bin/env python3
"""direction.py · how the script is spoken: stressed words, pauses, pace and how names sound, written inside script.txt.

  python3 tools/direction.py <reel>              every marker found, any problem, and the text each voice would get
  python3 tools/direction.py <reel> --check      the same; exits 1 when a marker is broken (an ERROR)
  python3 tools/direction.py <reel> --json       the same as JSON

The markup goes inside the spoken lines of script.txt (notes on their own lines starting with #, // or [ are never spoken):
  *word*                       stress this word (about one per sentence; one pair may hold two or three words)
  {pause 0.3}                  a deliberate pause after the word before it, in seconds (0.1 to 1.5); {beat} is {pause 0.5}
  {slow}words{/slow}           these words a little slower (x0.85; {slow 0.8} sets it, 0.7 to 0.95)
  {fast}words{/fast}           a little faster (x1.12; {fast 1.2} sets it, 1.05 to 1.25)
  {say "BAY-gul"}Bagel{/say}   how the voice says the words inside; captions and words.json keep the written words.
                               In slashes ("/ˈbeɪɡəl/") it is IPA, read only by ElevenLabs eleven_v4 (others say the written word).
  A pronunciation map does the same for every match, whole words, any case: reel.json "pronounce" (or "voice": {"pronounce"})
  over brand/brand.json "voice": {"pronounce"} or the older "pronunciation", for example {"BagelUnit": "Bagel Unit"}.
Anything else in single braces is not a marker: the voice reads it as written, and --check reports it.

What each voice gets (an unsupported marker is dropped and named in build/voice_source.json "direction"):
  ElevenLabs eleven_v3 / eleven_v4 / unknown models: stress in CAPITALS (words of 3+ letters), "..." where a pause goes;
    eleven_multilingual_v2 / flash_v2 / flash_v2_5 / turbo_v2(_5): CAPITALS and <break time="0.3s" />; IPA on eleven_v4 only.
  OpenAI: stressed words named in the request's instructions (gpt-4o-mini-tts and other gpt- voices), "..." for pauses.
  Built-in voice: macOS say [[emph +]], [[slnc 300]] and [[rate N]] (pace done by the engine); espeak-ng SSML <emphasis>,
    <break>, <prosody rate>; piper and Windows SAPI: a comma where a pause goes, stress dropped.
  Your own command: the words as they should sound in {text_file}, and with a {direction_file} placeholder a JSON file per
    piece with every word's stress, pause, pace and pronunciation plus a generic SSML version.
  Every voice: tools/voice.py makes each pause exactly as long as written (it trims or pads the silence after the take) and,
    unless the engine did it, applies {slow}/{fast} by stretching those words' audio. words.json always lists the written words.

Gate A and the credit guard: the Gate A script fingerprint (spoken_hash) is taken on the CLEAN words, so changing only the
direction never asks for a new script review. The credit guard hashes the text actually sent to a paid voice, so a direction
change is a new take (it is paid for, on purpose). A script with no markup is sent exactly as before.
"""
import hashlib, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kitcore import CJK_CHAR, read_json, brand_root, reel_settings
import localvoice

TOOL = 'direction'
PAUSE_MIN, PAUSE_MAX, PAUSE_DEFAULT, BEAT = 0.1, 1.5, 0.3, 0.5
PACE = {'slow': (0.85, 0.7, 0.95), 'fast': (1.12, 1.05, 1.25)}         # default, lowest, highest
NOTE_START = ('#', '//', '[')
TOKEN = re.compile(r'(?<!\{)\{(/?)([a-z][a-z_-]*)((?:\s[^{}\n]*)?)\}(?!\})')
STRESS = re.compile(r'(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])')
SAY_ARG = re.compile(r'\s+["“]([^"”{}]*)["”]\s*')
PAUSE_ARG = re.compile(r'\s*(\d+(?:\.\d+)?|\.\d+)\s*s?\s*')
IPA = re.compile(r'^/[^/]+/$')
KNOWN = ('pause', 'beat', 'slow', 'fast', 'say')
STOP_WORDS = {'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'is', 'are', 'was', 'were', 'be',
              'it', 'its', 'this', 'that', 'i', 'you', 'we', 'they', 'he', 'she', 'my', 'your', 'our', 'so', 'as', 'by', 'if', 'then',
              'than', 'from', 'up', 'do', 'just'}
CAPS_RISK = {'who', 'its', 'sun', 'cat', 'car', 'ram', 'sat', 'mon', 'apt', 'gov', 'pin', 'tan', 'cos', 'max', 'min'}   # read as acronyms
BREAK_MODELS = ('eleven_multilingual_v2', 'eleven_flash_v2', 'eleven_turbo_v2', 'eleven_monolingual_v1', 'eleven_english')
SAY_RATE = 185


# ── reading the markup ───────────────────────────────────────────────────────────────────────────────────────────────────
def spoken_lines(raw):
    """The lines of script.txt the voice speaks: not empty, not a note (# // or [ at the start)."""
    return [l.strip() for l in str(raw).splitlines() if l.strip() and not l.strip().startswith(NOTE_START)]


def plain_text(raw):
    """The text a script WITHOUT markup is spoken as: the spoken lines, whitespace collapsed."""
    return re.sub(r'\s+', ' ', ' '.join(spoken_lines(raw))).strip()


class Plan:
    """A parsed script: the clean text (markers removed, written words kept), its words with their direction, and what
    was found. words[i] = {"w", "start", "end", "stress", "pace", "say", "pause"}; units group the words one {say} covers."""

    def __init__(self):
        self.clean, self.words, self.units = '', [], []
        self.markers, self.problems = [], []
        self.spans = {}            # say span id -> {"spoken", "source", "line", "written"}
        self.paces = {}            # pace span id -> {"kind", "factor", "line"}
        self.directed = False
        self.map_hits = 0
        self.say_of = []           # per character of clean: the {say} span id it is in, or None

    def problem(self, level, msg):
        self.problems.append({'level': level, 'msg': msg})


def _split_words(clean):
    """[text, start, end] for each word of the clean text, exactly as localvoice.script_words splits it (whitespace ends a
    word, a CJK character is a word, punctuation on its own joins the word before); start/end are offsets in clean."""
    raw, cur = [], None
    for i, ch in enumerate(clean):
        cjk = bool(CJK_CHAR.match(ch))
        if ch.isspace() or cjk:
            if cur is not None:
                raw.append([cur, i])
                cur = None
            if cjk:
                raw.append([i, i + 1])
        elif cur is None:
            cur = i
    if cur is not None:
        raw.append([cur, len(clean)])
    out = []
    for a, b in raw:
        if out and re.fullmatch(r'[^\w]+', clean[a:b]):
            out[-1][0] += clean[a:b]
            out[-1][2] = b
        else:
            out.append([clean[a:b], a, b])
    return out


def parse(raw, pronounce=None):
    """Read script.txt's text (notes are skipped). pronounce = [(written, spoken, source)] from the maps (see pronounce_map)."""
    plan = Plan()
    chars, stress, pace_of, say_of = [], [], [], []
    pauses = []                                              # (offset in clean, seconds, line)
    state = {'pace': None, 'say': None}
    counter = [0]

    def put(ch, st=False):
        if ch.isspace():
            if not chars or chars[-1] == ' ':
                return
            ch = ' '
        chars.append(ch)
        stress.append(st)
        pace_of.append(state['pace'])
        say_of.append(state['say'])

    def put_text(seg, n):
        at = 0
        for m in STRESS.finditer(seg):
            for ch in seg[at:m.start()]:
                put(ch)
            for ch in m.group(1):
                put(ch, True)
            words = len(m.group(1).split())
            plan.markers.append({'kind': 'stress', 'line': n, 'text': m.group(1)})
            if words > 3:
                plan.problem('warn', f'line {n}: *{m.group(1)}* stresses {words} words; stress one word, two or three at most')
            at = m.end()
        rest = seg[at:]
        for ch in rest:
            put(ch)
        stray = len(re.findall(r'\*', re.sub(STRESS, '', seg)))
        if stray:
            plan.problem('warn', f'line {n}: a lone * (stress needs a pair, *word*, with no space inside the stars); the voice gets it as written')

    def new_id():
        counter[0] += 1
        return counter[0]

    for n, line in enumerate(_numbered(raw), 1):
        if line is None:
            continue
        if chars:
            put(' ')
        at = 0
        for m in TOKEN.finditer(line):
            put_text(line[at:m.start()], n)
            at = m.end()
            close, name, arg = m.group(1) == '/', m.group(2), m.group(3) or ''
            if name not in KNOWN:
                plan.problem('error', f'line {n}: {m.group(0)} is not a direction marker (pause, beat, slow, fast, say); the voice reads it as written')
                for ch in m.group(0):
                    put(ch)
                continue
            plan.directed = True
            entry = {'kind': name if not close else '/' + name, 'line': n, 'text': m.group(0)}
            plan.markers.append(entry)
            if name in ('pause', 'beat'):
                if close:
                    plan.problem('error', f'line {n}: {m.group(0)} closes nothing (a pause is one marker)')
                    continue
                if name == 'beat':
                    if arg.strip():
                        plan.problem('warn', f'line {n}: {{beat}} takes no number (it is {BEAT} s); use {{pause N}} for another length')
                    secs = BEAT
                elif not arg.strip():
                    secs = PAUSE_DEFAULT
                else:
                    pm = PAUSE_ARG.fullmatch(arg)
                    if not pm:
                        plan.problem('error', f'line {n}: {m.group(0)} needs seconds, for example {{pause 0.3}}; ignored')
                        continue
                    secs = float(pm.group(1))
                    if secs < PAUSE_MIN or secs > PAUSE_MAX:
                        plan.problem('warn', f'line {n}: {m.group(0)} is outside {PAUSE_MIN} to {PAUSE_MAX} s; using {min(PAUSE_MAX, max(PAUSE_MIN, secs))}')
                        secs = min(PAUSE_MAX, max(PAUSE_MIN, secs))
                secs = round(round(secs / 0.05) * 0.05, 2)
                entry['seconds'] = secs
                pauses.append((len(chars), secs, n))
            elif name in ('slow', 'fast'):
                if close:
                    if state['pace'] is not None and plan.paces[state['pace']]['kind'] == name:
                        plan.paces[state['pace']]['closed'] = True
                        state['pace'] = None
                    else:
                        plan.problem('error', f'line {n}: {m.group(0)} closes nothing')
                    continue
                default, lo, hi = PACE[name]
                factor = default
                if arg.strip():
                    try:
                        factor = float(arg.strip())
                    except ValueError:
                        plan.problem('error', f'line {n}: {m.group(0)}: the speed must be a number, for example {{{name} {default}}}; using {default}')
                    if factor < lo or factor > hi:
                        plan.problem('warn', f'line {n}: {m.group(0)}: {name} goes from {lo} to {hi}; using {min(hi, max(lo, factor))}')
                        factor = min(hi, max(lo, factor))
                if state['pace'] is not None:
                    plan.problem('error', f'line {n}: {m.group(0)} opens inside another {{{plan.paces[state["pace"]]["kind"]}}}; close the first one before')
                    plan.paces[state['pace']]['closed'] = True
                sid = new_id()
                plan.paces[sid] = {'kind': name, 'factor': round(factor, 3), 'line': n, 'closed': False}
                entry['factor'] = round(factor, 3)
                state['pace'] = sid
            else:                                           # say
                if close:
                    if state['say'] is not None:
                        plan.spans[state['say']]['closed'] = True
                        state['say'] = None
                    else:
                        plan.problem('error', f'line {n}: {{/say}} closes nothing')
                    continue
                sm = SAY_ARG.fullmatch(arg)
                spoken = sm.group(1).strip() if sm else ''
                if state['say'] is not None:
                    plan.problem('error', f'line {n}: {m.group(0)} opens inside another {{say}}; ignored')
                    continue
                if not spoken:
                    plan.problem('error', f'line {n}: {m.group(0)} needs the sound in double quotes, for example {{say "BAY-gul"}}Bagel{{/say}}')
                sid = new_id()
                plan.spans[sid] = {'spoken': spoken, 'source': 'script', 'line': n, 'closed': False}
                entry['spoken'] = spoken
                state['say'] = sid
        put_text(line[at:], n)
    for sid, sp in plan.paces.items():
        if not sp['closed']:
            plan.problem('error', f'line {sp["line"]}: {{{sp["kind"]}}} is never closed with {{/{sp["kind"]}}}; ignored')
    for sid, sp in plan.spans.items():
        if not sp['closed']:
            plan.problem('error', f'line {sp["line"]}: {{say "{sp["spoken"]}"}} is never closed with {{/say}}; the written words are spoken')
    if chars and chars[-1] == ' ':
        for arr in (chars, stress, pace_of, say_of):
            arr.pop()
    plan.clean = ''.join(chars)
    good_say = {sid for sid, sp in plan.spans.items() if sp['closed'] and sp['spoken']}
    good_pace = {sid for sid, sp in plan.paces.items() if sp['closed']}
    say_of = [s if s in good_say else None for s in say_of]
    pace_of = [p if p in good_pace else None for p in pace_of]
    for sid in good_say:
        plan.spans[sid]['written'] = ''.join(c for c, s in zip(chars, say_of) if s == sid).strip()
        if plan.spans[sid]['written'].lower() == plan.spans[sid]['spoken'].lower():
            plan.problem('warn', f'line {plan.spans[sid]["line"]}: {{say "{plan.spans[sid]["spoken"]}"}} is the same as the written words; it changes nothing')

    # the pronunciation maps: each whole-word match not already inside a {say} becomes one
    hits = 0
    for written, spoken, source in sorted(pronounce or [], key=lambda t: -len(t[0])):
        if not written.strip() or not str(spoken).strip():
            continue
        for m in re.finditer(r'(?<!\w)' + re.escape(written.strip()) + r'(?!\w)', plan.clean, re.I):
            if any(say_of[i] is not None for i in range(m.start(), m.end())):
                continue
            sid = new_id()
            plan.spans[sid] = {'spoken': str(spoken).strip(), 'source': source, 'line': None, 'closed': True, 'written': m.group(0)}
            for i in range(m.start(), m.end()):
                say_of[i] = sid
            hits += 1
    if hits:
        plan.directed = True
    plan.map_hits = hits
    plan.say_of = say_of

    # the words, with their direction
    for text, a, b in _split_words(plan.clean):
        core = [i for i in range(a, b) if plan.clean[i].isalnum()] or list(range(a, b))
        ids = {say_of[i] for i in range(a, b) if say_of[i] is not None}
        plan.words.append({'w': text, 'start': a, 'end': b, 'stress': any(stress[i] for i in core),
                           'pace': pace_of[core[0]], 'say': sorted(ids), 'pause': 0.0})
    # pauses go after the word before them
    for off, secs, n in pauses:
        before = [k for k, w in enumerate(plan.words) if w['start'] < off]
        if not before:
            plan.problem('warn', f'line {n}: a pause before the first word does nothing; removed')
            continue
        k = before[-1]
        w = plan.words[k]
        if off < w['end'] and not plan.clean[off - 1].isspace() and not plan.clean[off].isspace():
            plan.problem('warn', f'line {n}: a pause inside the word "{w["w"]}" is ignored; put it after the word')
            continue
        if k == len(plan.words) - 1:
            plan.problem('warn', f'line {n}: a pause after the last word does nothing; removed')
            continue
        if w['pause']:
            plan.problem('warn', f'line {n}: two pauses after "{w["w"]}"; the longer one is kept')
        w['pause'] = max(w['pause'], secs)
    # units: the words one {say} covers are spoken (and timed) together
    for k, w in enumerate(plan.words):
        if plan.units and w['say'] and set(w['say']) & set(plan.words[plan.units[-1][-1]]['say']):
            plan.units[-1].append(k)
        else:
            plan.units.append([k])
    return plan


def _numbered(raw):
    """Each line of the file, or None for a line the voice does not speak (so marker messages carry the file's line numbers)."""
    return [l.strip() if l.strip() and not l.strip().startswith(NOTE_START) else None for l in str(raw).splitlines()]


def clean_line(line):
    """One line with the direction markers removed (the written words kept), for tools that read script.txt line by line."""
    return parse(line).clean


def clean_text(raw):
    """The spoken words of script.txt with every marker removed: what captions, word timings and the Gate A fingerprint use."""
    return parse(raw).clean


def spoken_hash(script_path):
    """The Gate A fingerprint on the CLEAN words: the same 12 hex characters as kitcore.spoken_hash for a script with no
    markup, and unchanged when only the direction changes. None when the file cannot be read."""
    try:
        raw = Path(script_path).read_text(encoding='utf-8')
    except OSError:
        return None
    lines = [clean_line(l) for l in spoken_lines(raw)]
    return hashlib.sha256(re.sub(r'\s+', ' ', ' '.join(lines)).strip().lower().encode()).hexdigest()[:12]


def pronounce_map(project, opts=None):
    """[(written, spoken, source)]: the brand's map (brand.json voice.pronunciation, then voice.pronounce), overridden by the
    reel's (reel.json "pronounce" or "voice": {"pronounce"}). Case does not matter; the reel wins over the brand."""
    merged = {}
    root = brand_root(project) if project else None
    brand = (read_json(root / 'brand' / 'brand.json', {}) or {}) if root else {}
    voice = brand.get('voice') if isinstance(brand, dict) and isinstance(brand.get('voice'), dict) else {}
    for key in ('pronunciation', 'pronounce'):
        for k, v in (voice.get(key) or {}).items() if isinstance(voice.get(key), dict) else ():
            merged[str(k).lower()] = (str(k), str(v), 'brand')
    reel = reel_settings(project) if project else {}
    for src in (reel.get('pronounce'), (reel.get('voice') or {}).get('pronounce') if isinstance(reel.get('voice'), dict) else None):
        for k, v in (src or {}).items() if isinstance(src, dict) else ():
            merged[str(k).lower()] = (str(k), str(v), 'reel')
    return list(merged.values())


def never_say(project):
    root = brand_root(project) if project else None
    brand = (read_json(root / 'brand' / 'brand.json', {}) or {}) if root else {}
    voice = brand.get('voice') if isinstance(brand, dict) and isinstance(brand.get('voice'), dict) else {}
    return [str(w) for w in (voice.get('never_say') or []) if str(w).strip()]


# ── rendering for each voice ─────────────────────────────────────────────────────────────────────────────────────────────
def target_of(provider, opts, engine=None):
    """The rendering target: elevenlabs-v4, elevenlabs-v3 (no SSML), elevenlabs-v2 (break tags), openai, say, espeak, piper,
    sapi or command."""
    if provider == 'elevenlabs':
        model = str(opts.get('model') or '')
        if model.startswith('eleven_v4'):
            return 'elevenlabs-v4'
        if model.startswith(BREAK_MODELS):
            return 'elevenlabs-v2'
        return 'elevenlabs-v3'
    if provider in ('local',):
        return {'espeak-ng': 'espeak', 'espeak': 'espeak'}.get(engine, engine or 'say')
    return provider


STYLE = {   # target: (stress, pause cue, pace done by the engine)
    'elevenlabs-v4': ('caps', 'ellipsis', False), 'elevenlabs-v3': ('caps', 'ellipsis', False), 'elevenlabs-v2': ('caps', 'break', False),
    'openai': ('instructions', 'ellipsis', False), 'say': ('emph', 'slnc', True), 'espeak': ('ssml', 'ssml', True),
    'piper': ('none', 'comma', False), 'sapi': ('none', 'comma', False), 'command': ('file', 'none', False), 'file': ('none', 'none', False),
}


def _secs(p):
    return ('%.2f' % p).rstrip('0').rstrip('.')


def _xml(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def _unit_spoken(plan, unit, target):
    """The words a unit is spoken as (its {say} sound, or the written words) and whether an IPA sound was dropped."""
    a, b = plan.words[unit[0]]['start'], plan.words[unit[-1]]['end']
    out, done, dropped = '', set(), False
    for i in range(a, b):
        sid = plan.say_of[i]
        if sid is None:
            out += plan.clean[i]
            continue
        if sid in done:
            continue
        done.add(sid)
        spoken = plan.spans[sid]['spoken']
        if IPA.match(spoken) and target != 'elevenlabs-v4':
            out += plan.spans[sid]['written']
            dropped = True
        else:
            out += spoken
    return out, dropped


def tokens_of(plan, unit):
    """The words a unit is heard as, for matching the provider's word clock: the {say} sound's words (the written words for
    an IPA sound, which no word clock spells)."""
    spoken, _ = _unit_spoken(plan, unit, 'elevenlabs-v4')
    if any(IPA.match(plan.spans[s]['spoken']) for k in unit for s in plan.words[k]['say']):
        spoken = ' '.join(plan.words[k]['w'] for k in unit)
    return localvoice.script_words(spoken) or [plan.words[unit[0]]['w']]


def render(plan, target, opts=None):
    """The directed text for one target (see target_of) plus what the cutter does after the take:
    {"target", "text", "units": [{"words", "text", "cue", "pace", "sep", "tokens", "pause"}], "holds": [[word, s]],
     "stretch": [[first, last, factor]], "instructions", "applied", "ignored"}."""
    opts = opts or {}
    stress_mode, cue_mode, native_pace = STYLE.get(target, ('none', 'none', False))
    base_rate = int(opts.get('local_rate') or SAY_RATE) if target == 'say' else None
    applied, ignored = {}, {}
    note = lambda d, k: d.__setitem__(k, d.get(k, 0) + 1)
    units, stressed = [], []
    for n, unit in enumerate(plan.units):
        words = [plan.words[k] for k in unit]
        text, dropped = _unit_spoken(plan, unit, target)
        if dropped:
            note(ignored, 'IPA sound (only eleven_v4 reads IPA; the written word is spoken)')
        elif any(w['say'] for w in words):
            note(applied, 'pronunciation (respelled)')
        is_ipa = text.startswith('/') and IPA.match(text.strip(' .,!?;:'))
        if target == 'espeak':
            text = _xml(text)
        if any(w['stress'] for w in words):
            core = re.sub(r'[^A-Za-z]', '', text)
            if stress_mode == 'caps':
                if is_ipa or len(core) < 3 or core.lower() in CAPS_RISK:
                    note(ignored, 'stress on a short word or one read as an acronym in capitals')
                else:
                    text = text.upper()
                    note(applied, 'stress (CAPITALS)')
            elif stress_mode == 'emph':
                text = '[[emph +]]' + text
                note(applied, 'stress ([[emph +]])')
            elif stress_mode == 'ssml':
                text = f'<emphasis>{text}</emphasis>'
                note(applied, 'stress (<emphasis>)')
            elif stress_mode == 'instructions':
                stressed.append(' '.join(w['w'] for w in words).strip('.,!?;:"\''))
            elif stress_mode == 'file':
                note(applied, 'stress (in the direction file, if your command uses it)')
            else:
                note(ignored, f'stress (the {target} voice has no way to stress a word)')
        pause = words[-1]['pause']
        cue = ''
        if pause:
            if cue_mode == 'break':
                cue = f' <break time="{_secs(pause)}s" />'
            elif cue_mode == 'slnc':
                cue = f' [[slnc {int(round(pause * 1000))}]]'
            elif cue_mode == 'ssml':
                cue = f' <break time="{int(round(pause * 1000))}ms"/>'
            elif cue_mode in ('ellipsis', 'comma'):
                end = text.rstrip('"\')]”’')
                tail = text[len(end):]
                if end[-1:] in '.!?…':
                    pass
                elif cue_mode == 'ellipsis':
                    text = (end[:-1] if end[-1:] in ',;:' else end) + '...' + tail
                elif end[-1:] not in ',;:':
                    text = end + ',' + tail
            note(applied, 'pause (exact length set after the take)')
        pace = words[0]['pace']
        sep = plan.clean[words[-1]['end']:plan.words[unit[-1] + 1]['start']] if unit[-1] + 1 < len(plan.words) else ''
        units.append({'words': unit, 'text': text, 'cue': cue, 'pace': pace, 'sep': sep, 'tokens': tokens_of(plan, unit), 'pause': pause})
    for sid in sorted({u['pace'] for u in units if u['pace'] is not None}):
        note(applied, 'pace ({slow}/{fast} by the engine)' if native_pace else 'pace ({slow}/{fast} by stretching the audio after the take)')
    instructions = None
    if stressed:
        model = str(opts.get('openai_model') or 'gpt-4o-mini-tts')
        if model.startswith('gpt-'):
            ours = 'Read the text exactly as written. Put clear emphasis on: ' + ', '.join(f'"{w}"' for w in stressed) + '.'
            instructions = (str(opts['instructions']).strip() + ' ' + ours) if opts.get('instructions') else ours
            applied['stress (named in the instructions)'] = len(stressed)
        else:
            note(ignored, f'stress ({model} takes no instructions)')
    holds = [[u['words'][-1], u['pause']] for u in units if u['pause']]
    stretch = []
    if not native_pace:
        for u in units:
            if u['pace'] is None:
                continue
            f = plan.paces[u['pace']]['factor']
            if stretch and stretch[-1][3] == u['pace'] and stretch[-1][1] == u['words'][0] - 1:
                stretch[-1][1] = u['words'][-1]
            else:
                stretch.append([u['words'][0], u['words'][-1], f, u['pace']])
    r = {'target': target, 'units': units, 'holds': holds, 'stretch': [s[:3] for s in stretch], 'instructions': instructions,
         'applied': _summary(applied), 'ignored': _summary(ignored), 'base_rate': base_rate}
    r['text'] = assemble(plan, r, units)
    return r


def _summary(d):
    return [f'{k}: {v}' for k, v in d.items()]


def assemble(plan, r, units):
    """The text of some units for r's target, opening and closing the engine's own pace markup around each pace run."""
    target, out = r['target'], ''
    for i, u in enumerate(units):
        p = u['pace']
        if p is not None and (i == 0 or units[i - 1]['pace'] != p):
            f = plan.paces[p]['factor']
            out += f'[[rate {int(round(r["base_rate"] * f))}]] ' if target == 'say' else f'<prosody rate="{int(round(f * 100))}%">' if target == 'espeak' else ''
        out += u['text'] + u['cue']
        if p is not None and (i == len(units) - 1 or units[i + 1]['pace'] != p):
            out += f' [[rate {r["base_rate"]}]]' if target == 'say' else '</prosody>' if target == 'espeak' else ''
        if i < len(units) - 1:
            out += u['sep']
    return out


def pieces(plan, r, limit):
    """The units cut into pieces of at most `limit` characters for an engine that is run piece by piece, preferring a cut
    after a sentence end, then a comma. Each piece: {"text", "units", "tokens", "pauses"} (pauses: seconds of silence the
    engine itself puts after each token, for the estimated clock)."""
    groups, cur, size = [], [], 0
    for u in r['units']:
        n = len(u['text']) + len(u['cue']) + 1
        if cur and size + n > limit:
            cut = next((k for k in range(len(cur) - 1, 0, -1) if re.search(r'[.!?…]["\')\]]*$', cur[k - 1]['text'])), None) \
                or next((k for k in range(len(cur) - 1, 0, -1) if cur[k - 1]['text'].endswith((',', ';'))), None) or len(cur)
            groups.append(cur[:cut])
            cur = cur[cut:]
            size = sum(len(x['text']) + len(x['cue']) + 1 for x in cur)
        cur.append(u)
        size += n
    if cur:
        groups.append(cur)
    inline = STYLE.get(r['target'], ('', ''))[1] in ('slnc', 'ssml')
    out = []
    for g in groups:
        toks, pauses = [], []
        for u in g:
            toks += u['tokens']
            pauses += [0.0] * (len(u['tokens']) - 1) + [u['pause'] if inline else 0.0]
        out.append({'text': assemble(plan, r, g), 'units': [r['units'].index(u) for u in g], 'tokens': toks, 'pauses': pauses})
    return out


def direction_file(plan, r, unit_ids=None):
    """What a {direction_file} holds for your own command: the words as they should sound, each word's direction, and a
    generic SSML version (for services that read SSML). Pace and exact pause lengths are applied by the kit after the take."""
    ids = range(len(r['units'])) if unit_ids is None else unit_ids
    words, ssml = [], []
    for k in ids:
        u = r['units'][k]
        for i in u['words']:
            w = plan.words[i]
            say = [plan.spans[s]['spoken'] for s in w['say']]
            words.append({'w': w['w'], 'stress': w['stress'], 'pause_after': w['pause'] if i == u['words'][-1] else 0.0,
                          'pace': plan.paces[w['pace']]['factor'] if w['pace'] else 1.0, 'say': say[0] if say else None})
        body = _xml(u['text'])
        if any(plan.words[i]['stress'] for i in u['words']):
            body = f'<emphasis>{body}</emphasis>'
        ssml.append(body + (f' <break time="{int(round(u["pause"] * 1000))}ms"/>' if u['pause'] else '') + u['sep'])
    return {'text': assemble(plan, r, [r['units'][k] for k in ids]), 'words': words, 'ssml': '<speak>' + ''.join(ssml).strip() + '</speak>',
            'note': 'pace and the exact pause lengths are applied by the kit after your audio comes back; do not apply them again'}


# ── word clocks: from what was heard back to the written words ───────────────────────────────────────────────────────────
def estimate_tokens(tokens, pauses, start, end):
    """[token, start, end] shared out between start and end by syllable-like weights (localvoice.weights), leaving the known
    silences (pauses, seconds after each token) where they are."""
    fixed = sum(pauses)
    span = end - start
    if not tokens:
        return []
    if span - fixed < 0.05 * len(tokens) or not fixed:
        return localvoice.estimate_words(tokens, start, end)
    parts = [localvoice.weights(t) for t in tokens]
    unit = (span - fixed) / sum(a + b for a, b in parts)
    out, at = [], start
    for t, (a, b), p in zip(tokens, parts, pauses):
        out.append([t, round(at, 3), round(at + a * unit, 3)])
        at += (a + b) * unit + p
    return out


def to_clean(plan, r, token_words):
    """The written words on the clock: token_words is [token, start, end] in the order of r's units' tokens; each unit takes
    its tokens' span, shared out between its written words when one {say} covered several."""
    out, i = [], 0
    for u in r['units']:
        n = len(u['tokens'])
        got = token_words[i:i + n]
        i += n
        s, e = (got[0][1], got[-1][2]) if got else ((out[-1][2] if out else 0.0),) * 2
        written = [plan.words[k]['w'] for k in u['words']]
        if len(written) == 1:
            out.append([written[0], s, max(e, s + 0.02)])
        else:
            out += localvoice.estimate_words(written, s, max(e, s + 0.02 * len(written)))
    prev = 0.0
    for w in out:
        w[1] = round(max(w[1], prev), 3)
        w[2] = round(max(w[2], w[1] + 0.02), 3)
        prev = w[2]
    return out


def align_heard(plan, r, heard, total):
    """Match what a provider or Whisper heard to the expected tokens, then to the written words: (words, share matched)."""
    tokens = [t for u in r['units'] for t in u['tokens']]
    aligned, share = localvoice.align_words(tokens, heard, total)
    return to_clean(plan, r, aligned), share


def strip_tags(chars, starts, ends):
    """ElevenLabs' character clock without any <...> tag or [...] audio tag the kit put in (they are not words)."""
    keep, depth = [], None
    for ch, a, b in zip(chars, starts, ends):
        if depth is None and ch in '<[':
            depth = '>' if ch == '<' else ']'
            continue
        if depth is not None:
            if ch == depth:
                depth = None
            continue
        keep.append((ch, a, b))
    return [k[0] for k in keep], [k[1] for k in keep], [k[2] for k in keep]


# ── the check ────────────────────────────────────────────────────────────────────────────────────────────────────────────
def check(plan, project=None, reel_map=None):
    """Quality problems in the direction (added to plan.problems): too much stress, stress on a small word, more than one
    stress in a sentence, a reel pronunciation for a word the script does not have, a never_say word, too many pauses."""
    words = plan.words
    stressed = [w for w in words if w['stress']]
    if words and len(stressed) > 0.25 * len(words):
        plan.problem('warn', f'{len(stressed)} of {len(words)} words are stressed; stress is a spotlight, keep it to about one per sentence')
    for w in stressed:
        core = re.sub(r'[\W_]+', '', w['w'].lower())
        if core in STOP_WORDS:
            plan.problem('warn', f'"{w["w"]}" is stressed but is a small word; stress the word that carries the meaning')
    sent = 0
    for k, w in enumerate(words):
        sent += 1 if w['stress'] else 0
        if re.search(r'[.!?…]["\')\]]*$', w['w']) or k == len(words) - 1:
            if sent > 1:
                plan.problem('warn', f'{sent} stresses in the sentence ending "{w["w"]}"; keep one per sentence')
            sent = 0
    pauses = [w for w in words if w['pause']]
    if words and len(pauses) > max(2, len(words) / 20):
        plan.problem('warn', f'{len(pauses)} pauses in {len(words)} words feels choppy (ElevenLabs v2 models also get unstable with many break tags); keep the pauses for the payoff')
    for written, spoken, source in (reel_map or []):
        if not re.search(r'(?<!\w)' + re.escape(written) + r'(?!\w)', plan.clean, re.I):
            plan.problem('warn', f'reel.json pronounces "{written}" but the script never says it')
    for bad in never_say(project):
        if re.search(r'(?<!\w)' + re.escape(bad) + r'(?!\w)', plan.clean, re.I):
            plan.problem('warn', f'"{bad}" is in the brand\'s voice.never_say list but the script says it; show it on screen instead')
    for sid, sp in plan.spans.items():
        if sp.get('closed') and sp['spoken'] and IPA.match(sp['spoken']):
            plan.problem('info', f'"{sp.get("written", "")}" has an IPA sound: only ElevenLabs eleven_v4 reads it, every other voice says the written word')
    return plan


TARGETS = [('elevenlabs-v4', 'ElevenLabs eleven_v4'), ('elevenlabs-v3', 'ElevenLabs eleven_v3'), ('elevenlabs-v2', 'ElevenLabs eleven_multilingual_v2 / flash_v2_5'),
           ('openai', 'OpenAI gpt-4o-mini-tts'), ('say', 'built-in: macOS say'), ('espeak', 'built-in: espeak-ng'),
           ('piper', 'built-in: piper / Windows SAPI'), ('command', 'your own command ({text_file})')]


def report(project, script):
    raw = script.read_text(encoding='utf-8') if script.is_file() else ''
    pm = pronounce_map(project)
    plan = check(parse(raw, pm), project, [t for t in pm if t[2] == 'reel'])
    from kitcore import voice_settings
    opts = voice_settings(project) if project else {}
    out = {'script': str(script), 'directed': plan.directed, 'clean': plan.clean, 'words': len(plan.words),
           'spoken_hash': spoken_hash(script), 'markers': plan.markers, 'map_hits': plan.map_hits, 'problems': plan.problems, 'voices': {}}
    for t, _ in TARGETS:
        r = render(plan, t, opts)
        out['voices'][t] = {'text': r['text'], 'instructions': r['instructions'], 'holds': r['holds'], 'stretch': r['stretch'],
                            'applied': r['applied'], 'ignored': r['ignored']}
    return plan, out


def main():
    from kitcore import Flags, resolve_reel, fail
    flags = Flags()
    names = flags.positional()
    if not names:
        print(__doc__)
        raise SystemExit(1)
    target = Path(names[0])
    if target.is_file():
        script, project = target.resolve(), target.resolve().parent
    else:
        project = resolve_reel(names[0])
        script = project / 'script.txt'
    if not script.is_file():
        fail(TOOL, f'no script found at {script}')
    plan, out = report(project, script)
    if flags.on('json'):
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        counts = {}
        for m in plan.markers:
            counts[m['kind']] = counts.get(m['kind'], 0) + 1
        print(f'direction: {script}')
        if not plan.directed:
            print('no direction markers: every voice gets the script exactly as written (the same request as before)')
        else:
            print('markers: ' + ', '.join(f'{v} {k}' for k, v in counts.items() if not k.startswith('/'))
                  + (f'; pronunciation map: {plan.map_hits} match(es)' if plan.map_hits else ''))
            for m in plan.markers:
                if not m['kind'].startswith('/'):
                    print(f'  line {m["line"]:>3}  {m["kind"]:<6} {m["text"] if m["kind"] != "stress" else "*" + m["text"] + "*"}')
        print(f'clean words ({len(plan.words)}): {plan.clean}')
        print(f'spoken hash (Gate A, clean words): {out["spoken_hash"]}')
        for p in plan.problems:
            print(f'{p["level"].upper():5} {p["msg"]}')
        if plan.directed:
            print('what each voice gets:')
            for t, label in TARGETS:
                v = out['voices'][t]
                print(f'  {label}:\n    {v["text"]}')
                if v['instructions']:
                    print(f'    instructions: {v["instructions"]}')
                extra = (['pauses set to ' + ', '.join(f'{s}s after "{plan.words[k]["w"]}"' for k, s in v['holds'])] if v['holds'] else []) \
                    + ([f'stretched x{f} "{" ".join(w["w"] for w in plan.words[a:b + 1])}"' for a, b, f in v['stretch']] if v['stretch'] else [])
                for line in extra:
                    print(f'    after the take: {line}')
                if v['ignored']:
                    print(f'    dropped: {"; ".join(v["ignored"])}')
    errors = [p for p in plan.problems if p['level'] == 'error']
    if flags.on('check'):
        print(f'check: {"FAIL" if errors else "OK"} ({len(errors)} error(s), {sum(p["level"] == "warn" for p in plan.problems)} warning(s))')
        raise SystemExit(1 if errors else 0)


if __name__ == '__main__':
    main()
