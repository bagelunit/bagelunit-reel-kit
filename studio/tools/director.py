#!/usr/bin/env python3
"""director.py: the director's pass (kit director; the plan side is kit plan <reel> direct). A reel looks cheap when a hundred small choices were never made: where the light
comes from, how a thing winds up before it moves and what keeps moving after it lands, how close the lens is, what a hit sounds
like, when everything goes quiet. Nobody decided, so every one of them fell to the safe default. This tool makes each of those a
written decision in visual-plan.json, hands them to the builder, and then looks at the render to see whether they are on screen.
No key, no network; it reads the reel and writes build/direction.json.

  python3 director.py <reel> [<video.mp4>] [--json] [--no-write]     the render, measured against the plan's direction
  python3 director.py <reel> --plan [--json]                         only the plan's direction: every decision, and what is missing
  python3 director.py --selftest

The contract is studio/playbook/directing.md. The plan side (the fields, and the rules kit plan check enforces for a version 2
plan) lives here and is called by tools/plan.py:

  direction (the whole reel)   place, palette {dark, light, accent}, light {key, falloff}, lens, texture, type, motion,
                               sound {world, contact, silence}, peak
  direct (each shot)           feel, size (wide, medium, close, macro), angle (eye, low, high, top),
                               layers {front, subject, back}, eye, light
  each beat                    before (the wind-up), after (what keeps moving), ease (settle, snap, glide, drop, drift, step,
                               or linear with a reason), sound (a cue name the mixers know, or silent with a reason)

A decision can always be "none" or "silent", with the reason after a colon: the rule is that somebody chose, never that every shot
has every effect.

The measures (information only; nothing here blocks a gate, there is no score and no verdict):
  light     on three frames of every shot: how far the brightest and the darkest areas of the frame are apart (a 4 by 8 grid of
            area averages, 0 to 255), and where the brightest area is. Under 90 the frame is close to one brightness everywhere.
  dead area the bands of the frame (eight, top to bottom) where nothing changes for the whole shot. Two or more next to each
            other (a quarter of the frame's height) is a finding; one band alone, such as a strip of sky, is not.
  moves     for every beat that plans a wind-up or a follow-through: is there movement before the word, and after it.
  still     the seconds in which under 1.5 % of the picture changes (captions alone stay under that).
  eases     the reel's own shot code: moves that run on a bare 0 to 1 ramp with no easing around it (they read as mechanical).
"""
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'director'
OUT_FILE = 'direction.json'
SIZES = ('wide', 'medium', 'close', 'macro')
ANGLES = ('eye', 'low', 'high', 'top')
EASES = {
    'settle': 'arrives fast, goes a little past its mark and settles (a landing, a card, anything with weight)',
    'snap': 'there in two or three frames with almost no overshoot (a cut, a click, interface)',
    'glide': 'eases out of rest and into rest, never past its mark (a camera move, a slow pan, a door)',
    'drop': 'speeds up all the way down, then hits and squashes or bounces (gravity)',
    'drift': 'slow and never quite stopping (idle life, a float, smoke, a slow push)',
    'step': 'held poses, a few a second (stop motion, a counter, a flip board)',
    'linear': 'one speed from start to end, only for a machine that really moves like that (a belt, a clock hand); say why',
}
SOUND_NAMES = ('whoosh', 'swoosh', 'pop', 'click', 'tick', 'type', 'cash', 'stamp', 'thud', 'boom', 'impact', 'shimmer', 'riser')
SILENT_RX = re.compile(r'^\s*(silent|silence|none|no sound)\b\s*[:,;-]?\s*(.*)$', re.I)
NONE_RX = re.compile(r'^\s*(none|nothing|no)\b\s*[:,;-]?\s*(.*)$', re.I)
HEX_RX = re.compile(r'^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$')
# words that sound like direction and decide nothing: the prompt everybody types
FILLER = ('cinematic', 'epic', 'dynamic', 'dynamically', 'smooth', 'smoothly', 'sleek', 'modern', 'clean', 'beautiful', 'beautifully',
          'stunning', 'nice', 'nicely', 'cool', 'awesome', 'amazing', 'professional', 'premium', 'polished', 'engaging',
          'eye-catching', 'aesthetic', 'dramatic', 'dramatically', 'masterpiece', 'trending', 'realistic', 'vibrant', 'immersive',
          'captivating', 'striking', 'gorgeous', 'elegant', 'high-quality', 'best', 'great', 'good', 'interesting', 'visually',
          'appealing', 'impactful', 'powerful', 'seamless', 'seamlessly', 'subtle', 'subtly', 'simple', 'simply', 'basic', 'standard',
          'default', 'generic', 'normal', 'regular', 'appropriate', 'suitable', 'various', 'etc')
FILLER_PHRASES = ('high quality', 'best quality', 'ultra detailed', 'award winning', 'eye catching', 'visually appealing',
                  'smooth motion', 'beautiful lighting', 'good lighting', 'nice lighting', '4k', '8k')
STOP = set('''a an the and or but so of to in on at for with from into onto over under by as is are was were be it its this that these
those there here then than very more most some any each every all one two three its their his her our your my up down out off not no
yes just only also too while when where which what who how why'''.split())
# the entrance everybody writes when nobody chose one
DEFAULT_MOVE = re.compile(r'^\W*(?:(?:it|they|this|that|the\s+\w+(?:\s+\w+)?|a\s+\w+|an\s+\w+|\w+)\s+)?'
                          r'(?:fades?|appears?|pops?|slides?|shows?|comes?|animates?|moves?|scales?|zooms?|enters?)'
                          r'(?:\s+(?:in|up|on|into view|on screen|onto the screen|in from \w+))*\W*$', re.I)

FLAT_RANGE = 90           # brightest area minus darkest area (0 to 255) under which a frame is one brightness
DEAD_BANDS = 2            # of eight: this many or more NEXT TO EACH OTHER with no change for a whole shot is a finding
STILL_SHARE = 1.5         # % of the picture changing in a second, under which the second is still (captions alone stay under it)
SEEN = 0.06               # movement (mean change of the frame, 0 to 255) under which a wind-up or a follow-through cannot be seen
W, H, FPS = 90, 160, 10


# -- the plan side -----------------------------------------------------------------------------------------------------------

def empty_direction():
    return {'place': '', 'palette': {'dark': '', 'light': '', 'accent': ''}, 'light': {'key': '', 'falloff': ''}, 'lens': '',
            'texture': '', 'type': '', 'motion': '', 'sound': {'world': '', 'contact': '', 'silence': ''}, 'peak': ''}


