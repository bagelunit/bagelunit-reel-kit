#!/usr/bin/env python3
"""learn.py: the feedback loop (kit learn). It joins what each POSTED reel was made with (its hook, style, pace, plan, sound, score) to
how it did (brand/insights.csv), and writes what this brand's own numbers say to brand/learnings.md and brand/learnings.json, which the
hook, script and plan stages read before they write. Local files only, no network, nothing is posted or changed except those two files.

  python3 learn.py [--brand <folder>] [--json] [--no-write]

Honest about small numbers: with fewer than MIN_REELS (8) posted reels that have numbers, it says "too few to conclude" and lists only
plain facts (your median, your best and weakest hooks as written) and experiments to try. From 8 on it reports a made-up-time fact only
when it shows a pattern: a number that rises or falls with an outcome (a Spearman rank correlation of 0.5 or more, "suggestive", 0.7 or
more, "strong"), or a yes/no choice or a style with at least 3 reels on each side that differs by a clear margin in the median. A pattern
is never a cause: 8 reels can be luck. It also lists choices the brand has never varied (always a number in the hook, one style only),
because those are the experiments that teach the most.

Outcomes: skip rate (lower is better), watch share (average watch time / length), views against the brand's median, shares and saves
per 1,000 views. Make-time facts come from each reel's own files when present: reel.json (style), script.txt (the first sentence: its
length, a number, a question, a time frame), build/measure.json, build/script-score.json, build/plan-check.json, build/trace.json,
build/soundplan.json, build/spend.json, visual-plan.json (shots that are not code).
"""
import datetime
import json
import re
import statistics
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402
import calibrate          # noqa: E402  the one set of number parsers (0:09, 41%, 18.4K)

TOOL = 'learn'
MIN_REELS = 8
MIN_GROUP = 3
SUGGESTIVE, STRONG = 0.5, 0.7
OUTCOMES = {  # key: (label, higher_is_better)
    'skip': ('skip rate', False), 'watch_share': ('watch share (average watch time / length)', True),
    'views_rel': ('views against your median', True), 'shares_per_k': ('shares per 1,000 views', True),
    'saves_per_k': ('saves per 1,000 views', True),
}
NUMERIC = {
    'first_sentence_words': 'words in the first sentence', 'duration_s': 'length in seconds', 'words_per_s': 'words per second',
    'cuts_per_min': 'cuts per minute', 'silence_share': 'share of silence', 'retention': 'script retention score',
    'beats_per_s': 'plan beats per second', 'changes_per_s': 'plan changes per second', 'trace_on_time': 'share of beats landing on their word',
    'sound_cues_per_s': 'planned sound cues per second', 'shots': 'shots in the plan',
}
BOOLEAN = {
    'hook_number': 'a number in the first sentence', 'hook_question': 'the first sentence is a question',
    'hook_timeframe': 'a time frame in the first sentence', 'connector_shot': 'a shot made with a connector (not code)',
}
NUM_WORDS = r'(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|fifty|hundred|thousand)'
TIMEFRAME = re.compile(r'\b(?:in|within|under|inside|after|for)\s+(?:the next\s+)?(?:\d+|' + NUM_WORDS + r'|a|an|one)\s+(?:second|minute|hour|day|week|month|year)s?\b|\b(?:today|tonight|overnight|this week|by friday)\b', re.I)


