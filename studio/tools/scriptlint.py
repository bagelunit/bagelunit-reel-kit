#!/usr/bin/env python3
"""scriptlint.py: does this script make sense when it is heard once? Deterministic checks, no model, no credits.

  python3 scriptlint.py <reel folder> [--seconds 45] [--json]
  python3 scriptlint.py <reel folder> --hash     (the script's fingerprint, 12 hex characters, for the Gate A review line)
  python3 scriptlint.py --selftest

Reads <reel>/script.txt (the spoken words; lines starting with #, // or [ are notes) and, when it exists,
<reel>/script-plan.json (the beat outline written by /script-plan). Writes <reel>/build/script-lint.md.
Exit code 1 when there is any ERROR. ERROR is for things that are plainly wrong (a count that does not match the items,
a loop that is opened and never closed in the plan, a sentence too long to say in one breath, a menu path spoken aloud, a
script over its time). WARN is for things a person or the cold reader should judge.

Checks: announced count vs the items said; a list with no announced count; loop openers; plan coverage (every loop closed,
every item has a so-what, the item count, the word budget); sentence length; fragments; repeated openers; jargon with no
plain explanation; spoken menu paths, links and commands; too many spoken numbers or names; fact-check qualifiers in the
voice; names that appear only at the end (a tangent); and seconds from the brand's own measured pace.
No-face explainer rules (the section of that name below): every sentence has something to draw (an ERROR for a constant-motion
reel), a new picture about every 1 to 1.5 s, caption-pace lines with one idea each, no describing or reading the screen aloud,
every spoken number paired with a picture (3 at most in a no-face explainer), and a closing line that ends on a picture.
A talking-head reel (reel.json "style": "talking") skips them.
brand/jargon.md (one term per line under "## Terms", optional "term | plain swap") adds the brand's own jargon words."""
import json, re, statistics, sys
from pathlib import Path

NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10}
NUMRE = '|'.join(NUM) + r'|\d{1,2}'
ITEM_NOUNS = ('things|ways|tips|rules|mistakes|traps|steps|prompts|reasons|signs|updates|tools|questions|risks|checks|habits|lessons|'
              'ideas|hacks|problems|fixes|secrets|trends|changes|shortcuts|templates|apps|features|myths|moves|tricks|skills|stories|examples')
ANNOUNCE = re.compile(rf'\b({NUMRE})\s+(?:[A-Za-z\'-]+\s+){{0,2}}(?:{ITEM_NOUNS})\b', re.I)
# "three bills", "three costs", "four prompts to try": any plural, used only when a numbered list is already there.
# A loose plural with no "One. Two. Three." is not a list ("in three days"), so it must not become an error.
PLURAL = re.compile(rf"\b({NUMRE})\s+(?:[A-Za-z'-]+\s+){{0,3}}([A-Za-z][A-Za-z'-]{{2,}}(?:s|es|people|children|men|women))\b", re.I)
ENUM = re.compile(rf'^(?:({"|".join(NUM)})\s*[.:,]|(\d{{1,2}})\s*[:.)]|(?:number|rule|step|prompt|tip|trap|update|mistake)\s+({NUMRE})\s*[.:,])', re.I)
TEASE_HEAD = re.compile(r"\b(?:the (?:first|second|third|fourth|last|worst|biggest|real|hidden|only|one) (?:one|thing|mistake|reason|step|problem|part|fix|rule)|"
                        r"(?:most|many) (?:people|owners|creators|brands|teams) (?:skip|miss|get|forget|ignore|never|still)|nobody (?:tells|talks|warns|mentions)|no one (?:tells|talks|warns)|"
                        r"one of (?:them|these)|here(?:'s| is) (?:why|what|the)|the catch|the twist|except|until you|but (?:here|first|one|the)|what (?:nobody|most people)|"
                        r"(?:^|(?<=[.!?] ))but\b|isn'?t (?:the|what)|not what you think|the (?:one|reason|part) (?:that|nobody|most))\b", re.I)
LOOPS = [r'\bthe biggest (?:one|thing|change)\b', r'\bthe one (?:that|thing)\b', r'\bone fix\b', r'\bhere\'?s why\b', r'\bwhat gets left behind\b',
         r'\bisn\'?t the (?:risky|hard|scary) part\b', r'\bone\'?s got a deadline\b', r'\bwait (?:for|till|until)\b', r'\bbut (?:first|here\'?s the catch)\b',
         r'\bthe (?:real|actual) (?:problem|reason|risk)\b', r'\bi\'?ll (?:break|explain|show) (?:it|this|that) (?:down )?(?:in|on|monday|later|next)\b',
         r'\bnobody (?:tells|talks about)\b', r'\bthe (?:last|final) one\b(?! is)']
DEFAULT_JARGON = ['api', 'tokens', 'plugin', 'sdk', 'webhook', 'session replay', 'safe harbor', 'wiretap', 'credential', 'llm', 'mcp', 'embeddings',
                  'inference', 'latency', 'fine-tune', 'fine-tuning', 'agentic', 'rag', 'prompt injection', 'context window', 'open source', 'repo']
EXPLAIN = re.compile(r'\b(means|is a|is the|are the|that is|that\'?s|which is|i\.e\.|basically|in other words|like a|think of|it lets|lets you)\b|,\s*(?:a|an|the)\s', re.I)
HEDGES = re.compile(r'\b(may|might|could|eligible|rolling out|depending|in certain|some (?:users|stores|accounts)|not every|at every|once it shows up|if available|subject to)\b', re.I)
NAMES_OK = {'I', 'I\'m', 'I\'ll', 'I\'ve', 'And', 'But', 'So', 'The', 'This', 'That', 'It', 'If', 'Is', 'Do', 'Does', 'Not', 'No', 'Yes', 'One', 'Two', 'Three', 'Four', 'Five', 'Six',
            'Seven', 'Eight', 'Nine', 'Ten', 'Here', 'Save', 'Follow', 'Send', 'Share', 'Comment', 'Same', 'Now', 'Then', 'Next', 'First', 'Last', 'Neither', 'Your', 'You', 'Who', 'What',
            'When', 'Why', 'How', 'Where', 'Built', 'Per', 'Up', 'Like', 'Are', 'Can', 'Will', 'Have', 'Has', 'Just', 'Only', 'Also', 'Still', 'Even', 'Every', 'Most', 'Some', 'Any',
            'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'December', 'November', 'January', 'February', 'March', 'April', 'May', 'June', 'July',
            'August', 'September', 'October',
            'After', 'Once', 'Download', 'Sign', 'Check', 'Read', 'Customer', 'Local', 'Running', 'Took', 'Grab', 'Start',
            'Before', 'During', 'While', 'Until', 'Because', 'Since', 'Today', 'Tomorrow', 'Please', 'Open', 'Close',
            'Click', 'Tap', 'Look', 'Keep', 'Make', 'Use', 'Try', 'Get', 'See', 'Watch', 'Want', 'Need', 'Stop', 'Wait',
            'Been', 'Were', 'Was', 'Did', 'Going', 'Coming', 'There', 'They', 'Them', 'Its'}
DEFAULT_PACE = 3.2


def find_root(start):
    for p in [start.resolve()] + list(start.resolve().parents):
        if (p / 'brand' / 'brand.json').exists():
            return p
    return None


def spoken_text(raw):
    lines = [l.strip() for l in raw.splitlines() if l.strip() and not l.strip().startswith(('#', '//', '['))]
    try:                      # the words of the script, without voice direction markers (*stress*, {pause 0.3}...)
        import direction
        lines = [direction.clean_line(l) for l in lines]
    except ImportError:
        pass
    return lines


def sentences(lines):
    out = []
    for l in lines:
        for s in re.split(r'(?<=[.!?])\s+(?=[A-Z0-9"“\'])', l):
            s = s.strip()
            if s:
                out.append(s)
    return out


def words(s):
    return re.findall(r"[A-Za-z0-9$%][A-Za-z0-9$%.,'’\-]*", s)


def pace_for(root):
    """The brand's own measured words per second: the median of past reels' build/words.json (fallback 3.2)."""
    if not root:
        return DEFAULT_PACE, 'default'
    rates = []
    for f in list((root / 'reels').rglob('build/words.json'))[:60]:
        try:
            w = json.loads(f.read_text())
            if len(w) > 30 and w[-1]['e'] > 10:
                rates.append(len(w) / (w[-1]['e'] - w[0]['s']))
        except Exception:
            pass
    return (round(statistics.median(rates), 2), f'median of {len(rates)} reels') if len(rates) >= 3 else (DEFAULT_PACE, 'default')


def count_word(token):
    t = token.lower()
    return NUM[t] if t in NUM else int(t)


