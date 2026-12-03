#!/usr/bin/env python3
"""variants.py: the hook multiplier (kit variants). One ad body, two to five different openings, each in its own sibling reel folder, ranked.
Local files only: no network, no key, nothing is voiced or rendered (that costs time or credits).

  python3 variants.py <reel> --hooks hooks.txt [--opening 1] [--seconds 30] [--json]
  python3 variants.py <reel> --hooks hooks.txt --from-script-first-line      (the script's own opening becomes variant A,
                                                                              the hooks file gives B, C ...: 1 to 4 lines)

hooks.txt: one hook per line (blank lines and lines starting with # are ignored, a leading "1." or "-" is stripped), 2 to 5 hooks.
A hook may be one or two sentences. --opening N is how many opening sentences of script.txt the hook replaces (default 1).

For each hook it makes reels/<slug>-a, -b, -c ... next to the reel (same parent, so a dated brand layout works), carrying reel.json (with
"variant_of": "<slug>" and "variant": "a"), script-plan.json, script-brief.md and visual-plan.json when they exist, and script.txt with ONLY
the opening sentence(s) replaced; every other line is byte for byte the same. approvals.md is NOT copied: each variant needs its own Gate A,
because the words are different. build/ is not copied either: nothing is voiced here.

Then it runs the script lint and the hook workbench on each variant and writes <reel>/variants.md: the ranking (hook score, ladder rungs,
first-sentence window, lint), how each hook differs from the others, and warnings: two hooks that are near duplicates, and a body that no
longer follows its hook (a count promised in the hook that the body does not say, a number the body never mentions, a first body sentence
that leans on the old hook). It prints the exact next commands per variant.

Refuses when the reel has no script.txt, when the hooks file does not hold 2 to 5 hooks (counting the script's own with
--from-script-first-line), and when any variant folder already exists (nothing is written then: it never overwrites a variant).
Exit code 0 when every variant is clean of lint errors, 1 when a variant has a lint error or a hook error, 2 when it refused.
"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402
import hook               # noqa: E402
import scriptlint         # noqa: E402

TOOL = 'variants'
LETTERS = 'abcde'
COPY_FILES = ('script-plan.json', 'script-brief.md', 'visual-plan.json')
NEAR_DUPLICATE = 0.6
OPENS_ON_THE_OLD_HOOK = re.compile(r"^(that|this|these|those|it|they|them|here|and|but|so|which|because)\b", re.I)


def refuse(msg):
    print(f'{TOOL}: {msg}', file=sys.stderr)
    sys.exit(2)


def is_note(line):
    return line.strip().startswith(('#', '//', '['))


def split_sentences(line):
    return [s for s in re.split(r'(?<=[.!?])\s+', line.strip()) if s]


def split_opening(raw, n):
    """(lines_before_the_opening, opening_text, remainder_of_that_line, lines_after) for the first n spoken sentences of raw script text.
    Notes (# // [) and blank lines before the first spoken line stay where they are. The opening can span lines; whatever is left
    of the last line it touched is the remainder."""
    lines = raw.split('\n')
    first = next((i for i, l in enumerate(lines) if l.strip() and not is_note(l)), None)
    if first is None:
        return None
    got, i, rest = [], first, ''
    while i < len(lines) and len(got) < n:
        l = lines[i]
        if not l.strip() or is_note(l):
            i += 1
            continue
        sents = split_sentences(l)
        take = min(n - len(got), len(sents))
        got += sents[:take]
        rest = ' '.join(sents[take:])
        if take == len(sents):
            i += 1
        else:
            break
    consumed_to = i
    return lines[:first], ' '.join(got), rest, lines[consumed_to:], first, consumed_to, bool(rest)


def build_script(raw, hook_text, n):
    """script.txt with the first n spoken sentences replaced by hook_text. Everything else is kept exactly."""
    parts = split_opening(raw, n)
    if parts is None:
        return None
    before, opening, rest, after, first, consumed_to, partial = parts
    if partial:
        # the opening ended inside a line: the hook and what is left of that line share the line; later lines are untouched
        lines = before + [(hook_text + ' ' + rest).strip()] + after[1:]
        body = ([rest] if rest else []) + spoken('\n'.join(after[1:]))
    else:
        lines = before + [hook_text] + after
        body = spoken('\n'.join(after))
    return '\n'.join(lines), opening, body


def spoken(raw):
    return [l.strip() for l in raw.split('\n') if l.strip() and not is_note(l)]


def read_hooks_file(path):
    try:
        return hook.read_hooks(path)
    except OSError as e:
        refuse(f'cannot read the hooks file {path}: {e}')


def run_lint(folder, seconds):
    cmd = [sys.executable, str(HERE / 'scriptlint.py'), str(folder), '--json']
    if seconds:
        cmd += ['--seconds', str(seconds)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    try:
        data = json.loads(r.stdout)
    except ValueError:
        return {'errors': 1, 'warnings': 0, 'findings': [['ERROR', 'lint', 'the script lint did not run: ' + (r.stderr or r.stdout)[-200:].strip()]], 'words': 0, 'seconds': 0}
    f = data.get('findings') or []
    data['warnings'] = sum(1 for x in f if x[0] == 'WARN')
    return data


def number_value(tok):
    t = tok.lower().replace(',', '')
    if t in hook.NUMWORDS:
        return hook.NUMWORDS[t]
    try:
        return float(t)
    except ValueError:
        return None


def body_problems(hook_text, body_lines):
    """Warnings for a body that may no longer follow the hook."""
    out = []
    body = ' '.join(body_lines)
    body_sents = [s for l in body_lines for s in split_sentences(l)]
    promised = None
    m = hook.RX['steps'].search(hook_text)
    if m:
        t = re.search(hook.NUM, m.group(0), re.I)
        promised = number_value(t.group(0)) if t else None
    if promised:
        items = [s for s in body_sents if scriptlint.ENUM.match(s)]
        n = int(promised) if promised == int(promised) else promised
        if items and len(items) != n:
            out.append(f'the hook promises {n} but the body numbers {len(items)} item(s) (One. Two. ...): make the count and the items agree')
        elif not items:
            said = re.search(r'\b(' + re.escape(str(n)) + r'|' + '|'.join(k for k, v in hook.NUMWORDS.items() if v == n) + r')\b', body, re.I) if any(v == n for v in hook.NUMWORDS.values()) else re.search(rf'\b{n}\b', body)
            if not said:
                out.append(f'the hook promises {n} things but the body never counts them (no numbered items and no "{n}"): the viewer waits for a list that does not come')
    nums = [x for x in re.findall(r'\d[\d,]*(?:\.\d+)?', hook_text)]
    counted = str(int(promised)) if promised else None
    for x in nums:
        if x.replace(',', '') == counted:
            continue
        if not re.search(r'(?<![\d,.])' + re.escape(x) + r'(?![\d])', body):
            words_for = [k for k, v in hook.NUMWORDS.items() if str(v) == x.replace(',', '')]
            if not any(re.search(rf'\b{w}\b', body, re.I) for w in words_for):
                out.append(f'the hook claims "{x}" but the body never says it: show it in the proof, or take it out of the hook')
    if body_sents and OPENS_ON_THE_OLD_HOOK.match(body_sents[0]):
        out.append(f'the first body sentence opens with "{body_sents[0].split()[0]}": read it straight after this hook, it may lean on the old opening')
    return out


def differences(results):
    """For each variant: the words only it uses, and the ladder rungs the others do not all share."""
    toks = {r['variant']: set(re.findall(r'[a-z0-9]+', r['hook'].lower())) - hook.STOP for r in results}
    for r in results:
        others = [v for k, v in toks.items() if k != r['variant']]
        only = sorted(toks[r['variant']] - set().union(*others)) if others else []
        rung_others = [set(o['rungs']) for o in results if o is not r]
        extra = sorted(set(r['rungs']) - set.intersection(*rung_others)) if rung_others else []
        missing = sorted(set.intersection(*rung_others) - set(r['rungs'])) if rung_others else []
        r['only_here'] = only[:8]
        r['rungs_extra'], r['rungs_missing'] = extra, missing


def main(argv):
    f = kitcore.Flags(argv)
    pos = f.positional()
    if not pos or f.on('help'):
        print(__doc__)
        return 2
    reel = kitcore.resolve_reel(pos[0])
    if not (reel / 'reel.json').is_file():
        refuse(f'{reel} has no reel.json, so it is not a reel yet')
    script_path = reel / 'script.txt'
    if not script_path.is_file() or not spoken(script_path.read_text(encoding='utf-8')):
        refuse(f'{reel.name} has no script.txt with spoken lines: write the ad first (kit script), the hooks replace its opening')
    raw = script_path.read_text(encoding='utf-8')
    try:
        n_open = int(f.get('opening', 1))
    except (TypeError, ValueError):
        refuse('--opening wants a whole number of sentences')
    if n_open < 1:
        refuse('--opening must be 1 or more')
    own = split_opening(raw, n_open)[1]
    hooks = []
    hooks_file = f.get('hooks')
    if f.on('from-script-first-line'):
        hooks.append(own)
        if hooks_file is True or hooks_file is None:
            refuse('--from-script-first-line makes the script\'s own opening variant A; also give --hooks <file> with the other hooks (1 to 4 lines)')
    if hooks_file and hooks_file is not True:
        hp = kitcore.resolve_in_reel(hooks_file) if not Path(hooks_file).exists() else Path(hooks_file)
        hooks += read_hooks_file(hp)
    elif not f.on('from-script-first-line'):
        refuse('give the hooks: --hooks <file> (one hook per line, 2 to 5), or --hooks <file> --from-script-first-line')
    if not 2 <= len(hooks) <= 5:
        refuse(f'{len(hooks)} hook(s): a test needs 2 to 5 (one per line in the hooks file' + (', plus the script\'s own opening as A' if f.on('from-script-first-line') else '') + ')')
    slug = reel.name
    brand = kitcore.brand_root(reel)
    dests = [reel.parent / f'{slug}-{LETTERS[i]}' for i in range(len(hooks))]
    taken = [d for d in dests if d.exists() or (brand and kitcore.find_reel(brand, d.name))]
    if taken:
        refuse('a variant folder already exists, so nothing was written (a variant is never overwritten): ' + ', '.join(d.name for d in taken)
               + '. Pick other hooks to test in a new reel, or delete the old variant yourself.')
    built = [build_script(raw, h, n_open) for h in hooks]
    if any(b is None for b in built):
        refuse('could not find the opening in script.txt')

    cfg = kitcore.read_json(reel / 'reel.json', {}) or {}
    seconds = f.get('seconds') or (cfg.get('seconds') if isinstance(cfg.get('seconds'), (int, float)) else None)
    facts = hook.find_facts(reel)
    facts_text = facts.read_text(encoding='utf-8') if facts else None
    topic = cfg.get('topic') if isinstance(cfg.get('topic'), str) else None
    results, written = [], []
    for i, (h, (text, replaced, body), dest) in enumerate(zip(hooks, built, dests)):
        letter = LETTERS[i]
        dest.mkdir(parents=True)
        written.append(dest)
        c = dict(cfg)
        c['variant_of'] = slug
        c['variant'] = letter
        (dest / 'reel.json').write_text(json.dumps(c, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        for name in COPY_FILES:
            if (reel / name).is_file():
                shutil.copy2(reel / name, dest / name)
        with open(dest / 'script.txt', 'w', encoding='utf-8', newline='') as fh:  # \n stays \n on Windows too
            fh.write(text if text.endswith('\n') or not raw.endswith('\n') else text + '\n')
        a = hook.analyze(h, topic=topic, facts_text=facts_text)
        lint = run_lint(dest, seconds)
        a.update(variant=letter, folder=dest.name, path=str(dest), replaced=replaced, lint_errors=int(lint.get('errors') or 0),
                 lint_warnings=int(lint.get('warnings') or 0), lint=[x for x in (lint.get('findings') or []) if x[0] in ('ERROR', 'WARN')][:6],
                 words=lint.get('words'), seconds=lint.get('seconds'),
                 body_warnings=body_problems(h, body))
        results.append(a)
    differences(results)
    warnings = []
    for i, a in enumerate(results):
        for b in results[i + 1:]:
            same = re.sub(r'\W+', ' ', a['hook'].lower()).strip() == re.sub(r'\W+', ' ', b['hook'].lower()).strip()
            j = hook.jaccard(a['hook'], b['hook'])
            if same or j > NEAR_DUPLICATE:
                warnings.append(f'variants {a["variant"].upper()} and {b["variant"].upper()} are near duplicates ({"the same words" if same else f"{round(j * 100)} percent of the same words"}): one is enough, they would test nothing')
            elif a['shape'] == b['shape'] and set(a['rungs']) == set(b['rungs']):
                warnings.append(f'variants {a["variant"].upper()} and {b["variant"].upper()} have the same shape ("{a["shape"]}") and the same ladder rungs: a test of the wording only, not of the idea')
    ranked = sorted(results, key=lambda r: (bool(r['errors']), -r['score'], r['variant']))
    text = report(slug, reel, ranked, warnings, n_open)
    (reel / 'variants.md').write_text(text, encoding='utf-8')
    if f.on('json'):
        print(json.dumps({'reel': slug, 'variants': ranked, 'warnings': warnings, 'report': str(reel / 'variants.md')}, indent=2, ensure_ascii=False))
    else:
        print(text)
        print(f'written: {reel / "variants.md"}')
    return 1 if any(r['lint_errors'] or r['errors'] for r in results) else 0


def shown(path):
    try:
        return str(Path(path).relative_to(Path.cwd()))
    except ValueError:
        return str(path)


def report(slug, reel, ranked, warnings, n_open):
    L = [f'# Hook variants: {slug}', '',
         f'{len(ranked)} openings over one body. Each variant is a sibling reel folder; only the first {n_open} spoken sentence(s) of script.txt differ. '
         'The score is a STRUCTURE check of the hook (ladder, tension, viewer, brevity); it ranks the batch and says what each is missing, it does not '
         'predict which one will travel. The ad platform decides that, with a small test budget (playbook/ads.md).', '',
         '| rank | variant | hook score | ladder | first sentence | lint | hook |', '|---|---|---|---|---|---|---|']
    for k, r in enumerate(ranked, 1):
        flag = ' ERROR' if r['errors'] else ''
        L.append(f"| {k} | {r['variant'].upper()} ({r['folder']}) | {r['score']}{flag} | {'+'.join(r['rungs']) or '-'} ({r['rung_count']}/4) | "
                 f"{r['words_first']} words, {r['seconds_first']} s | {r['lint_errors']} error(s), {r['lint_warnings']} warning(s) | {r['hook']} |")
    L += ['', '## What sets each one apart', '']
    for r in ranked:
        bits = [f'shape "{r["shape"]}"']
        if r['rungs_extra']:
            bits.append('adds ' + ', '.join(r['rungs_extra']) + ' that the others lack')
        if r['rungs_missing']:
            bits.append('lacks ' + ', '.join(r['rungs_missing']) + ' that the others all have')
        if r['only_here']:
            bits.append('its own words: ' + ', '.join(r['only_here']))
        L.append(f"- **{r['variant'].upper()}**: " + '; '.join(bits))
    L += ['', '## Warnings', '']
    any_w = False
    for w in warnings:
        L.append(f'- {w}')
        any_w = True
    for r in ranked:
        for e in r['errors']:
            L.append(f"- {r['variant'].upper()} ERROR: {e}")
            any_w = True
        for n in r['notes']:
            L.append(f"- {r['variant'].upper()} hook: {n}")
            any_w = True
        for w in r['body_warnings']:
            L.append(f"- {r['variant'].upper()} body: {w}")
            any_w = True
        for lvl, where, msg in r['lint']:
            L.append(f"- {r['variant'].upper()} lint {lvl} ({where}): {msg}")
            any_w = True
    if not any_w:
        L.append('None.')
    L += ['', '## What this did not do', '',
          '- Nothing was voiced or rendered, so nothing was spent. approvals.md and build/ were not copied: each variant needs its own Gate A (its words are different) '
          'and its own voice, because the hook changes the timing of every word after it.',
          '- visual-plan.json was copied as it is. Its first shot still describes the OLD opening: rewrite that shot\'s idea, hero and beats for the new hook, '
          'then re-time the plan after the voice.', '', '## Next commands, per variant (run them yourself, in this order)', '']
    for r in sorted(ranked, key=lambda x: x['variant']):
        d = shown(r['path'])
        L += [f"### {r['variant'].upper()}: {r['folder']}", '', '```',
              f'kit script {d}                              # lint again after any edit',
              f'kit facts {d} check --scope script        # then /reel-factcheck and record PASS',
              f'kit score {d}                              # the retention score for this exact script',
              f'kit gate {d} record --gate A              # your yes; no voice credits are spent before it',
              f'python3 "$KIT_DIR/tools/voice.py" {d}       # SPENDS voice credits: once per variant, after Gate A',
              f'kit plan {d} init --refresh-times           # re-time the copied plan to the new voice (rewrite shot 1 first)',
              f'kit plan {d} check',
              f'kit render {d} --final',
              '```', '']
    L += ['Check the credits before voicing several variants: `python3 "$KIT_DIR/tools/budget.py" <variant>/script.txt` for each.', '']
    return '\n'.join(L)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