def empty_direct():
    return {'feel': '', 'size': '', 'angle': '', 'layers': {'front': '', 'subject': '', 'back': ''}, 'eye': '', 'light': ''}


def empty_beat():
    return {'before': '', 'after': '', 'ease': '', 'sound': ''}


ASK = {   # what each decision is, in the words check prints when it is missing
    'place': 'where and when this happens, concretely enough to build: "a frozen lake at 2 am, one cabin window lit", not "a winter scene"',
    'lens': 'the house framing: how close the lens usually is, how high it sits, how much of the frame is soft',
    'texture': 'what things are made of and the finish on the picture: the materials, the grain, what never appears',
    'type': 'how words come on screen: the face, the case, where captions sit, how the key word is marked',
    'motion': 'how things move in this world: how heavy they are, what the camera favours, what never happens',
    'peak': 'the shot that holds the one frame someone would screenshot, and why (start with its id)',
    'light.key': 'the one light source: what it is and where it sits in the frame',
    'light.falloff': 'what the rest of the frame falls to away from that light: how dark, what colour',
    'sound.world': 'what this place sounds like under the voice: the room, the air, or none with the reason',
    'sound.contact': 'what a hit sounds like in this world (wood on wood, a soft paper tap), so every hit is not the same pop',
    'sound.silence': 'the word before which everything but the voice drops out for half a second (the payoff), or none with the reason',
    'feel': 'what the viewer feels or realises in this shot',
    'eye': 'where the eye lands first and what pulls it there (the brightest thing, the only moving thing, the accent)',
    'light': 'what the key light does in this shot: what it falls on and what stays dark',
}


def text_of(v):
    return str(v).strip() if isinstance(v, (str, int, float)) and not isinstance(v, bool) else ''


def content_words(text):
    words = re.findall(r"[A-Za-z0-9#'][A-Za-z0-9#'\-]*", str(text).lower())
    return [w for w in words if w not in STOP and w not in FILLER and len(w) > 1]


def filler_in(text):
    low = ' ' + re.sub(r'\s+', ' ', str(text).lower()) + ' '
    found = [p for p in FILLER_PHRASES if re.search(rf'(?<![\w-]){re.escape(p)}(?![\w-])', low)]
    found += [w for w in FILLER[:34] if re.search(rf'(?<![\w-]){re.escape(w)}(?![\w-])', low)]      # the loud ones; the rest only count as empty
    return found


def says_nothing(text, need=2):
    """True when a decision field has too few words that decide anything (filler and small words do not count)."""
    return len(content_words(text)) < need


def none_reason(text):
    """('none', reason) when the text opts out, else None. A bare "none" has an empty reason."""
    m = NONE_RX.match(text_of(text))
    return ('none', m.group(2).strip()) if m else None


def parse_beat_sound(text):
    """A beat's sound -> ('silent', reason) | ('cue', name, gain, note) | ('bad', why)."""
    t = text_of(text)
    if not t:
        return ('bad', 'empty')
    m = SILENT_RX.match(t)
    if m:
        return ('silent', m.group(2).strip())
    m = re.match(r'^\s*([A-Za-z_]+)(?:\s+(-?\d+(?:\.\d+)?)\s*(?:dB)?)?\s*(?:[:,;-]\s*(.*))?$', t)
    if not m:
        return ('bad', f'"{t}" does not read as  name [gain]: note')
    name = m.group(1).lower()
    if name not in SOUND_NAMES:
        return ('bad', f'"{name}" is not a sound the mixers know ({", ".join(SOUND_NAMES)})')
    gain = float(m.group(2) or 0)
    if gain > 0:
        return ('bad', f'gain {gain:g} dB: a cue can only go under full level')
    return ('cue', name, gain, (m.group(3) or '').strip())


