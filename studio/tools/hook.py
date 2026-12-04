#!/usr/bin/env python3
"""Hook workbench: take a batch of candidate hooks (the first one or two spoken sentences of a reel), take each one apart, rank them
and say what each is missing. No key, no network.

  python3 hook.py <hooks.txt | reel folder> [--topic "words the reel is about"] [--pace 3.0] [--facts brand/facts.md] [--out file.md] [--json]
  python3 hook.py --hook "Avoid these 5 mistakes if you want your first 10,000 views in 10 days." [--hook "..."]
  python3 hook.py --selftest

A reel folder reads hooks.txt (or build/hooks.txt) in it and writes build/hooks.md. One hook per line; blank lines and lines starting
with # are ignored, and a leading "1." or "-" is stripped.

What it measures (a STRUCTURE check, not a view predictor: nothing that reads text can tell you which of two decent hooks will travel):
  the ladder     four rungs a flat topic climbs, each one a thing the viewer gets
                   steps    a counted list ("5 steps", "three mistakes")
                   problem  what is going wrong or what to avoid ("avoid", "stop", "mistakes", "why your ...")
                   outcome  a concrete result for the viewer ("your first 10,000 views", "save 5 hours")
                   time     a time frame ("in 10 days", "this week", "tonight")
  the window     the first sentence must be sayable in about 5 s (13 words or fewer at 3 words a second); two sentences in 10 s
  tension        a question or turn that keeps the viewer for the answer (a question, "but", "nobody", "here's why")
  the viewer     "you" or a named role, so the line is aimed at someone
  the opener     greetings, "POV", "hot take", "quick tip", "have you ever", clock-time openers and "in this video" are errors
  the claim      a number or a time frame in a hook is a claim: with --facts (or a brand/facts.md found above the folder) a number that
                 is not in the cleared facts is a warning
Score is 0 to 100 (ladder 52, tension 12, viewer 8, brevity 16, context first 6, a concrete detail 6). It ranks a batch and tells you the
next rung to add; it does not pick the winner for you.
"""
import json, re, sys
from pathlib import Path

NUMWORDS = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'twelve': 12,
            'fifteen': 15, 'twenty': 20, 'thirty': 30, 'fifty': 50, 'hundred': 100, 'thousand': 1000}
NUM = r'(?:\d[\d,.]*|' + '|'.join(NUMWORDS) + r')'
COUNT_NOUNS = r'(?:steps?|ways?|mistakes?|things?|tips?|rules?|reasons?|tools?|secrets?|habits?|lessons?|prompts?|skills?|hacks?|questions?|signs?|myths?|checks?|moves?|apps?|ideas?|formulas?|templates?|hooks?|lies)'
RX = {
    'steps': re.compile(r'\b' + NUM + r'\s+(?:[a-z-]+\s+){0,2}' + COUNT_NOUNS + r'\b', re.I),
    'problem': re.compile(r"\b(avoid|stop|never|don'?t|do not|mistakes?|wrong|fail(?:ing|s|ed)?|losing|lose|lost|waste|wasting|costing|killing|ruin(?:ing|s)?|broken|problem|struggl\w+|stuck|isn'?t working|not working|why (?:your|you)|blocking|holding you back|stealing)\b", re.I),
    'time': re.compile(r"\b(?:in|within|by|under|over|after|for)\s+(?:the next\s+|just\s+|only\s+|about\s+)?(?:" + NUM + r"|a|an|one)\s*(?:seconds?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)\b|\b(today(?! (?:i|we|let'?s|you'?re|you are)\b)|tonight|tomorrow|this week|this month|overnight|before friday|by friday|right now|in a day|in a week)\b", re.I),
    'tension': re.compile(r"\?|\b(but|nobody|no one|secret|actually|instead|except|until|here'?s why|the real|the catch|what happens|not what you think|truth|the opposite|only one|the last one|the one)\b", re.I),
    'viewer': re.compile(r"\b(you|your|you'?re|you'?ll|you'?ve|creators?|founders?|owners?|beginners?|students?|developers?|parents?|marketers?|freelancers?|managers?|nurses?|teachers?|builders?)\b", re.I),
}
OUTCOME_UNITS = r'(?:views?|followers?|subscribers?|customers?|clients?|leads?|sales?|dollars?|bucks?|users?|signups?|likes?|saves?|visitors?|downloads?|orders?|revenue|%|percent|x|k|m|hours?|minutes?)'
OUTCOME = [
    re.compile(r'\$\s?\d[\d,.]*\s?[kKmM]?\b'),
    re.compile(r'\b' + NUM + r'\s?[kKmM]?\s+(?:more\s+|extra\s+|new\s+|free\s+)?' + OUTCOME_UNITS + r'\b', re.I),
    re.compile(r'\b(?:your first|first|get|reach|hit|make|earn|save|grow|gain|land|win|cut|double|triple|ship|build)\s+(?:your\s+|the\s+|a\s+|an\s+)?(?:first\s+)?' + NUM, re.I),
    re.compile(r'\b\d[\d,.]*\s?(?:%|x)\b', re.I),
]
WEAK_OPEN = re.compile(r"^\s*(pov\b|hot take\b|quick tip\b|have you ever\b|did you know\b|so,? today\b|hey\b|hi\b|hello\b|welcome\b|what'?s up\b|whats up\b|in this video\b|today i\b|it'?s \d{1,2}(?::\d\d)?\s?(?:am|pm|a\.m\.|p\.m\.)|guys\b)", re.I)
SHAPES = [
    ('count', re.compile(r'^[^.?!]*\b' + NUM + r'\s+(?:[a-z-]+\s+){0,2}' + COUNT_NOUNS, re.I)),
    ('stop-doing', re.compile(r"^\s*(stop|don'?t|never|avoid|quit)\b", re.I)),
    ('myth-flip', re.compile(r"\b(you think|everyone thinks|most people|myth|it'?s the opposite|not because|isn'?t what you)\b", re.I)),
    ('someone-built', re.compile(r"\b(someone (?:built|made|just)|just (?:built|dropped|released|launched|shipped))\b", re.I)),
    ('result-first', re.compile(r"^\s*i\s+(went|made|got|lost|saved|built|grew|turned|cut|hit|spent)\b", re.I)),
    ('how-to', re.compile(r"^\s*how to\b", re.I)),
    ('question', re.compile(r'\?')),
    ('if-you', re.compile(r"^\s*if you\b", re.I)),
]
STOP = set('a an the of to in on for and or is are be it this that with your you my our how why what when who i we they at by as from about'.split())


