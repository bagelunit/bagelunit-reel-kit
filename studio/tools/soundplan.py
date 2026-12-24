#!/usr/bin/env python3
"""soundplan.py: the sound plan of a reel (kit soundplan). No key, no network; it reads visual-plan.json and build/words.json and writes
two small files in build/. The engine's own cues (build/sfx.json, written on every render from the cuts) stay as they are; the cues you
plan on WORDS are added to them by the mixers (sound.py and realsound.py), and a planned cue wins over an automatic one within 0.2 s.

  python3 soundplan.py <reel> [--json] [--no-write]

Write a shot's sound in visual-plan.json as lines  "<name> @<target> [gain dB]"  in the shot's "sound" list, for example
  "whoosh @cut"          on the shot's first word (the cut)
  "pop @ten"             on the word "ten", the first time it is spoken in this shot ("ten#2" is the second time)
  "stamp @mistakes -3"   3 dB under full level
or as objects: {"name": "pop", "at": "ten", "gain": -3}. A line with no "@" is a note ("a low drone under the hook") and is only counted.
In a directed plan (version 2, studio/playbook/directing.md) every beat also names its own sound ("sound": "thud -2: hooves on snow", or
"silent: why"): each named one becomes a cue on that beat's word, unless a line of the shot already puts a cue there. And the plan's
"direction" > "sound" > "silence" names the word everything goes quiet before: for the half second before it (or "leaps 0.8" for 0.8 s)
no effect plays and the music dips, so the hit after it lands. A cue ON that word stays. build/sfx.silence.json holds the window.
Names: whoosh swoosh pop click tick type cash stamp thud boom impact shimmer riser (the real-sound step knows exactly these; other
names are matched by keyword like sound.py does, and an unknown one is an ERROR here).

Checks (ERROR fails, exit 1): a name the mixers do not know; a target word that is not spoken in that shot; a gain above 0; a plan
cue that is not in any shot. WARN: no cue in the first 1.5 s (the hook needs a hit), a stamp, boom or impact more often than once in
4 s, two cues under 0.3 s apart (the mixer keeps one), a reel with fewer than 0.5 cues a second counting the cuts, a shot of 3 s or more
with no cue at all, a riser with nothing after it within 3 s.
Writes build/sfx.plan.json ([{t, name, gain, shot, word}], what the mixers read) and build/soundplan.json ({result, plan_sha256, cues,
errors, warnings}).
"""
import datetime
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'soundplan'
PLAN_FILE = 'visual-plan.json'
OUT_CUES = 'sfx.plan.json'
OUT_REPORT = 'soundplan.json'
OUT_SILENCE = 'sfx.silence.json'
KNOWN = ('whoosh', 'swoosh', 'pop', 'click', 'tick', 'type', 'cash', 'stamp', 'thud', 'boom', 'impact', 'shimmer', 'riser')
BIG = ('stamp', 'boom', 'impact')
LINE_RX = re.compile(r'^\s*([A-Za-z_]+)\s*@\s*(\S+?)(?:\s+(-?\d+(?:\.\d+)?)\s*(?:dB)?)?\s*$', re.I)
MERGE_WINDOW = 0.2


def norm(word):
    return re.sub(r"[^\w']+", '', str(word).lower().replace('’', "'"))


def known_name(name):
    """The name the mixers will use, or None. Exact names first, then sound.py's keyword match (impact, hit, slam, ...)."""
    low = str(name).lower()
    if low in KNOWN:
        return low
    try:
        from sound import ALIASES
    except Exception:                                   # pragma: no cover  (numpy missing)
        return None
    for effect, words in ALIASES:
        if low == effect or any(w == low for w in words.split()):
            return effect if effect in KNOWN else None
    return None


def parse_entry(e):
    """-> (name, target, gain) or None for a note. Raises ValueError for an entry that is meant as a cue but is malformed."""
    if isinstance(e, dict):
        name, at = e.get('name'), e.get('at')
        if name is None or at is None:
            raise ValueError('an object cue needs "name" and "at"')
        g = e.get('gain', 0)
        if isinstance(g, bool) or not isinstance(g, (int, float)):
            raise ValueError('"gain" must be a number of dB')
        return str(name), str(at), float(g)
    if not isinstance(e, str) or '@' not in e:
        return None
    m = LINE_RX.match(e)
    if not m:
        raise ValueError(f'"{e}" does not read as  name @word [gain]')
    return m.group(1), m.group(2), float(m.group(3) or 0)


def shot_words(words, shot):
    rng = shot.get('words')
    if isinstance(rng, list) and len(rng) == 2 and all(isinstance(x, int) for x in rng) and 0 <= rng[0] <= rng[1] < len(words):
        return list(range(rng[0], rng[1] + 1))
    return []