def num(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def first_sentence(script):
    lines = [l.strip() for l in script.splitlines() if l.strip() and not l.strip().startswith(('#', '//', '['))]
    try:
        import direction
        lines = [direction.clean_line(l) for l in lines]
    except ImportError:
        pass
    text = ' '.join(lines)
    m = re.search(r'^(.*?[.!?])(?:\s|$)', text)
    return (m.group(1) if m else text[:200]).strip()


def read_insights(brand):
    f = brand / 'brand' / 'insights.csv'
    if not f.is_file():
        return []
    import csv
    text = f.read_text(encoding='utf-8-sig')
    if not text.strip():
        return []
    rows = list(csv.DictReader(text.splitlines()))
    if not rows:
        return []
    heads = list(rows[0].keys())
    col = lambda *n: calibrate.pick_column(heads, *n)           # noqa: E731
    name = next((h for want in calibrate.NAME_COLS for h in heads if calibrate.norm(h) == want), None)
    watch, skip, views = col('watch') or col('avg', 'time'), col('skip'), col('view')
    shares, saves, date = col('share'), col('save'), col('date')
    out = []
    for r in rows:
        n = (r.get(name) or '').strip() if name else ''
        if not n:
            continue
        out.append({'name': n, 'date': (r.get(date) or '').strip() if date else '',
                    'watch_s': calibrate.parse_seconds(r[watch]) if watch else None, 'skip': calibrate.parse_rate(r[skip]) if skip else None,
                    'views': calibrate.parse_count(r[views]) if views else None,
                    'shares': calibrate.parse_count(r[shares]) if shares else None, 'saves': calibrate.parse_count(r[saves]) if saves else None})
    return out


def facts_of(reel_dir):
    """The make-time facts of one reel, from its own files; anything missing is simply absent."""
    f = {}
    cfg = kitcore.read_json(reel_dir / 'reel.json', {}) or {}
    f['style'] = cfg.get('style') if isinstance(cfg.get('style'), str) else None
    script = (reel_dir / 'script.txt').read_text(encoding='utf-8') if (reel_dir / 'script.txt').is_file() else ''
    if script.strip():
        s = first_sentence(script)
        f['hook'] = s
        f['first_sentence_words'] = len(s.split())
        f['hook_number'] = bool(re.search(r'\d', s) or re.search(r'\b' + NUM_WORDS + r'\b', s, re.I))
        f['hook_question'] = s.endswith('?')
        f['hook_timeframe'] = bool(TIMEFRAME.search(s))
    b = reel_dir / 'build'
    m = kitcore.read_json(b / 'measure.json', {}) or {}
    for k in ('duration_s', 'words_per_s', 'cuts_per_min', 'silence_share'):
        f[k] = num(m.get(k))
    words = kitcore.load_words(reel_dir)
    if f.get('duration_s') is None and words:
        f['duration_s'] = num(words[-1].get('e'))
    if f.get('words_per_s') is None and words and f.get('duration_s'):
        f['words_per_s'] = len(words) / f['duration_s']
    sc = kitcore.read_json(b / 'script-score.json', {}) or {}
    r = sc.get('retention')
    f['retention'] = num(r.get('score')) if isinstance(r, dict) else num(r)
    pc = (kitcore.read_json(b / 'plan-check.json', {}) or {}).get('summary') or {}
    f['beats_per_s'], f['changes_per_s'], f['shots'] = num(pc.get('beats_per_second')), num(pc.get('changes_per_second')), num(pc.get('shots'))
    tr = kitcore.read_json(b / 'trace.json', {}) or {}
    for k in ('hit_rate',):
        if num(tr.get(k)) is not None:
            v = num(tr[k])
            f['trace_on_time'] = v / 100 if v > 1 else v
            break
    sp = kitcore.read_json(b / 'soundplan.json', {}) or {}
    if isinstance(sp.get('cues'), list) and num(sp.get('seconds')):
        f['sound_cues_per_s'] = len(sp['cues']) / sp['seconds']
    plan = kitcore.read_json(reel_dir / 'visual-plan.json', {}) or {}
    shots = [s for s in (plan.get('shots') or []) if isinstance(s, dict)]
    if shots:
        f['connector_shot'] = any(s.get('tool') not in (None, '', 'code') for s in shots)
    return {k: v for k, v in f.items() if v is not None}


def outcomes_of(row, duration):
    o = {}
    if row['skip'] is not None:
        o['skip'] = row['skip']
    if row['watch_s'] is not None and duration:
        o['watch_share'] = row['watch_s'] / duration
    return o


def rank(vals):
    order = sorted(range(len(vals)), key=lambda i: vals[i])
    r = [0.0] * len(vals)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and vals[order[j + 1]] == vals[order[i]]:
            j += 1
        for k in range(i, j + 1):
            r[order[k]] = (i + j) / 2 + 1
        i = j + 1
    return r


def spearman(x, y):
    if len(x) < 3 or len(set(x)) < 2 or len(set(y)) < 2:
        return None
    rx, ry = rank(x), rank(y)
    mx, my = statistics.fmean(rx), statistics.fmean(ry)
    sx = sum((a - mx) ** 2 for a in rx) ** 0.5
    sy = sum((b - my) ** 2 for b in ry) ** 0.5
    return sum((a - mx) * (b - my) for a, b in zip(rx, ry)) / (sx * sy) if sx and sy else None


def strength(rho):
    a = abs(rho)
    return 'strong' if a >= STRONG else 'suggestive' if a >= SUGGESTIVE else None


def analyse(reels):
    """reels: [{name, facts, out}]. -> {patterns: [...], untried: [...]}"""
    patterns, untried = [], []
    for key, label in NUMERIC.items():
        for oc, (olabel, high) in OUTCOMES.items():
            pairs = [(r['facts'][key], r['out'][oc]) for r in reels if key in r['facts'] and oc in r['out']]
            if len(pairs) < MIN_REELS:
                continue
            rho = spearman([p[0] for p in pairs], [p[1] for p in pairs])
            s = strength(rho) if rho is not None else None
            if s:
                better = (rho > 0) == high
                patterns.append({'kind': 'number', 'feature': key, 'outcome': oc, 'rho': round(rho, 2), 'n': len(pairs), 'strength': s,
                                 'text': f'{olabel} is {"better" if better else "worse"} when {label} is higher ({s}, rank correlation {rho:+.2f}, {len(pairs)} reels)'})
    groups = {k: ('yes/no', lbl) for k, lbl in BOOLEAN.items()}
    for key, (_, lbl) in groups.items():
        have = [r for r in reels if key in r['facts']]
        yes, no = [r for r in have if r['facts'][key]], [r for r in have if not r['facts'][key]]
        if len(have) >= MIN_REELS and (len(yes) == 0 or len(no) == 0):
            untried.append(f'{"every" if yes else "no"} reel has this: {lbl} ({len(have)} reels). Try the other way on one reel and compare')
            continue
        for oc, (olabel, high) in OUTCOMES.items():
            a = [r['out'][oc] for r in yes if oc in r['out']]
            b = [r['out'][oc] for r in no if oc in r['out']]
            if len(a) >= MIN_GROUP and len(b) >= MIN_GROUP and len(a) + len(b) >= MIN_REELS:
                ma, mb = statistics.median(a), statistics.median(b)
                base = abs(statistics.median(a + b)) or 1.0
                if abs(ma - mb) / base >= 0.2:
                    better = (ma > mb) == high
                    patterns.append({'kind': 'choice', 'feature': key, 'outcome': oc, 'with': round(ma, 3), 'without': round(mb, 3), 'n': len(a) + len(b),
                                     'strength': 'suggestive', 'text': f'{olabel} is {"better" if better else "worse"} with {lbl} (median {ma:.2f} with, {mb:.2f} without; {len(a)} and {len(b)} reels)'})
    styles = {}
    for r in reels:
        if r['facts'].get('style'):
            styles.setdefault(r['facts']['style'], []).append(r)
    if sum(len(v) for v in styles.values()) >= MIN_REELS and len(styles) == 1:
        untried.append(f'every reel uses one style ({next(iter(styles))}). Try another style on one reel and compare')
    for oc, (olabel, high) in OUTCOMES.items():
        meds = {k: statistics.median([r['out'][oc] for r in v if oc in r['out']]) for k, v in styles.items() if sum(1 for r in v if oc in r['out']) >= MIN_GROUP}
        if len(meds) >= 2 and sum(len(v) for v in styles.values()) >= MIN_REELS:
            best = (max if high else min)(meds, key=meds.get)
            worst = (min if high else max)(meds, key=meds.get)
            base = abs(statistics.median(list(meds.values()))) or 1.0
            if abs(meds[best] - meds[worst]) / base >= 0.2:
                patterns.append({'kind': 'style', 'feature': 'style', 'outcome': oc, 'best': best, 'worst': worst, 'strength': 'suggestive',
                                 'text': f'{olabel}: the style "{best}" ({meds[best]:.2f} median) beats "{worst}" ({meds[worst]:.2f})'})
    return {'patterns': patterns, 'untried': untried}


def build(brand):
    rows = read_insights(brand)
    reels, missing = [], []
    for row in rows:
        d = kitcore.find_reel(brand, row['name'])
        facts = facts_of(d) if d else {}
        if not d:
            missing.append(row['name'])
        out = outcomes_of(row, facts.get('duration_s'))
        reels.append({'name': row['name'], 'date': row['date'], 'views': row['views'], 'facts': facts, 'out': out, 'row': row})
    vs = [r['views'] for r in reels if r['views'] is not None]
    med = statistics.median(vs) if vs else None
    for r in reels:
        v = r['views']
        if v is not None and med:
            r['out']['views_rel'] = v / med
            if v > 0:
                if r['row']['shares'] is not None:
                    r['out']['shares_per_k'] = r['row']['shares'] / v * 1000
                if r['row']['saves'] is not None:
                    r['out']['saves_per_k'] = r['row']['saves'] / v * 1000
    counted = [r for r in reels if r['out']]
    res = {'reels': len(rows), 'with_numbers': len(counted), 'min_reels': MIN_REELS, 'missing_folders': missing,
           'median_views': med, 'enough': len(counted) >= MIN_REELS, 'patterns': [], 'untried': []}
    if res['enough']:
        res.update(analyse(counted))
    ranked = sorted([r for r in counted if 'views_rel' in r['out'] and r['facts'].get('hook')], key=lambda r: -r['out']['views_rel'])
    show = lambda r: {'reel': r['name'], 'hook': r['facts']['hook'], 'views': r['views'], 'against_median': round(r['out']['views_rel'], 2),   # noqa: E731
                      'style': r['facts'].get('style')}
    if len(ranked) >= 3:
        k = min(3, len(ranked) // 2)
        res['best_hooks'], res['weakest_hooks'] = [show(r) for r in ranked[:k]], [show(r) for r in ranked[-k:][::-1]]
    return res


def markdown(res):
    L = ['# What this brand\'s numbers say', '',
         f'Written by `kit learn` on {datetime.date.today().isoformat()} from brand/insights.csv. The hook, script and plan stages read this before they write. '
         'A pattern is a hint from this brand\'s own reels, never a rule and never a cause.', '']
    L.append(f'**Posted reels with numbers: {res["with_numbers"]} of {res["reels"]} in the file.**' + (f' Median views {res["median_views"]:.0f}.' if res['median_views'] else ''))
    if res['missing_folders']:
        L.append(f'Reels with no folder here (their make-time facts are unknown): {", ".join(res["missing_folders"][:10])}.')
    L.append('')
    if not res['enough']:
        L += [f'## Too few to conclude', '',
              f'It takes {res["min_reels"]} posted reels with numbers to look for patterns; with fewer, any pattern is mostly luck. '
              f'{max(0, res["min_reels"] - res["with_numbers"])} more to go. Until then: vary ONE thing per reel on purpose (the hook\'s opening, a number or not, the style), '
              'write what you varied in brand/log.md, and keep adding every reel\'s numbers to brand/insights.csv.', '']
    else:
        L.append('## Patterns')
        L += [''] + ([f'- {p["text"]}' for p in res['patterns']] or ['- No pattern stands out yet: nothing you varied moved the numbers by a clear margin.']) + ['']
        if res['untried']:
            L += ['## Never varied (the experiments that teach the most)', ''] + [f'- {u}' for u in res['untried']] + ['']
    for key, title in (('best_hooks', 'Your strongest hooks as written (views against your median)'), ('weakest_hooks', 'Your weakest hooks as written')):
        if res.get(key):
            L += [f'## {title}', ''] + [f'- {h["against_median"]}x: "{h["hook"]}" ({h["reel"]}{", " + h["style"] if h["style"] else ""})' for h in res[key]] + ['']
    L += ['## How the stages use this', '',
          '- Hook stage: write options in the shape of the strongest hooks, and test one change from the weakest; never copy a hook word for word.',
          '- Script and plan stages: where a pattern names pace, cuts or beats, treat it as a hint when two choices are otherwise equal.', '']
    return '\n'.join(L)


def main(argv):
    flags = kitcore.Flags(argv)
    given = flags.get('brand')
    brand = Path(given).expanduser().resolve() if given and given is not True else kitcore.brand_root(Path.cwd())
    if not brand or not (brand / 'brand' / 'brand.json').is_file():
        kitcore.fail(TOOL, 'run it inside a brand folder (the one holding brand/brand.json), or give --brand <folder>')
    if not (brand / 'brand' / 'insights.csv').is_file():
        kitcore.fail(TOOL, 'there is no brand/insights.csv yet: add each posted reel\'s numbers first (docs/after-posting.md, or /analytics-readout)')
    res = build(brand)
    if not flags.on('no-write'):
        (brand / 'brand' / 'learnings.md').write_text(markdown(res), encoding='utf-8')
        (brand / 'brand' / 'learnings.json').write_text(json.dumps(res, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if flags.on('json'):
        print(json.dumps(res, indent=2, ensure_ascii=False))
    else:
        print(markdown(res))
        if not flags.on('no-write'):
            print('(brand/learnings.md and brand/learnings.json)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
