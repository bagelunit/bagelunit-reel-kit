#!/usr/bin/env python3
"""plan.py: the visual plan of a reel (reels/<slug>/visual-plan.json, Gate B). No key, no network, nothing written outside the reel.

  python3 plan.py <reel> init [--force] [--refresh-times]
  python3 plan.py <reel> direct
  python3 plan.py <reel> check [--json]
  python3 plan.py <reel> scaffold
  python3 plan.py <reel> brief [--shots 01-hook,02-x] [--solo] [--out file]
  python3 plan.py --selftest

The contract is studio/playbook/visual-plan.md. In short:
  init       drafts the plan from script.txt (the spoken lines), build/words.json and, when it is there, script-plan.json. It fills
             the STRUCTURE only: shots cut at sentence boundaries (about 1.5 to 5 s each: short sentences merged, long ones split at a
             comma, "and", "but" or "so", never inside a number or a name), each shot's word range and times, the stressed words as
             beats, and the script plan beat's visual and cue where the cue is spoken in the shot. `name` and `idea` start as the
             shot's words (a draft to rewrite). The creative fields start empty: concept, hero, zone, camera, alive, on_stage,
             new_props, sound and every beat's action. It never replaces a plan without --force (it prints where a new draft would
             differ). --refresh-times only recomputes t0, t1 and each beat's t from build/words.json after a re-voice and keeps
             everything the author wrote.
  direct     adds the empty direction fields to a plan that has none (an older, version 1 plan) and marks it version 2: the reel's
             "direction" (place, palette, light, lens, texture, type, motion, sound, peak), each shot's "direct" (feel, size, angle,
             layers, eye, light) and each beat's before, after, ease and sound. It keeps everything already written. The rules and
             the craft are studio/playbook/directing.md; the code is tools/director.py.
  check      every rule of the contract's table, with the shot each finding is about; the summary (shots, average shot length,
             beats per second, tools used, cut rate); PASS or FAIL (exit 1 on any error). Times are recomputed from the words, never
             trusted from the file. Writes build/plan-check.json {ok, plan_sha256, shots, errors, warnings, summary, checked_at}.
  scaffold   writes code skeletons from the plan for the reel's style and never overwrites a file (it lists what it wrote and what
             it skipped). print: timeline.js and scenes/<id>.js; depth: cuts.js and shots/<id>.js; custom: shots/<id>.js (the
             stage takes the shots and their times from the plan itself); the scenes styles: scenes.json and scenes/<id>.js. When timeline.js, cuts.js or scenes.json is already there (kit start writes the starter's), the
             plan's version is written beside it as timeline.plan.js, cuts.plan.js or scenes.plan.json, to move over it by hand.
             Each stub is a valid empty shot: the cue constants for every beat and the plan's card as comments, nothing drawn.
  brief      a self-contained builder brief for a crew builder (a sub-agent) or the solo builder, printed and written to
             build/brief-<ids joined by +, or all>.md (--solo: build/brief-solo.md; --out names another file): the reel in two
             lines, the concept card, what to read first (real paths for this style), every assigned shot's full card with its
             words and indices and the neighbours' hand-off state, the shared names, the files to write, the hard rules, the check
             loop and the exact format of the builder's final message. --solo: every shot in order, with a checklist. An unknown
             shot id is an error naming the valid ones. It refuses a plan whose structure (coverage, beat words) is broken.
"""
import datetime
import hashlib
import json
import math
import re
import sys
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402
import scriptlint         # noqa: E402
import director           # noqa: E402

PLAN_FILE = 'visual-plan.json'
CHECK_FILE = 'plan-check.json'
LEAD = 0.1                # a cut comes this much before the first word of its shot, never inside the word before it
MIN_SHOT, MAX_SHOT = 1.5, 5.0           # what init aims for
BEAT_GAP = 0.4            # init spaces stressed words at least this far apart
BEAT_EVERY = 1.1          # init picks about one beat per this many seconds of a shot
HOOK_WINDOW = 1.5
ZONES = ('top', 'middle', 'lower', 'full')
TOOLS = ('code', 'blender', 'generated', 'clip')
SHOT_STYLES = ('print', 'depth', 'talking', 'custom')

NOTE = ('The visual plan (studio/playbook/visual-plan.md). `plan.py <reel> init` wrote the structure: shot cuts, word ranges ("words", '
        'inclusive indices into build/words.json), times (t0/t1, recomputed from the words by check, never typed), stressed words as '
        'beats (word, index, t) and the script plan visual where its cue is spoken. You write the rest: concept (world, 3 to 6 props, '
        'a wow per section, the test), and for every shot name, idea (one sentence; it starts as the spoken words), hero, zone (top, '
        'middle, lower or full), on_stage, each beat\'s action, alive (idle life), camera (push, drift, kick, cut, whip or '
        'hold-with-drift, and on which word), new_props, sound and tool (code by default; blender, generated or clip name an asset). '
        'Then the direction (studio/playbook/directing.md), where every choice a default would make is written down: "direction" for '
        'the reel (place, palette, the one light and its falloff, lens, texture, type, motion, sound, the peak frame), "direct" for '
        'every shot (feel, size, angle, layers, where the eye goes, what the light does) and on every beat before (the wind-up), after '
        '(the follow-through), ease and sound. A choice may be "none: why". '
        'Then plan.py <reel> check until PASS, kit animatic, Gate B, plan.py <reel> scaffold.')

STOP = set('''a an the and or but so nor yet if then than that this these those there here it its it's itself i me my mine we us our ours
you your yours you're you'll you've he him his she her hers they them their theirs who whom whose which what when where why how
is are was were be been being am do does did done doing have has had having will would can could shall should may might must
of in on at to for from by with about into onto over under up down out off as like just also only even still very really
not no yes all any some each every more most much many few less least own same such too again once ever never always
get got gets make makes made go goes went going let lets let's say says said see seen know knew thing things way ways
one's don't doesn't didn't isn't aren't wasn't weren't won't can't couldn't shouldn't wouldn't i'm i'll i've we're we'll
they're they'll that's there's here's what's who's'''.split())
FILLERS = set('um uh er ah hmm okay ok well right yeah literally basically actually honestly totally kind sort stuff whatever'.split())
NUMBER_WORDS = set('''zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen
eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion trillion half double
twice triple dozen percent first second third fourth fifth sixth seventh eighth ninth tenth'''.split())
CONJ_CUT = ('and', 'but', 'so')
PHRASE_START = set('the a an to in on at for with from into that which who when where while if because before after until'.split())
PRESENTER_RX = re.compile(r"\b(presenter|host|narrator|talking head|face|selfie|myself|me|bix|sticker host|the creator|on camera)\b", re.I)
ASK_RX = re.compile(r"\b(comment|save|follow|share|send|subscribe|bookmark|link|dm|tap|click|visit|sign up|download|join|book|order|"
                    r"try it|grab|reply|tag)\b", re.I)


# -- words -----------------------------------------------------------------------------------------------------------

def core(w):
    """A word reduced for ranking and matching: lower case, letters, digits and apostrophes only."""
    s = unicodedata.normalize('NFKD', str(w).lower().replace('\u2019', "'"))
    return ''.join(ch for ch in s if (ch.isalnum() or ch == "'") and not unicodedata.combining(ch)).strip("'")


def stream(w):
    """Letters and digits only, for lining the script up with the words."""
    s = unicodedata.normalize('NFKD', str(w).lower())
    return ''.join(ch for ch in s if ch.isalnum() and not unicodedata.combining(ch))


def bare(w):
    """The word as written, without the punctuation around it (for cue strings in code)."""
    return re.sub(r"^[^\w$\u20ac\u00a3]+|[^\w%]+$", '', str(w), flags=re.U)


def is_numeric(w):
    c = core(w)
    return bool(re.search(r'\d', c)) or c in NUMBER_WORDS or str(w).strip().startswith(('$', '\u20ac', '\u00a3'))


def ends_clause(w):
    return bool(re.search(r"[,;:.?!\u2014\u2013-][\"'\u201d)]*$", str(w)))


def ends_sentence(w):
    return bool(re.search(r"[.?!][\"'\u201d)]*$", str(w)))


def capitalised(w):
    b = bare(w)
    return bool(b) and b[0].isupper()


def product_like(w):
    """iPhone, ChatGPT, GPT4, x.com: mixed case inside the word, letters with digits, or a dot inside."""
    b = bare(w)
    return bool(re.search(r'[a-z][A-Z]', b) or (re.search(r'\d', b) and re.search(r'[A-Za-z]', b)) or re.search(r'\w\.\w', b))


def is_stop(w):
    c = core(w)
    return not c or c in STOP or c in FILLERS


# -- the timing rule (one place: init writes it, check recomputes it, scaffold copies it into code) ------------------

def cut_at(words, i):
    """When a shot whose first word is i starts: 0 for the first word, else LEAD before the word, never inside the word before it."""
    if i <= 0:
        return 0.0
    s, prev_e = float(words[i]['s']), float(words[i - 1]['e'])
    return round(min(s, max(s - LEAD, prev_e)), 3)


def end_at(words, i1, tail):
    """When a shot whose last word is i1 ends: the next shot's start, or for the last shot the last word's end plus the tail."""
    if i1 + 1 < len(words):
        return cut_at(words, i1 + 1)
    return round(float(words[-1]['e']) + tail, 3)


def span(words, i0, i1, tail):
    return end_at(words, i1, tail) - cut_at(words, i0)


def reel_tail(cfg):
    t = cfg.get('tail')
    return float(t) if isinstance(t, (int, float)) and not isinstance(t, bool) and t >= 0 else 0.0


# -- sentences from the script, lined up with the words --------------------------------------------------------------

def sentence_spans(words, script_raw):
    """[(i0, i1)] sentence spans over words.json. The script's own sentences (spoken lines only, direction markers cleaned) are lined
    up with the words letter by letter; when they do not line up (a script edited after the voice), the words' own punctuation
    decides. Returns (spans, source)."""
    n = len(words)
    if not n:
        return [], 'none'
    sents = scriptlint.sentences(scriptlint.spoken_text(script_raw or ''))
    ends, acc = [], 0
    for s in sents:
        acc += len(stream(s))
        ends.append(acc)
    total = sum(len(stream(w['w'])) for w in words)
    if sents and ends and abs(ends[-1] - total) <= max(2, 0.03 * total):
        spans, start, k, acc = [], 0, 0, 0
        for i, w in enumerate(words):
            acc += len(stream(w['w']))
            while k < len(ends) and acc >= ends[k]:
                if i >= start:
                    spans.append((start, i))
                    start = i + 1
                k += 1
        if start < n:
            if spans:
                spans[-1] = (spans[-1][0], n - 1)
            else:
                spans.append((0, n - 1))
        return spans, 'script'
    spans, start = [], 0
    for i, w in enumerate(words):
        if ends_sentence(w['w']) or i == n - 1:
            spans.append((start, i))
            start = i + 1
    return spans, 'words'


def cut_allowed(words, j, sentence_start):
    """May a shot end after word j (and the next start at j + 1)? Never inside a number or a name."""
    a, b = words[j]['w'], words[j + 1]['w']
    if is_numeric(a) and is_numeric(b):
        return False
    if core(b) == 'and' and j + 2 < len(words) and is_numeric(a) and is_numeric(words[j + 2]['w']):
        return False                                      # "two hundred and fifty"
    if capitalised(b) and capitalised(a) and j + 1 != sentence_start and core(b) not in STOP and core(a) not in ('i',):
        return False                                      # "New York", "Paris, France"
    if core(a) in ('a', 'an', 'the', 'of', 'to', 'my', 'your', 'our', 'their', 'his', 'her'):
        return False                                      # never end a shot on an article or a possessive
    return True


def clause_cuts(words, i0, i1):
    """Clause boundaries inside a sentence: after a comma, semicolon, colon or dash, and before "and", "but" or "so"."""
    out = []
    for j in range(i0, i1):
        if not cut_allowed(words, j, i0):
            continue
        if re.search(r"[,;:\u2014\u2013][\"'\u201d)]*$", words[j]['w']) or core(words[j + 1]['w']) in CONJ_CUT:
            out.append(j)
    return out


def split_long(words, i0, i1, tail):
    if span(words, i0, i1, tail) <= MAX_SHOT or i0 == i1:
        return [(i0, i1)]

    def best(cands):
        both = [j for j in cands if span(words, i0, j, tail) >= MIN_SHOT and span(words, j + 1, i1, tail) >= MIN_SHOT]
        pool = both or cands
        return min(pool, key=lambda j: (abs(span(words, i0, j, tail) - span(words, j + 1, i1, tail)), j)) if pool else None

    j = best(clause_cuts(words, i0, i1))
    if j is None:   # no clause boundary: the longest pause between words that is not inside a number or a name
        cands = [j for j in range(i0, i1) if cut_allowed(words, j, i0) and not is_stop(words[j]['w'])
                 and span(words, i0, j, tail) >= MIN_SHOT and span(words, j + 1, i1, tail) >= MIN_SHOT]
        if cands:
            # a real pause wins; then a cut before a word that opens a phrase ("the", "to", "when"); then the most even halves
            j = max(cands, key=lambda j: (round((float(words[j + 1]['s']) - float(words[j]['e'])) / 0.08),
                                          core(words[j + 1]['w']) in PHRASE_START,
                                          -abs(span(words, i0, j, tail) - span(words, j + 1, i1, tail))))
    if j is None:
        return [(i0, i1)]
    return split_long(words, i0, j, tail) + split_long(words, j + 1, i1, tail)


def cut_shots(words, sents, tail):
    """[(i0, i1, sentence number)] shots of about MIN_SHOT to MAX_SHOT seconds."""
    pieces = []
    for k, (a, b) in enumerate(sents):
        pieces += [(x, y, k) for x, y in split_long(words, a, b, tail)]
    stuck = set()
    while True:
        short = [p for p in pieces if span(words, p[0], p[1], tail) < MIN_SHOT and p not in stuck]
        if not short or len(pieces) < 2:
            break
        p = min(short, key=lambda q: (span(words, q[0], q[1], tail), q[0]))
        n = pieces.index(p)
        options = []
        for m in (n - 1, n + 1):
            if 0 <= m < len(pieces):
                q = pieces[m]
                lo, hi = min(p[0], q[0]), max(p[1], q[1])
                d = span(words, lo, hi, tail)
                if d <= MAX_SHOT:
                    options.append((0 if q[2] == p[2] else 1, d, m, lo, hi))
        if not options:
            stuck.add(p)
            continue
        _, _, m, lo, hi = min(options)
        keep = min(p[2], pieces[m][2])
        a, b = sorted((n, m))
        pieces[a:b + 1] = [(lo, hi, keep)]
    return pieces


