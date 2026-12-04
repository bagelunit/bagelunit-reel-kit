#!/usr/bin/env python3
"""formatpick.py: what is this reel FOR, and what does that format need? (kit format). No network, no key.

  python3 formatpick.py --topic "a 30 second Meta ad for my AI automation course" [--length 30] [--json]
  python3 formatpick.py <reel> [--format paid-ad] [--length 30]        reads reel.json, script-brief.md, script.txt; writes <reel>/format-brief.md

A FORMAT (studio/formats.json) is the job of the reel: organic explainer, paid ad, UGC-style, product promo, motion design, static post. The
style (kit pick) is how it looks; the format is what it must do. The tool picks the format from the words of the brief (or takes --format),
and prints the section timeline for the length (seconds per section and what each section is for), the rules that make that format work,
the compliance notes, and what the kit builds in code, in Blender, or needs from outside. For a reel it writes format-brief.md and records
"format" in reel.json, which `kit script` and `kit plan` can read. Honest limits are part of the output: a real person on camera is not
something code can make.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'format'
FILE = HERE.parent / 'formats.json'


def load():
    return json.loads(FILE.read_text(encoding='utf-8'))


def score(fmt, text):
    toks = set(re.findall(r"[a-z][a-z'-]+", text.lower()))
    t = text.lower()
    kws = fmt['keywords'].split()
    hits = [k for k in kws if k in toks or (len(k) > 3 and k in t)]
    return len(hits), hits


def pick(text, forced=None):
    data = load()
    fmts = data['formats']
    if forced:
        f = next((x for x in fmts if x['id'] == forced), None)
        if not f:
            kitcore.fail(TOOL, f'no format "{forced}". Formats: ' + ', '.join(x['id'] for x in fmts))
        return f, 'chosen with --format', data
    best, why = None, ''
    ranked = sorted(((score(f, text), f) for f in fmts), key=lambda r: -r[0][0])
    (n, hits), f = ranked[0]
    if n == 0:
        f = next(x for x in fmts if x['id'] == 'explainer')
        return f, 'no format words in the brief: the organic explainer is the default', data
    (n2, _), _ = ranked[1]
    return f, f'matched {", ".join(hits[:5])}' + ('' if n > n2 else ' (a close call: say which format in one line)'), data


def timeline(fmt, length):
    lo, hi = fmt['length_s']
    L = length or (round((lo + hi) / 2) if hi else 0)
    out, t = [], 0.0
    for name, share, job in fmt['sections']:
        d = round(L * share, 1) if L else None
        out.append({'section': name, 'from_s': round(t, 1) if L else None, 'seconds': d, 'job': job})
        t += d or 0
    return L, out


def render(fmt, why, L, tl, data):
    lines = [f'# Format: {fmt["name"]} ({fmt["id"]})', '', f'Why: {why}.', f'Length: {L} s (range {fmt["length_s"][0]} to {fmt["length_s"][1]}); aspect {", ".join(fmt["aspect"])}.', '', '## Sections', '']
    for s in tl:
        lines.append(f'- **{s["section"]}**' + (f' {s["from_s"]} to {round(s["from_s"] + s["seconds"], 1)} s' if s['seconds'] else '') + f': {s["job"]}')
    lines += ['', '## Rules', ''] + [f'- {r}' for r in fmt['rules']] + ['', '## Compliance', ''] + [f'- {c}' for c in fmt['compliance']]
    b = fmt['built_with']
    lines += ['', '## What builds it', '', f'- Code: {b["code"]}', f'- Blender: {b["blender"]}', f'- Needs from outside: {b["outside"]}', '',
              '## Shot vocabulary to choose from (build each as custom code or a Blender recipe for this reel, never paste)', '']
    for k, v in data['shot_vocabulary'].items():
        if k != 'note':
            lines.append(f'- {k.replace("_", " ")}: ' + '; '.join(v))
    refs = fmt.get('references') or []
    if refs:
        lines += ['', '## Open-source skills you can add (the kit references them, never copies or bundles them; kit suggest <id> shows the source, licence and how)', ''] + [f'- {r}' for r in refs]
    if fmt['id'] == 'paid-ad':
        lines += ['', '## Variants', '', '- Write three hooks (A, B, C) for the same body; they differ in the first 3 seconds only (a problem, a result, a pattern break). Build one render per hook.']
    return '\n'.join(lines) + '\n'


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    topic = flags.get('topic')
    topic = '' if not topic or topic is True else str(topic)
    project, cfg = None, {}
    text = topic
    if pos:
        project = kitcore.resolve_reel(pos[0])
        cfg = kitcore.read_json(project / 'reel.json', {}) or {}
        for name in ('script-brief.md', 'script.txt'):
            if (project / name).is_file():
                text += '\n' + (project / name).read_text(encoding='utf-8')
    if not text.strip():
        print(__doc__)
        return 2
    forced = flags.get('format')
    forced = forced if forced and forced is not True else cfg.get('format')
    fmt, why, data = pick(text, forced)
    ln = flags.get('length')
    L, tl = timeline(fmt, int(ln) if ln and str(ln).isdigit() else None)
    res = {'format': fmt['id'], 'why': why, 'length_s': L, 'sections': tl, 'rules': fmt['rules'], 'compliance': fmt['compliance'], 'built_with': fmt['built_with'], 'aspect': fmt['aspect']}
    if flags.on('json'):
        print(json.dumps(res, indent=2))
        return 0
    body = render(fmt, why, L, tl, data)
    print(body)
    if project and not flags.on('no-write'):
        (project / 'format-brief.md').write_text(body, encoding='utf-8')
        cfg['format'] = fmt['id']
        (project / 'reel.json').write_text(json.dumps(cfg, indent=2) + '\n', encoding='utf-8')
        print(f'(format-brief.md written and "format": "{fmt["id"]}" recorded in reel.json)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