def words(s):
    return re.findall(r"[A-Za-z0-9$%'’.,-]+", s)


def first_sentence(s):
    m = re.match(r'(.+?[.?!])(\s|$)', s.strip())
    return m.group(1) if m else s.strip()


def has_outcome(s):
    for rx in OUTCOME:
        m = rx.search(s)
        if m:
            # "in 10 days" alone is a time frame, not a result
            frag = m.group(0).lower()
            if re.search(r'\b(?:days?|weeks?|months?|years?|seconds?)\b', frag) and not re.search(r'\b(?:views?|followers?|subscribers?|customers?|clients?|dollars?|users?|sales?|leads?)\b', frag):
                continue
            return True
    return False


def shape_of(s):
    for name, rx in SHAPES:
        if rx.search(s):
            return name
    return 'other'


def analyze(hook, pace=3.0, topic=None, facts_text=None):
    h = hook.strip()
    first = first_sentence(h)
    n_first, n_all = len(words(first)), len(words(h))
    rungs = {
        'steps': bool(RX['steps'].search(h)),
        'problem': bool(RX['problem'].search(h)),
        'outcome': has_outcome(h),
        'time': bool(RX['time'].search(h)),
    }
    tension = bool(RX['tension'].search(h))
    viewer = bool(RX['viewer'].search(h))
    detail = bool(re.search(r'\d', h)) or any(w[:1].isupper() and w.lower() not in STOP and i > 0 for i, w in enumerate(words(h)[:8]))
    rung_n = sum(rungs.values())
    # a curiosity hook (a question about something the viewer knows, with no promise in it) does not climb the ladder; it works on tension
    curiosity = rung_n == 0 and tension and viewer and bool(re.search(r"\?|\bso (?:how|what|why)\b|how is that possible|what is it actually", h, re.I)) and n_first <= 20
    notes, errors = [], []
    if WEAK_OPEN.search(h):
        errors.append('opens with a greeting, "POV", "hot take", "quick tip", "have you ever", a clock time or "in this video": the first words must be the payoff or the problem')
    context = None
    if topic:
        tw = [w for w in re.findall(r'[a-z0-9]+', topic.lower()) if w not in STOP and len(w) > 2]
        head = ' '.join(re.findall(r'[a-z0-9]+', ' '.join(words(h)[:5]).lower()))
        context = any(t in head or t.rstrip('s') in head for t in tw) if tw else None
        if context is False:
            notes.append('the topic is not in the first five words: say what the reel is about at once')
    secs = n_first / pace
    if n_first > 13:
        notes.append(f'first sentence is {n_first} words (about {secs:.0f} s): cut it to 13 or fewer so it lands inside 5 s')
    if n_all > 26:
        notes.append(f'{n_all} words in all (about {n_all / pace:.0f} s): the whole hook should fit in 10 s, 26 words or fewer')
    nums = re.findall(r'\d[\d,]*(?:\.\d+)?', h)
    if nums and facts_text is not None:
        have = {x.replace(',', '') for x in re.findall(r'\d[\d,]*(?:\.\d+)?', facts_text)}   # whole numbers, so 10 is not found inside 10,000
        missing = [x for x in nums if x.replace(',', '') not in have]
        if missing:
            notes.append('number(s) not in the cleared facts: ' + ', '.join(missing) + ' (a number or a time frame in a hook is a claim)')
    elif (rungs['outcome'] or rungs['time']) and facts_text is None:
        notes.append('an outcome or time frame is a claim: be sure you can back it (brand/facts.md)')
    if curiosity:
        notes.append('a curiosity hook: it works on a question about something the viewer knows, not on a promise, so judge it on whether the answer is surprising and the picture shows the thing at once')
    if not tension:
        notes.append('no question or turn: give the viewer a reason to stay for the answer')
    if not viewer:
        notes.append('not aimed at anyone: add "you", "your" or the viewer\'s role')
    # score: ladder 52 (steps 12, problem 12, outcome 16, time 12), tension 12, viewer 8, brevity 16, context 6, detail 6
    sc = 12 * rungs['steps'] + 12 * rungs['problem'] + 16 * rungs['outcome'] + 12 * rungs['time']
    sc += 12 * tension + 8 * viewer + 6 * detail + (28 if curiosity else 0)
    sc += 16 if n_first <= 13 else 10 if n_first <= 16 else 4 if n_first <= 20 else 0
    sc += 6 if context in (True, None) else 0
    if errors:
        sc = min(sc, 25)
    order = ['outcome', 'time', 'problem', 'steps']
    nxt = next((r for r in order if not rungs[r]), None)
    advice = {'outcome': 'add a concrete result for the viewer ("your first 10,000 views")',
              'time': 'add a time frame ("in 10 days", "this week"), only one you can back',
              'problem': 'name what goes wrong ("avoid these mistakes", "stop doing X")',
              'steps': 'count it ("5 steps", "three mistakes") and then number them out loud'}
    return {'hook': h, 'score': int(round(sc)), 'rungs': [r for r in ('steps', 'problem', 'outcome', 'time') if rungs[r]], 'rung_count': rung_n,
            'tension': tension, 'viewer': viewer, 'words_first': n_first, 'words_all': n_all, 'seconds_first': round(secs, 1),
            'shape': shape_of(h), 'errors': errors, 'notes': notes, 'curiosity': curiosity, 'next_rung': nxt, 'next_advice': advice.get(nxt) if nxt else None}


