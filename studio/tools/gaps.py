#!/usr/bin/env python3
"""gaps.py: what should the kit build or fix next? (kit gaps). A ranked queue, with the evidence, from three sources. Local files only, no
network; it changes nothing except the one file --write names.

  python3 gaps.py [--brand <folder>] [--json] [--write] [--min-reels 2]

Sources:
  a  the GAP and PART rows of studio/playbook/capability-map.md (the table is parsed, so adding a row adds a queue item)
  b  the brand's own results: brand/learnings.json (kit learn): choices never varied, and the weakest patterns and hooks
  c  the failure ledger across the brand's reels: every reel's build/verify.json, trace.json, look.json, fix-rounds*.json and script-score.json.
     The same check failing in 2 or more reels is a KIT gap (fix the tool, playbook or style), not a reel problem; a check that failed in one reel
     only is listed as a reel problem. Ranked by how many reels, then by points. Points: a scored criterion costs what it lost (weight minus points);
     a verify FAIL counts 5, a WARN 1, a trace or look ERROR 3 and WARN 1 (a stated weight, not a measured one).
Output: a ranked list, each item with its evidence ("the clear-aloud score lost 4.0 points in 3 of 4 reels") and a suggested owner: kit tool,
playbook, style or brand. --write puts it in <brand>/brand/gaps.md, or studio/GAPS.md outside a brand folder.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'gaps'
MAP = HERE.parent / 'playbook' / 'capability-map.md'
POINTS = {'verify': {'FAIL': 5, 'WARN': 1}, 'trace': {'ERROR': 3, 'WARN': 1}, 'look': {'ERROR': 3, 'WARN': 1}}
TOOL_CHECKS = {'render', 'plan', 'pace', 'effort', 'lint', 'scenes', 'trace', 'qa', 'spec', 'loudness', 'sync'}
STYLE_CHECKS = {'motion', 'text', 'frozen', 'black'}


def parse_map(path):
    """-> [{status, group, capability, how}] for the GAP and PART rows of the capability map table."""
    out = []
    try:
        text = Path(path).read_text(encoding='utf-8')
    except OSError:
        return out
    for line in text.splitlines():
        if not line.startswith('|'):
            continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) >= 4 and cells[2] in ('GAP', 'PART'):
            out.append({'status': cells[2], 'group': cells[0], 'capability': cells[1], 'how': cells[3]})
    return out


def owner_for_text(how):
    h = how.lower()
    if 'style' in h and 'planned `kit' not in h:
        return 'style'
    if 'playbook' in h:
        return 'playbook'
    return 'kit tool'


def map_items(rows):
    items = []
    for r in rows:
        gap = r['status'] == 'GAP'
        items.append({'source': 'capability-map', 'kind': 'gap' if gap else 'part', 'title': f'{r["capability"]} ({r["group"]})',
                      'evidence': f'capability map: {r["status"]}. {r["how"]}', 'owner': owner_for_text(r['how']),
                      'reels': 0, 'points': 0.0, 'score': 100.0 if gap else 40.0})
    return items


def reels_of(brand):
    return [(n, p) for n, p in kitcore.list_reels(brand)]


def j(p):
    d = kitcore.read_json(p, None)
    return d if isinstance(d, dict) else None


def failures_of(reel):
    """-> [(key, label, points, owner, detail)] one row per failing check in this reel (one of each key at most)."""
    b = reel / 'build'
    rows = {}

    def add(key, label, pts, owner, detail=''):
        if key not in rows or pts > rows[key][2]:
            rows[key] = (key, label, float(pts), owner, detail)

    sc = j(b / 'script-score.json')
    if sc:
        for c in ((sc.get('retention') or {}).get('checks') or []):
            try:
                lost = float(c.get('weight', 0)) - float(c.get('points', 0))
            except (TypeError, ValueError):
                continue
            if lost >= 0.5:
                add(f'score:{c.get("id") or c.get("name")}', f'the {c.get("name") or c.get("id")} score', lost, 'playbook', str(c.get('detail') or '')[:120])
    v = j(b / 'verify.json')
    if v:
        for c in v.get('checks') or []:
            st = str((c or {}).get('status', '')).upper()
            if st in POINTS['verify']:
                name = str(c.get('name'))
                add(f'verify:{name}', f'the {name} check', POINTS['verify'][st], 'style' if name in STYLE_CHECKS else 'kit tool', str(c.get('detail') or '')[:120])
    t = j(b / 'trace.json')
    if t:
        for f in t.get('findings') or []:
            lv = str((f or {}).get('level', '')).upper()
            if lv in POINTS['trace']:
                add(f'trace:{f.get("kind")}', f'the trace finding "{f.get("kind")}"', POINTS['trace'][lv], 'style', str(f.get('message') or '')[:120])
    lk = j(b / 'look.json')
    if lk:
        probs = lk.get('problems') or lk.get('issues') or lk.get('findings') or []
        for x in probs if isinstance(probs, list) else []:
            if isinstance(x, dict):
                kind = str(x.get('kind') or x.get('check') or x.get('issue') or x.get('message') or 'issue')
                lv = str(x.get('level', 'ERROR')).upper()
                msg = str(x.get('message') or x.get('issue') or kind)
            else:
                kind = msg = str(x)
                lv = 'ERROR'
            key = ' '.join(re.sub(r'[^a-z ]', '', kind.lower()).split()[:4]) or 'issue'
            add(f'look:{key}', f'the visual review finding "{key}"', POINTS['look'].get(lv, 3), 'style', msg[:120])
    for name in ('fix-rounds.json', 'fix-rounds-build.json'):
        led = j(b / name)
        rounds = [r for r in (led or {}).get('rounds', []) if isinstance(r, dict)]
        if rounds:
            last = rounds[-1]
            try:
                gap = max(0.0, float(last.get('bar') or 80) - float(last.get('retention', last.get('score', 0))))
            except (TypeError, ValueError):
                gap = 0.0
            if gap > 0:
                kind = 'script' if name == 'fix-rounds.json' else 'build'
                add(f'loop:{kind}', f'the {kind} fix loop ending under the bar', gap, 'kit tool' if kind == 'build' else 'playbook',
                    f'{len(rounds)} rounds, ended {gap:g} points under')
    return list(rows.values())


def failure_items(brand, min_reels):
    reels = reels_of(brand)
    total = len(reels)
    agg = {}
    for name, path in reels:
        for key, label, pts, owner, detail in failures_of(path):
            a = agg.setdefault(key, {'label': label, 'owner': owner, 'reels': [], 'points': 0.0, 'detail': detail})
            a['reels'].append(name)
            a['points'] += pts
    items = []
    for key, a in agg.items():
        n = len(a['reels'])
        kit = n >= min_reels
        avg = a['points'] / n
        ev = f'{a["label"]} lost {avg:.1f} points on average in {n} of {total} reels ({a["points"]:g} points in all; {", ".join(a["reels"][:6])})'
        if a['detail']:
            ev += f'. Example: {a["detail"]}'
        items.append({'source': 'failure-ledger', 'kind': 'kit-gap' if kit else 'reel-problem', 'key': key, 'title': a['label'],
                      'evidence': ev, 'owner': a['owner'] if kit else 'reel', 'reels': n, 'points': round(a['points'], 1),
                      'score': (200 + n * 20 + a['points']) if kit else (10 + a['points'])})
    return items, total


def learning_items(brand):
    d = j(Path(brand) / 'brand' / 'learnings.json')
    if not d:
        return []
    items = []
    for u in d.get('untried') or []:
        items.append({'source': 'learnings', 'kind': 'never-varied', 'title': 'a choice this brand never varies', 'evidence': str(u), 'owner': 'brand',
                      'reels': 0, 'points': 0.0, 'score': 60.0})
    for p in d.get('patterns') or []:
        if isinstance(p, dict) and re.search(r'\bworse\b|\bbeats\b', str(p.get('text', ''))):
            items.append({'source': 'learnings', 'kind': 'weak-pattern', 'title': 'a pattern that hurts this brand\'s numbers', 'evidence': str(p.get('text')),
                          'owner': 'brand', 'reels': int(p.get('n') or 0), 'points': 0.0, 'score': 80.0})
    for h in d.get('weakest_hooks') or []:
        if isinstance(h, dict):
            items.append({'source': 'learnings', 'kind': 'weak-hook', 'title': 'one of the weakest hooks', 'evidence': f'"{h.get("hook")}" got {h.get("against_median")}x the median views ({h.get("reel")})',
                          'owner': 'brand', 'reels': 1, 'points': 0.0, 'score': 30.0})
    return items


def build(brand, min_reels=2):
    items, total = [], 0
    items += map_items(parse_map(MAP))
    if brand:
        items += learning_items(brand)
        fi, total = failure_items(brand, min_reels)
        items += fi
    items.sort(key=lambda i: -i['score'])
    for n, i in enumerate(items, 1):
        i['rank'] = n
    return {'brand': str(brand) if brand else None, 'reels_scanned': total, 'items': items}


def markdown(res):
    L = ['# What to build or fix next', '',
         f'Written by `kit gaps`. Ranked: failures repeated across reels first (a check that fails in 2 or more reels is a kit gap, not a reel problem), then capability-map GAPs, '
         f'then what the brand\'s own numbers say, then the map\'s PART rows. {res["reels_scanned"]} reel(s) scanned.', '']
    for i in res['items']:
        L.append(f'{i["rank"]}. **{i["title"]}** [{i["kind"]}; owner: {i["owner"]}]')
        L.append(f'   {i["evidence"]}')
    if not res['items']:
        L.append('Nothing to list.')
    return '\n'.join(L) + '\n'


def main(argv):
    flags = kitcore.Flags(argv)
    b = flags.get('brand')
    brand = None
    if b and b is not True:
        brand = Path(b).expanduser().resolve()
        if not (brand / 'brand' / 'brand.json').is_file():
            kitcore.fail(TOOL, f'{brand} is not a brand folder (no brand/brand.json)')
    else:
        brand = kitcore.brand_root(Path.cwd())
    mr = flags.get('min-reels')
    try:
        min_reels = max(2, int(mr)) if mr and mr is not True else 2
    except ValueError:
        min_reels = 2
    res = build(brand, min_reels)
    if flags.on('write'):
        dest = (brand / 'brand' / 'gaps.md') if brand else (HERE.parent / 'GAPS.md')
        dest.write_text(markdown(res), encoding='utf-8')
        res['written'] = str(dest)
    if flags.on('json'):
        print(json.dumps(res, indent=2, ensure_ascii=False))
    else:
        print(markdown(res), end='')
        if res.get('written'):
            print(f'(written to {res["written"]})')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
