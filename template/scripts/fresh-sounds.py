#!/usr/bin/env python3
"""Give a reel sound-effect takes that no earlier reel used, so no two reels sound the same.

The real-sound mixer (opus-sound-layer scripts/mix.py) turns a bare type in a cue ("whoosh", "pop",
"thump+tap") into the first of that type's 3 or 4 catalog defaults, so every reel would get the same takes.
This step rewrites each bare type in reels/<slug>/build/realsound/cues.json
into an explicit library id ("whoosh/fs-...") picked from takes no other reel's mix has used, close in
length and brightness to that type's defaults so it still fits the cue. Run it after the cues are written
and before mix.py. Explicit ids, file paths and synth: cues are left alone.

  python3 scripts/fresh-sounds.py <slug> [--dry]       # rewrite cues.json, log build/realsound/fresh-sounds.json
  python3 scripts/fresh-sounds.py --report             # how many takes each type has left unused

When a type has no unused takes left, it takes the least-used one and says so; add new CC0 recordings with
the sound layer's `sfx.py search "<what>" --type <type>` then `sfx.py add`.

The sound library is found the way the kit's real-sound step finds it: ~/dev/sound/opus-sound-layer/audio/kit, or the folder
named in the environment variable BAGELUNIT_SOUND_KIT. It is installed by the kit installer (bash setup/install.sh, or
node setup/install.mjs on Windows). Without it this script says so and stops.
"""
import glob, json, os, re, sys, statistics as st
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIT = os.environ.get('BAGELUNIT_SOUND_KIT') or os.path.join(os.path.expanduser('~'), 'dev', 'sound', 'opus-sound-layer', 'audio', 'kit')


def reel_dir(slug):
    for d in [os.path.join(ROOT, 'reels', slug)] + glob.glob(os.path.join(ROOT, 'reels', '*', '*', '*', slug)):
        if os.path.isdir(d): return d
    sys.exit(f'no reel folder for {slug}')


def used_takes(skip=None):
    """Takes each reel's final mix used, from build/realsound/audio/mix-report.json."""
    c = Counter()
    for f in glob.glob(os.path.join(ROOT, 'reels', '**', 'build', 'realsound', 'audio', 'mix-report.json'), recursive=True):
        if skip and os.path.sep + skip + os.path.sep in f: continue
        for t in set(re.findall(r'audio/kit/([a-z]+/[^"\s]+?)\.wav', open(f).read())): c[t] += 1
    return c


def main():
    if not os.path.exists(os.path.join(KIT, 'catalog.json')):
        sys.exit('The real-sound tools are not installed here (looked for ' + KIT + '), so there is no sound library to pick from. '
                 'Install them with the kit installer: bash setup/install.sh (Windows: node setup/install.mjs), or set BAGELUNIT_SOUND_KIT to the library folder.')
    cat = json.load(open(os.path.join(KIT, 'catalog.json')))
    by_type = {}
    for s in cat['sounds']: by_type.setdefault(s['type'], []).append(s)
    if '--report' in sys.argv:
        used = used_takes()
        for t, ss in sorted(by_type.items()):
            free = sum(1 for s in ss if used[s['id']] == 0)
            print(f'{t:11} {free:4} unused of {len(ss)}')
        return
    slug = next((a for a in sys.argv[1:] if not a.startswith('--')), None)
    if not slug: sys.exit(__doc__)
    d = reel_dir(slug)
    cf = os.path.join(d, 'build', 'realsound', 'cues.json')
    if not os.path.exists(cf): sys.exit(f'no {cf}: write the cues first')
    cues = json.load(open(cf))
    used = used_takes(skip=slug)
    taken = set()                                   # no take twice in this reel either
    log = []

    def pick(typ):
        ss = by_type.get(typ)
        if not ss: return None
        dfl = [s for s in ss if s.get('default')] or ss
        dur = st.median(s['dur_s'] for s in dfl); cen = st.median(s['centroid_hz'] for s in dfl)
        def fit(s):                                 # close to the defaults' length and brightness
            return abs(s['dur_s'] - dur) / max(dur, 0.05) + abs(s['centroid_hz'] - cen) / max(cen, 50)
        pool = [s for s in ss if s['id'] not in taken and s['dur_s'] <= max(2.5 * dur, dur + 0.6)]
        fresh = [s for s in pool if used[s['id']] == 0]
        cand = sorted(fresh or pool or ss, key=lambda s: (used[s['id']], fit(s)))
        ch = cand[0]; taken.add(ch['id'])
        return ch['id'], used[ch['id']] == 0

    for cue in cues.get('cues', []):
        snd = cue.get('sound', '')
        if not snd or snd.startswith('synth:') or os.path.isfile(snd): continue
        parts, changed = [], False
        for tok in snd.split('+'):
            tok = tok.strip()
            if '/' in tok or tok not in by_type:
                parts.append(tok); taken.add(tok); continue
            got = pick(tok)
            if not got: parts.append(tok); continue
            parts.append(got[0]); changed = True
            log.append({'cue': cue.get('id'), 'type': tok, 'take': got[0], 'new': got[1]})
        if changed: cue['sound'] = '+'.join(parts)

    reused = [x for x in log if not x['new']]
    print(f'{slug}: {len(log)} takes picked, {len(log) - len(reused)} never used before, {len(reused)} reused (type ran out)')
    for x in reused: print(f'  reused: {x["take"]} for {x["cue"]}: add new {x["type"]} sounds with sfx.py search')
    if '--dry' in sys.argv: return
    json.dump(cues, open(cf, 'w'), indent=1)
    json.dump({'picked': log}, open(os.path.join(d, 'build', 'realsound', 'fresh-sounds.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