def read_hooks(path):
    out = []
    for line in Path(path).read_text().splitlines():
        s = line.strip()
        if not s or s.startswith('#'):
            continue
        s = re.sub(r'^(?:\d+[.)]\s*|[-*]\s+)', '', s).strip('"“” ')
        if s:
            out.append(s)
    return out


def jaccard(a, b):
    A, B = set(re.findall(r'[a-z0-9]+', a.lower())) - STOP, set(re.findall(r'[a-z0-9]+', b.lower())) - STOP
    return len(A & B) / len(A | B) if A | B else 0.0


def report(results):
    results = sorted(results, key=lambda r: -r['score'])
    dups = []
    for i, a in enumerate(results):
        for b in results[i + 1:]:
            if jaccard(a['hook'], b['hook']) > 0.6:
                dups.append((a['hook'], b['hook']))
    lines = ['| # | score | ladder | shape | words | hook |', '|---|---|---|---|---|---|']
    for i, r in enumerate(results, 1):
        flag = ' ERROR' if r['errors'] else ''
        lines.append(f"| {i} | {r['score']}{flag} | {'+'.join(r['rungs']) or '-'} ({r['rung_count']}/4) | {r['shape']} | {r['words_first']}/{r['words_all']} | {r['hook']} |")
    lines.append('')
    for i, r in enumerate(results[:5], 1):
        lines.append(f"**{i}. {r['hook']}**")
        for e in r['errors']:
            lines.append(f'  - ERROR: {e}')
        for n in r['notes']:
            lines.append(f'  - {n}')
        if r['next_advice']:
            lines.append(f"  - next rung: {r['next_advice']}")
        lines.append('')
    shapes = sorted({r['shape'] for r in results})
    lines.append(f"Shapes in this batch: {', '.join(shapes)}" + ('' if len(shapes) >= 4 or len(results) < 5 else '. Write more shapes: a batch of one shape tests nothing.'))
    for a, b in dups:
        lines.append(f'Near duplicates (one is enough): "{a}" and "{b}"')
    return results, '\n'.join(lines)