def series_meta(text, plan=None, series=None):
    """Series name, episode and the named next episode, from note lines, the plan or reel.json series."""
    name = episode = nxt = None
    for line in text.splitlines():
        s = line.strip()
        m = re.match(r'^#\s*Series:\s*(.+)$', s, re.I)
        if m:
            name = m.group(1).strip()
        m = re.match(r'^#\s*Episode:\s*(\d+)', s, re.I)
        if m:
            episode = int(m.group(1))
        m = re.match(r'^#\s*Next:\s*(.+)$', s, re.I)
        if m:
            nxt = m.group(1).strip()
    if isinstance(series, dict):
        name = name or str(series.get('name') or '').strip() or None
        if episode is None and series.get('episode') not in (None, ''):
            try:
                episode = int(series.get('episode'))
            except (TypeError, ValueError):
                episode = None
        nxt = nxt or str(series.get('next') or '').strip() or None
    elif isinstance(series, str) and series.strip():
        name = name or series.strip()
    if isinstance(plan, dict) and plan.get('next_episode'):
        nxt = nxt or str(plan.get('next_episode')).strip()
    named_next = bool(nxt) and bool(re.search(r'\d', nxt)) and bool(re.search(r'[A-Za-z]{3,}', nxt))
    return {'name': name or None, 'episode': episode, 'next': nxt, 'named_next': named_next}


def later_pays(sents, index):
    """A tease is paid off when a later sentence says something, or this sentence already carries the answer."""
    if any(len(words(s)) >= 5 for s in sents[index:]):
        return True
    return len(words(sents[index - 1])) >= 14


