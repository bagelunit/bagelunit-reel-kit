#!/usr/bin/env python3
"""spend.py: the money ledger of one reel (kit spend). No network, nothing is ever bought here; it only records and checks what a
paid connector job costs so the reel's spend and the brand's ceiling are never guesses.

  python3 spend.py <reel> list [--json]
  python3 spend.py <reel> check --tool higgsfield --credits 35
  python3 spend.py <reel> add   --tool higgsfield --credits 35 --what "shot 03 clip" [--shot 03-hook] [--quote]

The rule (template/docs/higgsfield.md): every paid job is QUOTED first (the connector's own free estimate), the quote is shown, and
the job runs only when it fits under what is left of the brand's ceiling for this reel (brand.json tools.<tool>.budget_per_reel, in
credits; empty = ask before every job). `check` prints GO (it fits) or ASK (no ceiling set, or it would pass it, or a job already
spent more than its quote) and exits 0 for GO, 1 for ASK. `add --quote` records a quote; `add` records what a finished job really
cost. `list` shows both, per tool, with what is left. The ledger is build/spend.json in the reel. Never top up credits, change a
plan or turn on auto-refill: those stay with the owner.
"""
import datetime
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'spend'
FILE = 'spend.json'


def ceiling(project, tool):
    root = kitcore.brand_root(project)
    data = kitcore.read_json(root / 'brand' / 'brand.json', {}) if root else {}
    t = ((data or {}).get('tools') or {}).get(tool) or {}
    v = t.get('budget_per_reel') if isinstance(t, dict) else None
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and v >= 0 else None


def load(project):
    d = kitcore.read_json(Path(project) / 'build' / FILE, {}) or {}
    e = d.get('entries') if isinstance(d, dict) else None
    return [x for x in e if isinstance(x, dict)] if isinstance(e, list) else []


def save(project, entries):
    b = Path(project) / 'build'
    b.mkdir(parents=True, exist_ok=True)
    (b / FILE).write_text(json.dumps({'entries': entries}, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')


def totals(entries):
    """{tool: {spent, quoted_open}}: spent is what finished jobs cost; quoted_open is quotes with no matching spend line (same what)."""
    out = {}
    for e in entries:
        t = out.setdefault(e.get('tool', '?'), {'spent': 0.0, 'quoted_open': 0.0})
        c = float(e.get('credits') or 0)
        if e.get('kind') == 'spent':
            t['spent'] += c
    for e in entries:
        if e.get('kind') == 'quote' and not any(s.get('kind') == 'spent' and s.get('tool') == e.get('tool') and s.get('what') == e.get('what') for s in entries):
            out[e.get('tool', '?')]['quoted_open'] += float(e.get('credits') or 0)
    return out


def decide(entries, tool, credits, cap):
    """-> (GO | ASK, reason)"""
    spent = totals(entries).get(tool, {}).get('spent', 0.0)
    if cap is None:
        return 'ASK', f'no ceiling for {tool} (brand.json tools.{tool}.budget_per_reel is empty): ask the owner before this {credits:g}-credit job'
    left = cap - spent
    if credits > left:
        return 'ASK', f'{credits:g} credits would pass the ceiling: {spent:g} of {cap:g} spent, {max(left, 0):g} left. Ask the owner for a yes to this exact job'
    return 'GO', f'{credits:g} credits fits: {spent:g} of {cap:g} spent, {left - credits:g} would be left'


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if len(pos) < 2 or pos[1] not in ('list', 'check', 'add'):
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not project.is_dir():
        kitcore.fail(TOOL, f'{pos[0]} is not a reel folder')
    verb = pos[1]
    entries = load(project)
    tool = flags.get('tool')
    tool = str(tool).lower() if tool and tool is not True else None
    cr = flags.get('credits')
    try:
        credits = float(cr) if cr and cr is not True else None
    except ValueError:
        credits = None
    if verb in ('check', 'add'):
        if not tool:
            kitcore.fail(TOOL, f'{verb} needs --tool <name> (for example higgsfield)')
        if credits is None or credits < 0:
            kitcore.fail(TOOL, f'{verb} needs --credits <a number, 0 or more>: the quote or the real cost')
    if verb == 'check':
        verdict, why = decide(entries, tool, credits, ceiling(project, tool))
        print(f'{verdict}: {why}')
        return 0 if verdict == 'GO' else 1
    if verb == 'add':
        what = flags.get('what')
        if not what or what is True:
            kitcore.fail(TOOL, 'add needs --what "<what the job is>" (the same words for a quote and its real cost, so they pair up)')
        shot = flags.get('shot')
        quote = flags.on('quote')
        entries.append({'at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'tool': tool, 'kind': 'quote' if quote else 'spent',
                        'credits': credits, 'what': str(what), 'shot': '' if not shot or shot is True else str(shot)})
        save(project, entries)
        print(f'spend: recorded {"a quote" if quote else "a spend"} of {credits:g} credits on {tool} ({what})')
        return 0
    t = totals(entries)
    if flags.on('json'):
        print(json.dumps({'entries': entries, 'totals': {k: {**v, 'ceiling': ceiling(project, k)} for k, v in t.items()}}, indent=2))
        return 0
    if not entries:
        print('spend: nothing recorded for this reel (no paid connector job yet)')
        return 0
    for e in entries:
        print(f'  {e["at"][:16]}  {e["tool"]:<12} {e["kind"]:<6} {float(e["credits"]):>7g}  {e["what"]}' + (f'  [{e["shot"]}]' if e.get('shot') else ''))
    for k, v in t.items():
        cap = ceiling(project, k)
        print(f'{k}: {v["spent"]:g} credits spent' + (f' of {cap:g}' if cap is not None else ' (no ceiling set: ask before every job)') + (f', {v["quoted_open"]:g} quoted and not yet run' if v['quoted_open'] else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