def selftest():
    ladder = ['How to get more views.', 'Here are the 5 steps to get more views.', 'Avoid these 5 mistakes if you want to get more views.',
              'Avoid these 5 mistakes if you want your first 10,000 views.', 'Avoid these 5 mistakes if you want your first 10,000 views in 10 days.']
    sc = [analyze(x)['score'] for x in ladder]
    assert sc == sorted(sc) and len(set(sc)) == len(sc), f'the ladder should score strictly higher at each rung: {sc}'
    top = analyze(ladder[-1])
    assert top['rungs'] == ['steps', 'problem', 'outcome', 'time'], top['rungs']
    assert top['next_rung'] is None
    assert analyze(ladder[0])['next_rung'] == 'outcome'
    bad = analyze("Hey everyone, today I want to talk about getting more views on your reels.")
    assert bad['errors'] and bad['score'] <= 25, bad
    for opener in ('POV: you forgot to save', 'Quick tip for your reels today.', 'Have you ever lost a client?', "It's 7 a.m. and your inbox is full."):
        assert analyze(opener)['errors'], opener
    long = analyze('Here is a very long opening sentence that keeps going and going well past what anyone can say in five seconds flat.')
    assert any('13 or fewer' in n for n in long['notes'])
    assert analyze('Stop rewriting your bio. Change the first frame instead.')['shape'] == 'stop-doing'
    assert analyze('Someone just built a folder that turns one sentence into a reel.')['shape'] == 'someone-built'
    assert analyze('I lost $18,000 on one missing contract.')['shape'] == 'result-first'
    assert analyze('Why do phone keys beat your thumb?')['tension']
    cur = analyze('Every key on your phone is smaller than your thumb. So how do you hit the right letter?')
    assert cur['curiosity'] and cur['score'] >= 60, cur
    assert not any('time' == r for r in analyze('Hey everyone, today I want to talk about views.')['rungs'])
    c = analyze('Avoid these 5 mistakes if you want 3,000 customers.', facts_text='We had 120 customers.')
    assert any('not in the cleared facts' in n for n in c['notes']), c['notes']
    t = analyze('Your phone keyboard guesses what you mean.', topic='phone keyboard')
    assert not any('topic is not' in n for n in t['notes'])
    t2 = analyze('Everyone gets this wrong every single day.', topic='phone keyboard')
    assert any('topic is not' in n for n in t2['notes'])
    assert jaccard('Avoid these 5 mistakes for views', 'Avoid these five mistakes for views') > 0.6
    r, text = report([analyze(x) for x in ladder + ['Avoid these 5 mistakes if you want your first 10,000 views in 10 days!']])
    assert 'Near duplicates' in text
    print('hook selftest: ok')


def find_facts(start):
    p = Path(start).resolve()
    for q in [p] + list(p.parents)[:6]:
        f = q / 'brand' / 'facts.md'
        if f.is_file():
            return f
    return None


def main(argv):
    if '--selftest' in argv:
        return selftest()
    args, flags, hooks = [], {}, []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--json':
            flags['json'] = True
        elif a in ('--topic', '--pace', '--facts', '--out'):
            flags[a[2:]] = argv[i + 1]; i += 1
        elif a == '--hook':
            hooks.append(argv[i + 1]); i += 1
        else:
            args.append(a)
        i += 1
    out_default = None
    if args:
        p = Path(args[0])
        if p.is_dir():
            src = next((x for x in (p / 'hooks.txt', p / 'build' / 'hooks.txt') if x.is_file()), None)
            if not src:
                print(f'hook: no hooks.txt or build/hooks.txt in {p}. Write one hook per line.', file=sys.stderr); return 2
            hooks += read_hooks(src); out_default = p / 'build' / 'hooks.md'
        elif p.is_file():
            hooks += read_hooks(p)
        else:
            print(f'hook: {p} is not a file or a reel folder', file=sys.stderr); return 2
    if not hooks:
        print(__doc__); return 2
    pace = float(flags.get('pace', 3.0))
    facts_path = Path(flags['facts']) if flags.get('facts') else (find_facts(args[0]) if args else None)
    facts_text = facts_path.read_text() if facts_path and facts_path.is_file() else None
    results = [analyze(h, pace=pace, topic=flags.get('topic'), facts_text=facts_text) for h in hooks]
    ranked, text = report(results)
    if flags.get('json'):
        print(json.dumps(ranked, indent=2)); return 0
    print(text)
    dest = Path(flags['out']) if flags.get('out') else out_default
    if dest:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text('# Hooks, ranked\n\n' + text + '\n')
        print(f'\nwritten: {dest}')
    return 0 if any(not r['errors'] for r in ranked) else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
