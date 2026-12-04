#!/usr/bin/env python3
"""named.py: the real names a reel mentions (kit named). Any topic: a tool, a brand, a place, a book, a person, an exercise, a recipe.

  python3 named.py <reel> [--json] [--no-write]

A reel is stronger when it points at a real thing the viewer already knows ("a failure alert, like Sentry"). A real name is also a claim, so
it follows the same rule as every other claim: it has to be cleared in brand/facts.md. This lists the names in script.txt (a capitalised word that is not the start of a sentence, an ALL-CAPS word of 4 letters or more, and anything
after "like", "such as", "for example", "e.g.", "say" or "think"), says which are cleared, and writes a proposed facts row for each that is not
(build/facts-proposed.md, the Cleared cell empty: only the owner clears a row). Exit 0 always: an uncleared name is a work order for the fact check, which refuses it at
the gate. It never adds a logo: a name is shown as plain text; a logo only comes from brand/logos (the /logo-library) with its rights recorded.
Writes build/named.json.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'named'
NAME = r"[A-Z][\w&'-]*(?:\.[A-Za-z][\w&'-]*)*"
LEAD = re.compile(r"\b(?:like|such as|for example|e\.g\.|say|think)[ \t]+(" + NAME + r"(?:[ \t]+" + NAME + r")*)")
SKIP = {'I', "I'm", "I'll", 'The', 'A', 'An', 'It', "It's", 'So', 'Now', 'Save', 'Stop', 'Fix', 'Mistake', 'One', 'Two', 'Three', 'If', 'And', 'But', 'Then',
        'This', 'That', 'These', 'Those', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Picture'}


def names_in(text):
    found = {}
    for m in LEAD.finditer(text):
        found[m.group(1).strip(' .,')] = 'after a pointer word'
    for sent in re.split(r'(?<=[.!?])\s+|\n+', text):
        toks = re.findall(r"[A-Za-z][\w.&'-]*", sent)
        for i, t in enumerate(toks):
            core = t.strip(".'-&")
            if i > 0 and core[:1].isupper() and core not in SKIP and len(core) > 1:
                found.setdefault(core, 'capitalised mid-sentence')
            elif len(core) >= 4 and core.isupper() and core not in SKIP:
                found.setdefault(core, 'all caps')
    return found


def cleared_rows(path):
    rows = []
    for line in (path.read_text(encoding='utf-8').splitlines() if path.is_file() else []):
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) >= 3 and re.search(r'\d{4}-\d{2}-\d{2}', cells[2]) and not cells[0].lower().startswith('claim'):
            rows.append(cells[0])
    return rows


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if not pos:
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    script = project / 'script.txt'
    if not script.is_file():
        kitcore.fail(TOOL, f'{pos[0]} has no script.txt')
    text = '\n'.join(l for l in script.read_text(encoding='utf-8').splitlines() if not l.lstrip().startswith(('#', '//', '[')))
    found = names_in(text)
    rows = cleared_rows(kitcore.brand_of(project) / 'brand' / 'facts.md')
    out = []
    for name, why in sorted(found.items()):
        ok = any(re.search(r'\b' + re.escape(name) + r'\b', r, re.I) for r in rows)
        out.append({'name': name, 'why': why, 'cleared': ok})
    if not flags.on('no-write'):
        b = project / 'build'
        b.mkdir(parents=True, exist_ok=True)
        (b / 'named.json').write_text(json.dumps(out, indent=2) + '\n', encoding='utf-8')
        missing = [o for o in out if not o['cleared']]
        if missing:
            lines = ['| Claim (exact wording) | Source | Cleared for public use (date) | Notes / limits |', '|---|---|---|---|']
            lines += [f'| {o["name"]} is a real, current thing named in this reel (name only, no logo) | (add the source) |  | proposed by kit named |' for o in missing]
            (b / 'facts-proposed.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    if flags.on('json'):
        print(json.dumps(out, indent=2))
        return 0
    print(f'named: {len(out)} name(s) in {project.name}')
    for o in out:
        print(f'  {"cleared " if o["cleared"] else "NOT CLEARED"}  {o["name"]}  ({o["why"]})')
    if any(not o['cleared'] for o in out):
        print('Each name above that is a real thing needs a cleared row in brand/facts.md (proposed rows: build/facts-proposed.md). A name that is only a label of the reel\'s own drawing can be ignored.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