# -- stressed words --------------------------------------------------------------------------------------------------

def word_score(words, i, sentence_starts):
    w = words[i]['w']
    c = core(w)
    if is_numeric(w):
        tier = 3
    elif product_like(w) or (capitalised(w) and i not in sentence_starts and c not in STOP and len(c) >= 2):
        tier = 2
    else:
        tier = 0
    return tier * 100 + len(c) + (1.5 if ends_clause(w) else 0)


def candidates(words, i0, i1):
    out = []
    for i in range(i0, i1 + 1):
        w = words[i]['w']
        c = core(w)
        if is_numeric(w):
            out.append(i)
        elif not is_stop(w) and len(c) >= 3:
            out.append(i)
    return out


def pick_beats(words, i0, i1, t0, t1, seeds, sentence_starts, hook=False):
    """Word indices of the stressed words of one shot, in time order."""
    cands = candidates(words, i0, i1)
    picked = list(dict.fromkeys(i for i in seeds if i0 <= i <= i1))
    if hook:
        early = [i for i in cands if float(words[i]['s']) < t0 + HOOK_WINDOW]
        strong = [i for i in early if word_score(words, i, sentence_starts) >= 104]
        first = (strong or early or [None])[0]
        if first is not None and not any(float(words[i]['s']) < t0 + HOOK_WINDOW for i in picked):
            picked.append(first)
    want = max(1, round((t1 - t0) / BEAT_EVERY), len(picked))
    ranked = sorted(cands, key=lambda i: (-word_score(words, i, sentence_starts), float(words[i]['s'])))
    for i in ranked:
        if len(picked) >= want:
            break
        if i in picked:
            continue
        if all(abs(float(words[i]['s']) - float(words[j]['s'])) >= BEAT_GAP for j in picked):
            picked.append(i)
    return sorted(picked, key=lambda i: (float(words[i]['s']), i))


# -- the script plan's cues ------------------------------------------------------------------------------------------

def cue_tokens(cue):
    return [t for t in (core(x) for x in str(cue or '').split()) if t]


def tok_match(spoken, want):
    return spoken == want or (len(want) >= 3 and len(spoken) >= 3 and (spoken.startswith(want) or want.startswith(spoken)))


def map_cues(words, script_plan):
    """[(plan beat, first word index or -1, last word index)] for every script plan beat that has a cue, searched in order through
    the reel (the same loose match the script lint uses), so a cue word said twice lands on the right one."""
    out, pos = [], 0
    keys = [core(w['w']) for w in words]
    beats = (script_plan or {}).get('beats') if isinstance(script_plan, dict) else None
    expanded = []
    for b in beats if isinstance(beats, list) else []:      # a beat may carry a list of cues (one per picture change): one entry for each
        if not isinstance(b, dict):
            continue
        for c in (b.get('cue') if isinstance(b.get('cue'), list) else [b.get('cue')]):
            if str(c or '').strip():
                expanded.append({**b, 'cue': c})
    for b in expanded:
        toks = cue_tokens(b['cue'])
        hit = -1
        for start in (pos, 0):
            for i in range(start, len(keys) - len(toks) + 1):
                if toks and all(tok_match(keys[i + j], t) for j, t in enumerate(toks)):
                    hit = i
                    break
            if hit >= 0:
                break
        if hit >= 0:
            pos = hit + len(toks)
        out.append((b, hit, hit + len(toks) - 1 if hit >= 0 else -1))
    return out


# -- loading a reel --------------------------------------------------------------------------------------------------

class Reel:
    def __init__(self, folder):
        self.dir = Path(folder)
        self.cfg = kitcore.reel_settings(self.dir)
        self.style = str(self.cfg.get('style') or 'print')
        self.words = [w for w in kitcore.load_words(self.dir) if isinstance(w, dict) and str(w.get('w', '')).strip()]
        self.tail = reel_tail(self.cfg)
        sp = self.dir / 'script.txt'
        self.script = sp.read_text(encoding='utf-8') if sp.is_file() else ''
        self.script_plan = kitcore.read_json(self.dir / 'script-plan.json', None)
        self.plan_path = self.dir / PLAN_FILE

    def no_face(self):
        if self.cfg.get('presenter') is False or str(self.cfg.get('motion', '')).lower() == 'constant':
            return True
        root = kitcore.brand_root(self.dir)
        if root:
            brand = kitcore.read_json(root / 'brand' / 'brand.json', {}) or {}
            if str(((brand.get('qa') or {}) if isinstance(brand.get('qa'), dict) else {}).get('motion', '')).lower() == 'constant':
                return True
        return False

    def rel(self, p):
        try:
            return str(Path(p).relative_to(self.dir))
        except ValueError:
            return str(p)


def shot_text(words, i0, i1):
    return ' '.join(str(w['w']) for w in words[i0:i1 + 1])


def slug_word(w):
    s = unicodedata.normalize('NFKD', core(w))
    return re.sub(r'[^a-z0-9]+', '', s.encode('ascii', 'ignore').decode())[:16]


def draft_plan(reel):
    """The structure of a new plan (no creative fields), plus notes for the person running init."""
    words, notes = reel.words, []
    sents, source = sentence_spans(words, reel.script)
    if source == 'words':
        notes.append('script.txt does not line up with build/words.json (edited after the voice?), so sentences come from the '
                     'punctuation of the words')
    sentence_starts = {a for a, _ in sents}
    shots_ix = cut_shots(words, sents, reel.tail)
    cues = map_cues(words, reel.script_plan)
    for b, hit, _ in cues:
        if hit < 0:
            notes.append(f'script-plan beat {b.get("id", "?")}: its cue "{b.get("cue")}" is never spoken, so no shot carries it '
                         '(fix the cue in script-plan.json, then init --force)')
    shots, used = [], set()
    for n, (i0, i1, _) in enumerate(shots_ix):
        t0, t1 = cut_at(words, i0), end_at(words, i1, reel.tail)
        mine = [(b, hit) for b, hit, _ in cues if i0 <= hit <= i1]
        seeds = [hit for _, hit in mine]
        beats = pick_beats(words, i0, i1, t0, t1, seeds, sentence_starts, hook=(n == 0))
        visual = ' / '.join(str(b.get('visual', '')).strip() for b, _ in mine if str(b.get('visual', '')).strip())
        if n == 0 and not visual:
            first = next((b for b in ((reel.script_plan or {}).get('beats') or []) if isinstance(b, dict)), None) \
                if isinstance(reel.script_plan, dict) else None
            visual = str((first or {}).get('visual', '')).strip()
        text = shot_text(words, i0, i1)
        if n == 0:
            sid = '01-hook'
        else:
            last = n == len(shots_ix) - 1 and ASK_RX.search(text)
            best = max(beats, key=lambda i: (word_score(words, i, sentence_starts), -i)) if beats else i0
            stem = 'ask' if last else (slug_word(words[best]['w']) or 'shot')
            sid = f'{n + 1:02d}-{stem}'
            k = 2
            while sid in used:
                sid = f'{n + 1:02d}-{stem}{k}'
                k += 1
        used.add(sid)
        name = text if len(text) <= 40 else text[:40].rsplit(' ', 1)[0] + ' ...'
        shots.append({
            'id': sid, 'name': name, 'words': [i0, i1], 't0': t0, 't1': t1,
            'idea': text, 'hero': '', 'zone': '', 'on_stage': [],
            'direct': director.empty_direct(),
            'beats': [dict({'word': bare(words[i]['w']) or words[i]['w'], 'index': i, 't': round(float(words[i]['s']), 3), 'action': ''},
                           **director.empty_beat()) for i in beats],
            'alive': [], 'camera': '', 'new_props': [], 'tool': 'code', 'asset': '', 'sound': [], 'visual': visual,
        })
    plan = {'version': 2, 'style': reel.style, '_note': NOTE,
            'concept': {'world': '', 'props': [], 'wow': [], 'test': ''}, 'direction': director.empty_direction(), 'shots': shots}
    # a reel started in one of the brand's own styles (kit start --style <id>, tools/stylebook.py): the look is already decided
    try:
        import stylebook
        look, style_name = stylebook.direction_for(reel.dir)
    except Exception:                                        # pragma: no cover
        look, style_name = None, None
    if look:
        for key in director.LOOK_FIELDS:
            v = look.get(key)
            if isinstance(v, dict):
                plan['direction'][key] = dict(plan['direction'][key], **{k: x for k, x in v.items() if k in plan['direction'][key]})
            elif isinstance(v, str):
                plan['direction'][key] = v
        notes.append(f'the look comes from your style "{style_name}" (palette, light, lens, texture, type, motion, sound): decide this '
                     'reel\'s place, its silence and its peak, and change a look field only on purpose')
    return plan, notes


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def say(msg=''):
    print(msg)


# -- init ------------------------------------------------------------------------------------------------------------

def cmd_init(reel, force=False, refresh=False):
    if not reel.words:
        say(f'plan: no build/words.json in {reel.dir}. Voice the script first (python3 voice.py {reel.dir}), or for a timing preview '
            'with no key, kit scene <reel> stand-in. The plan is cut on the spoken words.')
        return 2
    if refresh:
        return refresh_times(reel)
    plan, notes = draft_plan(reel)
    if reel.plan_path.exists() and not force:
        old = kitcore.read_json(reel.plan_path, None)
        say(f'plan: {reel.rel(reel.plan_path)} already exists, so nothing was written.')
        if isinstance(old, dict) and isinstance(old.get('shots'), list):
            olds = [s for s in old['shots'] if isinstance(s, dict)]
            if len(olds) != len(plan['shots']):
                say(f'  a new draft has {len(plan["shots"])} shots; the file has {len(olds)}')
            for k in range(max(len(olds), len(plan['shots']))):
                a = olds[k] if k < len(olds) else None
                b = plan['shots'][k] if k < len(plan['shots']) else None
                if a and b and list(a.get('words') or []) != b['words']:
                    say(f'  shot {k + 1} ({a.get("id")}): words {a.get("words")} in the file, {b["words"]} in a new draft')
                elif a and not b:
                    say(f'  shot {k + 1} ({a.get("id")}): not in a new draft')
                elif b and not a:
                    say(f'  shot {k + 1} ({b["id"]}): new in a new draft, words {b["words"]}')
            if len(olds) == len(plan['shots']) and all(list(a.get('words') or []) == b['words'] for a, b in zip(olds, plan['shots'])):
                say('  a new draft has the same shots and word ranges as the file')
        else:
            say('  the file is not a valid plan')
        say('  --refresh-times updates only the times after a re-voice (keeps what you wrote); --force replaces the whole plan '
            '(what you wrote is lost).')
        return 1
    write_json(reel.plan_path, plan)
    lens = [s['t1'] - s['t0'] for s in plan['shots']]
    say(f'plan: {reel.rel(reel.plan_path)} written: {len(plan["shots"])} shots over {len(reel.words)} words, '
        f'{min(lens):.1f} to {max(lens):.1f} s (average {sum(lens) / len(lens):.1f} s), '
        f'{sum(len(s["beats"]) for s in plan["shots"])} beats.')
    for s in plan['shots']:
        say(f'  {s["id"]:<16} w {s["words"][0]:>3}-{s["words"][1]:<3} {s["t0"]:6.2f}-{s["t1"]:6.2f} s  beats: '
            + ', '.join(b['word'] for b in s['beats']))
    for n in notes:
        say(f'note: {n}')
    say('next: write the concept and every shot card (idea, hero, zone, beat actions, alive, camera), then the direction (the reel\'s '
        '"direction", each shot\'s "direct", each beat\'s before, after, ease and sound: studio/playbook/directing.md), then '
        'plan.py <reel> check.')
    return 0


def refresh_times(reel):
    plan = kitcore.read_json(reel.plan_path, None)
    if not isinstance(plan, dict) or not isinstance(plan.get('shots'), list):
        say(f'plan: no valid {PLAN_FILE} in {reel.dir} to refresh. Run plan.py <reel> init first.')
        return 2
    words, n = reel.words, len(reel.words)
    moved, lost, changed = 0, [], 0
    for s in plan['shots']:
        if not isinstance(s, dict):
            continue
        rng = s.get('words') if isinstance(s.get('words'), list) and len(s.get('words')) == 2 else None
        if not rng or not all(isinstance(x, int) for x in rng) or not (0 <= rng[0] <= rng[1] < n):
            lost.append(f'{s.get("id")}: words {rng} are outside build/words.json ({n} words)')
            continue
        i0, i1 = rng
        t0, t1 = cut_at(words, i0), end_at(words, i1, reel.tail)
        if (s.get('t0'), s.get('t1')) != (t0, t1):
            changed += 1
        s['t0'], s['t1'] = t0, t1
        for b in s.get('beats') or []:
            if not isinstance(b, dict):
                continue
            i = b.get('index')
            if isinstance(i, int) and 0 <= i < n and core(words[i]['w']) == core(b.get('word', '')):
                b['t'] = round(float(words[i]['s']), 3)
                continue
            near = [j for j in range(i0, i1 + 1) if core(words[j]['w']) == core(b.get('word', ''))]
            if near:
                j = min(near, key=lambda j: (abs(j - (i if isinstance(i, int) else j)), j))
                b['index'], b['t'] = j, round(float(words[j]['s']), 3)
                moved += 1
            else:
                lost.append(f'{s.get("id")}: beat "{b.get("word")}" is no longer spoken in words {i0}-{i1}')
    write_json(reel.plan_path, plan)
    say(f'plan: times refreshed from build/words.json in {reel.rel(reel.plan_path)}: {changed} shot(s) retimed, {moved} beat(s) '
        'moved to the same word; everything you wrote is kept.')
    last = plan['shots'][-1].get('words') if plan['shots'] and isinstance(plan['shots'][-1], dict) else None
    if isinstance(last, list) and len(last) == 2 and last[1] != n - 1:
        say(f'note: the plan ends at word {last[1]} but build/words.json has {n} words (0 to {n - 1}): the script changed. Fix the '
            'shots\' word ranges, or init --force for a new draft.')
    for m in lost:
        say(f'note: {m} (check will flag it)')
    return 0


# -- direct: add the direction fields to a plan that has none ---------------------------------------------------------

