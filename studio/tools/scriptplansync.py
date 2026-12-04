#!/usr/bin/env python3
"""scriptplansync.py: bring script-plan.json back in step with script.txt after the words changed (kit script <reel> --sync-plan).

Found on the first one-line run: every rewrite of the script left the hand-written plan pointing at words that were no longer spoken
("cues the word table but the script never says it", "no payoff beat"). This does the mechanical part and says what it could not do.
It never changes script.txt. It writes script-plan.json only when something changed (the old file is kept as script-plan.json.bak).

  - a beat cue that is not spoken any more becomes the first strong word of the beat's own line that is spoken (else it is dropped and reported)
  - each beat's "words" count is set from the script sentence it matches
  - a beat whose line matches no sentence at all, and every sentence no beat covers, are listed (those need a person or Claude to retell)
  - no beat with the role "payoff": one is added for the last sentence before the ask, marked so its so-what can be refined
"""
import json
import re
import sys
from pathlib import Path

STOP = set('the a an and or but so if then than that this these those it its is are was were be to of in on at for with from by as you your we our i my '
           'not no do does did have has had will would can could just only very too more most any all each every one now get got make made'.split())


def norm(w):
    return re.sub(r"[^\w']+", '', str(w).lower().replace('\u2019', "'"))


def tokens(s):
    return [norm(x) for x in re.findall(r"[A-Za-z0-9'\u2019]+", s) if norm(x)]


def overlap(a, b):
    sa, sb = set(tokens(a)) - STOP, set(tokens(b)) - STOP
    return len(sa & sb) / max(1, min(len(sa), len(sb)))


def sync(reel):
    reel = Path(reel)
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from scriptlint import spoken_text, sentences
    plan_file = reel / 'script-plan.json'
    script_file = reel / 'script.txt'
    if not plan_file.is_file() or not script_file.is_file():
        return ['no script.txt or script-plan.json to sync'], False
    plan = json.loads(plan_file.read_text(encoding='utf-8'))
    sents = sentences(spoken_text(script_file.read_text(encoding='utf-8')))
    spoken = {t for s in sents for t in tokens(s)}
    notes, changed = [], False
    covered = set()
    beats = plan.get('beats') if isinstance(plan.get('beats'), list) else []
    for b in beats:
        if not isinstance(b, dict):
            continue
        says = str(b.get('says') or '')
        best, bi = 0.0, None
        for i, s in enumerate(sents, 1):
            o = overlap(says, s) if says else 0.0
            if o > best:
                best, bi = o, i
        if bi is not None and best >= 0.5:
            covered.add(bi)
            n = len(tokens(sents[bi - 1]))
            if b.get('words') != n:
                b['words'] = n
                changed = True
        elif says:
            notes.append(f'beat {b.get("id")} ("{says[:50]}") matches no sentence of the script any more: retell it from the current words')
        cue = b.get('cue')
        cues = cue if isinstance(cue, list) else ([cue] if cue else [])
        good = [c for c in cues if norm(c) in spoken]
        if cues and not good:
            pick = None
            line = sents[bi - 1] if bi is not None and best >= 0.5 else says
            for w in tokens(line):
                if w not in STOP and len(w) >= 4 and w in spoken:
                    pick = w
                    break
            if pick:
                b['cue'] = [pick] if isinstance(cue, list) else pick
                notes.append(f'beat {b.get("id")}: cue {cues} is not spoken any more; now "{pick}"')
            else:
                b['cue'] = [] if isinstance(cue, list) else ''
                notes.append(f'beat {b.get("id")}: cue {cues} is not spoken and no word of the beat could stand in: dropped')
            changed = True
        elif good != cues:
            b['cue'] = good if isinstance(cue, list) else good[0]
            changed = True
    for i, s in enumerate(sents, 1):
        if i not in covered:
            notes.append(f'sentence {i} is covered by no beat: "{s[:60]}"')
    if beats and not any(isinstance(b, dict) and b.get('role') == 'payoff' for b in beats) and len(sents) >= 3:
        s = sents[-2]
        word = next((w for w in tokens(s) if w not in STOP and len(w) >= 4), '')
        beats.insert(max(0, len(beats) - 1), {'id': max([b.get('id', 0) for b in beats if isinstance(b, dict)] + [0]) + 1, 'role': 'payoff', 'says': s, 'so_what': 'the result the viewer walks away with (added by --sync-plan: refine it)',
                                               'opens': [], 'closes': [], 'facts': [], 'words': len(tokens(s)), 'visual': '', 'cue': word})
        notes.append(f'no payoff beat: added one for "{s[:60]}" (refine its so-what and visual)')
        changed = True
    if changed:
        plan_file.with_suffix('.json.bak').write_text(plan_file.read_text(encoding='utf-8'), encoding='utf-8')
        plan['beats'] = beats
        plan_file.write_text(json.dumps(plan, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    return notes, changed


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    notes, changed = sync(argv[0])
    for n in notes:
        print('sync-plan: ' + n)
    print('sync-plan: ' + ('script-plan.json updated (old copy: script-plan.json.bak)' if changed else 'script-plan.json already matches the script'))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