def build(project):
    """-> report dict with cues, errors, warnings."""
    errors, warnings, cues, notes = [], [], [], 0
    plan = kitcore.read_json(project / PLAN_FILE, None)
    if not isinstance(plan, dict) or not isinstance(plan.get('shots'), list):
        kitcore.fail(TOOL, f'{project.name} has no usable {PLAN_FILE}: run  kit plan <reel> init  first')
    words = [w for w in kitcore.load_words(project) if isinstance(w, dict) and str(w.get('w', '')).strip()]
    if not words:
        kitcore.fail(TOOL, 'no build/words.json yet: voice the script first (the plan cues sit on words)')
    try:
        import plan as P
    except ImportError:                                  # pragma: no cover
        P = None
    tail = P.reel_tail(kitcore.reel_settings(project)) if P else 0.0
    total = (float(words[-1]['e']) + tail) if words else 0.0
    shots_seen = []
    for k, s in enumerate(plan['shots']):
        if not isinstance(s, dict):
            continue
        sid = str(s.get('id') or f'shot {k + 1}')
        idx = shot_words(words, s)
        t0 = P.cut_at(words, idx[0]) if (P and idx) else float(s.get('t0') or 0)
        t1 = P.end_at(words, idx[-1], tail) if (P and idx) else float(s.get('t1') or t0)
        shots_seen.append((sid, t0, t1))
        raw = s.get('sound')
        entries = raw if isinstance(raw, list) else ([raw] if raw else [])
        for e in entries:
            try:
                parsed = parse_entry(e)
            except ValueError as ex:
                errors.append(f'{sid}: {ex}')
                continue
            if parsed is None:
                notes += 1
                continue
            name, target, gain = parsed
            eff = known_name(name)
            if not eff:
                errors.append(f'{sid}: "{name}" is not a sound the mixers know (use one of: {", ".join(KNOWN)})')
                continue
            if gain > 0:
                errors.append(f'{sid}: {name} @{target} has gain {gain:g} dB; a cue can only go under full level (0 or below)')
                continue
            if target.lower() == 'cut':
                cues.append({'t': round(t0, 3), 'name': eff, 'gain': gain, 'shot': sid, 'word': '(cut)'})
                continue
            m = re.match(r'^(.*?)(?:#(\d+))?$', target)
            want, nth = norm(m.group(1)), int(m.group(2) or 1)
            hits = [i for i in idx if norm(words[i]['w']) == want]
            if len(hits) < nth or not want:
                errors.append(f'{sid}: {name} @{target}: the word "{m.group(1)}" is not spoken{"" if nth == 1 else " " + str(nth) + " times"} in this shot '
                              f'(it speaks: {" ".join(str(words[i]["w"]) for i in idx)[:90]})')
                continue
            w = words[hits[nth - 1]]
            cues.append({'t': round(float(w['s']), 3), 'name': eff, 'gain': gain, 'shot': sid, 'word': str(w['w'])})
    # a directed plan: every beat names its sound, and one word has a silence before it (tools/director.py)
    silence, from_beats, hushed = None, 0, []
    try:
        import director as D
    except ImportError:                                  # pragma: no cover
        D = None
    if D:
        for c in D.beat_cues(plan, words):
            if not any(abs(c['t'] - x['t']) < MERGE_WINDOW for x in cues):
                cues.append(c)
                from_beats += 1
        win = D.silence_window(plan, words)
        if win:
            silence = {'from': win[0], 'to': win[1], 'word': win[2]}
            hushed = [c for c in cues if win[0] <= c['t'] < win[1] - 1e-6]
            cues = [c for c in cues if c not in hushed]
    cues.sort(key=lambda c: c['t'])

    # warnings
    if cues and cues[0]['t'] > 1.5 or (not cues and shots_seen):
        warnings.append('no planned cue in the first 1.5 s: the hook needs a hit on its first words (a pop, a stamp or a whoosh)')
    last_big = None
    for c in cues:
        if c['name'] in BIG:
            if last_big is not None and c['t'] - last_big < 4.0:
                warnings.append(f'{c["name"]} at {c["t"]:.2f} s is less than 4 s after the last big hit: a hit loses its weight when it repeats')
            last_big = c['t']
    for a, b in zip(cues, cues[1:]):
        if b['t'] - a['t'] < 0.3:
            warnings.append(f'{a["name"]} at {a["t"]:.2f} s and {b["name"]} at {b["t"]:.2f} s are {b["t"] - a["t"]:.2f} s apart: the mixer keeps one of them')
    for c in cues:
        if c['name'] == 'riser' and not any(0 < d['t'] - c['t'] <= 3.0 for d in cues if d is not c):
            warnings.append(f'riser at {c["t"]:.2f} s has no hit within 3 s after it: a riser builds to something')
    cuts = max(0, len(shots_seen) - 1)
    if total > 0 and (len(cues) + cuts) / total < 0.5:
        warnings.append(f'{len(cues)} planned cue(s) and {cuts} cut(s) in {total:.1f} s is under 0.5 sound events a second: the reel will sound empty')
    for sid, t0, t1 in shots_seen:
        if t1 - t0 >= 3.0 and not any(c['shot'] == sid for c in cues):
            warnings.append(f'{sid} runs {t1 - t0:.1f} s with no planned cue: plan one on its key word')
    if silence and not any(0 <= c['t'] - silence['to'] <= 0.3 for c in cues):
        warnings.append(f'the silence before "{silence["word"]}" ({silence["from"]:.2f} to {silence["to"]:.2f} s) has no cue on that word: a '
                        'quiet builds to a hit, so give that beat a sound')
    return {'cues': cues, 'errors': errors, 'warnings': warnings, 'notes': notes, 'seconds': round(total, 2), 'silence': silence,
            'from_beats': from_beats, 'hushed': [{'t': c['t'], 'name': c['name'], 'shot': c['shot']} for c in hushed]}


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if not pos:
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not project.is_dir():
        kitcore.fail(TOOL, f'{pos[0]} is not a reel folder')
    r = build(project)
    r['result'] = 'FAIL' if r['errors'] else 'PASS'
    r['ok'] = not r['errors']
    plan_file = project / PLAN_FILE
    r['plan_sha256'] = hashlib.sha256(plan_file.read_bytes()).hexdigest() if plan_file.is_file() else ''
    r['checked_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    if not flags.on('no-write'):
        b = project / 'build'
        b.mkdir(parents=True, exist_ok=True)
        (b / OUT_CUES).write_text(json.dumps(r['cues'] if r['ok'] else [], indent=1) + '\n', encoding='utf-8')
        (b / OUT_SILENCE).write_text(json.dumps([r['silence']] if r['ok'] and r.get('silence') else [], indent=1) + '\n', encoding='utf-8')
        (b / OUT_REPORT).write_text(json.dumps(r, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if flags.on('json'):
        print(json.dumps(r, indent=2, ensure_ascii=False))
        return 0 if r['ok'] else 1
    print(f'sound plan: {len(r["cues"])} cue(s) on words in {r["seconds"]} s' + (f' ({r["from_beats"]} from the beats\' own sounds)' if r.get('from_beats') else '')
          + (f', {r["notes"]} note(s) not turned into cues' if r['notes'] else ''))
    if r.get('silence'):
        sl = r['silence']
        print(f'  silence {sl["from"]:.2f} to {sl["to"]:.2f} s, before "{sl["word"]}": no effect plays and the music dips'
              + (f' ({len(r["hushed"])} cue(s) inside it dropped)' if r.get('hushed') else ''))
    for c in r['cues']:
        print(f'  {c["t"]:7.2f}s  {c["name"]:<8} {c["gain"]:+.0f} dB  {c["shot"]:<14} {c["word"]}')
    for e in r['errors']:
        print('ERROR ' + e)
    for w in r['warnings']:
        print('WARN  ' + w)
    print(f'{r["result"]}  ({len(r["errors"])} error(s), {len(r["warnings"])} warning(s))' + ('' if flags.on('no-write') else f'  build/{OUT_CUES}'))
    return 0 if r['ok'] else 1


def silences(project):
    """The planned silences, [(from, to)] in seconds (build/sfx.silence.json, written by this tool); [] when there is none."""
    raw = kitcore.read_json(Path(project) / 'build' / OUT_SILENCE, []) or []
    out = []
    for w in raw if isinstance(raw, list) else []:
        try:
            a, b = float(w['from']), float(w['to'])
        except (KeyError, TypeError, ValueError):
            continue
        if b > a >= 0:
            out.append((a, b))
    return out


def merged_cues(project):
    """What the mixers read: the engine's cues (build/sfx.json) plus the planned cues (build/sfx.plan.json); a planned cue replaces an
    automatic one within MERGE_WINDOW seconds, and no cue of either kind plays inside a planned silence. A missing or unreadable file
    counts as no cues."""
    project = Path(project)
    auto = kitcore.read_json(project / 'build' / 'sfx.json', []) or []
    plan = kitcore.read_json(project / 'build' / OUT_CUES, []) or []
    auto = auto if isinstance(auto, list) else []
    plan = [c for c in plan if isinstance(c, dict) and 't' in c and 'name' in c] if isinstance(plan, list) else []
    keep = [c for c in auto if not any(abs(float(c.get('t', 0)) - float(p['t'])) < MERGE_WINDOW for p in plan)]
    quiet = silences(project)
    keep = [c for c in keep if not any(a <= float(c.get('t', 0)) < b - 1e-6 for a, b in quiet)]
    return sorted(keep + [{'t': p['t'], 'name': p['name'], 'gain': p.get('gain', 0)} for p in plan], key=lambda c: float(c.get('t', 0)))


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