def cmd_direct(reel):
    plan = kitcore.read_json(reel.plan_path, None)
    if not isinstance(plan, dict) or not isinstance(plan.get('shots'), list):
        say(f'plan: no valid {PLAN_FILE} in {reel.dir} to direct. Run plan.py <reel> init first.')
        return 2
    was = plan.get('version')
    added = director.upgrade(plan)
    if not added and was == 2:
        say(f'plan: {reel.rel(reel.plan_path)} already has every direction field (version 2); nothing was changed.')
    else:
        plan['_note'] = NOTE
        write_json(reel.plan_path, plan)
        nb = sum(len([b for b in (s.get('beats') or []) if isinstance(b, dict)]) for s in plan['shots'] if isinstance(s, dict))
        say(f'plan: {reel.rel(reel.plan_path)} is now version 2: the empty direction fields were added ({added} in all) and everything '
            'you wrote is kept.')
        say(f'  write "direction" for the reel, "direct" for each of the {len(plan["shots"])} shots, and before, after, ease and sound '
            f'on each of the {nb} beats (studio/playbook/directing.md).')
    say('next: plan.py <reel> check (it names every decision still missing), kit animatic, then Gate B again: the plan changed.')
    return 0


# -- check -----------------------------------------------------------------------------------------------------------

def text_of(v):
    return str(v).strip() if isinstance(v, (str, int, float)) and not isinstance(v, bool) else ''


def list_of(v):
    return [str(x).strip() for x in v if str(x).strip()] if isinstance(v, list) else ([str(v).strip()] if text_of(v) else [])


def same_words(a, b):
    return re.sub(r'\s+', ' ', ' '.join(core(x) for x in str(a).split())).strip() == \
        re.sub(r'\s+', ' ', ' '.join(core(x) for x in str(b).split())).strip()


def reel_type(reel):
    """The reel's type (News, Repo, Demo, Tip ...) from its row in the brand's plan.md (the Angle column), or ''."""
    try:
        d = Path(reel.dir).resolve()
        for p in [d] + list(d.parents)[:6]:
            pm = p / 'brand' / 'plan.md'
            if pm.is_file():
                for line in pm.read_text(encoding='utf-8').split('\n'):
                    if line.startswith('| 20'):
                        c = [x.strip() for x in line.split('|')]
                        if len(c) > 6 and c[5] == d.name:
                            return c[4].lower()
                return ''
    except Exception:
        return ''
    return ''


def device_findings(reel, plan, shots, ids, add):
    """Optional devices (owner 2026-12-07, from the story-arc and novelty reels): proof-card, open-loop-bar, loop-ending."""
    names = lambda s: [str(x).lower() for x in (s.get('devices') or [])] if isinstance(s.get('devices'), list) else []
    sl = [s for s in shots if isinstance(s, dict)]
    has = lambda n: any(n in names(s) for s in sl)
    if reel_type(reel) in ('news', 'repo', 'demo', 'warning') and not has('proof-card'):
        add('WARN', 'proof-card', None, 'a news-type reel shows its proof: one shot with "devices": ["proof-card"], the official page rebuilt '
            '(address bar visible, the exact line quoted, a SOURCE badge). No reference on screen, no claim')
    dv = plan.get('devices') if isinstance(plan.get('devices'), dict) else {}
    loops = dv.get('open_loops') if isinstance(dv.get('open_loops'), list) else []
    if has('open-loop-bar') and not loops:
        add('WARN', 'open-loop-bar', None, 'a shot uses the open-loop progress bar but plan "devices" has no "open_loops": list each flag as '
            '{"label": "NOBODY?", "opens_shot": id, "closes_shot": id}')
    order = {i: k for k, i in enumerate(ids)}
    for lp in loops:
        if not isinstance(lp, dict):
            continue
        a, b = lp.get('opens_shot'), lp.get('closes_shot')
        if a not in order or b not in order:
            add('WARN', 'open-loop-bar', None, f'open loop "{lp.get("label", "?")}" names a shot that does not exist ({a}, {b})')
        elif order[a] >= order[b]:
            add('WARN', 'open-loop-bar', None, f'open loop "{lp.get("label", "?")}" closes in shot {b}, which is not after the shot that opens it ({a})')
    if dv.get('loop_ending') or has('loop-ending'):
        if not sl or 'loop' not in (str(sl[-1].get('visual', '')) + ' ' + str(sl[-1].get('idea', ''))).lower():
            add('WARN', 'loop-ending', None, 'a loop ending is on, but the last shot does not say how it returns to the first frame: write it in the last shot\'s "visual" '
                '(a reel shorter than about 20 s loops best; the end frame equals frame 0)')