def lint(text, plan=None, jargon_extra=(), seconds=45, pace=DEFAULT_PACE, cta_keyword=None, tested_keywords=None, series=None, visuals_required=False,
         explainer=None):
    """-> list of (level, where, message). where is a sentence number or a name.
    explainer: None runs the picture rules as warnings (errors for picture-ability when visuals_required, the constant-motion
    switch); True also applies the no-face number limit; False (a talking head, where the face carries the frame) skips them."""
    out = []
    add = lambda lvl, where, msg: out.append((lvl, where, msg))
    lines = spoken_text(text)
    sents = sentences(lines)
    flat = ' '.join(sents)
    nwords = len(words(flat))
    if '{{' in text:
        add('ERROR', 'script', 'a {{needs cleared fact}} placeholder is still in the script')

    # time and size
    est = nwords / pace
    if est > seconds:
        add('ERROR', 'script', f'{nwords} words is about {est:.0f} s at {pace} words a second; the brief is {seconds} s. Cut to about {int(seconds * pace)} words')
    elif nwords > 135 and seconds <= 45:
        add('WARN', 'script', f'{nwords} words is long for {seconds} s; about {int(seconds * pace * 0.92)} reads comfortably')
    if nwords < 70:
        add('WARN', 'script', f'only {nwords} words: is there enough to keep a viewer to the end?')


    # hook window (local addition): a viewer decides in the first 5 to 10 seconds
    if sents:
        n5, n10 = int(5 * pace), int(10 * pace)
        first_words = words(sents[0])
        head = ' '.join(sents)
        head_words = head.split()[:n10]
        head10 = ' '.join(head_words)
        if re.match(r"\s*(hey|hi|hello|welcome|so today|today i|in this video|what's up|whats up)\b", sents[0], re.I):
            add('ERROR', 1, 'the reel opens with a greeting: the first words must be the payoff or the problem, not hello')
        elif len(first_words) > n5 and '?' not in sents[0][:90]:
            add('WARN', 1, f'the first sentence is {len(first_words)} words (about {len(first_words) / pace:.0f} s): the hook must land within 5 s, so cut it to {n5} words or fewer')
        # Owner rule 2026-12-03: EVERY reel has a tease line in its first 10 s. A tease holds something back that the reel pays off later (a question,
        # "the third one breaks most of them", "most people skip this", "nobody tells you"). A bare command ("stop doing X") or a count alone is not one.
        loop = '?' in head10 or bool(TEASE_HEAD.search(head10))
        if not loop:
            add('ERROR', 1, 'no tease line in the first 10 s (owner rule: every reel has one). Hold one concrete thing back and pay it off later: a question, '
                '"the third one breaks most of them", "most people skip this step", "nobody tells you this". Name the thing, never "you will not believe"')

    # announced count vs items said
    first3 = ' '.join(sents[:3])
    m = ANNOUNCE.search(first3)
    announced = count_word(m.group(1)) if m else None
    nums = []
    for i, s in enumerate(sents, 1):
        e = ENUM.match(s)
        if e:
            g = next(x for x in e.groups() if x)
            nums.append((i, NUM[g.lower()] if g.lower() in NUM else int(g)))
    seq = [n for _, n in nums]
    consecutive = seq == list(range(1, len(seq) + 1))
    if len(seq) >= 2 and not consecutive:
        add('ERROR', nums[0][0], f'the list is numbered {seq}: it should run 1, 2, 3 in order with none missing')
    # "Here are the three bills" plus One. Two. Three. is a list. "in three days" with no numbers is not.
    if announced is None and len(seq) >= 2:
        loose = PLURAL.search(first3)
        if loose:
            announced = count_word(loose.group(1))
    if announced and seq and max(seq) != announced:
        add('ERROR', nums[0][0], f'the opening announces {announced} but the list says {max(seq)}: the viewer is counting')
    elif announced and len(seq) < 2 and announced >= 3:
        add('ERROR', 'script', f'the opening announces {announced} but the items are not numbered out loud ("One.", "Two."...), so the viewer cannot count them')
    if not announced and len(seq) >= 3:
        add('ERROR', nums[0][0], f'a list of {max(seq)} is numbered but never announced: say the count in the first sentences ("Three things...") or drop the numbers')
    if announced and len(seq) >= 2:
        # text after the last item that starts a new instruction is a second reel
        last_i = nums[-1][0]
        tail = sents[last_i:]
        if len(tail) > 4:
            add('WARN', last_i, f'{len(tail)} sentences after the last list item: one item may be too long, or a second topic started')
    if len(seq) >= 6:
        add('WARN', nums[0][0], f'{max(seq)} items in one short reel: each gets under {int(nwords / max(seq))} words, too few for a so-what')

    # sentence length and fragments
    frags = []
    for i, s in enumerate(sents, 1):
        n = len(words(s))
        if n > 28:
            add('ERROR', i, f'{n} words in one sentence: too long to say in one breath. Split it: "{s[:70]}..."')
        elif n > 22:
            add('WARN', i, f'{n} words in one sentence: "{s[:70]}..."')
        if n <= 3 and not ENUM.match(s) and not re.search(r'\d', s) and n >= 1:
            frags.append((i, s))
    if len(frags) > 2:
        add('WARN', frags[0][0], f'{len(frags)} very short fragments ({"; ".join(repr(s) for _, s in frags[:4])}): a fragment must be a clear thought with something to point to, not a punch')

    # repeated openers and repeated claims
    starts = [s.split()[0].lower().strip('.,:;!?') for s in sents if not ENUM.match(s) and s.split()]
    for w in set(starts):
        if w not in ('and', 'but', 'so', 'the', 'if') and starts.count(w) >= 4:
            add('WARN', 'script', f'{starts.count(w)} sentences start with "{w}"')
    cw = lambda s: {x.lower() for x in words(s) if len(x) > 4}
    for a in range(min(3, len(sents))):
        for b in range(a + 1, min(3, len(sents))):
            if len(cw(sents[a]) & cw(sents[b])) >= 3:
                add('WARN', a + 1, f'sentences {a + 1} and {b + 1} say nearly the same thing')

    # open loops: a tease is allowed when this reel pays it off, or when a named next episode will.
    # "watch till the end" with nothing after it is bait. A snapback ("The catch?") needs an answer after it.
    meta = series_meta(text, plan, series)
    bait = re.compile(r"\b(?:watch till the end|wait till the end|stay till the end|you won'?t believe|nobody (?:is talking|tells you))\b", re.I)
    snap = re.compile(r"^(?:the catch|the good news|the twist|the kicker|the best part)\??[.!]?\s*$", re.I)
    nxt = re.compile(r"\b(?:next episode|in episode\s+\d+|tomorrow'?s episode)\b", re.I)
    for i, s in enumerate(sents, 1):
        kind = 'bait' if bait.search(s) else 'next' if nxt.search(s) else 'snap' if snap.match(s.strip()) else None
        if kind is None:
            for p in LOOPS:
                if re.search(p, s, re.I):
                    kind = 'tease'
                    break
        if not kind:
            continue
        paid = later_pays(sents, i)
        if plan:
            add('INFO', i, f'opens a promise ("{s[:60]}"): the plan has to close it, in this reel or in a named next episode')
            continue
        if kind == 'next':
            if meta['named_next']:
                add('INFO', i, f'open loop closes in the named next episode ({meta["next"]})')
            else:
                add('ERROR', i, 'a next-episode tease with no named episode. Add a note line "# Next: Series name episode 3" (the series and the number), or pay the tease off in this reel')
        elif kind == 'bait' and not paid:
            add('ERROR', i, f'bait that does not pay off ("{s[:60]}"). Say what is withheld and answer it in this reel, or name the next episode')
        elif kind == 'bait':
            add('WARN', i, f'"{s[:50]}" is an empty tease. The lines after it do answer something: name the withheld thing instead')
        elif kind == 'snap' and not paid:
            add('ERROR', i, f'snapback "{s.strip()}" is the last thing said. The next line has to answer it')
        elif not paid:
            add('ERROR', i, f'opens a loop ("{s[:60]}") that this reel never pays off')
        else:
            add('INFO', i, f'open loop is paid off later ("{s[:50]}")')
    qs = [(i, s) for i, s in enumerate(sents[: max(2, len(sents) // 6)], 1) if s.endswith('?')]
    if len(qs) >= 2:
        add('WARN', qs[0][0], f'{len(qs)} questions in the opening: answer the first before asking the next')

    # jargon: needs a plain explanation within 12 words, or belongs on screen
    terms = [t.lower() for t in list(DEFAULT_JARGON) + list(jargon_extra)]
    bad = []
    low = flat.lower()
    for t in sorted(set(terms), key=len, reverse=True):
        for mt in re.finditer(r'\b' + re.escape(t) + r'\b', low):
            after = ' '.join(low[mt.end():].split()[:12])
            before = ' '.join(low[:mt.start()].split()[-8:])
            if not (EXPLAIN.search(after) or EXPLAIN.search(before)):
                bad.append(t)
            break
    if bad:
        add('ERROR' if len(bad) >= 3 else 'WARN', 'script', f'unexplained jargon: {", ".join(bad[:6])}. Say what it means in plain words next to it, or put it on screen only')

    # spoken menu paths, links, commands
    for i, s in enumerate(sents, 1):
        if re.search(r'(?:\b[A-Z][\w\']+(?: [A-Z][\w\']+)*),? then (?:[A-Z][\w\']+)', s) or ' > ' in s or re.search(r'https?://|\b\w+\.(?:com|ai|io|co|app)/\S|`|\s/[a-z-]{3,}', s):
            add('ERROR', i, f'a menu path, link or command is spoken aloud ("{s[:70]}"): put it on screen and say what it does instead')

    # too many spoken facts
    nd = len(re.findall(r'\$?\d[\d,.]*\s?(?:%|percent|million|billion|k)?', flat))
    names = set()
    for s in sents:
        ws = s.split()
        for w in ws[1:]:
            w2 = w.strip('.,:;!?"“”’\'()')
            if w2[:1].isupper() and w2 not in NAMES_OK and len(w2) > 2:
                names.add(w2)
    if nd - len(seq) > 4:
        add('WARN', 'script', f'{nd - len(seq)} numbers spoken: more than four is hard to hold. Keep the ones that decide something and put the rest on screen')
    if len(names) > 6:
        add('WARN', 'script', f'{len(names)} different names spoken ({", ".join(sorted(names)[:8])}): a name list is a screen job')
    nh = len(HEDGES.findall(flat))
    if nh >= 3:
        add('WARN', 'script', f'{nh} qualifiers in the voice ("may", "eligible", "rolling out"...): keep the one that changes what the viewer does and move the rest to the screen or the caption')

    # tangent: a name that first appears late
    if len(sents) >= 8:
        head = ' '.join(sents[: int(len(sents) * 0.75)])
        new = []
        for s in sents[int(len(sents) * 0.75):]:
            ws = s.split()
            for wi, w in enumerate(ws):
                raw = w.strip('.,:;!?"“”’\'()')
                camel = bool(re.search(r'[A-Z].*[A-Z]', raw[1:])) if len(raw) > 2 else False
                if re.fullmatch(r'[A-Z]{2,}s?', raw):
                    continue   # PDFs, API, an acronym, not a person who shows up late
                if not re.match(r'[A-Z][a-z]{3,}$', raw) and not camel:
                    continue
                if wi == 0 and not camel:
                    continue   # "After", "Once", "Download" at the start of a sentence are not new names
                if raw in NAMES_OK or raw in head:
                    continue
                new.append(raw)
        if new:
            add('WARN', 'script', f'new name(s) only in the last quarter: {", ".join(sorted(set(new))[:4])}. A tangent, or does the hook promise it?')

    # the call to action: reel.json cta.keyword is what the closing scene shows large, so the voice has to say it too.
    # "Comment WORD" is allowed only when WORD is one of the brand's tested keywords (several are fine; one reel uses one).
    kw = str(cta_keyword or '').strip()
    if kw and sents:
        if not re.search(r'(?<![A-Za-z0-9])' + re.escape(kw) + r'(?![A-Za-z0-9])', sents[-1], re.I):
            add('WARN', len(sents), f'reel.json cta.keyword is "{kw}" but the last sentence does not say it ("{sents[-1][:60]}"). End on the line that asks for it (for example "Comment {kw.upper()} and I\'ll send it"), or fix the keyword in reel.json')
    if tested_keywords is not None and sents:
        allowed = {str(k).strip().upper() for k in tested_keywords if str(k).strip()}
        said = re.findall(r'\bcomment\s+([A-Za-z][A-Za-z0-9]{1,24})\b', ' '.join(sents), re.I)
        said = [w.upper() for w in said]
        bad = [w for w in said if w not in allowed]
        if bad:
            have = ', '.join(sorted(allowed)) or 'none yet'
            add('ERROR', len(sents), f'Comment {" ".join(bad)} is not a tested keyword ({have}). Add it to brand.json cta.tested_keywords or cta.keywords only after the auto-reply is tested from a second account, or end on a save or follow ask')
        if len(set(said)) > 1:
            add('WARN', len(sents), f'this reel asks for more than one keyword ({", ".join(dict.fromkeys(said))}). One reel, one keyword')

    # plan checks
    if plan:
        beats = plan.get('beats', [])
        opened, closed = {}, {}
        for idx, b in enumerate(beats):
            for o in b.get('opens', []): opened[o] = idx
            for c in b.get('closes', []): closed[c] = idx
        for k, idx in opened.items():
            named = str(beats[idx].get('closes_in') or '').strip()
            if k not in closed and named and re.search(r'\d', named):
                add('INFO', f'beat {beats[idx].get("id", idx + 1)}', f'loop "{k}" is paid off in a named later episode ({named}), not in this reel')
            elif k not in closed:
                add('ERROR', f'beat {beats[idx].get("id", idx + 1)}', f'opens the loop "{k}" and no later beat closes it. Close it in this reel, or set closes_in to a named episode ("Series name episode 3")')
            elif closed[k] < idx:
                add('ERROR', f'beat {beats[idx].get("id", idx + 1)}', f'loop "{k}" closes before it opens')
        for k in closed:
            if k not in opened:
                add('WARN', 'plan', f'a beat closes "{k}" which nothing opened')
        items = [b for b in beats if b.get('role') == 'item']
        for b in items:
            if not str(b.get('so_what', '')).strip():
                add('ERROR', f'beat {b.get("id", "?")}', 'an item with no so-what (what it means for the viewer or what to do)')
        ac = plan.get('announced_count')
        if ac and len(items) != ac:
            add('ERROR', 'plan', f'announced_count is {ac} but the plan has {len(items)} items')
        if beats and not any(b.get('role') == 'payoff' for b in beats):
            add('ERROR', 'plan', 'no payoff beat: what does the viewer walk away with?')
        if not str(plan.get('promise', '')).strip() or not str(plan.get('viewer', '')).strip():
            add('ERROR', 'plan', 'the plan needs one viewer and one promise')
        # every beat says what the viewer SEES, and the word the picture changes on is a word the script really says
        # (a cue on a word that is never spoken fires at the wrong time or at 0 s)
        if beats:
            seen = [b for b in beats if str(b.get('visual', '')).strip()]
            level = 'ERROR' if visuals_required else 'WARN'
            if not seen:
                add(level, 'plan', 'no beat says what the viewer sees ("visual"): a reel is a picture with a voice, so plan the picture beat by beat' + ('' if visuals_required else ' (an error for a constant-motion reel)'))
            else:
                for b in beats:
                    if not str(b.get('visual', '')).strip():
                        add('ERROR' if b is beats[0] else level, f'beat {b.get("id", "?")}', 'no "visual": say what the viewer sees' + (' at frame 0, the hook picture' if b is beats[0] else ''))
        spoken = [w for w in re.findall(r"[a-z0-9']+", flat.lower())]
        def said(cue):
            toks = re.findall(r"[a-z0-9']+", str(cue).lower())
            if not toks:
                return -1
            for i in range(len(spoken) - len(toks) + 1):
                if all(spoken[i + j] == t or (len(t) >= 3 and len(spoken[i + j]) >= 3 and (spoken[i + j].startswith(t) or t.startswith(spoken[i + j]))) for j, t in enumerate(toks)):
                    return i
            return -1
        last = -1
        for b in beats:
            cues = b.get('cue')
            for cue in ([] if not cues else cues if isinstance(cues, list) else [cues]):
                at = said(cue)
                if at < 0:
                    add('ERROR', f'beat {b.get("id", "?")}', f'cues the word "{cue}" but the script never says it: the picture would change on the wrong word or at 0 s. Cue a word that is spoken')
                else:
                    if at < last:
                        add('WARN', f'beat {b.get("id", "?")}', f'cue "{cue}" comes before an earlier beat\'s cue: the beats are out of order against the words')
                    last = max(last, at)
        bw = sum(int(b.get('words', 0)) for b in beats)
        if bw and abs(bw - nwords) > max(15, nwords * 0.2):
            add('WARN', 'plan', f'beats budget {bw} words but the script has {nwords}: the draft drifted from the outline')

    # the no-face explainer rules (picture-ability, change rate, caption pace, show do not say, numbers, payoff picture)
    if explainer is not False:
        more = explainer_checks(sents, plan, pace, est, seq, visuals_required, bool(explainer) or visuals_required)
        if any('in a no-face explainer' in m for _, _, m in more):     # the stricter no-face count replaces the general one
            out[:] = [r for r in out if 'more than four is hard to hold' not in r[2]]
        out.extend(more)
    out.extend(rehook_checks(sents, plan, pace))
    try:
        from scriptshape import shape_findings       # thesis coverage, one running example, named things explained (owner 2026-12-03)
        out.extend(shape_findings(sents))
    except ImportError:                               # pragma: no cover
        pass
    return out, nwords, est


# =====================================================================================================================
# NO-FACE EXPLAINER RULES
# A full-screen explainer has no face to look at: the picture IS the reel. Every spoken sentence must give the animator
# something to SHOW, the picture must change about every 1 to 1.5 s, the caption must keep up, the voice must carry the point
# (not describe the picture) and the last line before the ask must end on a strong picture. playbook/explainer.md has the why.
# All of it is word lists and arithmetic: deterministic, no model. Extend the table below; keep each word lower case.
# =====================================================================================================================

PICTURE_WORDS = {
    # things you can draw: objects, places, screens, animals, body parts, food, money
    'thing': '''
        phone laptop computer screen keyboard mouse app button card receipt box bag door key lock car bus road map house home
        shop store bakery kitchen oven bread cake coffee cup mug money cash bill fee tax coin wallet bank price tag dollar euro pound
        clock  calendar email inbox message chat folder file page book notebook list chart graph sign sky sun sunlight
        rain cloud sea ocean water ice fire tree wood forest fox dog cat bird fish horse cow mountain volcano magma lava rock
        river lake beach island city town street bridge tower factory garage warehouse machine robot battery cable wire plug
        charger light lamp bulb bed pillow chair desk table window wall floor roof camera video photo picture ticket plane
        train ship boat truck bike wheel shoe shirt hat glasses hand finger thumb eye mouth face head heart brain body muscle
        bone tendon skin blood tooth teeth food meal plate apple egg milk sugar salt pill bottle glass jar  bowl spoon knife
        fork pot pan fridge sink shower towel tool hammer drill saw nail screw paper pen pencil marker letter envelope stamp
        package parcel  cart basket shelf aisle counter till drawer  vault ring necklace gift trophy medal flag
        belt conveyor chain link bell alarm siren valve pipe gear lever switch dial gauge meter lamp badge
        border wall fence gate field farm crop seed plant flower leaf grass garden soil desert snow storm wave wind sand dust
        planet earth moon sunrise sunset star rocket satellite  server website browser tab search bar post reel comment  feed
        profile caption thumbnail cover headline cell chip circuit engine motor fuel gas tank pipe tap valve dam bridge tunnel
         gold silver iron steel brick stone cube block coal oil smoke cloud colour color air ball bat   court gym
        weight dumbbell bar pull-up  lane   clock timer alarm stopwatch spreadsheet invoice contract 
        password code terminal folder sticker badge logo icon cursor arrow pin dot grid fort castle palace temple church
        school classroom hospital office desk stage crowd army column columns ridge sword shield cannon gun tank wall''',
    # people you can draw doing something
    'person': '''
        person people man woman men women kid kids child children baby mom dad mother father parent parents family friend
        customer customers client owner boss worker workers employee staff team doctor nurse teacher student chef baker cook
        driver pilot farmer soldier soldiers general generals officer king queen president judge lawyer police thief buyer
        seller user users viewer viewers follower followers creator founder engineer coder designer neighbour neighbor
        stranger guest host human humans crowd fan fans player players coach athlete runner''',
    # actions you can see happen
    'action': '''
        open close click tap type paste copy drag drop push pull lift carry hold grab throw catch run walk jump climb fall fly
        drive ride swim build break cut fold wash dry cook bake eat drink pour fill empty pack ship send mail deliver pay buy
        sell count write draw sign print scan stamp lock unlock charge plug plant  burn melt freeze split stack sort scroll
        swipe record film hit slam crash sink rise spin slide land lands charge charged hunt hunted chase hide sleep wake knock
        ring call text post upload download install delete wipe erase circle highlight underline cross tick check stamp
        weigh measure fill leak spill boil fry chop slice stir mix shake squeeze press kick throw punch hug kiss wave 
        smile cry laugh shout whisper sit stand kneel dig sweep mop clean paint glue tape tie wrap unwrap peel crack shatter
        explode collapse sweep flood scatter leap leaps queue scatters swallow chew bite sail steer brake crash park    wait
        sells sold sell out order ordered bought spent spend save saved stack fold''',
    # units that turn a number into something you can count on screen
    'unit': '''
        second seconds minute minutes hour hours day days week weeks month months year years dollar dollars cent cents euro
        euros pound pounds percent kilo kilos kg gram grams mile miles km kilometre kilometres meter meters metre metres foot
        feet inch inches litre litres liter liters calorie calories step steps rep reps order orders sale sales view views
        follower followers star stars item items page pages click clicks like likes comment comments subscriber subscribers
        bucks million billion thousand hundred''',
}
PICTURE = {k: set(v.split()) for k, v in PICTURE_WORDS.items()}
PICTURE_ALL = PICTURE['thing'] | PICTURE['person'] | PICTURE['action']   # units count only after a number
ABSTRACT_WORDS = set('''important importance quality success successful value valuable mindset strategy process approach journey
    potential growth impact concept idea ideas thing things stuff way ways matter matters think believe understand realize
    realise consider focus effort level aspect factor overall key essential crucial better best great amazing incredible
    powerful effective efficient improve improvement solution solutions benefit benefits opportunity opportunities
    experience knowledge information truth reality'''.split())
# describing the picture instead of carrying the point
SCREEN_TALK = re.compile(r"\b(?:as you can see|here you can see|you can see (?:here|it here|this|that|on)|(?:if you )?look at (?:this|that|these|the screen)|"
                         r"on (?:the |your |my )?screen|in this (?:video|clip|graphic|chart|picture|image|animation)|"
                         r"this (?:chart|graph|graphic|diagram|image|picture|animation|clip|slide) (?:shows|is showing)|as (?:shown|pictured)|"
                         r"on the (?:left|right)(?: side)?|(?:right|down) (?:here|below)|watch (?:this|what happens))\b", re.I)
# reading the screen aloud (a URL, a command and a menu path are already errors above)
SCREEN_READ = re.compile(r"\b(?:(?:button|tab|link|field|menu|box|label|option) (?:that )?(?:says|reads|labelled|labeled)|"
                         r"the (?:text|label|title|heading|banner) (?:says|reads)|(?:type|enter) in the words?)\b", re.I)
ASK_LINE = re.compile(r"\b(?:comment\s+[A-Za-z0-9]+|save (?:this|it)|follow (?:for|me|along)|send this|share this|tag (?:a|someone)|"
                      r"link in (?:bio|the caption)|subscribe|dm me)\b", re.I)
AUX_VERBS = set('''is are was were will would can could has have had gets got goes went makes made takes took does did says said needs
    wants keeps starts stops turns becomes shows pays costs sends runs works breaks falls rises lands moves'''.split())
TWO_IDEAS = re.compile(r"\band (?:then |so )?(?:you|it|they|we|he|she|i|this|that|there|(?:the|your|my|our|their|a|an) [a-z'-]+) ([a-z']+)", re.I)
SPELLED_BIG = re.compile(r"\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a)"
                         r"(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?\s+(?:percent|hundred|thousand|million|billion)\b", re.I)
DIGIT = re.compile(r"\$?\d[\d,.]*%?")
EXPLAINER_BAR = {
    'min_words': 6,          # sentences shorter than this are connective; no picture needed
    'long_idea_s': 4.0,      # one picture held longer than this (a clause or a beat) with no new idea
    'avg_gap_s': 2.0,        # the average gap between ideas; the explainer bar is 1 to 1.5 s
    'gap_min_words': 30,     # only judge the average on a script long enough to have one
    'caption_long': 18,      # words in a sentence that is hard to caption
    'caption_run': 3,        # this many hard-to-caption sentences in a row
    'two_ideas_min': 14,     # a sentence this long joined by "and" plus a verb is two ideas
    'spoken_numbers': 3,     # spoken numbers beyond the list count in a no-face explainer
}


def _forms(w):
    """The word and its plain stems (dogs, baking, baked, carried -> dog, bake, carry)."""
    w = w.lower().strip("'").replace('\u2019', "'")
    if w.endswith("'s"):
        w = w[:-2]
    f = {w}
    if w.endswith('ies') and len(w) > 4:
        f.add(w[:-3] + 'y')
    if w.endswith('es') and len(w) > 3:
        f.add(w[:-2])
    if w.endswith('s') and len(w) > 3:
        f.add(w[:-1])
    if w.endswith('ing') and len(w) > 5:
        f |= {w[:-3], w[:-3] + 'e'}
        if w[-4] == w[-5]:
            f.add(w[:-4])
    if w.endswith('ied') and len(w) > 4:
        f.add(w[:-3] + 'y')
    if w.endswith('ed') and len(w) > 4:
        f |= {w[:-2], w[:-1]}
        if w[-3] == w[-4]:
            f.add(w[:-3])
    return f


def picture_hits(s):
    """The drawable things in a sentence: a concrete noun, a person, a visible action, a number with a unit, or a name."""
    toks = re.findall(r"\$?\d[\d,.]*%?|[A-Za-z][A-Za-z'\u2019-]*", s)
    hits = []
    for i, t in enumerate(toks):
        if t[0].isdigit() or t[0] == '$':
            nxt = [x.lower() for x in toks[i + 1:i + 3]]
            year = re.fullmatch(r'1[0-9]{3}|20[0-9]{2}', t.rstrip('.,'))
            if year or t.startswith('$') or t.endswith('%') or any(_forms(x) & PICTURE['unit'] for x in nxt):
                hits.append(t)
            continue
        parts = [t] + (t.split('-') if '-' in t else [])
        if any(_forms(p) & PICTURE_ALL for p in parts):
            hits.append(t.lower())
            continue
        bare = t.strip("'\u2019")
        if i > 0 and len(bare) > 2 and (re.match(r'[A-Z][a-z]', bare) or re.search(r'[a-z][A-Z]', bare)) and bare not in NAMES_OK:
            hits.append(bare)    # a named thing, place or person can be shown
    return hits


def spoken_numbers(s):
    return [m.group(0) for m in DIGIT.finditer(s)] + [m.group(0) for m in SPELLED_BIG.finditer(s)]


def _cue_at(spoken, cue):
    toks = re.findall(r"[a-z0-9']+", str(cue).lower())
    if not toks:
        return -1
    for i in range(len(spoken) - len(toks) + 1):
        if all(spoken[i + j] == t or (len(t) >= 3 and len(spoken[i + j]) >= 3 and (spoken[i + j].startswith(t) or t.startswith(spoken[i + j])))
               for j, t in enumerate(toks)):
            return i
    return -1


def _list_sents(nums, sents, cap=4):
    return '; '.join(f'{i} "{sents[i - 1][:48]}"' for i in nums[:cap]) + (f' and {len(nums) - cap} more' if len(nums) > cap else '')


def explainer_checks(sents, plan, pace, est, seq, constant=False, no_face=False):
    """The no-face explainer rules. -> list of (level, where, message). Picture-ability is an ERROR when constant is on."""
    out = []
    add = lambda lvl, where, msg: out.append((lvl, where, msg))
    bar = EXPLAINER_BAR
    if not sents:
        sents = []
    n = len(sents)
    ask_i = n if n and ASK_LINE.search(sents[-1]) else None            # 1-based index of the ask, when the last line asks
    body = [i for i in range(1, n + 1) if i != ask_i and not ENUM.fullmatch(sents[i - 1].strip())]
    hits = {i: picture_hits(sents[i - 1]) for i in body}

    # 6. the payoff picture: the last real line before the ask
    payoff_i = None
    for i in (reversed(body) if ask_i or len(body) >= 4 else []):
        if len(words(sents[i - 1])) >= 4:
            payoff_i = i
            break

    # 5. numbers and proof: every spoken number needs something to draw it on
    bare_nums = []
    for i in body:
        if spoken_numbers(sents[i - 1]) and not hits[i] and not ENUM.match(sents[i - 1]):
            bare_nums.append(i)
    if bare_nums:
        add('WARN', bare_nums[0], f'a spoken number with nothing to draw it on ({_list_sents(bare_nums, sents)}): pair it with a thing you can show '
            '(30 orders on a counter, 4 hours on a clock), or put it on screen and say what it means')
    if no_face:
        extra = sum(len(spoken_numbers(s)) for s in sents) - len(seq)
        if extra > bar['spoken_numbers']:
            add('WARN', 'script', f'{extra} numbers spoken in a no-face explainer: keep {bar["spoken_numbers"]} at most (beyond the list count) '
                'and let the picture carry the rest as on-screen numbers')

    # 1. picture-ability: every sentence gives the animator a thing to show
    abstract = []
    for i in body:
        if len(words(sents[i - 1])) < bar['min_words'] or hits[i]:
            continue
        if not constant and (i == payoff_i or i in bare_nums):
            continue        # reported once, below or above
        abstract.append(i)
    if abstract:
        vague = sorted({w for i in abstract for w in re.findall(r"[a-z]+", sents[i - 1].lower()) if w in ABSTRACT_WORDS})
        add('ERROR' if constant else 'WARN', abstract[0],
            f'{len(abstract)} sentence(s) with nothing to draw ({_list_sents(abstract, sents)})'
            + (f'; vague words: {", ".join(vague[:6])}' if vague else '')
            + '. Write each as a picture plus a point: a thing, a person doing something, or a number you can count on screen'
            + ('' if constant else ' (an error for a constant-motion reel)'))

    if payoff_i and not hits[payoff_i] and len(words(sents[payoff_i - 1])) >= 4:
        add('WARN', payoff_i,
            f'the closing line{" before the ask" if ask_i else ""} is abstract ("{sents[payoff_i - 1][:60]}"): end on a picture, a result, a before and after, '
            'or a counted total the frame can land on')

    # 2. change rate: a new idea (a new picture) about every 1 to 1.5 s
    # An idea is a clause (between commas, colons and semicolons) that brings in a new drawable thing; a clause with two
    # or more counts as two pictures, one with none still moves the caption, so it counts as one.
    units = []          # (sentence number, words, ideas)
    for i, s in enumerate(sents, 1):
        for chunk in re.split(r'[,;:]\s+|\s+-\s+', s):
            k = len(words(chunk))
            if k:
                units.append((i, k, max(1, min(2, len(set(picture_hits(chunk)))))))
    held = sorted({i for i, k, d in units if k / pace / d > bar['long_idea_s']})
    if held:
        add('WARN', held[0], f'one picture held over {bar["long_idea_s"]:.0f} s with no new idea ({_list_sents(held, sents)}): break the line at '
            'the next picture, so the frame can change about every 1 to 1.5 s')
    ideas = sum(d for _, _, d in units)
    beats = (plan or {}).get('beats') or [] if isinstance(plan, dict) else []
    if beats:
        spoken = re.findall(r"[a-z0-9']+", ' '.join(sents).lower())
        starts = []          # (word index where each unit starts, in the same tokens the cues use; its ideas)
        pos = 0
        for s in sents:
            for chunk in re.split(r'[,;:]\s+|\s+-\s+', s):
                k = len(re.findall(r"[a-z0-9']+", chunk.lower()))
                if k:
                    starts.append((pos, max(1, min(2, len(set(picture_hits(chunk)))))))
                    pos += k
        cues = []
        for b in beats:
            c = b.get('cue')
            c = [] if not c else c if isinstance(c, list) else [c]
            cues.append([x for x in (_cue_at(spoken, q) for q in c) if x >= 0] if spoken else [])
        long_beats = []
        total_cues = 0
        for bi, b in enumerate(beats):
            raw = b.get('cue')
            nc = len(cues[bi]) or (len(raw) if isinstance(raw, list) else 1 if raw else 0)
            total_cues += max(nc, 1)
            if spoken and cues[bi]:
                at = min(cues[bi])
                later = [min(c) for c in cues[bi + 1:] if c and min(c) > at]
                end = later[0] if later else len(spoken)
                span = end - at
                changes = max(len(cues[bi]), sum(d for p, d in starts if at <= p < end))
            else:
                try:
                    span = int(b.get('words', 0) or 0)
                except (TypeError, ValueError):
                    span = 0
                changes = max(nc, 1)
            if span and span / pace / max(changes, 1) > bar['long_idea_s']:
                long_beats.append(f'beat {b.get("id", bi + 1)} ({span / pace:.0f} s, {changes} change{"s" if changes != 1 else ""})')
        if long_beats:
            add('WARN', 'plan', f'beats that hold one picture over {bar["long_idea_s"]:.0f} s: {", ".join(long_beats[:5])}. Give a long beat two or three '
                'cues (a list of spoken words, one per picture change) or split it')
        ideas = max(ideas, total_cues)
    if ideas and est and sum(k for _, k, _ in units) >= bar['gap_min_words'] and est / ideas > bar['avg_gap_s']:
        add('WARN', 'script', f'about {est / ideas:.1f} s between ideas on average ({ideas} ideas in about {est:.0f} s): the explainer bar is a new '
            'picture every 1 to 1.5 s. Shorter lines, one picture each, or more cues in the plan')

    # 3. one idea per sentence, at caption pace (6 to 14 words is the sweet spot)
    run = []
    for i, s in enumerate(sents, 1):
        if len(words(s)) > bar['caption_long']:
            run.append(i)
            if len(run) == bar['caption_run']:
                add('WARN', run[0], f'{bar["caption_run"]} long lines in a row (sentences {run[0]} to {i}, each over {bar["caption_long"]} words): the caption '
                    'cannot keep up. Most lines should be 6 to 14 words')
        else:
            run = []
    joined = []
    for i in body:
        s = sents[i - 1]
        if len(words(s)) < bar['two_ideas_min']:
            continue
        for m in TWO_IDEAS.finditer(s):
            v = m.group(1).lower()
            left, right = len(words(s[:m.start()])), len(words(s[m.end(1):])) + 1
            if s[:m.start()].count(',') >= 2:
                continue     # "You record, it cuts, it writes, and it builds": a spoken list, one picture per item
            if left >= 5 and right >= 3 and (v in AUX_VERBS or _forms(v) & PICTURE['action'] or re.search(r'[a-z]{3}ed$', v)):
                joined.append(i)
                break
    if joined:
        add('WARN', joined[0], f'two ideas joined by "and" ({_list_sents(joined, sents)}): split it, one picture per line')

    # 4. show, do not say: the voice carries the point; the picture shows itself
    for i, s in enumerate(sents, 1):
        m = SCREEN_TALK.search(s) or SCREEN_READ.search(s)
        if m:
            add('WARN', i, f'"{m.group(0)}" describes or reads the screen: the viewer already sees it. Say the point the picture proves instead')
    return out


# =====================================================================================================================
# Re-hook, peak map and novelty checks (owner 2026-12-07, from the "modern story arc" and "illusion of novelty" reels).
# A viewer decides in the first seconds and keeps deciding: something new (a question, a number, a contrast, a reveal, a payoff)
# should land about every 8 seconds, with no flat middle. Deterministic word lists and arithmetic, no model.
# =====================================================================================================================
REHOOK_WORDS = re.compile(r"\b(?:but|yet|instead|except|actually|nobody|no one|never|only|here(?:'s| is)|turns? out|the catch|the trick|the secret|"
                          r"the reason|wrong|myth|truth|mistake|stop|warning|careful|surprising|surprise|new|just (?:launched|released|changed)|now|finally|"
                          r"first|second|third|fourth|last|next|then|here's why|why)\b", re.I)
SOURCE_REF = re.compile(r"(?:https?://|www\.|\b[a-z0-9-]+\.(?:com|org|net|gov|edu|io|ai|co|ca|uk|app|dev)\b)", re.I)


def rehook_checks(sents, plan, pace):
    """Flat stretches (no new thing for about 8 s), the optional peak map and the novelty steps. WARN only: a check is information."""
    out = []
    add = lambda lvl, where, msg: out.append((lvl, where, msg))
    if not sents:
        return out
    beats = (plan or {}).get('beats') or [] if isinstance(plan, dict) else []
    beat_roles = {'tease', 'lean', 'snapback', 'item', 'payoff', 'setup'}
    t = 0.0
    last_hook_t, last_hook_i = 0.0, 0
    flat_runs = []
    for i, s in enumerate(sents, 1):
        w = len(words(s))
        hook = ('?' in s) or bool(re.search(r"\d", s)) or bool(SPELLED_BIG.search(s)) or bool(REHOOK_WORDS.search(s)) or bool(TEASE_HEAD.search(s))
        if hook:
            gap = t - last_hook_t
            if gap > 10.0:
                flat_runs.append((last_hook_i, i, gap))
            last_hook_t, last_hook_i = t, i
        t += w / pace
    end_gap = t - last_hook_t
    if end_gap > 10.0 and len(sents) > 4:
        flat_runs.append((last_hook_i, len(sents), end_gap))
    for a, b, gap in flat_runs[:3]:
        add('WARN', max(a, 1), f'about {gap:.0f} s from sentence {a} to {b} with nothing new (no question, number, contrast or reveal): re-hook about every 8 s so the middle never goes flat')
    if beats and not any(str(b.get('role')) in beat_roles for b in beats[1:]):
        add('WARN', 'plan', 'the outline has no beat after the hook that opens or pays off something: add a re-hook beat')

    # the optional peak map: [{"at_s": 0, "level": 70, "what": "..."}], the 70 at the start, the 90 by 10 s, a peak every 8 s or less
    peaks = (plan or {}).get('peaks') if isinstance(plan, dict) else None
    if isinstance(plan, dict) and peaks is None and beats:
        add('INFO', 'plan', 'no peak map in the outline: add "peaks": [{"at_s", "level", "what"}] (the 70 in the first 5 s, the 90 by 10 s, a peak at least every 8 s, no middle climax)')
    elif isinstance(peaks, list) and peaks:
        try:
            pk = sorted(((float(p.get('at_s', 0)), float(p.get('level', 0)), str(p.get('what', ''))) for p in peaks))
        except (TypeError, ValueError):
            pk = []
            add('WARN', 'plan', 'peaks must be a list of {"at_s": seconds, "level": 0 to 100, "what": "..."}')
        if pk:
            if pk[0][0] > 5 or pk[0][1] < 70:
                add('WARN', 'plan', f'the first peak is at {pk[0][0]:.0f} s, level {pk[0][1]:.0f}: start at about 70 inside the first 5 s (a story already under way)')
            if not any(l >= 90 and a <= 10 for a, l, _ in pk):
                add('WARN', 'plan', 'no 90 peak by 10 s: spike with a contrast, a contrarian line or a shocking number inside the first 5 to 10 s')
            for (a1, _, _), (a2, _, _) in zip(pk, pk[1:]):
                if a2 - a1 > 8.5:
                    add('WARN', 'plan', f'no peak between {a1:.0f} s and {a2:.0f} s: re-hook inside 8 s')
                    break
            total = len(' '.join(sents).split()) / pace
            if pk[-1][0] < total - 9:
                add('WARN', 'plan', f'the last peak is at {pk[-1][0]:.0f} s of about {total:.0f} s: keep a peak in the last 8 s, not a flat ending')
            mid = [p for p in pk if 0.35 * total < p[0] < 0.65 * total]
            top = max(pk, key=lambda p: p[1])
            if mid and top in mid and top[1] > 95:
                add('WARN', 'plan', 'the highest peak sits in the middle: stack smaller peaks instead of one middle climax')

    # the novelty steps: reveal, contrast, urgency, proof (the proof needs a reference: its source address or domain)
    nov = (plan or {}).get('novelty') if isinstance(plan, dict) else None
    news = isinstance(plan, dict) and str(plan.get('type', plan.get('angle', ''))).lower() in ('news', 'repo', 'demo', 'warning')
    if isinstance(nov, dict):
        for k in ('reveal', 'contrast', 'urgency', 'proof'):
            if not str(nov.get(k, '')).strip():
                add('WARN', 'plan', f'novelty.{k} is empty: a reel needs a new reveal, a contrast with what people believe, a clock and a proof')
        pr = str(nov.get('proof', ''))
        if pr.strip() and not SOURCE_REF.search(pr) and not str(nov.get('source', '')).strip():
            add('WARN', 'plan', 'novelty.proof names no reference: give the source address (the official page, or someone credible posting about it)')
    elif news:
        add('WARN', 'plan', 'no "novelty" block: write the four steps (reveal, contrast, urgency, proof) and give the proof a source address')
    return out


def selftest():
    bad = ("Built an app with AI? Six legal traps can hit before your first sale. One fix costs $6.\n"
           "One. Kids. Collect a child's data without a parent's OK and the FTC can seek $53,088 per violation under COPPA, the rules on kids data that apply once you know they are under thirteen years old.\n"
           "Two. Email. No opt-out?\n"
           "Three. Open My GPTs, then Migrate to plugin, then check the API tokens and the webhook settings.\n"
           "Four. Fonts.\n"
           "Here's the fix. Do it all.\n")
    r, n, _ = lint(bad)
    msgs = ' | '.join(m for _, _, m in r)
    assert any('announces 6' in m for _, _, m in r), msgs
    assert any('too long to say' in m for _, _, m in r), msgs
    assert any('menu path' in m for _, _, m in r), msgs
    assert any('unexplained jargon' in m for _, _, m in r), msgs
    unannounced = "You can fix this. One. Wash it. Two. Dry it. Three. Fold it. Done."
    r, _, _ = lint(unannounced)
    assert any('never announced' in m for _, _, m in r), r
    good = ("Three things a shop owner should check before an AI pays at their store. Here is the first.\n"
            "One. The AI never sees the real card number, it uses a stand-in number. So the number on your receipt will not match the customer's card, and that is normal.\n"
            "Two. A payment that shows as approved is not an order yet. Wait for your own shop's confirmation before you pack the box.\n"
            "Three. If a customer agrees to a repeat plan, you may keep their payment details and charge again on the dates they agreed to. Write those dates down in plain words.\n"
            "That is the check: stand-in numbers, your own confirmation, and plain dates. Save this before a customer asks.")
    r, n, _ = lint(good, seconds=45)
    errs = [m for lvl, _, m in r if lvl == 'ERROR']
    assert not errs, errs
    plan = {'viewer': 'a shop owner', 'promise': 'three checks', 'announced_count': 3, 'beats': [
        {'id': 1, 'role': 'context', 'opens': ['checks']}, {'id': 2, 'role': 'item', 'so_what': 'receipt will not match'},
        {'id': 3, 'role': 'item', 'so_what': ''}, {'id': 4, 'role': 'item', 'so_what': 'write dates'}, {'id': 5, 'role': 'payoff'}]}
    r, _, _ = lint(good, plan=plan)
    msgs = [m for lvl, _, m in r if lvl == 'ERROR']
    assert any('no later beat closes' in m for m in msgs) and any('no so-what' in m for m in msgs), msgs
    # the keyword CTA: the last sentence has to say reel.json cta.keyword; no keyword, no check
    ends = "Three checks before launch. Do them in this order, every time.\nComment BAKE and I'll send you the whole setup."
    assert not [m for _, _, m in lint(ends, cta_keyword='bake')[0] if 'cta.keyword' in m]
    miss = [m for _, _, m in lint(ends, cta_keyword='LINK')[0] if 'cta.keyword' in m]
    assert miss and '"LINK"' in miss[0], miss
    assert not [m for _, _, m in lint(ends)[0] if 'cta.keyword' in m]
    assert [m for _, _, m in lint("Comment BAKE for the setup. Then wait.", cta_keyword='BAKE')[0] if 'cta.keyword' in m], 'keyword said early only'
    assert [m for _, _, m in lint("Say BAKERY loudly.", cta_keyword='BAKE')[0] if 'cta.keyword' in m], 'BAKERY is not BAKE'
    bills = ("Here are the three bills a shop owner should know before Friday. The third one catches most owners.\n"
             "One. The first bill is the card fee you already pay each month.\n"
             "Two. The second bill is the software you keep and never open.\n"
             "Three. The third bill is the one that arrives when the trial ends.\n"
             "Save this before you pay the next one.")
    errs = [m for lvl, _, m in lint(bills)[0] if lvl == 'ERROR']
    assert not errs, errs
    late = ("You can fix the till before Friday if you follow these steps.\n"
            "One. Count the cash drawer before you leave the shop tonight.\n"
            "Two. Match every card slip to the day's sales total tonight.\n"
            "Three. Write the gap down so Monday starts clean and short.\n"
            "Four. Tell the closer what you found before they lock up.\n"
            "Five. Leave the note where the opener will see it first thing.\n"
            "Six. Check the lock twice on your way out the door tonight.\n"
            "After that the book is closed. Once you lock up, sign the sheet.")
    late_msgs = [m for _, _, m in lint(late)[0] if 'new name' in m]
    assert not any(w in ' '.join(late_msgs) for w in ('After', 'Once', 'Sign', 'PDFs')), late_msgs
    acronym = late + "\nGrab the certificate PDFs before the window closes on you."
    assert not any('PDFs' in m for _, _, m in lint(acronym)[0]), [m for _, _, m in lint(acronym)[0] if 'PDFs' in m]
    bait = "This is a real cost for your shop this week and you should hear it now.\nWatch till the end."
    assert any(lvl == 'ERROR' and 'bait' in m for lvl, _, m in lint(bait)[0]), lint(bait)[0]
    snap = "The catch?\nYou save the certificates before the old site closes in December.\nThen send this to the person who keeps asking."
    assert not any(lvl == 'ERROR' and 'snapback' in m for lvl, _, m in lint(snap)[0]), lint(snap)[0]
    nxt = "You will want the rest of this before Friday.\nI will show the fix in the next episode.\nSave this."
    assert any('named episode' in m for lvl, _, m in lint(nxt)[0] if lvl == 'ERROR'), lint(nxt)[0]
    named = "# Next: Shop Checks episode 3\nYou will want the rest of this before Friday.\nI will show the fix in the next episode.\nSave this."
    assert not any(lvl == 'ERROR' and 'named episode' in m for lvl, _, m in lint(named)[0]), lint(named)[0]
    plan = {'viewer': 'a shop owner', 'promise': 'know the one lock that matters', 'announced_count': 0,
            'beats': [{'id': 1, 'role': 'context', 'says': 'x', 'visual': 'a lock slams shut', 'cue': 'lock', 'words': 8},
                      {'id': 2, 'role': 'payoff', 'says': 'y', 'visual': '', 'cue': 'banana', 'words': 8}]}
    pr = lint("Your shop has one lock that matters.\nCheck it every night before you leave.", plan)[0]
    assert any('never says it' in m for lvl, _, m in pr if lvl == 'ERROR'), pr
    assert any('no "visual"' in m for _, _, m in pr), pr
    assert not any('beat 1' == str(w) for _, w, _ in pr), pr
    nov = {'viewer': 'v', 'promise': 'p', 'beats': [{'id': 1, 'role': 'context', 'says': 'x', 'words': 8}, {'id': 2, 'role': 'payoff', 'says': 'y', 'words': 8}]}
    assert any(lvl == 'WARN' and 'sees' in m for lvl, _, m in lint("Your shop has one lock that matters.\nCheck it every night.", nov)[0])
    assert any(lvl == 'ERROR' and 'sees' in m for lvl, _, m in lint("Your shop has one lock that matters.\nCheck it every night.", nov, visuals_required=True)[0])
    greet = "Hey everyone, today I want to talk about locks.\nThey matter a lot to every shop owner who opens late at night."
    assert any(lvl == 'ERROR' and 'greeting' in m for lvl, _, m in lint(greet)[0]), lint(greet)[0]
    flat = "Every key on your phone is smaller than your thumb. So how do you hit the right letter?\nThe phone guesses what you mean."
    assert not any('first 10 s' in m or 'greeting' in m for _, _, m in lint(flat)[0]), lint(flat)[0]
    kw = "Three checks before you open.\nComment BAKE and I will send the list."
    assert any(lvl == 'ERROR' and 'tested keyword' in m for lvl, _, m in lint(kw, tested_keywords=['KIT'])[0])
    assert not any('tested keyword' in m for lvl, _, m in lint(kw, tested_keywords=['BAKE', 'KIT'])[0] if lvl == 'ERROR')
    explainer_selftest()
    print('scriptlint selftest: ok')


EXPLAINER_GOOD = (
    "Your phone keyboard has keys smaller than your thumb. So how do you hit the right letter?\n"
    "The phone cheats. Every time you tap, it guesses the next letter before your finger lands.\n"
    "Then it quietly makes the likely keys bigger. You never see the button grow.\n"
    "Type the letter T, and the H key swells under your thumb.\n"
    "Type T, H, and now the E key is the giant on the board.\n"
    "Miss by a few pixels, and it still picks the letter you meant.\n"
    "That is why a fast typist on a phone hits the right key nine times out of ten.\n"
    "Your thumb is not getting better. The keyboard is moving under it.\n"
    "Save this and watch your keyboard the next time you text.")
EXPLAINER_ABSTRACT = (
    "Quality matters more than most people think. Here is why.\n"
    "It is important to think about quality every single day if you want to see real long term success in what you do and how you approach it.\n"
    "Success is not about luck, it is about having the right mindset and the right approach and the right strategy that you can believe in.\n"
    "When you focus on value and you understand the process, the results take care of themselves and the growth becomes something real.\n"
    "As you can see on screen, the difference is clear and it really matters.\n"
    "In the end it went 3 better and 12 more than it was, and 40 higher, and 7 again.\n"
    "In the end it is all about the journey and the potential that it has for you.\n"
    "Follow for more.")
EXPLAINER_RULES = ('nothing to draw (', 'closing line before the ask is abstract', 'held over', 'between ideas on average', 'long lines in a row',
                   'joined by "and"', 'describes or reads the screen', 'nothing to draw it on')


def explainer_selftest():
    for constant in (False, True):
        r = lint(EXPLAINER_GOOD, visuals_required=constant, explainer=True)[0]
        assert not [x for x in r if x[0] != 'INFO'], r           # a picture-led script passes clean
    r = lint(EXPLAINER_ABSTRACT)[0]
    msgs = ' | '.join(m for _, _, m in r)
    for rule in EXPLAINER_RULES:
        assert rule in msgs, (rule, msgs)
    assert not any(lvl == 'ERROR' and 'nothing to draw (' in m for lvl, _, m in r), 'warn by default'
    r = lint(EXPLAINER_ABSTRACT, visuals_required=True)[0]
    assert any(lvl == 'ERROR' and 'nothing to draw (' in m for lvl, _, m in r), 'error for a constant-motion reel'
    assert any('in a no-face explainer' in m for _, _, m in r) and not any('more than four is hard to hold' in m for _, _, m in r), r
    r = lint(EXPLAINER_ABSTRACT, explainer=False)[0]
    assert not any(rule in m for rule in EXPLAINER_RULES for _, _, m in r), 'a talking head skips the picture rules'
    # short connective lines and the ask are never flagged; a year or a counted unit is a picture
    assert picture_hits('Summer, 1940.') and picture_hits('It took 20 minutes.') and not picture_hits('It went 3 better.')
    short = "So here is the thing. It works. Comment KIT and I will send you the whole thing right now."
    assert not any('nothing to draw (' in m for _, _, m in lint(short, visuals_required=True)[0])
    # a plan whose long beats have one cue each holds one picture too long
    plan = {'viewer': 'v', 'promise': 'p', 'beats': [
        {'id': 1, 'role': 'context', 'visual': 'a thumb over a keyboard', 'cue': 'keyboard', 'words': 30},
        {'id': 2, 'role': 'payoff', 'visual': 'the keys swell', 'cue': ['bigger', 'swells', 'giant'], 'words': 30}]}
    r = lint('', plan)[0]
    assert any('beat 1 (' in m for _, _, m in r if 'hold one picture' in m) and not any('beat 2 (' in m for _, _, m in r if 'hold one picture' in m), r


def main():
    a = sys.argv[1:]
    if '--selftest' in a:
        return selftest()
    if '--hash' in a:
        from kitcore import spoken_hash
        h = spoken_hash(Path(a[0]) / 'script.txt' if not a[0].startswith('--') else '')
        sys.exit('scriptlint: no script.txt') if not h else print(h)
        return
    if not a or a[0].startswith('--'):
        sys.exit(__doc__)
    if '--sync-plan' in a:
        import scriptplansync
        sys.exit(scriptplansync.main([a[0]]))
    reel = Path(a[0])
    f = reel / 'script.txt'
    plan_only = not f.exists() and (reel / 'script-plan.json').exists()   # /script-plan checks the outline before any draft exists
    if not f.exists() and not plan_only:
        sys.exit(f'scriptlint: no script.txt in {reel}')
    seconds = float(a[a.index('--seconds') + 1]) if '--seconds' in a else 45
    root = find_root(reel)
    pace, pace_src = pace_for(root)
    extra = []
    if root and (root / 'brand' / 'jargon.md').exists():
        jt = (root / 'brand' / 'jargon.md').read_text()
        jt = jt.split('## Terms', 1)[1] if '## Terms' in jt else jt          # the starter's explanation sits above "## Terms"
        extra = [l.split('|')[0].strip(' -*`').lower() for l in jt.splitlines() if l.strip() and not l.startswith(('#', '`'))]
        extra = [t for t in extra if 1 < len(t) < 40]
    plan = None
    pf = reel / 'script-plan.json'
    if pf.exists():
        try:
            plan = json.loads(pf.read_text())
        except Exception as e:
            sys.exit(f'scriptlint: script-plan.json is not valid JSON: {e}')
    cta_kw = None
    series = None
    tested = None
    try:
        cfg = json.loads((reel / 'reel.json').read_text(encoding='utf-8')) or {}
        cta = cfg.get('cta')
        cta_kw = cta.get('keyword') if isinstance(cta, dict) else None
        series = cfg.get('series')
    except Exception:
        cfg = {}   # no reel.json, or one that is not valid JSON yet: no keyword check
    if root and (root / 'brand' / 'brand.json').exists():
        try:
            brand = json.loads((root / 'brand' / 'brand.json').read_text(encoding='utf-8'))
            cta = brand.get('cta') if isinstance(brand.get('cta'), dict) else {}
            tested = [str(k) for k in (cta.get('tested_keywords') or [])]
            for item in cta.get('keywords') or []:
                word = item.get('word') if isinstance(item, dict) else item
                if str(word or '').strip():
                    tested.append(str(word).strip())
        except Exception:
            tested = None
    raw = '' if plan_only else f.read_text()
    constant = str(cfg.get('motion', '')).lower() == 'constant'
    if root and (root / 'brand' / 'brand.json').exists():
        try:
            constant = constant or str(((json.loads((root / 'brand' / 'brand.json').read_text(encoding='utf-8')).get('qa')) or {}).get('motion', '')).lower() == 'constant'
        except Exception:
            pass
    # a talking head carries the frame with a face, so the picture rules are off; a reel with no presenter is a no-face explainer
    style = str(cfg.get('style', '')).lower()
    explainer = False if style == 'talking' else True if (constant or cfg.get('presenter') is False) else None
    res, nwords, est = lint(raw, plan, extra, seconds, pace, cta_kw, tested, series, constant, explainer)
    if plan_only:
        res = [r for r in res if r[1] != 'script']
    errs = [r for r in res if r[0] == 'ERROR']
    if '--json' in a:
        print(json.dumps({'words': nwords, 'seconds': round(est, 1), 'pace': pace, 'errors': len(errs), 'findings': res}, indent=1))
    lines = [f'# Script lint: {reel.name}', '',
             f'{nwords} words, about {est:.0f} s at {pace} words a second ({pace_src}); brief {seconds:.0f} s. {len(errs)} error(s), {sum(1 for r in res if r[0] == "WARN")} warning(s).', '']
    for lvl in ('ERROR', 'WARN', 'INFO'):
        for _, where, msg in [r for r in res if r[0] == lvl]:
            lines.append(f'- **{lvl}** ({"sentence " if isinstance(where, int) else ""}{where}): {msg}')
    if not res:
        lines.append('Clean.')
    lines += ['', 'ERROR must be fixed before the script is shown. Answer each WARN in one line (fix it, or why it is fine). Then run the fact check (/reel-factcheck).']
    (reel / 'build').mkdir(exist_ok=True)
    (reel / 'build' / 'script-lint.md').write_text('\n'.join(lines) + '\n')
    if '--json' not in a:
        print('\n'.join(lines))
    sys.exit(1 if errs else 0)


if __name__ == '__main__':
    main()
