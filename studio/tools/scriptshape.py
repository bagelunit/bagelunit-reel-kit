#!/usr/bin/env python3
"""scriptshape.py: three structure checks for a list-style script ("three mistakes"), found by looking at why scripts lost points with a fresh
cold reader. They are warnings the kit's script lint shows (kit script) and the writing step reads BEFORE the first cold read, so a first draft
already meets them. No network, no key. Own code.

  THESIS-COVERAGE   the line that explains the cause ("It's not the tool, it's the list of steps") must run through the items. If its key
                    words show up in fewer than two thirds of the items, the cold reader says the tease is only half answered.
  RUNNING-EXAMPLE   an item must reuse the example the reel set up, not bring in a new concrete thing the viewer has not met (a reminder
                    text and a report appearing in item three of a script about a signup email).
  NAME-GLOSS        a named tool, brand or place gets a plain word or a short clause the first time it is said ("the app Sentry", "Notion, a
                    notes app"), because the viewer may not know it.

  python3 scriptshape.py <script.txt>      print the findings
"""
import re
import sys

ITEM_HEAD = re.compile(r"^\s*(?:mistake|rule|tip|step|trap|thing|reason|way|habit|sign|lesson|number)\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b", re.I)
STOP = set('''a an the and or but so if then than that this these those it its it's is are was were be been being to of in on at for with from by as
you your you're we our i my me he she they them his her their there here not no do does did done have has had will would can could should must may
might just only very too more most less any all each every one two three four five six seven eight nine ten into out up down over under again
now get got make made makes take takes put puts add adds turn turns set sets new next first last same other another also even still when what which
who whom why how because about after before once like us say says said see sees saw tell tells told something someone anything nothing everything
things thing way ways time times good bad big small whole real app apps build builds built phone'''.split())
CAUSE = re.compile(r"\b(?:not|never|isn'?t|wasn'?t|none of (?:them|these|it))\b[^.]{0,40}?\b(?:the|your|a)\b[^.]{0,30}[.,]\s*(?:it'?s|it is|they'?re|all (?:three|of them|of these)\b[^.]{0,20}|each)\b", re.I)
QUANT = re.compile(r"\b(?:none of|all (?:three|four|five|of)|each|every|both|any of)\b", re.I)
NAME_RX = re.compile(r"(?<![.!?]\s)(?<!^)\b([A-Z][a-z]{2,}(?:[A-Z][a-z]+)?)\b")
GLOSS_BEFORE = re.compile(r"\b(?:app|tool|service|site|website|platform|company|brand|called|named|software|plugin|extension|bot|program|store|network)\s+(?:like\s+|called\s+|named\s+)?(?:the\s+)?$", re.I)
NAMES_OK = {'Mistake', 'Rule', 'Tip', 'Step', 'Trap', 'Thing', 'Reason', 'Way', 'Habit', 'Sign', 'Lesson', 'Number', 'Monday', 'Tuesday', 'Wednesday',
            'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
            'October', 'November', 'December', 'Instagram', 'TikTok', 'YouTube', 'Google', 'Facebook'}


def content_words(s):
    out = []
    for w in re.findall(r"[A-Za-z][A-Za-z'-]+", s.lower()):
        w = w.strip("'-")
        if w in STOP or len(w) < 3:
            continue
        out.append(re.sub(r"(ies)$", "y", re.sub(r"(?<=[a-z])s$", "", w)) if len(w) > 4 else w)
    return out


def _num(n):
    return {2: 'two', 3: 'three', 4: 'four', 5: 'five'}.get(n, str(n))


def split_items(sents):
    """-> (intro sentences, [item sentence lists]). An item starts at a 'Mistake one'-style head and runs to the next head."""
    heads = [i for i, s in enumerate(sents) if ITEM_HEAD.match(s)]
    if len(heads) < 2:
        return sents, []
    items = []
    for k, h in enumerate(heads):
        end = heads[k + 1] if k + 1 < len(heads) else len(sents)
        items.append(sents[h:end])
    return sents[:heads[0]], items


def shape_findings(sents):
    """-> list of (level, where, message) in the same shape scriptlint.lint returns."""
    out = []
    intro, items = split_items(sents)
    if len(items) < 2:
        return out
    # the last item runs on into the close and the ask: keep its first four sentences for the checks
    items = [it[:4] for it in items]
    # THESIS-COVERAGE: a cause line ("not the tool, it's the list of steps") that names ONE cause for several items
    for i in range(min(len(intro), 4) - 1):
        if re.search(r"\b(?:not|never|isn'?t|wasn'?t|none of)\b", intro[i], re.I) and re.match(r"\s*(?:it'?s|it is|they'?re|they are|all|each|the problem)\b", intro[i + 1], re.I):
            two = intro[i] + ' ' + intro[i + 1]
            if not QUANT.search(two):
                out.append(('WARN', i + 2, f'THESIS-COVERAGE: the cause line ("{intro[i + 1][:60]}") names one cause for {len(items)} items. A cold reader scores a tease that fits only '
                            f'one item as half answered. Say it for all of them ("none of them is the tool, all {_num(len(items))} are in how you set it up") and make every item an example of it'))
            break
    # RUNNING-EXAMPLE
    seen = set(content_words(' '.join(intro)))
    for k, it in enumerate(items):
        head_words = set(content_words(it[0]))
        body = it[1:]
        new = []
        for s in body:
            for w in content_words(s):
                if w not in seen and w not in head_words and w not in new:
                    new.append(w)
        concrete = [w for w in new if w in _concrete()]
        if k >= 1 and len(concrete) >= 2:
            out.append(('WARN', 'script', f'RUNNING-EXAMPLE: item {k + 1} brings in new things the viewer has not met ({", ".join(concrete[:4])}). Reuse the example from the '
                        f'opening, or set the new thing up before the items'))
        seen |= set(content_words(' '.join(it)))
    # NAME-GLOSS
    said = set()
    for i, s in enumerate(sents):
        for m in NAME_RX.finditer(s):
            name = m.group(1)
            if name in NAMES_OK or name in said or name.lower() in STOP:
                continue
            said.add(name)
            before = s[:m.start()]
            if GLOSS_BEFORE.search(before) or re.search(rf"{name}\s*,\s*(?:a|an|the)\s", s):
                continue
            out.append(('WARN', i + 1, f'NAME-GLOSS: "{name}" is named with no plain word for what it is ("the app {name}", "{name}, a ..."): the viewer may not know it'))
    return out


_CONCRETE = None


def _concrete():
    global _CONCRETE
    if _CONCRETE is None:
        try:
            from scriptlint import PICTURE_ALL
            _CONCRETE = {re.sub(r"s$", "", w) for w in PICTURE_ALL} | set(PICTURE_ALL)
        except Exception:
            _CONCRETE = set()
    return _CONCRETE


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    from scriptlint import spoken_text, sentences
    sents = sentences(spoken_text(open(argv[0], encoding='utf-8').read()))
    f = shape_findings(sents)
    for lvl, where, msg in f:
        print(f'{lvl} ({where}): {msg}')
    print('scriptshape: ' + ('clean' if not f else f'{len(f)} finding(s)'))
    return 0


if __name__ == '__main__':
    sys.path.insert(0, __file__.rsplit('/', 1)[0])
    sys.exit(main(sys.argv[1:]))