def run_check(reel):
    """-> (findings, summary, plan, raw bytes). A finding is {level, rule, shot, message}."""
    out = []

    def add(level, rule, shot, msg):
        out.append({'level': level, 'rule': rule, 'shot': shot, 'message': msg})

    summary = {}
    if not reel.plan_path.is_file():
        add('ERROR', 'file', None, f'there is no {PLAN_FILE}: run plan.py <reel> init first')
        return out, summary, None, b''
    raw = reel.plan_path.read_bytes()
    try:
        plan = json.loads(raw.decode('utf-8'))
    except (ValueError, UnicodeDecodeError) as e:
        add('ERROR', 'file', None, f'{PLAN_FILE} is not valid JSON ({e}); fix the file (a missing comma or quote) and check again')
        return out, summary, None, raw
    if not isinstance(plan, dict) or not isinstance(plan.get('shots'), list) or not plan['shots']:
        add('ERROR', 'file', None, f'{PLAN_FILE} needs an object with a non-empty "shots" list (see studio/playbook/visual-plan.md)')
        return out, summary, plan, raw
    if plan.get('version') not in (1, 2):
        add('ERROR', 'file', None, f'"version" is {plan.get("version")!r}; this checker reads version 1 (no direction) and 2 (directed)')
    if not (reel.dir / 'reel.json').is_file():
        add('ERROR', 'file', None, 'there is no reel.json beside the plan, so its style cannot be checked')
    elif str(plan.get('style', '')) != reel.style:
        add('ERROR', 'file', None, f'"style" is "{plan.get("style")}" but reel.json says "{reel.style}": plan for the reel\'s style, or '
            'change reel.json first')
    for u in kitcore.unknown_placements(reel.cfg):           # reel.json "placements" (studio/playbook/placements.md); absent: nothing here
        add('WARN', 'placements', None, f'reel.json "placements" lists "{u}", which the kit does not know ({", ".join(kitcore.placement_ids())}): '
            'it is ignored, so no shot is built for it')
    words, n = reel.words, len(reel.words)
    if not n:
        add('ERROR', 'file', None, 'there is no build/words.json: voice the script first; every time in the plan comes from the words')
        return out, summary, plan, raw

    shots = plan['shots']
    ranges = []
    for k, s in enumerate(shots):
        sid = s.get('id') if isinstance(s, dict) and text_of(s.get('id')) else f'shot {k + 1}'
        rng = s.get('words') if isinstance(s, dict) else None
        ok = isinstance(rng, list) and len(rng) == 2 and all(isinstance(x, int) and not isinstance(x, bool) for x in rng)
        if not isinstance(s, dict):
            add('ERROR', 'file', sid, 'a shot must be an object')
            ranges.append(None)
        elif not ok:
            add('ERROR', 'coverage', sid, f'"words" must be [first, last] word indices from build/word_index.txt (it is {rng!r})')
            ranges.append(None)
        elif not (0 <= rng[0] <= rng[1] < n):
            add('ERROR', 'coverage', sid, f'words {rng[0]} to {rng[1]} are outside build/words.json (0 to {n - 1}); after a re-voice '
                'with changed words, fix the ranges or init --force')
            ranges.append(None)
        else:
            ranges.append((rng[0], rng[1]))
    ids = [text_of(s.get('id')) if isinstance(s, dict) else '' for s in shots]
    for k, sid in enumerate(ids):
        if not sid:
            add('ERROR', 'file', f'shot {k + 1}', 'the shot has no "id" (like "02-laptop"): scaffold names its file after it')
        elif not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]*', sid):
            add('ERROR', 'file', sid, 'an id may only use letters, digits, "-" and "_" (it becomes a file name)')
        elif ids.index(sid) != k:
            add('ERROR', 'file', sid, 'two shots have this id: give each its own')
    good = [r for r in ranges if r]
    if len(good) == len(ranges):
        if ranges[0][0] != 0:
            add('ERROR', 'coverage', ids[0] or 'shot 1', f'the first shot starts at word {ranges[0][0]}; it must start at word 0')
        for k in range(1, len(ranges)):
            a, b = ranges[k - 1], ranges[k]
            if b[0] > a[1] + 1:
                add('ERROR', 'coverage', ids[k], f'words {a[1] + 1} to {b[0] - 1} belong to no shot (a gap after {ids[k - 1]}): widen a shot '
                    'to cover them')
            elif b[0] <= a[1]:
                add('ERROR', 'coverage', ids[k], f'words {b[0]} to {min(a[1], b[1])} are in {ids[k - 1]} too (an overlap, or shots out '
                    'of order): each word belongs to exactly one shot')
        if ranges[-1][1] != n - 1:
            add('ERROR', 'coverage', ids[-1], f'the last shot ends at word {ranges[-1][1]} but the voice has words up to {n - 1}: the '
                'last shot must end on the last word')
    coverage_ok = not any(f['rule'] == 'coverage' for f in out)

    # times: recomputed from the words, never trusted from the file
    times, stale = [], 0
    for k, s in enumerate(shots):
        r = ranges[k]
        if not r:
            times.append(None)
            continue
        t0, t1 = cut_at(words, r[0]), end_at(words, r[1], reel.tail)
        times.append((t0, t1))
        try:
            if abs(float(s.get('t0')) - t0) > 0.02 or abs(float(s.get('t1')) - t1) > 0.02:
                stale += 1
        except (TypeError, ValueError):
            stale += 1
    if stale:
        add('WARN', 'stale', None, f'{stale} shot(s) have t0/t1 that do not match build/words.json (a re-voice?): run plan.py <reel> '
            'init --refresh-times; the check uses the times from the words')

    for k, s in enumerate(shots):
        if not isinstance(s, dict) or not times[k]:
            continue
        sid, (t0, t1), (i0, i1) = ids[k], times[k], ranges[k]
        d = t1 - t0
        if d > 8.0:
            add('ERROR', 'shot-length', sid, f'{d:.1f} s is far too long for one shot (over 8 s): split it at a clause into shots of '
                '1.5 to 5 s')
        elif d > 6.5:
            add('WARN', 'shot-length', sid, f'{d:.1f} s is long (over 6.5 s): split it at a clause, shots run best at 1.5 to 5 s')
        elif d > 5.0:
            add('WARN', 'shot-length', sid, f'{d:.1f} s is a little long (5 to 6.5 s): split it if it has two ideas')
        elif d < 0.8:
            add('ERROR', 'shot-length', sid, f'{d:.2f} s is too short to read (under 0.8 s): merge it into the shot before or after')
        elif d < 1.0:
            add('WARN', 'shot-length', sid, f'{d:.2f} s is very short (under 1 s): merge it unless it is a deliberate hit')
        # the card
        spoken = shot_text(words, i0, i1)
        idea = text_of(s.get('idea'))
        if not idea:
            add('ERROR', 'shot-card', sid, 'no "idea": say the one idea of this shot in one sentence')
        elif same_words(idea, spoken):
            add('ERROR', 'shot-card', sid, '"idea" is still the spoken words init drafted: rewrite it as the one idea the viewer gets '
                'from this shot')
        if not text_of(s.get('hero')):
            add('ERROR', 'shot-card', sid, 'no "hero": name the one thing the viewer looks at')
        zone = text_of(s.get('zone')).lower()
        if not zone:
            add('ERROR', 'shot-card', sid, 'no "zone": say where the hero sits (top, middle, lower or full)')
        elif zone not in ZONES:
            zb = kitcore.zone_bands(reel.cfg)
            add('ERROR', 'shot-card', sid, f'"zone" is "{zone}": use top (y {zb["top"][0]} to {zb["top"][1]}), middle ({zb["middle"][0]} to {zb["middle"][1]}), '
                f'lower ({zb["lower"][0]} to {zb["lower"][1]}) or full')
        if not text_of(s.get('camera')):
            add('ERROR', 'shot-card', sid, 'no "camera": push, drift, kick, cut, whip or hold-with-drift, and on which word')
        if not list_of(s.get('alive')):
            add('ERROR', 'shot-card', sid, 'no "alive" item: give every element an idle life (ticks, sways, types, blinks, floats) so '
                'nothing sits still')
        # beats
        beats = [b for b in (s.get('beats') or []) if isinstance(b, dict)] if isinstance(s.get('beats'), list) else []
        if not beats:
            add('ERROR', 'beats', sid, 'no beat: put at least one stressed word (a beat) in the shot, with what changes on it')
        else:
            need = max(1, int(d // 1.2))
            if len(beats) < need:
                add('WARN', 'beats', sid, f'{len(beats)} beat(s) in {d:.1f} s: aim for about one every 1.2 s ({need}); add a change on '
                    'another stressed word')
        bt = []
        for b in beats:
            i, wd = b.get('index'), text_of(b.get('word'))
            if not isinstance(i, int) or isinstance(i, bool) or not (0 <= i < n):
                add('ERROR', 'beat-word', sid, f'beat "{wd}" has no valid "index" (a word number from build/word_index.txt)')
                continue
            if not (i0 <= i <= i1):
                add('ERROR', 'beat-word', sid, f'beat "{wd or words[i]["w"]}" is word {i}, which is not spoken in this shot (words {i0} '
                    f'to {i1}): move it to the shot that says it, or pick a word of this shot')
                continue
            if wd and core(wd) != core(words[i]['w']):
                add('ERROR', 'beat-word', sid, f'beat "{wd}" is word {i}, but word {i} is "{words[i]["w"]}": fix the index or the word')
                continue
            ts = round(float(words[i]['s']), 3)
            try:
                if abs(float(b.get('t')) - ts) > 0.02:
                    add('ERROR', 'beat-word', sid, f'beat "{wd}" has t {b.get("t")} but the word starts at {ts:.2f} s: run '
                        'plan.py <reel> init --refresh-times (never type seconds)')
            except (TypeError, ValueError):
                add('ERROR', 'beat-word', sid, f'beat "{wd}" has no "t": run plan.py <reel> init --refresh-times')
            if not text_of(b.get('action')):
                add('ERROR', 'beats', sid, f'beat "{wd or words[i]["w"]}" has no "action": say what enters or changes on this word')
            bt.append((ts, wd or words[i]['w'], i))
        bt.sort()
        for (ta, wa, _), (tb, wb, _) in zip(bt, bt[1:]):
            if tb - ta < 0.25:
                add('WARN', 'beat-spacing', sid, f'beats "{wa}" and "{wb}" are {tb - ta:.2f} s apart: under 0.25 s neither reads; drop '
                    'one or move it to another word')
        # tool
        tool = text_of(s.get('tool')).lower() or 'code'
        if tool not in TOOLS:
            add('ERROR', 'asset', sid, f'"tool" is "{tool}": use code, blender, generated or clip')
        elif tool != 'code':
            asset = text_of(s.get('asset'))
            if not asset:
                add('ERROR', 'asset', sid, f'tool "{tool}" needs an "asset" (the clip, render or licensed asset id it uses): name it, '
                    'or make the shot in code')
            elif ('/' in asset or re.search(r'\.\w{2,4}$', asset)) and not (reel.dir / asset).exists():
                add('WARN', 'asset', sid, f'asset "{asset}" is not in the reel folder yet: make it before the build')
        if reel.no_face() and PRESENTER_RX.search(text_of(s.get('hero'))):
            add('ERROR', 'no-face', sid, f'hero "{text_of(s.get("hero"))}" is the presenter, but this is a no-face reel (presenter '
                'false or constant motion): make an object or a place the hero')

    # the hook
    s0 = shots[0] if isinstance(shots[0], dict) else {}
    if times and times[0]:
        t0 = times[0][0]
        early = [b for b in (s0.get('beats') or []) if isinstance(b, dict) and isinstance(b.get('index'), int)
                 and 0 <= b['index'] < n and float(words[b['index']]['s']) < t0 + HOOK_WINDOW]
        if not early:
            add('ERROR', 'hook', ids[0], f'the hook has no beat in its first {HOOK_WINDOW} s: the first frame must already be '
                'changing on a stressed word; add a beat on an early word')
    if not text_of(s0.get('visual')):
        add('ERROR', 'hook', ids[0], 'the hook has no "visual": say what the viewer sees at frame 0 (the payoff or the conflict, '
            'already moving)')
    # the ask
    last = shots[-1] if isinstance(shots[-1], dict) else {}
    lr = ranges[-1]
    said = shot_text(words, lr[0], lr[1]) if lr else ''
    kw = str(((reel.cfg.get('cta') or {}) if isinstance(reel.cfg.get('cta'), dict) else {}).get('keyword') or '').strip()
    carried = bool(ASK_RX.search(said) or scriptlint.ASK_LINE.search(said) or (kw and re.search(rf'\b{re.escape(kw)}\b', said, re.I)))
    if not carried:
        whole = shot_text(words, 0, n - 1)
        where = 'an earlier shot' if (ASK_RX.search(whole) or (kw and re.search(rf'\b{re.escape(kw)}\b', whole, re.I))) else 'no shot'
        add('WARN', 'ask', ids[-1], f'the last shot does not carry the ask ({where} says it): end on the brand\'s ask (save, follow, '
            'comment the keyword) shown large')
    # repeats
    def key(s):
        return (text_of(s.get('zone')).lower(), re.sub(r'\s+', ' ', text_of(s.get('hero')).lower())) if isinstance(s, dict) else ('', '')
    for k in range(2, len(shots)):
        a, b, c = key(shots[k - 2]), key(shots[k - 1]), key(shots[k])
        if a == b == c and a[0] and a[1]:
            add('WARN', 'repeat', ids[k], f'three shots in a row ({ids[k - 2]}, {ids[k - 1]}, {ids[k]}) have the same zone and hero '
                '("' + a[1] + '" ' + a[0] + '): move the hero or change what it is')
    # the concept
    c = plan.get('concept') if isinstance(plan.get('concept'), dict) else {}
    miss = []
    if not text_of(c.get('world')):
        miss.append('a world (one object, machine or place whose behaviour is the argument)')
    props = list_of(c.get('props'))
    if not 3 <= len(props) <= 6:
        miss.append(f'3 to 6 props invented from this script (it has {len(props)})')
    if not list_of(c.get('wow')):
        miss.append('a wow (one per section)')
    if not text_of(c.get('test')):
        miss.append('the test (why this frame could not sit in someone else\'s reel)')
    if miss:
        add('ERROR', 'concept', None, 'the concept is not complete: it needs ' + '; '.join(miss))
    # the script plan's cues
    if coverage_ok:
        for b, hit, end in map_cues(words, reel.script_plan):
            if hit < 0:
                add('ERROR', 'cue', None, f'script-plan beat {b.get("id", "?")} cues "{b.get("cue")}", which is never spoken: fix the cue '
                    'in script-plan.json (kit script checks it)')
                continue
            k = next((k for k, r in enumerate(ranges) if r and r[0] <= hit <= r[1]), None)
            if k is None:
                continue
            idx = {b2.get('index') for b2 in (shots[k].get('beats') or []) if isinstance(b2, dict)}
            if not any(i in idx for i in range(hit, end + 1)):
                add('ERROR', 'cue', ids[k], f'script-plan beat {b.get("id", "?")} changes the picture on "{b.get("cue")}" (word {hit}), '
                    'but this shot has no beat on it: add a beat on that word')
    # pace over the whole reel
    valid = [t for t in times if t]
    if valid:
        length = max(t[1] for t in valid)
        nbeats = sum(len([b for b in (s.get('beats') or []) if isinstance(b, dict)]) for s in shots if isinstance(s, dict))
        cuts = len(shots) - 1
        rate = (nbeats + cuts) / length if length > 0 else 0
        if rate < 0.8:
            add('WARN', 'change-rate', None, f'{rate:.2f} changes a second (beats plus cuts) over the reel; aim for 0.8 or more: add '
                'beats on stressed words or cut long shots')
        lens = [t[1] - t[0] for t in valid]
        tools = {}
        for s in shots:
            if isinstance(s, dict):
                t = text_of(s.get('tool')).lower() or 'code'
                tools[t] = tools.get(t, 0) + 1
        summary = {'shots': len(shots), 'length': round(length, 2), 'average_shot': round(sum(lens) / len(lens), 2),
                   'beats': nbeats, 'beats_per_second': round(nbeats / length, 2) if length else 0,
                   'cuts_per_second': round(cuts / length, 2) if length else 0, 'changes_per_second': round(rate, 2),
                   'tools': tools}
        if kitcore.multi_placement(reel.cfg):                 # only a reel that declares feed placements: the zones it is built in
            sb = kitcore.safe_box(reel.cfg)
            summary['placements'] = {'placements': kitcore.placements(reel.cfg), 'safe_box': list(sb),
                                     'zones': {z: list(b) for z, b in kitcore.zone_bands(reel.cfg).items()}}
    try:
        device_findings(reel, plan, shots, ids, add)
    except Exception as e:                                   # pragma: no cover
        add('WARN', 'devices', None, f'the device checks could not run ({e})')
    # the direction (tools/director.py, studio/playbook/directing.md): required in a version 2 plan, which is what init writes
    if director.is_directed(plan):
        director.check_plan(plan, words, shots, ids, ranges, add)
        if summary:
            summary['directed'] = True
    else:
        add('WARN', 'direction', None, 'this is a version 1 plan: nothing in it decides the light, the lens, the layers, the wind-ups or '
            'the sound, so each falls to a default. Run  plan.py <reel> direct  to add those fields (it keeps what you wrote)')
    return out, summary, plan, raw


def cmd_check(reel, as_json=False):
    findings, summary, plan, raw = run_check(reel)
    errors = [f for f in findings if f['level'] == 'ERROR']
    warns = [f for f in findings if f['level'] == 'WARN']
    ok = not errors
    result = {'ok': ok, 'plan_sha256': hashlib.sha256(raw).hexdigest() if raw else None,
              'shots': len(plan['shots']) if isinstance(plan, dict) and isinstance(plan.get('shots'), list) else 0,
              'errors': errors, 'warnings': warns, 'summary': summary,
              'checked_at': datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()}
    write_json(reel.dir / 'build' / CHECK_FILE, result)
    if as_json:
        print(json.dumps(result, indent=2, ensure_ascii=False))
        return 0 if ok else 1
    say(f'# Visual plan check: {reel.dir.name}')
    for f in errors + warns:
        say(f'{f["level"]:<5} {(f["shot"] or "plan"):<16} {f["rule"]}: {f["message"]}')
    if summary:
        tools = ', '.join(f'{k} {v}' for k, v in sorted(summary['tools'].items()))
        say(f'summary: {summary["shots"]} shots over {summary["length"]:.1f} s, average shot {summary["average_shot"]:.1f} s, '
            f'{summary["beats_per_second"]:.2f} beats a second, {summary["cuts_per_second"]:.2f} cuts a second, '
            f'{summary["changes_per_second"]:.2f} changes a second; tools: {tools}')
        if summary.get('placements'):
            pz = summary['placements']
            say(f'placements: {", ".join(pz["placements"])}: every shot is built inside x {pz["safe_box"][0]} to {pz["safe_box"][2]}, '
                f'y {pz["safe_box"][1]} to {pz["safe_box"][3]} (the zones: ' + ', '.join(f'{z} {a} to {b}' for z, (a, b) in pz['zones'].items()) + ')')
    say(f'{len(errors)} error(s), {len(warns)} warning(s): {"PASS" if ok else "FAIL"}  (build/{CHECK_FILE})')
    return 0 if ok else 1


# -- scaffold --------------------------------------------------------------------------------------------------------

def styles_registry():
    reg = kitcore.read_json(kitcore.KIT_ROOT / 'styles' / 'STYLES.json', {}) or {}
    return {s.get('id'): s for s in reg.get('styles') or [] if isinstance(s, dict)}


def js_str(s):
    return json.dumps(str(s), ensure_ascii=False)


def line_comment(prefix, text, width=118):
    """Wrap text into // comment lines."""
    words, lines, cur = str(text).replace('\n', ' ').split(), [], ''
    for w in words:
        if cur and len(prefix) + len(cur) + 1 + len(w) > width:
            lines.append(prefix + cur)
            cur = w
        else:
            cur = f'{cur} {w}' if cur else w
    if cur:
        lines.append(prefix + cur)
    return lines or [prefix.rstrip()]


def card_comment(s, words, prefix='// '):
    i0, i1 = s['words']
    out = line_comment(prefix, f'{s["id"]}: {text_of(s.get("name"))}  (words {i0} to {i1}, {s["t0"]:.2f} to {s["t1"]:.2f} s)')
    out += line_comment(prefix, f'says: "{shot_text(words, i0, i1)}"')
    for label, key in (('idea', 'idea'), ('hero', 'hero'), ('zone', 'zone'), ('camera', 'camera'), ('visual', 'visual'),
                       ('tool', 'tool'), ('asset', 'asset')):
        v = text_of(s.get(key))
        if v:
            out += line_comment(prefix, f'{label}: {v}')
    for label, key in (('on stage', 'on_stage'), ('alive', 'alive'), ('new props', 'new_props'), ('sound', 'sound')):
        v = list_of(s.get(key))
        if v:
            out += line_comment(prefix, f'{label}: ' + '; '.join(x if isinstance(x, str) else json.dumps(x) for x in v))
    for line in director.stub_lines(s):
        out += line_comment(prefix, line)
    return out


def beat_direction(b):
    """A beat's direction as one bracketed note for a stub comment, or '' when the plan has none."""
    parts = [f'{k}: {text_of(b.get(k))}' for k in ('before', 'after', 'ease', 'sound') if text_of(b.get(k))]
    return ('  [' + ' | '.join(parts) + ']') if parts else ''


def short_label(text, limit=24):
    """The on-screen tab label of a print scene: lower case, cut on a word boundary."""
    t = re.sub(r'\s+', ' ', str(text)).strip().lower().rstrip(' .')
    if len(t) <= limit:
        return t
    cut = t[:limit].rsplit(' ', 1)[0]
    return cut if cut else t[:limit]


def beat_name(word, used, prefix='T_'):
    stem = re.sub(r'[^A-Za-z0-9]+', '_', unicodedata.normalize('NFKD', bare(word)).encode('ascii', 'ignore').decode()).strip('_').upper()
    stem = stem or 'BEAT'
    if stem[0].isdigit():
        stem = 'N' + stem
    name, k = prefix + stem, 2
    while name in used:
        name = f'{prefix}{stem}_{k}'
        k += 1
    used.add(name)
    return name


def camel(name):
    parts = name.lower().split('_')
    return parts[0] + ''.join(p.capitalize() for p in parts[1:])


def print_norm(w):
    """styles/print/runtime/words.js norm(): what wordAt() matches on (prefix)."""
    s = str(w).lower().replace('\u2019', "'")
    return re.sub(r"[^a-z0-9$\u20ac\u00a3%'\u00c0-\uffff-]", '', s)


def depth_plain(w):
    """styles/depth/runtime/cutlist.js plain(): what shot.at() matches on (exact first)."""
    return ''.join(ch for ch in str(w).lower() if ch.isalnum() or ch == "'")


def scene_norm(w):
    """styles/_core/runtime.js normWord(): what V.at() matches on (exact first)."""
    s = unicodedata.normalize('NFKD', str(w).lower())
    return ''.join(ch for ch in s if ch.isalnum() and not unicodedata.combining(ch))


def plan_beats(s, words):
    out = []
    for b in s.get('beats') or []:
        if isinstance(b, dict) and isinstance(b.get('index'), int) and 0 <= b['index'] < len(words):
            out.append(b)
    return sorted(out, key=lambda b: (float(words[b['index']]['s']), b['index']))


def scaffold_print(reel, plan, files):
    words, shots = reel.words, plan['shots']
    used, cut_names = set(), []
    lines = [
        '/* timeline: written by `kit plan <reel> scaffold` from visual-plan.json (the plan is the source of truth; change the plan,',
        '   then the code). It runs after build/words.json is loaded and before the scene files, so every scene sees the cuts.',
        '   Each cut is a word, never a typed second: planCutAt(i) starts the shot on the plan\'s word i, 0.1 s',
        '   before it, never inside the word before it (the same rule plan.py uses). Helpers: styles/print/GUIDE.md 2.8. */',
        '',
        'SCENE_FILES = [' + ', '.join(js_str(s['id']) for s in shots) + '].map(id => `scenes/${id}.js`);',
        '',
        '// the shot that starts on `word` (the nth one beginning with it, from `after` on), 0.1 s early; `fallback` when it is not said',
        'function planCut(word, after, nth, fallback) {',
        '  const i = wordIndex(word, after, nth);',
        '  if (i < 0) return fallback;',
        '  return Math.min(wi(i), Math.max(wi(i) - 0.1, i > 0 ? wiE(i - 1) : 0));',
        '}',
        '// the shot that starts on word number `i` of build/words.json (the plan\'s own index), 0.1 s early: exact, never a repeated word by mistake',
        'function planCutAt(i) {',
        '  return Math.min(wi(i), Math.max(wi(i) - 0.1, i > 0 ? wiE(i - 1) : 0));',
        '}',
    ]
    prev = '0'
    for k, s in enumerate(shots[1:], start=1):
        i0 = s['words'][0]
        w = print_norm(words[i0]['w'])
        prev_start = shots[k - 1]['words'][0]
        nth = sum(1 for j in range(prev_start, i0 + 1) if print_norm(words[j]['w']).startswith(w)) if w else 1
        name = f'CUT_{k + 1:02d}'
        cut_names.append(name)
        total = float(words[-1]['e']) or 1.0
        # the plan's own word index, not "the nth word like it after the last cut": repeated words ("the", "so") made the counted version land on the wrong shot
        lines.append(f'const {name} = planCutAt({i0});   '
                     f'// {s["id"]}: "{shot_text(words, i0, min(i0 + 5, s["words"][1]))}" (word {i0})')
        prev = name
    lines += ['', 'TIMELINE = () => [', f'  [{js_str(shots[0]["id"])}, 0],']
    for k, s in enumerate(shots[1:], start=1):
        lines.append(f'  [{js_str(s["id"])}, {cut_names[k - 1]}],')
    lines += ['];', '',
              '// captions: null = automatic phrases and key words (reel.json captions.emphasize lists words to mark)',
              'PHRASES = null;', '', '// the top-right readout (optional): t => ({ k: \'LABEL\', v: \'value\', hot: bool })',
              'READOUT = null;', '',
              '// transitions and reel-wide sounds (styles/print/GUIDE.md 2.9), from the plan\'s camera and sound notes, e.g.',
              '// wipe(CUT_02, 1); cue(CUT_02 - 0.12, \'whoosh\', -4);', '']
    files.append(('timeline.js', '\n'.join(lines)))
    for k, s in enumerate(shots):
        s0 = 'CUT_%02d' % (k + 1) if k else '0'
        s1 = 'CUT_%02d' % (k + 2) if k + 1 < len(shots) else 'DUR_END()'
        body = ['/* ' + s['id'] + ': a stub written by `kit plan <reel> scaffold` from visual-plan.json. It is a valid empty shot: the',
                '   beat times below are cued on the plan\'s words, and the card is in the comments. Draw it with',
                '   styles/print/GUIDE.md (Part 2 and the toolbox), props invented for THIS script; never paste the examples. */']
        body += card_comment(s, words)
        body += ['(() => {', f'  const S0 = {s0}, S1 = {s1};   // this shot\'s cuts (timeline.js)']
        names, used_b = [], set()
        for b in plan_beats(s, words):
            i = b['index']
            w = print_norm(words[i]['w'])
            nth = sum(1 for j in range(s['words'][0], i + 1) if print_norm(words[j]['w']).startswith(w)) or 1
            u = (float(words[i]['s']) - s['t0']) / max(0.01, s['t1'] - s['t0'])
            nm = beat_name(b.get('word') or words[i]['w'], used_b)
            names.append((nm, b))
            body.append(f'  const {nm} = wordAt({js_str(w)}, S0, {nth}, lerp(S0, S1, {min(max(u, 0), 1):.2f}));   '
                        f'// "{bare(words[i]["w"])}" word {i}: {text_of(b.get("action")) or "(no action in the plan yet)"}')
        body += ['', f'  SC[{js_str(s["id"])}] = {{',
                 f'    label: {js_str("// " + ("%02d" % (k + 1)) + " - " + short_label(text_of(s.get("name")) or s["id"]))},',
                 '    draw: (T, K, t) => {',
                 '      // the beats, in the order they happen:']
        for nm, b in names:
            body.append(f'      // t >= {nm}: {text_of(b.get("action")) or "(write the action)"}{beat_direction(b)}')
        for a in list_of(s.get('alive')):
            body.append(f'      // alive: {a}')
        body += ['    },', '    guy: t => act(t),   // the presenter (none when reel.json "presenter" is false)', '  };', '})();', '']
        files.append((f'scenes/{s["id"]}.js', '\n'.join(body)))


def scaffold_depth(reel, plan, files):
    words, shots = reel.words, plan['shots']
    lines = ['// The cut list, written by `kit plan <reel> scaffold` from visual-plan.json: each cut starts on its first word (a word',
             '// index from build/word_index.txt, so it matches the plan exactly). title: 2 to 5 words, the point of the shot.',
             '// turn: \'cut\' (default), \'soft\', \'whip\' or \'swoop\' (styles/depth/GUIDE.md, cuts.js).',
             'export default ({ lines, at }) => [']
    for k, s in enumerate(shots):
        i0 = s['words'][0]
        nm = text_of(s.get('name'))
        title = nm.upper() if nm and len(nm.split()) <= 5 and not nm.endswith('...') and not same_words(nm, shot_text(words, *s['words'])) else ''
        lines.append(f'  {{ id: {js_str(s["id"])}, from: {0 if k == 0 else i0}, title: {js_str(title)} }},   '
                     f'// "{shot_text(words, i0, min(i0 + 5, s["words"][1]))}"')
    lines += ['];', '']
    files.append(('cuts.js', '\n'.join(lines)))
    for s in shots:
        i0, i1 = s['words']
        t_cut = float(words[i0]['s']) if i0 else 0.0
        body = [f'// {s["id"]}: a stub written by `kit plan <reel> scaffold` from visual-plan.json. A valid empty shot: the beat times',
                '// are cued on the plan\'s words with shot.at(), the card is in the comments. Build it with styles/depth/GUIDE.md',
                '// (a set from k.rooms, gear, Bix or no host), props invented for THIS script.']
        body += card_comment(s, words)
        body += ['export default {', '  build(k, shot) {', '    const S = (shot.s = {});',
                 '    // the set (one of k.rooms, styles/depth/GUIDE.md "The sets"): shot.set = k.rooms.<set>(shot.root, { ... });']
        used_b = set()
        acts = []
        for b in plan_beats(s, words):
            i = b['index']
            p = depth_plain(words[i]['w'])
            nth = sum(1 for j in range(len(words)) if j < i and float(words[j]['s']) >= t_cut - 0.35 and depth_plain(words[j]['w']) == p)
            u = (float(words[i]['s']) - s['t0']) / max(0.01, s['t1'] - s['t0'])
            nm = camel(beat_name(b.get('word') or words[i]['w'], used_b, 't_'))
            nth_arg = f', {nth}' if nth else ''
            body.append(f'    S.{nm} = shot.at({js_str(p)}, {min(max(u, 0), 1):.2f}{nth_arg});   // "{bare(words[i]["w"])}" word {i}: '
                        f'{text_of(b.get("action")) or "(no action in the plan yet)"}')
            acts.append((nm, b))
        body += ['  },', '', '  frame(k, t, shot) {', '    const S = shot.s;', '    if (shot.set && shot.set.frame) shot.set.frame(t);',
                 '    // the beats, in the order they happen:']
        for nm, b in acts:
            body.append(f'    // t >= S.{nm}: {text_of(b.get("action")) or "(write the action)"}{beat_direction(b)}')
        for a in list_of(s.get('alive')):
            body.append(f'    // alive: {a}')
        body += ['  },', '};', '']
        files.append((f'shots/{s["id"]}.js', '\n'.join(body)))


def scaffold_custom(reel, plan, files):
    """The custom style: one shots/<id>.js per shot. There is no cut list to write: the stage reads the shots and their word
    ranges from visual-plan.json, so the plan stays the one source of truth (cuts.json only counts while there is no plan)."""
    words, shots = reel.words, plan['shots']
    d = plan.get('direction') if isinstance(plan.get('direction'), dict) else {}
    light = d.get('light') if isinstance(d.get('light'), dict) else {}
    for s in shots:
        body = [f'/* {s["id"]}: a stub written by `kit plan <reel> scaffold` from visual-plan.json. A valid empty shot: the beat times are',
                '   cued on the plan\'s words with shot.at(), the card and its direction are in the comments. Draw it with',
                '   styles/custom/GUIDE.md and the parts in look.js, in layers (back, subject, front), lit from the plan\'s one light. */']
        body += card_comment(s, words)
        if text_of(light.get('key')):
            body += line_comment('// ', f'the reel\'s light: {text_of(light.get("key"))}; away from it: {text_of(light.get("falloff"))}')
        body += ['export default {', '  build(S, shot) {', '    const s = shot.s;']
        used_b, acts = set(), []
        for b in plan_beats(s, words):
            i = b['index']
            p = depth_plain(words[i]['w'])
            nth = sum(1 for j in range(s['words'][0], i + 1) if depth_plain(words[j]['w']) == p) or 1
            u = (float(words[i]['s']) - s['t0']) / max(0.01, s['t1'] - s['t0'])
            nm = camel(beat_name(b.get('word') or words[i]['w'], used_b, 't_'))
            nth_arg = f', {nth}' if nth > 1 else ''
            body.append(f'    s.{nm} = shot.at({js_str(p)}, {min(max(u, 0), 1):.2f}{nth_arg});   // "{bare(words[i]["w"])}" word {i}: '
                        f'{text_of(b.get("action")) or "(no action in the plan yet)"}')
            acts.append((nm, b))
        body += ['  },', '',
                 '  // the lens: { x, y, zoom }. It never stops dead; with no cam() the stage gives a slow push',
                 '  cam: (S, t, shot) => ({ x: 0, y: 0, zoom: 1 + 0.04 * S.shape(\'glide\')(shot.u(t)) }),', '',
                 '  draw(S, t, shot) {', '    const s = shot.s;',
                 '    // S.layer(0.35, () => { /* back: the place, far and hazed */ });',
                 '    // S.haze({ amount: 0.3 });',
                 '    // S.layer(1, () => { /* subject: what the shot is about, with S.contact shadows under what stands on something */ });',
                 '    // S.layer(1.7, () => { /* front: something near the lens, dark, crossing an edge */ });',
                 '    // the beats, in the order they happen (S.act for the wind-up and the ease, S.follow for what carries on):']
        for nm, b in acts:
            ease = text_of(b.get('ease')).split(':')[0].split()[0] if text_of(b.get('ease')) else 'settle'
            body.append(f'    // const p = S.act(t, s.{nm}, 0.45, {{ ease: {js_str(ease)} }});   {text_of(b.get("action")) or "(write the action)"}{beat_direction(b)}')
        for a in list_of(s.get('alive')):
            body.append(f'    // alive: {a}')
        body += ['  },', '',
                 '  // the one light, as S.pool options: where it is (x, y), how far it reaches (r), how far the rest falls (fall 0..1)',
                 '  // light: (S, t, shot) => ({ x: 300, y: 900, r: 720, fall: 0.8, glow: 0.24 }),', '',
                 '  // words(S, t, shot) { /* titles and labels: drawn after the light, inside x 60 to 960, y 250 to 1620, 44 px or more */ },',
                 '};', '']
        files.append((f'shots/{s["id"]}.js', '\n'.join(body)))
    look = kitcore.KIT_ROOT / 'styles' / 'custom' / 'starter' / 'look.js'
    if look.is_file():
        files.append(('look.js', look.read_text(encoding='utf-8')))      # only written when the reel has none (never overwritten)


def starter_opening(style_dir):
    """(live, reference): the starter shot's opening set-up lines that name no content (no quoted text, no word cue), which a stub
    may run as they are, and its first code lines as a reference comment."""
    f = style_dir / 'starter' / '01-intro.js'
    try:
        src = f.read_text(encoding='utf-8').splitlines()
    except OSError:
        return [], []
    code = [l for l in src if l.strip() and not l.strip().startswith('//')]
    live = []
    for l in code:
        head = l.split('//')[0].rstrip()
        if re.search(r"[\"'`]", head) or re.search(r'\b(at|cue|when|cuts|say|write)\s*\(', head) or head.count('(') != head.count(')') \
                or head.count('{') != head.count('}') or head.count('[') != head.count(']') or not head.endswith(';'):
            break
        live.append(head)
    return live, code[:8]


def scaffold_scenes(reel, plan, files, info):
    words, shots = reel.words, plan['shots']
    style_dir = kitcore.KIT_ROOT / 'styles' / reel.style
    live, ref = starter_opening(style_dir)
    entries = []
    for s in shots:
        i0, i1 = s['words']
        narration = shot_text(words, i0, i1)
        entries.append({'id': s['id'], 'code': f'scenes/{s["id"]}.js', 'narration': narration})
        local = [scene_norm(words[j]['w']) for j in range(i0, i1 + 1)]
        body = [f'// {s["id"]}: a stub written by `kit plan <reel> scaffold` from visual-plan.json. The body of scene(V, S, root):',
                f'// a valid empty shot with every beat cued on a spoken word (V.at), the card in the comments. Draw it with',
                f'// styles/{reel.style}/docs.md (the API) and SKILL.md (the art direction), props invented for THIS script.']
        body += card_comment(s, words)
        if ref:
            body.append(f'// how the style\'s starter (styles/{reel.style}/starter/01-intro.js) opens, for reference; pick your own set:')
            body += ['//   ' + l for l in ref]
        if live:
            body.append('// the starter\'s set-up lines that name no content, so the shot opens on the style\'s own ground:')
            body += live
        used_b, acts = set(), []
        for b in plan_beats(s, words):
            i = b['index']
            if not (i0 <= i <= i1):
                continue
            key = local[i - i0]
            arg = bare(words[i]['w']) or words[i]['w']
            expr = f'V.at({js_str(arg)})'
            for _ in range(sum(1 for j in range(i0, i) if local[j - i0] == key)):
                expr = f'V.at({js_str(arg)}, {expr} + 0.01)'
            nm = camel(beat_name(b.get('word') or words[i]['w'], used_b, 't_'))
            body.append(f'const {nm} = {expr};   // word {i}: {text_of(b.get("action")) or "(no action in the plan yet)"}')
            acts.append((nm, b))
        body.append('// the beats, in the order they happen:')
        for nm, b in acts:
            body.append(f'//   at {nm}: {text_of(b.get("action")) or "(write the action)"}')
        for a in list_of(s.get('alive')):
            body.append(f'//   alive: {a}')
        body.append('')
        files.append((f'scenes/{s["id"]}.js', '\n'.join(body)))
    files.append(('scenes.json', json.dumps({'scenes': entries}, indent=2, ensure_ascii=False) + '\n'))


def cmd_scaffold(reel):
    findings, _, plan, _ = run_check(reel)
    hard = [f for f in findings if f['level'] == 'ERROR' and f['rule'] in ('file', 'coverage', 'beat-word')]
    if plan is None or hard:
        say('plan: scaffold needs a plan whose structure is valid. Fix these first (plan.py <reel> check lists everything):')
        for f in hard or findings:
            say(f'  {f["level"]} {f["shot"] or "plan"} {f["rule"]}: {f["message"]}')
        return 1
    reg = styles_registry()
    info = reg.get(reel.style)
    if reel.style == 'talking':
        say('plan: the talking style has no scaffold yet: its cuts come from your own take (styles/talking/GUIDE.md). Nothing written.')
        return 0
    if not info:
        say(f'plan: no style "{reel.style}" in styles/STYLES.json, so there is nothing to scaffold for it.')
        return 2
    plan['shots'] = [dict(s, t0=cut_at(reel.words, s['words'][0]), t1=end_at(reel.words, s['words'][1], reel.tail))
                     for s in plan['shots']]
    files = []
    if reel.style == 'print':
        scaffold_print(reel, plan, files)
    elif reel.style == 'depth':
        scaffold_depth(reel, plan, files)
    elif reel.style == 'custom':
        scaffold_custom(reel, plan, files)
    elif info.get('kind') == 'scenes':
        scaffold_scenes(reel, plan, files, info)
    else:
        say(f'plan: the {reel.style} style has no scaffold yet. Nothing written.')
        return 0
    if reel.style in ('print', 'depth', 'custom'):
        starter_index = kitcore.KIT_ROOT / 'styles' / reel.style / 'starter' / 'index.html'
        if starter_index.is_file():
            files.insert(0, ('index.html', starter_index.read_text(encoding='utf-8')))
    index_names = {'timeline.js': 'timeline.plan.js', 'cuts.js': 'cuts.plan.js', 'scenes.json': 'scenes.plan.json'}
    written, skipped, beside = [], [], []
    for rel, content in files:
        dest = reel.dir / rel
        if dest.exists() and rel in index_names:
            alt = reel.dir / index_names[rel]
            if alt.exists():
                skipped.append(index_names[rel])
                continue
            beside.append((rel, index_names[rel]))
            dest = alt
            rel = index_names[rel]
        elif dest.exists():
            skipped.append(rel)
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content if content.endswith('\n') else content + '\n', encoding='utf-8')
        written.append(rel)
    say(f'plan: scaffold for the {reel.style} style in {reel.dir.name}: {len(written)} written, {len(skipped)} skipped (already there).')
    for r in written:
        say(f'  wrote   {r}')
    for r in skipped:
        say(f'  skipped {r} (exists; never overwritten)')
    for old, new in beside:
        say(f'note: {old} was already there (the starter\'s, or yours), so the plan\'s is {new}. Keep what you need from {old}, then '
            f'replace it: mv {new} {old}')
    if any(f['level'] == 'ERROR' for f in findings):
        say('note: plan.py <reel> check does not pass yet; Gate B needs it to pass for this exact plan before the build.')
    say('next: fill each stub (the beats are cued, the card is in its comments), then preview with kit frames / kit scene check.')
    return 0


# -- brief: what one builder (a crew sub-agent, or the solo builder) needs to build exactly its shots -------------------

ZONE_BAND = {'top': 'x 60 to 960, y 250 to 700', 'middle': 'x 60 to 960, y 700 to 1250', 'lower': 'x 60 to 960, y 1250 to 1620',
             'full': 'the whole safe area, x 60 to 960, y 250 to 1620'}


def zone_band_text(cfg):
    """ZONE_BAND for a reel: the same text for a reel with one placement; for a reel that declares feed placements (reel.json
    "placements"), each zone mapped into the safe box of all of them (tools/kitcore.py zone_bands)."""
    if not kitcore.multi_placement(cfg):
        return ZONE_BAND
    x0, _, x1, _ = kitcore.safe_box(cfg)
    zb = kitcore.zone_bands(cfg)
    out = {z: f'x {x0} to {x1}, y {a} to {b}' for z, (a, b) in zb.items()}
    out['full'] = f'the whole safe area of every placement ({", ".join(kitcore.placements(cfg))}), x {x0} to {x1}, y {zb["full"][0]} to {zb["full"][1]}'
    return out
GATE_LINE = re.compile(r'Gate B \([^)]*\) approved')


def scene_cue_helper(style_dir):
    """The word-cue call a scenes style's own starter uses (S.at, S.cue, S.when, S.city.cue, V.at ...): the most common
    `<x>.at|cue|when("word"` in starter/01-intro.js, with a local alias (const C = S.city) written out. V.at when none is found."""
    try:
        src = (style_dir / 'starter' / '01-intro.js').read_text(encoding='utf-8')
    except OSError:
        return 'V.at("word")'
    counts = {}
    for recv, name in re.findall(r'\b([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.(at|cue|when)\(\s*["\']', src):
        counts[(recv, name)] = counts.get((recv, name), 0) + 1
    if not counts:
        return 'V.at("word")'
    recv, name = max(counts, key=lambda k: (counts[k], k[0] in ('S', 'V')))
    if recv not in ('S', 'V'):
        m = re.search(rf'\b(?:const|let|var)\s+{re.escape(recv)}\s*=\s*([SV](?:\.[A-Za-z_$][\w$]*)*)\s*[;,\n]', src)
        if m:
            recv = m.group(1)
    return f'{recv}.{name}("word")'


def style_build(reel):
    """How a builder works in this reel's style: kind, what to read, the word helper, the files, the frame check."""
    st, kit_root = reel.style, kitcore.KIT_ROOT
    info = styles_registry().get(st) or {}
    kind = info.get('kind') or ('shots' if st in SHOT_STYLES else 'scenes')
    sd = kit_root / 'styles' / st
    pb = kit_root / 'playbook'
    read, d = [], {'kind': kind, 'name': info.get('name') or st}
    if kind == 'shots':
        read.append((sd / 'GUIDE.md', 'the manual, in full before any code: the look, the tokens, the API, the shot contract, recipes'))
        read.append((sd / 'starter', 'what kit start copied into the reel: a working page and shots to start from'))
        if (sd / 'examples' / 'SHOTS.md').is_file():          # optional: the talking style has none
            read.append((sd / 'examples' / 'SHOTS.md', 'worked shots: borrow techniques, never paste them'))
    else:
        read.append((sd / 'SKILL.md', 'the art direction and its golden rules, read first'))
        read.append((sd / 'docs.md', 'the drawing API a shot file uses, including the word cues'))
        read.append((sd / 'starter' / '01-intro.js', 'a working first shot in this style'))
        if (sd / 'examples').is_dir():
            read.append((sd / 'examples', 'worked shots (README.md lists their techniques): borrow techniques, never paste them'))
    read.append((pb / 'taste.md', 'the bar: what makes a frame look made for THIS script'))
    read.append((pb / 'directing.md', 'the direction: light, lens, layers, wind-up and follow-through, sound, and how each is built in code'))
    read.append((pb / 'staging.md', 'one hero, a set that keeps filling, the rhythm table'))
    if st == 'depth':
        read.append((pb / 'ideas-3d.md', 'inventing the props and machines for a 3D reel'))
    else:
        read.append((pb / 'ideas.md', 'inventing the metaphor and the props for this script'))
    if reel.no_face():
        read.append((pb / 'explainer.md', 'the no-face, constant-motion explainer: the picture is the whole reel'))
    d['read'] = read
    if st == 'print':
        d['helper'] = "wordAt('word', S0, nth, fallback)"
        d['helper_note'] = ('the start of the nth word beginning with `word` at or after S0 (prefix match, case and punctuation '
                            'ignored), else `fallback`; S0 and S1 are the shot\'s cuts from timeline.js (styles/print/GUIDE.md)')
        d['file'] = 'scenes/{id}.js'
        d['file_note'] = ('registers `SC["{id}"] = {{ label, draw: (T, K, t) => ..., guy }}` inside `(() => {{ ... }})();`. The lead '
                          'lists it in `SCENE_FILES` and `TIMELINE` of timeline.js; anything two shots both draw lives once in '
                          'scenes/props.js (first in SCENE_FILES)')
        d['colours'] = 'the theme tokens named in styles/print/GUIDE.md (the `C` tokens and tone greys), never hex codes'
        d['owned_by_lead'] = ['timeline.js', 'scenes/props.js', 'index.html', 'reel.json']
    elif st == 'depth':
        d['helper'] = "shot.at('word', fallback, nth)"
        d['helper_note'] = ('when that word is said in this shot (a fallback of 0 to 1 is a point inside the shot), called in '
                            'build(); k.at(\'word\', nth) for the whole reel (styles/depth/GUIDE.md)')
        d['file'] = 'shots/{id}.js'
        d['file_note'] = ('`export default {{ build(k, shot) {{ ... }}, frame(k, t, shot) {{ ... }} }}`, listed in cuts.js as '
                          '`{{ id: "{id}", from: <first word index>, title }}` (the lead\'s file)')
        d['colours'] = ('the theme (k.swatch: accent, support, ink) for anything that follows the brand; a prop\'s own paint may be '
                        'a literal; the materials named in styles/depth/GUIDE.md')
        d['owned_by_lead'] = ['cuts.js', 'index.html', 'reel.json']
    elif st == 'custom':
        d['helper'] = "shot.at('word', fallback, nth)"
        d['helper_note'] = ('when that word is said in this shot (a fallback of 0 to 1 is a point inside the shot), called in '
                            'build(); S.at(\'word\', nth) for the whole reel; shot.beat(\'word\') is the plan\'s beat with its ease '
                            '(styles/custom/GUIDE.md)')
        d['file'] = 'shots/{id}.js'
        d['file_note'] = ('`export default {{ build(S, shot), cam(S, t, shot), draw(S, t, shot), light(S, t, shot), words(S, t, shot) }}`. '
                          'The stage finds it by the shot\'s id in the plan; shared parts live in look.js (the lead\'s file), imported '
                          'as `import {{ ... }} from \'../look.js\'`')
        d['colours'] = ('the plan\'s palette as S.P.dark, S.P.light and S.P.accent, and the look\'s own named colours on S.P '
                        '(look.js "palette"); a new colour goes into look.js, never a stray hex in a shot')
        d['owned_by_lead'] = ['look.js', 'index.html', 'reel.json', 'cuts.json']
    elif st == 'talking':
        d['helper'] = "T('word', after)"
        d['helper_note'] = ('the start of a word or phrase in the transcribed take; a word not in the take falls back and is '
                            'printed as a warning by kit frames (styles/talking/GUIDE.md)')
        d['file'] = 'scenes.js'
        d['file_note'] = ('one `TH.scene(...)` block per shot in scenes.js (reel.json "scenes" lists the files the page runs, '
                          'scenes.js by default). In a crew build each builder writes its blocks in its own file, '
                          'scenes/{id}.js, and the lead adds it to reel.json "scenes"; there is no scaffold for talking')
        d['colours'] = 'the `C.*` tokens and CSS variables (var(--accent)) of styles/talking/GUIDE.md, never hex codes'
        d['owned_by_lead'] = ['reel.json', 'index.html']
    else:
        d['helper'] = scene_cue_helper(sd)
        d['helper_note'] = (f'the time a spoken word is said in this scene; read its entry in styles/{st}/docs.md for the '
                            'second argument (after) and what it does with a word that is not spoken. V.at("word") also '
                            'works but returns 0 for a missing word')
        d['file'] = 'scenes/{id}.js'
        d['file_note'] = ('the body of `function scene(V, S, root)`, listed in scenes.json as `{{"id": "{id}", "code": '
                          '"scenes/{id}.js", "narration": "<the exact words below>"}}` (the lead\'s file)')
        d['colours'] = f'the style\'s own palette and theme as styles/{st}/SKILL.md and docs.md name them, never new hex codes'
        d['owned_by_lead'] = ['scenes.json', 'reel.json']
    return d


def kit_cmd():
    return f'node "{kitcore.KIT_ROOT / "tools" / "kit.mjs"}"'


def reel_arg(reel):
    """How the brief names the reel in commands: reels/<slug> from the brand folder (KIT.md: write reels/<slug>), else the
    absolute folder."""
    root = kitcore.brand_root(reel.dir)
    if root:
        return f'reels/{reel.dir.name}', root
    return str(reel.dir), None


def named_things(reel, plan):
    """Every named thing across the plan, so builders call each by one name: the world, concept props, heroes, what stays on
    stage, new props, and the numbers and names the voice says. -> [(name, what, [shot ids])]."""
    words, shots = reel.words, plan['shots']
    found = {}

    def put(name, what, sid=None):
        name = re.sub(r'\s+', ' ', str(name)).strip().strip('.,;:')
        key = name.lower()
        if not name or len(name) > 90:
            return
        e = found.setdefault(key, [name, what, []])
        if sid and sid not in e[2]:
            e[2].append(sid)
    c = plan.get('concept') if isinstance(plan.get('concept'), dict) else {}
    if text_of(c.get('world')):
        put(text_of(c.get('world')), 'the world')
    for p in list_of(c.get('props')):
        put(p, 'concept prop')
    for s in shots:
        if not isinstance(s, dict):
            continue
        sid = text_of(s.get('id'))
        if text_of(s.get('hero')):
            put(text_of(s.get('hero')), 'hero', sid)
        for p in list_of(s.get('new_props')):
            put(p, 'new prop', sid)
        for p in list_of(s.get('on_stage')):
            put(p, 'on stage', sid)
    # concept props and heroes used in other shots' text: credit the shots that mention them
    for key, e in found.items():
        for s in shots:
            if not isinstance(s, dict):
                continue
            blob = ' '.join([text_of(s.get('hero')), *list_of(s.get('on_stage')), *list_of(s.get('new_props')),
                             *[text_of(b.get('action')) for b in s.get('beats') or [] if isinstance(b, dict)]]).lower()
            if len(key) >= 3 and re.search(rf'(?<!\w){re.escape(key)}(?!\w)', blob) and text_of(s.get('id')) not in e[2]:
                e[2].append(text_of(s.get('id')))
    sents, _ = sentence_spans(words, reel.script)
    starts = {a for a, _ in sents}
    for s in shots:
        if not isinstance(s, dict) or not isinstance(s.get('words'), list) or len(s['words']) != 2:
            continue
        i0, i1 = s['words']
        for i in range(max(0, i0), min(len(words) - 1, i1) + 1):
            w = words[i]['w']
            if re.search(r'\d', w) or str(w).strip().startswith(('$', '€', '£')):
                put(bare(w) or w, 'number said', text_of(s.get('id')))
            elif product_like(w) or (capitalised(w) and i not in starts and not is_stop(w) and len(core(w)) >= 2):
                put(bare(w), 'name said', text_of(s.get('id')))
    cta = reel.cfg.get('cta') if isinstance(reel.cfg.get('cta'), dict) else {}
    if str(cta.get('keyword') or '').strip():
        put(str(cta['keyword']).strip(), 'the ask keyword', text_of(shots[-1].get('id')) if isinstance(shots[-1], dict) else None)
    handle = ((reel.cfg.get('brand') or {}) if isinstance(reel.cfg.get('brand'), dict) else {}).get('handle')
    if handle:
        put(handle, 'the brand handle')
    order = {s.get('id'): k for k, s in enumerate(shots) if isinstance(s, dict)}
    return sorted(found.values(), key=lambda e: (min([order.get(x, 99) for x in e[2]] or [-1]), e[1], e[0].lower()))


def word_lines(words, i0, i1, per=6):
    cells = [f'{i} {words[i]["w"]} ({float(words[i]["s"]):.2f})' for i in range(i0, i1 + 1)]
    return ['    ' + '  |  '.join(cells[k:k + per]) for k in range(0, len(cells), per)]


def state_of(s, end, bands=ZONE_BAND):
    """A shot's start (end=False) or end (end=True) state from its card: hero, zone, on stage, camera and the first / last beat."""
    beats = sorted([b for b in s.get('beats') or [] if isinstance(b, dict)], key=lambda b: (b.get('t') or 0, b.get('index') or 0))
    zone = text_of(s.get('zone')).lower()
    out = [f'hero: {text_of(s.get("hero")) or "(not in the plan)"}, zone {zone or "?"}' + (f' ({bands[zone]})' if zone in bands else '')]
    stage = list_of(s.get('on_stage'))
    out.append('on stage: ' + ('; '.join(stage) if stage else '(nothing listed)'))
    if beats:
        b = beats[-1] if end else beats[0]
        out.append(f'{"last" if end else "first"} beat: "{text_of(b.get("word"))}" (word {b.get("index")}, '
                   f'{float(b.get("t") or 0):.2f} s): {text_of(b.get("action")) or "(no action written)"}')
    out.append(f'camera: {text_of(s.get("camera")) or "(not in the plan)"}')
    return out


def check_times(s, words):
    """Good moments for `kit frames` on one shot: just after the cut, after every beat, the middle and just before the end."""
    t0, t1 = float(s['t0']), float(s['t1'])
    ts = [t0 + 0.1] + [float(words[b['index']]['s']) + 0.15 for b in plan_beats(s, words)] + [(t0 + t1) / 2, t1 - 0.1]
    out = []
    for t in sorted(ts):
        t = round(min(max(t, t0), t1 - 0.04), 2)
        if not out or t - out[-1] >= 0.2:
            out.append(t)
    return out


def build_brief(reel, plan, picked, solo, findings):
    words, shots = reel.words, plan['shots']
    zb = zone_band_text(reel.cfg)
    sb = style_build(reel)
    kind, st = sb['kind'], reel.style
    ids = [s['id'] for s in shots]
    arg, brand = reel_arg(reel)
    K = kit_cmd()
    L = []
    who = 'every shot, in order (solo build)' if solo else ('shot ' if len(picked) == 1 else 'shots ') + ', '.join(picked)
    L.append(f'# Builder brief: {reel.cfg.get("name") or reel.dir.name} · {who}')
    L.append('')
    L.append(f'Written by `kit plan {arg} brief` from visual-plan.json on '
             f'{datetime.datetime.now().astimezone().replace(microsecond=0).isoformat()}. The plan is the build contract: '
             'build exactly ' + ('every shot below' if solo else 'the shots assigned here and nothing else') + '. If the plan '
             'and this brief disagree, the plan wins; ask the lead.')
    errs = [f for f in findings if f['level'] == 'ERROR']
    if errs:
        L.append('')
        L.append(f'**WARNING: `kit plan {arg} check` does not pass yet ({len(errs)} error(s)). Gate B needs it to pass for this '
                 'exact plan before anyone builds.** First errors: ' + '; '.join(f'{f["shot"] or "plan"}: {f["message"]}' for f in errs[:3]))
    appr = reel.dir / 'approvals.md'
    if not (appr.is_file() and GATE_LINE.search(appr.read_text(encoding='utf-8', errors='ignore'))):
        L.append('')
        L.append('Note: Gate B is not recorded in approvals.md yet. Build only after the owner approved the plan (KIT.md section E).')
    # the reel in two lines
    theme = reel.cfg.get('theme')
    theme = theme if isinstance(theme, str) else (theme or {}).get('preset', 'custom') if isinstance(theme, dict) else 'studio'
    length = end_at(words, len(words) - 1, reel.tail) if words else 0
    face = 'no-face (presenter false or constant motion: no hero is the presenter, nothing still over 1.2 s)' if reel.no_face() \
        else 'with a presenter/host where the style has one'
    L += ['', '## The reel', '',
          f'- {st} ({sb["name"]}, a {kind} style), theme {theme}, language {reel.cfg.get("language") or "en"}, {face}.',
          f'- Voice: {length:.1f} s, {len(words)} words (build/words.json, build/word_index.txt), {len(shots)} shots: '
          + ', '.join(ids) + '.']
    if brand:
        L.append(f'- Folder: {reel.dir}. Run every command from the brand folder {brand}.')
    else:
        L.append(f'- Folder: {reel.dir}.')
    L.append(f'- `kit` below means `{K}`.')
    # concept
    c = plan.get('concept') if isinstance(plan.get('concept'), dict) else {}
    L += ['', '## The concept card', '',
          f'- World: {text_of(c.get("world")) or "(not written)"}',
          '- Props: ' + ('; '.join(list_of(c.get('props'))) or '(none)'),
          '- Wow: ' + ('; '.join(list_of(c.get('wow'))) or '(none)'),
          f'- Test: {text_of(c.get("test")) or "(not written)"}']
    L += director.brief_reel(plan)
    # read first
    L += ['', '## What to read first', '']
    for p, why in sb['read']:
        L.append(f'- `{p}`{"" if p.exists() else " (MISSING in this kit: say so in your report)"}: {why}')
    for rel, why in (('visual-plan.json', 'the plan, the source of truth'), ('build/word_index.txt', 'every word with its time'),
                     ('STORYBOARD.md', 'the lead\'s notes and the hand-off block'), ('scenes/props.js', 'the shared props: call them, never redraw them')):
        if (reel.dir / rel).exists():
            L.append(f'- `{reel.dir / rel}`: {why}')
    # files
    L += ['', '## Files you write', '']
    for sid in picked:
        f = sb['file'].format(id=sid)
        there = (reel.dir / f).is_file()
        L.append(f'- `{f}`: ' + ('already there (from `kit plan scaffold` or earlier work): fill it, keep its word cues'
                                 if there else 'not there yet: run `kit plan ' + arg + ' scaffold` (the lead does it once) or write it'))
    L.append(f'- What the file is: {sb["file_note"].format(id=picked[0] if len(picked) == 1 else "<id>")}.')
    beside = [n for n in ('timeline.plan.js', 'cuts.plan.js', 'scenes.plan.json') if (reel.dir / n).exists()]
    if beside:
        L.append(f'- Note: {", ".join(beside)} is waiting beside the starter\'s file; the lead moves it in (scaffold printed the mv).')
    if solo:
        L.append('- Solo build: you own every file, including ' + ', '.join(sb['owned_by_lead']) + '.')
    else:
        L.append('- Never edit ' + ', '.join(sb['owned_by_lead']) + ' or another builder\'s shot: they are the lead\'s. A new shared '
                 'fact (a name, a colour, a shared prop) goes to the lead, never invented on your own.')
    # the hard rules
    L += ['', '## Hard rules', '',
          f'- Every cue is on a word with `{sb["helper"]}`: {sb["helper_note"]}. Never type seconds; the times below are for '
          'reference only.',
          '- Every frame is a pure function of time: no wall clock, no unseeded randomness, so any frame can be drawn in any order.',
          '- Readable text is at least 44 px tall on the 1080x1920 canvas, held at least 0.4 s.',
          ('- Everything that matters stays inside x 60 to 960, y 250 to 1620 (the platforms cover the rest).' if not kitcore.multi_placement(reel.cfg) else
           f'- Everything that matters stays inside x {kitcore.safe_box(reel.cfg)[0]} to {kitcore.safe_box(reel.cfg)[2]}, y {kitcore.safe_box(reel.cfg)[1]} to '
           f'{kitcore.safe_box(reel.cfg)[3]}: this reel is delivered as {", ".join(kitcore.placements(reel.cfg))}, and the feed placements are crops of the '
           '9:16 picture (studio/playbook/placements.md); outside that box text is cut. Backgrounds still fill the whole 1080x1920 frame.'),
          '- Nothing sits still for 0.3 s: every element has its idle life (the "alive" list), the stage keeps building.',
          *(['- The whole 1080x1920 frame is picture. The safe area is where words and must-read things go; the rest still carries the '
             'place (floor, foreground, far wall), lit from the plan\'s one light. An empty band or an evenly lit frame is a bug.',
             '- Every move has a shape: its "before" starts ahead of the word so the hit lands ON the word, its "after" keeps going and '
             'dies away, its ease is the one the plan names. Nothing appears from nowhere and nothing stops dead.']
            if director.is_directed(plan) else []),
          '- The plan\'s beats are the build contract: each beat\'s action must be visible ON its word (kit trace checks it).',
          f'- Colours: {sb["colours"]}.',
          '- Props are invented for THIS script; the examples teach techniques only. No other company\'s logos, footage, '
          'music or sound files.']
    # shots
    L += ['', '## The shots' + (' (build them in this order)' if solo else ''), '']
    for sid in picked:
        k = ids.index(sid)
        s = shots[k]
        i0, i1 = s['words']
        t0, t1 = float(s['t0']), float(s['t1'])
        zone = text_of(s.get('zone')).lower()
        L.append(f'### {sid} ({k + 1} of {len(shots)}): {text_of(s.get("name"))}')
        L.append('')
        L.append(f'- Says: "{shot_text(words, i0, i1)}"')
        L.append(f'- Words {i0} to {i1}, {t0:.2f} to {t1:.2f} s ({t1 - t0:.2f} s). Index, word (start s):')
        L += word_lines(words, i0, i1)
        L.append(f'- Idea: {text_of(s.get("idea")) or "(not written)"}')
        L.append(f'- Hero: {text_of(s.get("hero")) or "(not written)"}; zone {zone or "?"}'
                 + (f' ({zb[zone]})' if zone in zb else ' (NOT a valid zone: ask the lead)'))
        L.append('- On stage: ' + ('; '.join(list_of(s.get('on_stage'))) or '(nothing listed)'))
        L.append('- Beats (each action visible on its word):')
        bl = plan_beats(s, words)
        for b in bl:
            L.append(f'    - {float(words[b["index"]]["s"]):.2f} s, word {b["index"]} "{bare(words[b["index"]]["w"])}": '
                     f'{text_of(b.get("action")) or "(no action written: ask the lead)"}')
            L += director.brief_beat(b)
        if not bl:
            L.append('    - (none: ask the lead, every shot needs at least one)')
        L.append('- Alive: ' + ('; '.join(list_of(s.get('alive'))) or '(none listed)'))
        L.append(f'- Camera: {text_of(s.get("camera")) or "(not written)"}')
        L += director.brief_shot(s)
        L.append('- New props: ' + ('; '.join(list_of(s.get('new_props'))) or 'none'))
        tool = text_of(s.get('tool')).lower() or 'code'
        L.append(f'- Tool: {tool}' + (f', asset {text_of(s.get("asset"))}' if text_of(s.get('asset')) else ''))
        L.append('- Sound: ' + ('; '.join(list_of(s.get('sound'))) or 'none'))
        if text_of(s.get('visual')):
            L.append(f'- Visual (the script plan\'s promise): {text_of(s.get("visual"))}')
        L.append('- Hand-off in: ' + ('none, this is the hook: frame 0 is already full and moving, the payoff or the conflict on '
                                      'screen at once.' if k == 0 else f'{shots[k - 1]["id"]} ends with:'))
        if k:
            L += [f'    - {x}' for x in state_of(shots[k - 1], end=True, bands=zb)]
        L.append('- Hand-off out: ' + (f'none, the reel ends on this shot (the end hold is {reel.tail:.1f} s); it carries the ask, '
                                       'shown large.' if k == len(shots) - 1 else f'{shots[k + 1]["id"]} starts from:'))
        if k < len(shots) - 1:
            L += [f'    - {x}' for x in state_of(shots[k + 1], end=False, bands=zb)]
        L.append('')
    # shared names
    L += ['## Shared names (every builder uses exactly these)', '']
    for name, what, where in named_things(reel, plan):
        L.append(f'- "{name}": {what}' + (f' ({", ".join(where)})' if where else ''))
    # the check loop
    L += ['', '## When your shot' + ('s are' if len(picked) > 1 else ' is') + ' written: the check loop', '']
    n = 1
    for sid in picked:
        s = shots[ids.index(sid)]
        ts = ' '.join(f'{t:.2f}' for t in check_times(s, words))
        if kind == 'scenes':
            L.append(f'{n}. `kit scene {arg} check --only {sid}`: no ERROR, nothing outside the safe area, seekable; LOOK at '
                     f'build/scenes/check/*.sheet.jpg (one builder at a time: it clears that folder).')
            n += 1
            L.append(f'{n}. `kit frames {arg} {ts} --out {sid} --sheet`: LOOK at stills/{sid}/sheet.jpg (times on the reel clock).')
        else:
            L.append(f'{n}. `kit frames {arg} {ts} --only {sid} --out {sid} --sheet`: read the end of the output ("error while '
                     f'drawing frames" means fix first), then LOOK at stills/{sid}/sheet.jpg.')
        n += 1
    L.append(f'{n}. `kit render {arg}`: the draft (one render at a time; the kit queues them).')
    L.append(f'{n + 1}. `kit trace {arg}`: every beat of ' + ('your shots' if not solo else 'the plan') + ' lands on its word.')
    L.append(f'{n + 2}. `kit verify {arg} --draft`: one table and one verdict (pace, effort, lint, trace, motion, text, frozen, '
             'black). Fix every FAIL in your shots and run it again.')
    if solo:
        L += ['', '## Checklist', '']
        for sid in picked:
            L.append(f'- [ ] {sid}: written, every beat visible on its word, frames looked at, nothing still, text inside the safe area')
        L += ['- [ ] kit render: the draft has no "error while drawing frames"', '- [ ] kit trace: every beat hit',
              '- [ ] kit verify --draft: PASS', '- [ ] the sheet once more through playbook/taste.md\'s questions']
    # report format
    L += ['', '## Your final message (exactly this format)', '', '```',
          'BUILT: ' + ', '.join(picked),
          'FILES: <each file you wrote or changed, with its line count>',
          'BEATS: <shot id> <word>=<what is visible on it>; ... (every beat above; say MISSED for one you could not show)',
          'STILLS: <the sheet path(s) you looked at>',
          'CHECKS: frames <ok | the error>; trace <hit n/m for your shots | not run>; verify <its verdict line | not run>',
          'SHARED: <names or props you need the lead to add, or none>',
          'OPEN: <anything not done or not sure, or none>',
          '```']
    return '\n'.join(L) + '\n'


def cmd_brief(reel, shots_arg=None, solo=False, out=None):
    findings, _, plan, _ = run_check(reel)
    hard = [f for f in findings if f['level'] == 'ERROR' and f['rule'] in ('file', 'coverage', 'beat-word')]
    if plan is None or hard:
        say('plan: a brief needs a plan whose structure is valid (every word in one shot, beats on spoken words). Fix these first '
            '(plan.py <reel> check lists everything):')
        for f in hard or findings:
            say(f'  {f["level"]} {f["shot"] or "plan"} {f["rule"]}: {f["message"]}')
        return 1
    plan['shots'] = [dict(s, t0=cut_at(reel.words, s['words'][0]), t1=end_at(reel.words, s['words'][1], reel.tail))
                     for s in plan['shots']]
    ids = [s['id'] for s in plan['shots']]
    if shots_arg is True:
        say(f'plan: --shots needs shot ids, e.g. --shots {",".join(ids[:2])}. The shots: {", ".join(ids)}')
        return 2
    if shots_arg:
        picked = [x.strip() for x in str(shots_arg).split(',') if x.strip()]
        bad = [x for x in picked if x not in ids]
        if bad or not picked:
            say(f'plan: no shot {", ".join(bad) or "(empty)"} in visual-plan.json. The shots: {", ".join(ids)}')
            return 2
        picked = [x for x in ids if x in picked]            # plan order, no repeats
    else:
        picked = list(ids)
    text = build_brief(reel, plan, picked, solo, findings)
    if out and out is not True:
        dest = Path(out).expanduser()
        dest = dest if dest.is_absolute() else Path.cwd() / dest
    else:
        tag = 'all' if picked == ids else '+'.join(picked)
        dest = reel.dir / 'build' / f'brief-{"solo" if solo and tag == "all" else ("solo-" + tag if solo else tag)}.md'
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(text, encoding='utf-8')
    print(text, end='')
    say(f'brief: written to {reel.rel(dest)}')
    return 0


# -- self test -------------------------------------------------------------------------------------------------------

def fake_words(text, wps=2.7):
    out, clock = [], 0.12
    for w in text.split():
        dur = 1 / wps + max(0, len(core(w)) - 6) * 0.03
        out.append({'w': w, 's': round(clock, 3), 'e': round(clock + dur * 0.9, 3)})
        clock += dur + (0.35 if ends_sentence(w) else 0.15 if re.search(r'[,;:]$', w) else 0)
    return out


SELF_SCRIPT = ('Your phone keyboard is smaller than your thumb. So how do you hit the right letter 9 times out of 10? '
               'The keyboard guesses. Every key has an invisible target that grows and shrinks, based on the letter you probably want '
               'next. Type a Q, and the U target swells, because almost every Q in English is followed by a U. Apple calls this touch '
               'prediction, and it runs on every single tap you make. Save this for the next time autocorrect saves you.')


def selftest():
    import tempfile
    words = fake_words(SELF_SCRIPT)
    # sentences line up with the script; a number and a name are never split
    sents, src = sentence_spans(words, SELF_SCRIPT)
    assert src == 'script' and len(sents) == 7, (src, sents)
    sents2, src2 = sentence_spans(words, 'Something else entirely.')
    assert src2 == 'words' and len(sents2) == 7
    nyw = fake_words('We flew to New York and then on to Paris, France for the 5 million dollar deal.')
    for j in range(len(nyw) - 1):
        a, b = core(nyw[j]['w']), core(nyw[j + 1]['w'])
        if (a, b) in (('new', 'york'), ('paris', 'france'), ('5', 'million')):
            assert not cut_allowed(nyw, j, 0), (a, b)
    with tempfile.TemporaryDirectory() as tmp:
        d = Path(tmp) / 'reel'
        (d / 'build').mkdir(parents=True)
        (d / 'script.txt').write_text(SELF_SCRIPT + '\n', encoding='utf-8')
        (d / 'reel.json').write_text(json.dumps({'style': 'print', 'cta': {'keyword': ''}}), encoding='utf-8')
        (d / 'build' / 'words.json').write_text(json.dumps(words), encoding='utf-8')
        (d / 'script-plan.json').write_text(json.dumps({'beats': [
            {'id': 1, 'visual': 'a giant thumb over tiny keys', 'cue': 'thumb'},
            {'id': 2, 'visual': 'keys light up as targets', 'cue': 'invisible'},
            {'id': 3, 'visual': 'the U target swells', 'cue': 'swells'}]}), encoding='utf-8')
        reel = Reel(d)
        plan, notes = draft_plan(reel)
        shots = plan['shots']
        assert shots[0]['words'][0] == 0 and shots[-1]['words'][1] == len(words) - 1
        assert all(shots[k]['words'][0] == shots[k - 1]['words'][1] + 1 for k in range(1, len(shots)))
        assert all(1.5 - 1e-6 <= s['t1'] - s['t0'] <= 5.0 + 1e-6 for s in shots), [s['t1'] - s['t0'] for s in shots]
        assert shots[0]['t0'] == 0 and all(shots[k]['t0'] == shots[k - 1]['t1'] for k in range(1, len(shots)))
        assert any(b['t'] < 1.5 for b in shots[0]['beats']), shots[0]['beats']
        assert shots[0]['visual'] == 'a giant thumb over tiny keys' and not notes
        idx = lambda w: next(i for i, x in enumerate(words) if core(x['w']) == w)
        for cue in ('thumb', 'invisible', 'swells'):
            assert any(b['index'] == idx(cue) for s in shots for b in s['beats']), cue
        assert any(b['word'] == '9' for s in shots for b in s['beats']), 'a number ranks first'
        write_json(reel.plan_path, plan)
        f, _, _, _ = run_check(Reel(d))
        rules = {x['rule'] for x in f if x['level'] == 'ERROR'}
        assert {'shot-card', 'beats', 'concept'} <= rules and 'coverage' not in rules, rules
        assert plan['version'] == 2 and {'direction', 'direct', 'beat-direction', 'palette', 'sound-direction'} <= rules, rules
        # fill it in
        for k, s in enumerate(shots):
            s.update(idea=f'idea {k}', hero=f'prop {k}', zone=ZONES[k % 3], camera='push on the first beat', alive=['ticks'])
            for b in s['beats']:
                b['action'] = 'it changes'
        plan['concept'] = {'world': 'a keyboard factory', 'props': ['thumb', 'target', 'Q key'], 'wow': ['the U swells'], 'test': 'x'}
        write_json(reel.plan_path, plan)
        f, _, _, _ = run_check(Reel(d))
        left = {x['rule'] for x in f if x['level'] == 'ERROR'}
        assert left and left <= {'direction', 'direct', 'beat-direction', 'palette', 'sound-direction', 'says-nothing'}, left
        # then the direction
        plan['direction'] = {
            'place': 'a phone repair bench at night, one desk lamp, the phone face up on a rubber mat',
            'palette': {'dark': '#14110f', 'light': '#f6ead2', 'accent': '#ff5a36'},
            'light': {'key': 'the desk lamp, top left, close to the bench', 'falloff': 'the far wall goes to warm black'},
            'lens': 'close and low over the bench, the far tools soft', 'texture': 'scuffed rubber, brushed metal, paper grain',
            'type': 'condensed caps on paper cards, the key word in the orange accent',
            'motion': 'small heavy parts: they drop and settle; the lens only glides',
            'sound': {'world': 'a quiet room, a faint fan', 'contact': 'plastic on rubber, short and dull', 'silence': 'swells'},
            'peak': f'{shots[2]["id"]}: the U target swollen under the thumb'}
        for k, s in enumerate(shots):
            s['direct'] = {'feel': f'the trick becomes visible, part {k}', 'size': director.SIZES[k % 4], 'angle': director.ANGLES[k % 3],
                           'layers': {'front': 'a screwdriver handle near the lens', 'subject': f'prop {k} on the mat', 'back': 'the pegboard in shadow'},
                           'eye': f'prop {k}, the one thing inside the lamp pool', 'light': 'the lamp falls on the glass, the bench edge stays dark'}
            for j, b in enumerate(s['beats']):
                b.update(before=f'the thumb lifts a few frames early, beat {k}.{j}', after=f'the key rocks twice and stops, beat {k}.{j}',
                         ease=('settle', 'drop', 'snap', 'glide')[(k + j) % 4], sound=('thud', 'click -3: a key', 'silent: the voice carries it')[(k + j) % 3])
        write_json(reel.plan_path, plan)
        f, summ, _, _ = run_check(Reel(d))
        assert not [x for x in f if x['level'] == 'ERROR'], f
        assert summ['shots'] == len(shots) and summ['tools'] == {'code': len(shots)} and summ.get('directed') is True
        # a version 1 plan (no direction) still checks as before, with one note; direct adds the fields and keeps what was written
        old = json.loads(json.dumps(plan))
        old['version'] = 1
        old.pop('direction')
        for s in old['shots']:
            s.pop('direct')
            for b in s['beats']:
                for key in ('before', 'after', 'ease', 'sound'):
                    b.pop(key)
        write_json(reel.plan_path, old)
        f, _, _, _ = run_check(Reel(d))
        assert not [x for x in f if x['level'] == 'ERROR'] and any(x['rule'] == 'direction' and x['level'] == 'WARN' for x in f), f
        import io, contextlib
        with contextlib.redirect_stdout(io.StringIO()):
            assert cmd_direct(Reel(d)) == 0
        up = json.loads(reel.plan_path.read_text())
        assert up['version'] == 2 and up['shots'][0]['hero'] == 'prop 0' and up['shots'][0]['direct']['size'] == '' and 'ease' in up['shots'][0]['beats'][0]
        assert {'direction', 'direct', 'beat-direction'} <= {x['rule'] for x in run_check(Reel(d))[0] if x['level'] == 'ERROR'}
        write_json(reel.plan_path, plan)
        # trip a few rules
        bad = json.loads(json.dumps(plan))
        bad['shots'][1]['words'][0] += 1
        bad['shots'][2]['tool'] = 'blender'
        bad['concept']['props'] = ['one']
        write_json(reel.plan_path, bad)
        f, _, _, _ = run_check(Reel(d))
        rules = {x['rule'] for x in f if x['level'] == 'ERROR'}
        assert {'coverage', 'asset', 'concept'} <= rules, rules
        # refresh keeps what was written
        write_json(reel.plan_path, plan)
        slower = [dict(w, s=round(w['s'] * 1.1, 3), e=round(w['e'] * 1.1, 3)) for w in words]
        (d / 'build' / 'words.json').write_text(json.dumps(slower), encoding='utf-8')
        assert any(x['rule'] == 'stale' for x in run_check(Reel(d))[0])
        import io, contextlib
        with contextlib.redirect_stdout(io.StringIO()):
            assert refresh_times(Reel(d)) == 0
        again = json.loads(reel.plan_path.read_text())
        assert again['shots'][0]['hero'] == 'prop 0' and again['concept']['world'] == 'a keyboard factory'
        assert not [x for x in run_check(Reel(d))[0] if x['rule'] in ('stale', 'beat-word')]
        # scaffold
        with contextlib.redirect_stdout(io.StringIO()):
            assert cmd_scaffold(Reel(d)) == 0
        assert (d / 'timeline.js').is_file() and all((d / 'scenes' / f'{s["id"]}.js').is_file() for s in shots)
        tl = (d / 'timeline.js').read_text()
        assert 'TIMELINE = () => [' in tl and 'planCut(' in tl
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            cmd_scaffold(Reel(d))
        assert 'timeline.plan.js' in buf.getvalue() and (d / 'timeline.plan.js').is_file()
        # brief: one shot with its beats and both neighbours, a bad id refused
        sid = shots[1]['id']
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            assert cmd_brief(Reel(d), shots_arg=sid) == 0
        b = (d / 'build' / f'brief-{sid}.md').read_text()
        assert f'### {sid}' in b and f'{shots[0]["id"]} ends with' in b and f'{shots[2]["id"]} starts from' in b, b[:400]
        assert '## The direction' in b and 'the desk lamp, top left' in b and '- Layers: front: a screwdriver handle' in b and 'before: the thumb lifts' in b
        assert all(f'word {x["index"]} ' in b for x in shots[1]['beats']) and "wordAt('word'" in b and 'BUILT: ' + sid in b
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            assert cmd_brief(Reel(d), shots_arg='99-nope') == 2
        assert 'The shots: ' + ', '.join(s['id'] for s in shots) in buf.getvalue()
        assert scene_cue_helper(Path(tmp) / 'nowhere') == 'V.at("word")'
    print('plan.py selftest: ok')
    return 0


# -- command line ----------------------------------------------------------------------------------------------------

def main(argv):
    if '--selftest' in argv:
        return selftest()
    values, rest, k = {}, [], 0             # brief's --shots and --out take a value (the word after them)
    while k < len(argv):
        a = argv[k]
        if a in ('--shots', '--out'):
            nxt = argv[k + 1] if k + 1 < len(argv) else None
            values[a[2:]] = nxt if nxt is not None and not nxt.startswith('--') else True
            k += 2 if values[a[2:]] is not True else 1
            continue
        rest.append(a)
        k += 1
    pos = [a for a in rest if not a.startswith('--')]
    flags = {a for a in rest if a.startswith('--')}
    if len(pos) < 2 or pos[1] not in ('init', 'direct', 'check', 'scaffold', 'brief'):
        print(__doc__)
        return 2
    folder = kitcore.resolve_reel(pos[0])
    if not folder.is_dir():
        say(f'plan: {pos[0]} is not a reel folder')
        return 2
    reel = Reel(folder)
    if pos[1] == 'init':
        return cmd_init(reel, force='--force' in flags, refresh='--refresh-times' in flags)
    if pos[1] == 'direct':
        return cmd_direct(reel)
    if pos[1] == 'check':
        return cmd_check(reel, as_json='--json' in flags)
    if pos[1] == 'brief':
        return cmd_brief(reel, shots_arg=values.get('shots'), solo='--solo' in flags, out=values.get('out'))
    return cmd_scaffold(reel)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