def _rgb(hexs):
    h = hexs.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _lum(hexs):
    def ch(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = _rgb(hexs)
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(a, b):
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def find_word(words, token):
    """A spoken word named as "word", "word#2" or a word index -> its index, or -1."""
    t = text_of(token)
    if re.fullmatch(r'\d+', t):
        i = int(t)
        return i if 0 <= i < len(words) else -1
    m = re.match(r'^(.*?)(?:#(\d+))?$', t)
    norm = lambda w: re.sub(r"[^\w']+", '', str(w).lower().replace('’', "'"))
    want, nth = norm(m.group(1)), int(m.group(2) or 1)
    hits = [i for i, w in enumerate(words) if norm(w.get('w', '')) == want]
    return hits[nth - 1] if want and len(hits) >= nth else -1


def silence_window(plan, words, length=0.5):
    """The planned silence as (t0, t1, word) or None: the half second before direction.sound.silence's word."""
    d = plan.get('direction') if isinstance(plan, dict) and isinstance(plan.get('direction'), dict) else {}
    s = d.get('sound') if isinstance(d.get('sound'), dict) else {}
    raw = text_of(s.get('silence'))
    if not raw or none_reason(raw):
        return None
    m = re.match(r'^(\S+)(?:\s+(\d+(?:\.\d+)?)\s*s?)?', raw)
    i = find_word(words, m.group(1)) if m else -1
    if i < 0:
        return None
    secs = min(1.5, max(0.2, float(m.group(2)))) if m.group(2) else length
    t1 = float(words[i]['s'])
    return (round(max(0.0, t1 - secs), 3), round(t1, 3), str(words[i]['w']))


LOOK_FIELDS = ('palette', 'light', 'lens', 'texture', 'type', 'motion', 'sound')     # what a look is, apart from any one reel


def check_look(d, add):
    """The part of a direction that is a LOOK, the same for a reel's plan and for a brand's saved style: the palette, the one light
    and its falloff, the lens, the texture, the type, the motion, and what the place and a hit sound like. Findings go through
    add(level, rule, shot, message); returns the filler words it met."""
    fillers = []

    def need(value, key):
        t = text_of(value)
        if not t:
            add('ERROR', 'direction', None, f'no "{key}": decide {ASK[key]}')
            return
        fillers.extend(filler_in(t))
        if says_nothing(t):
            add('ERROR', 'says-nothing', None, f'"{key}" is "{t}", which decides nothing: {ASK[key]}')

    for key in ('lens', 'texture', 'type', 'motion'):
        need(d.get(key), key)
    light = d.get('light') if isinstance(d.get('light'), dict) else {}
    need(light.get('key'), 'light.key')
    need(light.get('falloff'), 'light.falloff')
    pal = d.get('palette') if isinstance(d.get('palette'), dict) else {}
    vals = {k: text_of(pal.get(k)) for k in ('dark', 'light', 'accent')}
    missing = [k for k, v in vals.items() if not v]
    if missing:
        add('ERROR', 'palette', None, f'the palette has no {", ".join(missing)}: name the darkest colour, the lightest and the one accent '
            '(hex codes, or the style\'s own token names)')
    if HEX_RX.match(vals['dark']) and HEX_RX.match(vals['light']):
        c = contrast(vals['dark'], vals['light'])
        if c < 3.0:
            add('ERROR', 'palette', None, f'dark {vals["dark"]} and light {vals["light"]} are only {c:.1f} to 1 apart: with no real dark and no '
                'real light every frame sits at one brightness. Pick them at least 3 to 1 apart')
        if HEX_RX.match(vals['accent']):
            near = [n for n in ('dark', 'light') if sum((x - y) ** 2 for x, y in zip(_rgb(vals['accent']), _rgb(vals[n]))) ** 0.5 < 48]
            if near:
                add('WARN', 'palette', None, f'the accent {vals["accent"]} is almost the {near[0]} colour: it cannot single anything out')
    snd = d.get('sound') if isinstance(d.get('sound'), dict) else {}
    for key in ('world', 'contact'):
        t = text_of(snd.get(key))
        if not t:
            add('ERROR', 'sound-direction', None, f'no "sound.{key}": decide {ASK["sound." + key]}')
        elif not none_reason(t):
            fillers.extend(filler_in(t))
            if says_nothing(t):
                add('ERROR', 'says-nothing', None, f'"sound.{key}" is "{t}", which decides nothing: {ASK["sound." + key]}')
        elif not none_reason(t)[1]:
            add('ERROR', 'sound-direction', None, f'"sound.{key}" is none with no reason: say why after a colon')
    return fillers


def palette_distance(a, b):
    """How far two palettes are apart: the largest of the three colour distances (0 to 441), or None when one is not in hex."""
    out = []
    for k in ('dark', 'light', 'accent'):
        x, y = text_of((a or {}).get(k)), text_of((b or {}).get(k))
        if not (HEX_RX.match(x) and HEX_RX.match(y)):
            return None
        out.append(sum((p - q) ** 2 for p, q in zip(_rgb(x), _rgb(y))) ** 0.5)
    return max(out)


def check_plan(plan, words, shots, ids, ranges, add):
    """The direction rules of a version 2 plan, as findings through add(level, rule, shot, message). shots, ids and ranges are
    plan.py's (ranges[k] is (i0, i1) or None)."""
    d = plan.get('direction')
    if not isinstance(d, dict):
        add('ERROR', 'direction', None, 'the plan has no "direction" block (the look, the light, the motion, the sound of the whole reel): '
            'run  kit plan <reel> direct  to add the empty fields, then write them (studio/playbook/directing.md)')
        d = {}
    fillers = []

    def need(value, key, shot, rule, minimum=2):
        t = text_of(value)
        if not t:
            add('ERROR', rule, shot, f'no "{key}": decide {ASK[key]}')
            return ''
        fillers.extend(filler_in(t))
        if says_nothing(t, minimum):
            add('ERROR', 'says-nothing', shot, f'"{key}" is "{t}", which decides nothing: {ASK[key]}')
        return t

    if d:
        need(d.get('place'), 'place', None, 'direction', 3)
        fillers.extend(check_look(d, add))
        snd = d.get('sound') if isinstance(d.get('sound'), dict) else {}
        sil = text_of(snd.get('silence'))
        if not sil:
            add('ERROR', 'sound-direction', None, f'no "sound.silence": decide {ASK["sound.silence"]}')
        elif none_reason(sil):
            if not none_reason(sil)[1]:
                add('ERROR', 'sound-direction', None, '"sound.silence" is none with no reason: say why this reel has no quiet before its payoff')
        elif words and silence_window(plan, words) is None:
            add('ERROR', 'sound-direction', None, f'"sound.silence" is "{sil}", but that word is never spoken: name a spoken word '
                '("leaps", or "leaps#2" for the second time), a word index, or none with the reason')
        # peak
        peak = need(d.get('peak'), 'peak', None, 'direction')
        if peak and not any(i and re.search(rf'(?<![\w-]){re.escape(i)}(?![\w-])', peak) for i in ids):
            add('ERROR', 'direction', None, f'"peak" names no shot of this plan: start it with the id of the shot that holds the frame '
                f'someone would screenshot ({", ".join(i for i in ids if i)})')

    sizes, befores, afters, eases, nbeats, both_none = [], [], [], [], 0, 0
    for k, s in enumerate(shots):
        if not isinstance(s, dict):
            continue
        sid = ids[k] or f'shot {k + 1}'
        sd = s.get('direct')
        if not isinstance(sd, dict):
            add('ERROR', 'direct', sid, 'the shot has no "direct" block (feel, size, angle, layers, eye, light): run  kit plan <reel> direct')
            sizes.append((sid, '', ''))
            sd = None
        if sd is not None:
            for key in ('feel', 'eye', 'light'):
                need(sd.get(key), key, sid, 'direct')
            size, angle = text_of(sd.get('size')).lower(), text_of(sd.get('angle')).lower()
            if size not in SIZES:
                add('ERROR', 'direct', sid, f'"size" is "{size}": how close is the lens? wide (the whole place), medium (the subject and what '
                    'it stands on), close (the subject fills the frame) or macro (one detail)')
            if angle not in ANGLES:
                add('ERROR', 'direct', sid, f'"angle" is "{angle}": where is the lens? eye (level), low (looking up), high (looking down) or '
                    'top (straight down)')
            sizes.append((sid, size, angle))
            lay = sd.get('layers') if isinstance(sd.get('layers'), dict) else {}
            named = {n: text_of(lay.get(n)) for n in ('front', 'subject', 'back')}
            fillers.extend(x for v in named.values() for x in filler_in(v))
            if not named['subject']:
                add('ERROR', 'direct', sid, 'no "layers.subject": name the thing the shot is about, on its own layer')
            real = [n for n, v in named.items() if v and not none_reason(v)]
            if named['subject'] and len(real) < 2:
                add('ERROR', 'direct', sid, 'only one layer is named, so the frame is flat: say what is in front of the subject (something '
                    'near the lens, out of focus, crossing the edge) or behind it (the place, lit differently)')
        # beats
        real_move = False
        for b in (s.get('beats') or []) if isinstance(s.get('beats'), list) else []:
            if not isinstance(b, dict):
                continue
            nbeats += 1
            wd = text_of(b.get('word')) or '?'
            act = text_of(b.get('action'))
            if act and DEFAULT_MOVE.match(act):
                add('WARN', 'default-move', sid, f'beat "{wd}": "{act}" is the entrance nobody chose. Say where it comes from, how fast, and '
                    'how it lands (it drops from above and bounces once; it is slapped down by a hand)')
            fillers.extend(filler_in(act))
            ease = text_of(b.get('ease')).lower()
            name = re.split(r'[\s:,;]', ease, maxsplit=1)[0] if ease else ''
            if name not in EASES:
                add('ERROR', 'beat-direction', sid, f'beat "{wd}" has no "ease" ({ease or "empty"}): how does it move? ' + ', '.join(EASES))
            elif name == 'linear' and len(content_words(ease)) < 2:
                add('ERROR', 'beat-direction', sid, f'beat "{wd}" is linear with no reason: a constant speed reads as a machine. Say what machine '
                    '("linear: a conveyor belt"), or pick another ease')
            else:
                eases.append(name)
            flags = []
            for key, what, store in (('before', 'the wind-up (what it does in the frames before the word: a crouch, a pull back, a held breath)', befores),
                                     ('after', 'the follow-through (what keeps moving after it lands: a swing, a wobble, dust settling)', afters)):
                t = text_of(b.get(key))
                nr = none_reason(t)
                if not t:
                    add('ERROR', 'beat-direction', sid, f'beat "{wd}" has no "{key}": decide {what}, or none with the reason')
                elif nr and not nr[1]:
                    add('ERROR', 'beat-direction', sid, f'beat "{wd}": "{key}" is none with no reason. Say why after a colon ("none: a hard cut lands it")')
                elif nr:
                    flags.append(True)
                else:
                    fillers.extend(filler_in(t))
                    if says_nothing(t):
                        add('ERROR', 'says-nothing', sid, f'beat "{wd}": "{key}" is "{t}", which decides nothing: {what}')
                    else:
                        store.append(re.sub(r'\s+', ' ', t.lower()))
                        real_move = True
            if len(flags) == 2:
                both_none += 1
            ps = parse_beat_sound(b.get('sound'))
            if ps[0] == 'bad':
                add('ERROR', 'beat-direction', sid, f'beat "{wd}" has no usable "sound" ({ps[1]}): name the cue ("thud", "pop -3: soft"), or '
                    'silent with the reason')
            elif ps[0] == 'silent' and not ps[1]:
                add('ERROR', 'beat-direction', sid, f'beat "{wd}" is silent with no reason: say why after a colon ("silent: the quiet before the hit")')
        if isinstance(s.get('beats'), list) and s['beats'] and not real_move and sd is not None:
            add('WARN', 'beat-direction', sid, 'every beat in this shot has no wind-up and no follow-through: at least its main move should '
                'start before its word or keep going after it, or the shot moves like a slideshow')

    # the reel as a whole
    known = [(sid, sz, an) for sid, sz, an in sizes if sz in SIZES]
    if len(known) >= 4 and len({sz for _, sz, _ in known}) == 1:
        add('WARN', 'shot-variety', None, f'every shot is {known[0][1]}: change how close the lens is from shot to shot (a wide to set the place, '
            'a close for the detail that matters)')
    elif len(known) >= 5 and not any(sz in ('close', 'macro') for _, sz, _ in known):
        add('WARN', 'shot-variety', None, 'no shot goes in close: a reel that never shows a detail large reads as a slideshow')
    for a, b, c in zip(known, known[1:], known[2:]):
        if a[1:] == b[1:] == c[1:] and a[2] in ANGLES:
            add('WARN', 'shot-variety', c[0], f'three shots in a row ({a[0]}, {b[0]}, {c[0]}) are {a[1]} from {a[2]} level: move the lens')
    if nbeats >= 6:
        for name, pool in (('before', befores), ('after', afters)):
            if pool:
                top = max(set(pool), key=pool.count)
                if pool.count(top) > 0.4 * nbeats and pool.count(top) >= 4:
                    add('WARN', 'beat-direction', None, f'{pool.count(top)} beats have the same "{name}" ("{top[:60]}"): a wind-up copied to every beat '
                        'is a default again. Direct each one for what that thing is and how heavy it is')
        if both_none > 0.7 * nbeats:
            add('WARN', 'beat-direction', None, f'{both_none} of {nbeats} beats have no wind-up and no follow-through: that is the motion of a '
                'slideshow. Keep "none" for the beats a cut or a snap really carries')
        if eases:
            top = max(set(eases), key=eases.count)
            if eases.count(top) > 0.8 * len(eases):
                add('WARN', 'beat-direction', None, f'{eases.count(top)} of {len(eases)} beats use "{top}": when everything moves the same way '
                    'nothing has its own weight. Heavy things drop or settle, interface snaps, the camera glides')
    seen = sorted(set(fillers))
    if seen:
        add('WARN', 'says-nothing', None, f'these words decide nothing, cut them and say what happens instead: {", ".join(seen[:8])}')


def upgrade(plan):
    """Add the empty direction fields to a plan (any version) and mark it version 2. Returns how many blocks were added."""
    added = 0
    if not isinstance(plan.get('direction'), dict):
        plan['direction'] = empty_direction()
        added += 1
    else:
        for k, v in empty_direction().items():
            if k not in plan['direction']:
                plan['direction'][k] = v
                added += 1
    for s in plan.get('shots') or []:
        if not isinstance(s, dict):
            continue
        if not isinstance(s.get('direct'), dict):
            s['direct'] = empty_direct()
            added += 1
        for b in s.get('beats') or []:
            if isinstance(b, dict):
                for k, v in empty_beat().items():
                    if k not in b:
                        b[k] = v
                        added += 1
    plan['version'] = 2
    # keep the reading order: version, style, _note, concept, direction, shots
    order = ['version', 'style', '_note', 'concept', 'direction']
    for key in [k for k in list(plan) if k not in order] :
        plan[key] = plan.pop(key)
    for key in reversed(order):
        if key in plan:
            val = plan.pop(key)
            rest = dict(plan)
            plan.clear()
            plan[key] = val
            plan.update(rest)
    return added


def is_directed(plan):
    return isinstance(plan, dict) and plan.get('version') == 2


# -- lines for the builder's brief and the code stubs ---------------------------------------------------------------------------

def brief_reel(plan):
    d = plan.get('direction') if isinstance(plan.get('direction'), dict) else None
    if not d:
        return []
    pal = d.get('palette') if isinstance(d.get('palette'), dict) else {}
    light = d.get('light') if isinstance(d.get('light'), dict) else {}
    snd = d.get('sound') if isinstance(d.get('sound'), dict) else {}
    g = lambda v: text_of(v) or '(not decided)'
    return ['', '## The direction (decided at Gate B; build exactly this, a default is a bug)', '',
            f'- Place: {g(d.get("place"))}',
            f'- Palette: dark {g(pal.get("dark"))}, light {g(pal.get("light"))}, accent {g(pal.get("accent"))}. The accent is for the one '
            'thing that matters in a frame.',
            f'- Light: {g(light.get("key"))}. Away from it: {g(light.get("falloff"))}. Light every shot from this one source; never light a '
            'frame evenly.',
            f'- Lens: {g(d.get("lens"))}',
            f'- Texture: {g(d.get("texture"))}',
            f'- Type: {g(d.get("type"))}',
            f'- Motion: {g(d.get("motion"))}',
            f'- Sound: the place sounds like {g(snd.get("world"))}; a hit sounds like {g(snd.get("contact"))}; silence before '
            f'{g(snd.get("silence"))}.',
            f'- The frame to protect: {g(d.get("peak"))}',
            '- The eases: ' + '; '.join(f'{k}: {v}' for k, v in EASES.items()) + '.',
            '- A beat\'s "before" starts BEFORE its word (count back from the word time) so the hit lands on the word; its "after" keeps '
            'going once the main move is done. The fill of the frame is picture too: a floor, a foreground edge, a far wall; only words '
            'and anything that must be read keep to the safe area.']


def brief_shot(s):
    sd = s.get('direct') if isinstance(s.get('direct'), dict) else None
    if not sd:
        return []
    lay = sd.get('layers') if isinstance(sd.get('layers'), dict) else {}
    g = lambda v: text_of(v) or '(not decided)'
    return [f'- Feel: {g(sd.get("feel"))}',
            f'- Lens: {g(sd.get("size"))}, from {g(sd.get("angle"))}',
            f'- Layers: front: {text_of(lay.get("front")) or "none"} | subject: {g(lay.get("subject"))} | back: {text_of(lay.get("back")) or "none"}',
            f'- The eye goes to: {g(sd.get("eye"))}',
            f'- Light in this shot: {g(sd.get("light"))}']


def brief_beat(b):
    if not any(k in b for k in ('before', 'after', 'ease', 'sound')):
        return []
    g = lambda v: text_of(v) or '(not decided)'
    return [f'        before: {g(b.get("before"))} | after: {g(b.get("after"))} | ease: {g(b.get("ease"))} | sound: {g(b.get("sound"))}']


def stub_lines(s):
    """The shot's direction as short lines for the comment block of a code stub."""
    sd = s.get('direct') if isinstance(s.get('direct'), dict) else None
    if not sd:
        return []
    lay = sd.get('layers') if isinstance(sd.get('layers'), dict) else {}
    out = []
    if text_of(sd.get('feel')):
        out.append(f'feel: {text_of(sd.get("feel"))}')
    if text_of(sd.get('size')) or text_of(sd.get('angle')):
        out.append(f'lens: {text_of(sd.get("size"))} from {text_of(sd.get("angle"))}')
    layers = ' | '.join(f'{n}: {text_of(lay.get(n))}' for n in ('front', 'subject', 'back') if text_of(lay.get(n)))
    if layers:
        out.append(f'layers: {layers}')
    for label, key in (('eye', 'eye'), ('light', 'light')):
        if text_of(sd.get(key)):
            out.append(f'{label}: {text_of(sd.get(key))}')
    return out


def beat_cues(plan, words):
    """The sound cues the beats carry: [{t, name, gain, shot, word}] for every beat whose "sound" names a cue."""
    out = []
    for s in plan.get('shots') or []:
        if not isinstance(s, dict):
            continue
        for b in s.get('beats') or []:
            if not isinstance(b, dict) or not isinstance(b.get('index'), int) or not (0 <= b['index'] < len(words)):
                continue
            ps = parse_beat_sound(b.get('sound')) if 'sound' in b else ('bad', '')
            if ps[0] == 'cue':
                w = words[b['index']]
                out.append({'t': round(float(w['s']), 3), 'name': ps[1], 'gain': ps[2], 'shot': str(s.get('id') or ''), 'word': str(w['w'])})
    return out


# -- the measures ------------------------------------------------------------------------------------------------------------

def _np():
    try:
        import numpy as np
        return np
    except ImportError:
        kitcore.fail(TOOL, 'this check needs numpy: pip3 install numpy (the checkup names it)')


def read_frames(video, fps=FPS):
    np = _np()
    cmd = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', str(video), '-vf', f'fps={fps},scale={W}:{H},format=gray', '-f', 'rawvideo', '-']
    raw = subprocess.run(cmd, capture_output=True, stdin=subprocess.DEVNULL).stdout
    n = len(raw) // (W * H)
    if not n:
        kitcore.fail(TOOL, f'ffmpeg read no frames from {video}')
    return np.frombuffer(raw[:n * W * H], np.uint8).reshape(n, H, W).astype(np.float32)


PLACE_ROWS = ('top', 'top', 'upper middle', 'upper middle', 'lower middle', 'lower middle', 'bottom', 'bottom')


def light_of(frame):
    """One frame -> (range between the brightest and darkest area, 0 to 255; where the brightest area is)."""
    np = _np()
    rows, cols = 8, 4
    ch, cw = frame.shape[0] // rows, frame.shape[1] // cols
    cells = np.array([[frame[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw].mean() for c in range(cols)] for r in range(rows)])
    r, c = np.unravel_index(int(cells.argmax()), cells.shape)
    side = 'left' if c == 0 else 'right' if c == cols - 1 else 'centre'
    return float(cells.max() - cells.min()), f'{PLACE_ROWS[r]} {side}'


def dead_bands(seg):
    """Frames of one shot -> the indices (0 to 7, top to bottom) of the bands where nothing changes for the whole shot."""
    np = _np()
    if len(seg) < 3:
        return []
    d = np.abs(np.diff(seg, axis=0)).mean(axis=0)
    band = np.array([d[r * (H // 8):(r + 1) * (H // 8)].mean() for r in range(8)])
    limit = max(0.35, 0.10 * float(band.max()))
    return [int(i) for i in np.where(band < limit)[0]]


def band_runs(bands, least=1):
    """[0, 5, 6, 7] -> [[0, 0], [5, 7]]: the runs of neighbouring bands, only those at least `least` long."""
    runs, cur = [], None
    for b in sorted(bands):
        if cur and b == cur[1] + 1:
            cur[1] = b
        else:
            cur = [b, b]
            runs.append(cur)
    return [r for r in runs if r[1] - r[0] + 1 >= least]


def band_text(bands, least=1):
    """[5, 6, 7] -> 'y 1200 to 1920' (runs of bands on the 1920 canvas)."""
    return ', '.join(f'y {a * 240} to {(b + 1) * 240}' for a, b in band_runs(bands, least))


def motion_series(frames):
    """Mean absolute change between neighbouring frames, one number per frame step."""
    np = _np()
    return np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2)) if len(frames) > 1 else np.zeros(0)


def still_seconds(frames, fps=FPS):
    """-> (seconds measured, [index of each still second], share of seconds that move in %)."""
    np = _np()
    if len(frames) < 2:
        return 0, [], 0
    changed = (np.abs(np.diff(frames, axis=0)) > 10).mean(axis=(1, 2)) * 100
    secs = [float(changed[s * fps:(s + 1) * fps].mean()) for s in range(int(np.ceil(len(changed) / fps))) if len(changed[s * fps:(s + 1) * fps])]
    still = [i for i, v in enumerate(secs) if v < STILL_SHARE]
    return len(secs), still, round(100 * (len(secs) - len(still)) / max(1, len(secs)))


def move_shape(motion, t, fps=FPS):
    """Around a beat at t: (movement before the word, the hit, movement after), each above the quietest level nearby."""
    np = _np()
    def win(a, b):
        i0, i1 = max(0, int(round(a * fps))), min(len(motion), int(round(b * fps)))
        return motion[i0:i1] if i1 > i0 else np.zeros(1)
    near = win(t - 1.5, t + 1.5)
    floor = float(np.percentile(near, 15)) if len(near) else 0.0
    before = float(win(t - 0.45, t - 0.05).mean()) - floor
    hit = float(win(t - 0.05, t + 0.35).max()) - floor
    after = float(win(t + 0.4, t + 1.0).mean()) - floor
    return max(0.0, before), max(0.0, hit), max(0.0, after)


RAMP_RX = re.compile(r'\blerp\(\s*[^,()]+(?:\([^()]*\))?\s*,\s*[^,()]+(?:\([^()]*\))?\s*,\s*'
                     r'(?:(?:[\w$]+\.)?prog\([^()]*\)|(?:[\w$]+\.)?span\([^()]*\)|(?:[\w$]+\.)?clamp\(\s*\(\s*t\s*-[^()]*\)\s*/[^()]*\)|\(\s*t\s*-[^()]*\)\s*/\s*[\w.]+)\s*\)')
CODE_GLOBS = ('shots/*.js', 'scenes/*.js', 'shots.js', 'scenes.js', 'look.js')


def bare_ramps(project):
    """The reel's own shot code: [(file, line number, the code)] where a value moves on a bare time ramp with no ease around it."""
    out = []
    for pat in CODE_GLOBS:
        for f in sorted(Path(project).glob(pat)):
            try:
                lines = f.read_text(encoding='utf-8', errors='ignore').splitlines()
            except OSError:
                continue
            for n, line in enumerate(lines, 1):
                code = line.split('//')[0]
                if RAMP_RX.search(code) and 'linear' not in line.lower():
                    out.append((str(f.relative_to(project)), n, code.strip()[:110]))
    return out


def pick_video(project, given=None):
    if given:
        p = Path(given)
        p = p if p.is_absolute() else (Path.cwd() / p if (Path.cwd() / p).is_file() else Path(project) / p)
        return p if p.is_file() else None
    cands = [Path(project) / 'build' / 'draft.mp4', Path(project) / 'build' / 'video.mp4'] + sorted((Path(project) / 'out').glob('*.mp4'))
    cands = [c for c in cands if c.is_file()]
    return max(cands, key=lambda c: c.stat().st_mtime) if cands else None


def measure(project, video, plan, words):
    """-> the report: per shot the light, the dead area and each directed beat's shape; the still seconds; the bare ramps."""
    import plan as P
    tail = P.reel_tail(kitcore.reel_settings(project))
    frames = read_frames(video)
    motion = motion_series(frames)
    total = len(frames) / FPS
    findings, rows = [], []

    def add(shot, kind, msg):
        findings.append({'shot': shot, 'kind': kind, 'message': msg})

    for k, s in enumerate(plan.get('shots') or []):
        if not isinstance(s, dict):
            continue
        rng = s.get('words')
        if not (isinstance(rng, list) and len(rng) == 2 and all(isinstance(x, int) for x in rng) and 0 <= rng[0] <= rng[1] < len(words)):
            continue
        sid = str(s.get('id') or f'shot {k + 1}')
        t0, t1 = P.cut_at(words, rng[0]), min(total, P.end_at(words, rng[1], tail))
        a, b = int(round((t0 + 0.15) * FPS)), int(round((t1 - 0.1) * FPS))
        seg = frames[a:max(a + 1, b)]
        if not len(seg):
            continue
        picks = [seg[int(len(seg) * q)] for q in (0.25, 0.5, 0.8) if len(seg) > int(len(seg) * q)]
        lights = [light_of(f) for f in picks]
        rng_light = sorted(x[0] for x in lights)[len(lights) // 2]
        where = lights[len(lights) // 2][1]
        dead = dead_bands(seg)
        row = {'shot': sid, 't0': round(t0, 2), 't1': round(t1, 2), 'light_range': round(rng_light), 'brightest': where,
               'dead_bands': dead, 'beats': []}
        if rng_light < FLAT_RANGE:
            add(sid, 'light', f'the frame is close to one brightness everywhere (its brightest and darkest areas are {rng_light:.0f} of 255 apart): '
                'no light is doing anything. Light it from the plan\'s one source and let the rest fall off')
        big = band_runs(dead, DEAD_BANDS)
        if big:
            share = sum(b - a + 1 for a, b in big) * 100 // 8
            add(sid, 'dead area', f'nothing changes in {share} % of the frame for the whole shot ({band_text(dead, DEAD_BANDS)}): give that part of '
                'the picture a layer (a floor, a foreground edge, something far away that moves)')
        for bt in (s.get('beats') or []) if isinstance(s.get('beats'), list) else []:
            if not isinstance(bt, dict) or not isinstance(bt.get('index'), int) or not (0 <= bt['index'] < len(words)):
                continue
            wants_before = bool(text_of(bt.get('before'))) and not none_reason(bt.get('before'))
            wants_after = bool(text_of(bt.get('after'))) and not none_reason(bt.get('after'))
            if not (wants_before or wants_after):
                continue
            t = float(words[bt['index']]['s'])
            if t + 0.4 > total:
                continue
            before, hit, after = move_shape(motion, t)
            wd = text_of(bt.get('word')) or str(words[bt['index']]['w'])
            entry = {'word': wd, 't': round(t, 2), 'before': round(before, 2), 'hit': round(hit, 2), 'after': round(after, 2)}
            if hit < 0.15:
                entry['seen'] = 'no hit'
            else:
                if wants_before and before < max(SEEN, 0.03 * hit):
                    entry['wind_up'] = False
                    add(sid, 'moves', f'beat "{wd}" ({t:.2f} s) plans a wind-up ("{text_of(bt.get("before"))[:60]}") but the picture is still until '
                        'the word: start that move 0.2 to 0.4 s before it')
                if wants_after and t + 1.0 <= t1 + 0.3 and after < max(SEEN, 0.02 * hit):
                    entry['follow_through'] = False
                    add(sid, 'moves', f'beat "{wd}" ({t:.2f} s) plans a follow-through ("{text_of(bt.get("after"))[:60]}") but everything stops '
                        'within 0.4 s of the word: let it keep moving and die away')
            row['beats'].append(entry)
        rows.append(row)
    secs, still, moving = still_seconds(frames)
    if still:
        runs, cur = [], None
        for i in still:
            if cur and i == cur[1] + 1:
                cur[1] = i
            else:
                cur = [i, i]
                runs.append(cur)
        add(None, 'still', f'{len(still)} of {secs} seconds are still (under {STILL_SHARE:g} % of the picture changes; captions alone stay under '
            'that): ' + ', '.join(f'{a} s' if a == b else f'{a} to {b + 1} s' for a, b in runs[:6]))
    ramps = bare_ramps(project)
    if ramps:
        f0 = ramps[0]
        add(None, 'eases', f'{len(ramps)} move(s) in the shot code run on a bare time ramp with no ease around it (first: {f0[0]} line {f0[1]}): '
            'a constant speed reads as a machine. Wrap the ramp in the ease the plan names, or mark the line "linear" when it is one on purpose')
    return {'video': str(video), 'seconds': round(total, 2), 'shots': rows, 'still_seconds': still, 'moving_share': moving,
            'bare_ramps': [{'file': f, 'line': n, 'code': c} for f, n, c in ramps], 'findings': findings}


def plan_report(project, plan, words):
    """The plan's own direction findings (the same ones kit plan check prints)."""
    import plan as P
    out = []
    shots = plan.get('shots') or []
    ids = [text_of(s.get('id')) if isinstance(s, dict) else '' for s in shots]
    if is_directed(plan):
        check_plan(plan, words, shots, ids, [None] * len(shots), lambda lv, rule, shot, msg: out.append(
            {'level': lv, 'rule': rule, 'shot': shot, 'message': msg}))
    return out


def main(argv):
    if '--selftest' in argv:
        return selftest()
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if not pos:
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not project.is_dir():
        kitcore.fail(TOOL, f'{pos[0]} is not a reel folder')
    plan = kitcore.read_json(project / 'visual-plan.json', None)
    if not isinstance(plan, dict) or not isinstance(plan.get('shots'), list):
        kitcore.fail(TOOL, f'{project.name} has no usable visual-plan.json: run  kit plan <reel> init  first')
    words = [w for w in kitcore.load_words(project) if isinstance(w, dict) and str(w.get('w', '')).strip()]
    report = {'reel': project.name, 'directed': is_directed(plan), 'plan': plan_report(project, plan, words)}
    if not flags.on('plan'):
        video = pick_video(project, pos[1] if len(pos) > 1 else None)
        if not video:
            kitcore.fail(TOOL, 'there is no render to look at yet (build/draft.mp4, build/video.mp4 or out/*.mp4): kit render <reel>, or '
                         'add --plan to read only the plan')
        if not words:
            kitcore.fail(TOOL, 'no build/words.json: the shots are timed on the spoken words')
        report.update(measure(project, video, plan, words))
    if not flags.on('no-write') and not flags.on('plan'):
        (project / 'build').mkdir(parents=True, exist_ok=True)
        (project / 'build' / OUT_FILE).write_text(json.dumps(report, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    if flags.on('json'):
        print(json.dumps(report, indent=1, ensure_ascii=False))
        return 0
    print(f'# The direction of {project.name}' + ('' if flags.on('plan') else f', seen in {Path(report["video"]).name} ({report["seconds"]} s)'))
    if not report['directed']:
        print('This plan is version 1: it has no direction (no light, lens, layers, wind-ups or sound decided). Add the fields with '
              ' kit plan <reel> direct  and write them; the measures below still say what the render shows.')
    for f in report['plan']:
        print(f'plan  {f["level"]:<5} {(f["shot"] or "reel"):<16} {f["message"]}')
    if flags.on('plan'):
        print(f'{len(report["plan"])} finding(s) in the plan\'s direction.')
        return 0
    print(f'{"shot":<18}{"light":>6}  {"brightest area":<20}{"dead bands":<12}moves (before / hit / after)')
    for r in report['shots']:
        mv = '; '.join(f'{b["word"]} {b["before"]:.1f}/{b["hit"]:.1f}/{b["after"]:.1f}' for b in r['beats'][:3])
        print(f'{r["shot"]:<18}{r["light_range"]:>6}  {r["brightest"]:<20}{(str(len(r["dead_bands"])) + " of 8"):<12}{mv}')
    print(f'moving in {report["moving_share"]} % of its seconds; {len(report["bare_ramps"])} bare ramp(s) in the shot code')
    for f in report['findings']:
        print(f'look  {(f["shot"] or "reel"):<16} {f["kind"]}: {f["message"]}')
    if not report['findings']:
        print('Nothing flagged. The measures cannot see taste: watch it.')
    print('Information only: fix what is worth fixing, once. Nothing here blocks a gate.' + ('' if flags.on('no-write') else f'  build/{OUT_FILE}'))
    return 0


# -- self test ---------------------------------------------------------------------------------------------------------------

def selftest():
    np = _np()
    assert says_nothing('cinematic and smooth') and says_nothing('the hero') and not says_nothing('the lit cabin window, left third')
    assert filler_in('a cinematic, high quality push') == ['high quality', 'cinematic']
    assert DEFAULT_MOVE.match('fades in') and DEFAULT_MOVE.match('The card slides in') and DEFAULT_MOVE.match('it appears')
    assert not DEFAULT_MOVE.match('the card drops from above and bounces once')
    assert none_reason('none: a hard cut lands it') == ('none', 'a hard cut lands it') and none_reason('none') == ('none', '')
    assert none_reason('nothing moves') and not none_reason('a crouch')
    assert parse_beat_sound('thud') == ('cue', 'thud', 0.0, '') and parse_beat_sound('pop -3: soft')[:3] == ('cue', 'pop', -3.0)
    assert parse_beat_sound('silent: the quiet before it')[0] == 'silent' and parse_beat_sound('kaboom')[0] == 'bad'
    assert contrast('#000000', '#ffffff') > 20 and contrast('#777777', '#888888') < 1.5
    words = [{'w': w, 's': i * 0.4, 'e': i * 0.4 + 0.3} for i, w in enumerate('Before a reindeer leaps, it crouches. Then it leaps again.'.split())]
    assert find_word(words, 'leaps') == 3 and find_word(words, 'leaps#2') == 8 and find_word(words, 'nope') == -1 and find_word(words, '2') == 2
    plan = {'version': 1, 'style': 'print', 'concept': {}, 'shots': [
        {'id': '01-hook', 'words': [0, 5], 'beats': [{'word': 'leaps', 'index': 3, 't': 1.2, 'action': 'it leaps'}]},
        {'id': '02-again', 'words': [6, 9], 'beats': [{'word': 'leaps', 'index': 8, 't': 3.2, 'action': 'fades in'}]}]}
    assert upgrade(plan) > 0 and plan['version'] == 2 and list(plan)[:2] == ['version', 'style'] and 'direct' in plan['shots'][0]
    assert list(plan).index('direction') < list(plan).index('shots')
    assert upgrade(json.loads(json.dumps(plan))) == 0
    found = []
    ids = ['01-hook', '02-again']
    check_plan(plan, words, plan['shots'], ids, [(0, 5), (6, 9)], lambda lv, rule, shot, msg: found.append((lv, rule, shot)))
    rules = {r for _, r, _ in found}
    assert {'direction', 'palette', 'sound-direction', 'direct', 'beat-direction', 'default-move'} <= rules, rules
    # a fully directed plan has no error
    plan['direction'] = {'place': 'a frozen lake in Lapland at 2 am, one cabin on the far shore',
                         'palette': {'dark': '#0b1026', 'light': '#f4e4c1', 'accent': '#ffb347'},
                         'light': {'key': 'the cabin window, left third, low in the frame', 'falloff': 'blue night, the far shore almost black'},
                         'lens': 'low and wide, the ice fills the bottom half, far hills soft', 'texture': 'packed snow with grain, soft fur, brass',
                         'type': 'white grotesque caps top centre, the key word in the amber accent',
                         'motion': 'heavy animal: slow starts, long settles; the camera only glides',
                         'sound': {'world': 'wind over ice, very low', 'contact': 'a hoof on packed snow, short and dry', 'silence': 'leaps'},
                         'peak': '01-hook: the reindeer at the top of the leap against the green sky'}
    for s, size in zip(plan['shots'], ('wide', 'close')):
        s['direct'] = {'feel': 'the held breath before the jump', 'size': size, 'angle': 'low',
                       'layers': {'front': 'blown snow crossing the lens', 'subject': 'the reindeer', 'back': 'the lit cabin and the hills'},
                       'eye': 'the bells, the only warm thing near the centre', 'light': 'the window rims its back, its face stays dark'}
        s['beats'][0].update(before='it crouches for six frames, ears back', after='the bells swing three times and die',
                             ease='drop', sound='thud -2: hooves on snow', action='the reindeer leaps the crack in the ice')
    found = []
    check_plan(plan, words, plan['shots'], ids, [(0, 5), (6, 9)], lambda lv, rule, shot, msg: found.append((lv, rule, shot, msg)))
    assert not [f for f in found if f[0] == 'ERROR'], found
    assert silence_window(plan, words) == (0.7, 1.2, 'leaps,'), silence_window(plan, words)
    assert [c['name'] for c in beat_cues(plan, words)] == ['thud', 'thud'] and beat_cues(plan, words)[0]['gain'] == -2.0
    assert brief_reel(plan)[1].startswith('## The direction') and len(brief_shot(plan['shots'][0])) == 5 and stub_lines(plan['shots'][0])
    # the measures, on made-up frames: an evenly lit frame is flat, a frame with one bright pool is not
    flat = np.full((H, W), 150, np.float32)
    lit = np.full((H, W), 20, np.float32)
    lit[20:60, 0:22] = 230
    assert light_of(flat)[0] < FLAT_RANGE and light_of(lit)[0] > FLAT_RANGE and light_of(lit)[1] == 'top left'
    seg = np.repeat(flat[None], 12, axis=0).copy()
    for i in range(12):
        seg[i, 0:60, :] += (i % 4) * 12                     # only the top three bands change
    assert dead_bands(seg) == [3, 4, 5, 6, 7] and band_text([3, 4, 5, 6, 7]) == 'y 720 to 1920'
    assert band_runs([0, 5, 6, 7]) == [[0, 0], [5, 7]] and band_runs([0, 7], 2) == [] and band_text([0, 5, 6, 7], 2) == 'y 1200 to 1920'
    still = np.repeat(flat[None], 30, axis=0)
    assert still_seconds(still)[1] == [0, 1, 2]
    m = np.zeros(60, np.float32)
    m[26:30] = 0.6                                           # a wind-up before t = 3.0
    m[30:33] = 4.0                                           # the hit
    m[34:42] = 0.5                                           # the follow-through
    before, hit, after = move_shape(m, 3.0)
    assert before > max(SEEN, 0.03 * hit) and after > max(SEEN, 0.02 * hit), (before, hit, after)
    m2 = np.zeros(60, np.float32)
    m2[30:33] = 4.0
    b2, h2, a2 = move_shape(m2, 3.0)
    assert b2 < SEEN and a2 < SEEN
    assert RAMP_RX.search('x = lerp(0, 400, prog(t, a, 0.5));') and RAMP_RX.search('y = lerp(a, b, (t - t0) / 0.6);')
    assert not RAMP_RX.search('x = lerp(0, 400, out3(prog(t, a, 0.5)));')
    assert RAMP_RX.search('const y = S.lerp(PAD[1], HOVER[1], S.clamp((t - tLift) / 0.75));') and not RAMP_RX.search('y = S.lerp(a, b, S.act(t, tLift, 0.75));')
    print('director.py selftest: ok')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
