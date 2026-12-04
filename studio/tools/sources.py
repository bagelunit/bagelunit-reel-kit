#!/usr/bin/env python3
"""Topic research evidence: the sources a reel's claims stand on, checked by code before the script is written and after.

  python3 tools/sources.py <reel> init                 write an empty reels/<slug>/sources.json (never over one that exists)
  python3 tools/sources.py <reel> [check] [--stale-days 3] [--today yyyy-mm-dd] [--facts path] [--json]
  python3 tools/sources.py <reel> pack                 write reels/<slug>/evidence-pack.md for /script-plan
  python3 tools/sources.py <reel> promote [--facts path]
                                                       propose the verified entries as brand/facts.md rows (never edits facts.md)
  python3 tools/sources.py <reel> render               write reels/<slug>/sources.md from sources.json
  python3 tools/sources.py schema                      print the JSON schema of sources.json

<reel> is a reel folder (reels/<slug>, or the slug). The evidence file is reels/<slug>/sources.json, written by /script-research:
{ "version": 1, "topic": "...", "angle": "...", "questions": ["what the viewer asks", ...],
  "not_claims": [{"text": "Sam", "why": "the viewer in the story, not a product"}], "stale_days": 3,
  "entries": [ { "id": "S1", "claim": "exact wording to use", "kind": "number|quote|event|feature|price|definition",
                 "value": "48,000", "source_url": "https://...", "source_title": "...", "publisher": "...",
                 "date_published": "yyyy-mm-dd", "date_read": "yyyy-mm-dd",
                 "exact_text": "the passage the claim rests on, verbatim, at most 25 words",
                 "second_source": "https://... (for a number)", "volatile": false,
                 "status": "draft|verified|rejected", "role": "hook|item|payoff|caption|screen", "notes": "..." } ] }

  check    No network, no keys. Validates the file and, when script.txt exists, maps the script to it:
           - every entry: an id (unique), a claim, a known kind and status; a verified entry needs source_url, date_read and
             exact_text; a number or price needs a URL (error) and a second source (warning); exact_text over 25 words is an
             error at any status (copyright: quote the passage, never copy the page); a volatile claim (stars, prices, rankings,
             release status) read more than --stale-days days ago (default 3, or "stale_days" in the file) is an error: read it again;
           - every spoken number, price, date (a month or a year), named product and superlative in script.txt must map to a
             verified entry or to a cleared row in brand/facts.md (a row with a source and a cleared date); an unmapped one is an
             error, reported with its sentence. A superlative ("the best", "the only", "fastest", "#1") is an error when its
             sentence also names a product or gives a number, and a warning elsewhere (it may be advice);
           - overreach: a sentence that rests on an entry but uses an absolute word the entry does not (first, only, best, all,
             never, always, every, guaranteed, proven, #1) is an error; a hedge the entry has and the sentence dropped ("up to",
             "about", "most", "can") is a warning;
           - a {{needs cleared fact}} left in the script is an error.
           It also writes sources.md. It cannot tell whether a page is TRUE: /script-research reads the sources, and
           /reel-factcheck reads them again, fresh. Exit 1 on errors.
  pack     Writes evidence-pack.md: the verified claims grouped by role (hook proof, items, payoff, caption or screen only, not
           placed), each with the exact wording to use, plus the viewer questions and the angle questions. /script-plan reads it.
  promote  Prints the verified, current entries as rows ready to paste into brand/facts.md and writes build/facts-proposed.md.
           The "Cleared" cell is left empty on purpose: the owner clears a row by writing the date. brand/facts.md is never edited.
"""
import json, re, sys
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlparse

from kitcore import resolve_reel, Flags, brand_of, fail
import facts as F

TOOL = 'sources'
FILE = 'sources.json'
KINDS = ('number', 'quote', 'event', 'feature', 'price', 'definition')
NUMBER_KINDS = ('number', 'price')
STATUSES = ('draft', 'verified', 'rejected')
# the plan's roles (script-plan) are accepted too and folded into the pack's groups
ROLE_GROUP = {
    'hook': 'hook', 'context': 'hook', 'lean': 'hook', 'snapback': 'hook', 'setup': 'hook',
    'item': 'item',
    'payoff': 'payoff', 'ask': 'payoff',
    'caption': 'aside', 'screen': 'aside',
}
GROUPS = [('hook', 'Hook proof (context, lean, snapback)'), ('item', 'Items'), ('payoff', 'Payoff'),
          ('aside', 'Caption or screen only (too precise for the voice)'), ('none', 'Not placed yet (give each a role)')]
QUOTE_MAX_WORDS = 25
STALE_DAYS = 3
FIELDS = {'id', 'claim', 'kind', 'value', 'source_url', 'source_title', 'publisher', 'date_published', 'date_read',
          'exact_text', 'second_source', 'volatile', 'status', 'notes', 'role', 'beat'}
TOP_FIELDS = {'version', 'reel', 'topic', 'angle', 'questions', 'not_claims', 'stale_days', 'entries', 'updated'}

SCHEMA = {
    '$schema': 'https://json-schema.org/draft/2020-12/schema',
    'title': 'BagelUnit Reel Kit: a reel\'s evidence file (reels/<slug>/sources.json)',
    'type': 'object',
    'required': ['entries'],
    'properties': {
        'version': {'const': 1},
        'reel': {'type': 'string', 'description': 'the reel slug'},
        'topic': {'type': 'string'},
        'angle': {'type': 'string'},
        'questions': {'type': 'array', 'items': {'type': 'string'}, 'description': 'the viewer questions the research answers'},
        'not_claims': {'type': 'array', 'description': 'words in the script that look like names or claims but are not (a person in a story)',
                       'items': {'oneOf': [{'type': 'string'},
                                           {'type': 'object', 'required': ['text'], 'properties': {'text': {'type': 'string'}, 'why': {'type': 'string'}}}]}},
        'stale_days': {'type': 'integer', 'minimum': 0, 'description': 'how old a volatile claim may be (default 3)'},
        'entries': {'type': 'array', 'items': {
            'type': 'object',
            'required': ['id', 'claim', 'kind', 'status'],
            'properties': {
                'id': {'type': 'string', 'description': 'S1, S2 ...; unique in the file'},
                'claim': {'type': 'string', 'description': 'the exact wording the reel may use'},
                'kind': {'enum': list(KINDS)},
                'value': {'type': ['string', 'number'], 'description': 'the number or fact itself; required for a number or price'},
                'source_url': {'type': 'string', 'description': 'http(s) URL of the page read, or brand/facts.md for the brand\'s own cleared row'},
                'source_title': {'type': 'string'},
                'publisher': {'type': 'string'},
                'date_published': {'type': 'string', 'pattern': r'^\d{4}-\d{2}-\d{2}$'},
                'date_read': {'type': 'string', 'pattern': r'^\d{4}-\d{2}-\d{2}$'},
                'exact_text': {'type': 'string', 'description': f'the passage the claim rests on, verbatim, at most {QUOTE_MAX_WORDS} words'},
                'second_source': {'type': 'string', 'description': 'a second, independent URL (expected for a number or price)'},
                'volatile': {'type': 'boolean', 'description': 'true for stars, prices, rankings, release status: these go stale'},
                'status': {'enum': list(STATUSES)},
                'role': {'enum': sorted(ROLE_GROUP)},
                'beat': {'type': 'integer'},
                'notes': {'type': 'string'},
            }}},
    },
}

# absolute words: a sentence may use one only when the entry it rests on says it too
OVERREACH = re.compile(r"\b(first|only|best|all|never|always|every|guarantee[sd]?|guaranteeing|proven|proves?|number one)\b|#1(?!\d)", re.I)
# superlatives: claims about the world, so they must rest on a source
SUPERLATIVE = re.compile(r"\b(the only|the first|the best|the worst|number one|best|worst|[a-z]{3,}est)\b|#1(?!\d)", re.I)
NOT_SUPERLATIVE = set(
    'interest interests test rest west honest suggest request forest guest chest nest contest protest invest harvest manifest '
    'modest digest quest earnest arrest attest crest jest lest vest zest priest pest tempest unrest conquest inquest behest '
    'midwest bequest infest detest'.split())
HEDGES = ('up to', 'about', 'around', 'nearly', 'almost', 'roughly', 'approximately', 'at least', 'more than', 'less than',
          'may', 'can', 'some', 'most', 'many', 'often', 'usually', 'typically', 'estimated', 'reportedly', 'over')
VOLATILE_HINT = re.compile(r"\b(stars?|rank(?:ed|ing|s)?|leaderboard|downloads?|installs?|users|followers|subscribers|price[sd]?|"
                           r"costs?|per month|a month|/mo|version|latest|beta|preview|waitlist|released?|launch(?:ed|es)?|"
                           r"rolling out|available now|trending)\b", re.I)
MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
DATE_RE = re.compile(r"\b(January|February|March|April|May|June|July|August|September|October|November|December)"
                     r"(\s+\d{1,2}(?:st|nd|rd|th)?)?(,?\s+(?:19|20)\d\d)?\b")
YEAR_RE = re.compile(r"^(19|20)\d\d$")
NAME_TOKEN = re.compile(r"[A-Za-z][A-Za-z0-9]*(?:[.'\-][A-Za-z0-9]+)*")
NAME_STOP = set(m.capitalize() for m in MONTHS) | {
    'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'I', "I'm", "I'll", "I've", "I'd", 'OK', 'Okay',
    'AI', 'DM', 'DMs', 'PDF', 'URL', 'CTA', 'FAQ', 'TV', 'PS', 'PM', 'AM', 'Mr', 'Mrs', 'Ms', 'Dr', 'ASAP', 'FYI', 'DIY', 'Q', 'A',
    'Part', 'Step', 'Tip', 'Save', 'Follow', 'Comment', 'Share', 'Link', 'Bio', 'Here', 'This', 'That', 'Now', 'So', 'And', 'But',
}


def today_from(flags):
    raw = flags.get('today')
    if raw and raw is not True:
        try:
            return datetime.strptime(str(raw), '%Y-%m-%d').date()
        except ValueError:
            fail(TOOL, '--today takes a day like 2026-12-02')
    return date.today()


def parse_day(s):
    try:
        return datetime.strptime(str(s), '%Y-%m-%d').date()
    except (TypeError, ValueError):
        return None


def norm_num(tok):
    return re.sub(r'[\s,]', '', tok.lower())


def numbers_in(text):
    return {norm_num(n.group(0)) for n in F.NUMBER.finditer(text or '')}


def word_count(s):
    return len(re.findall(r"\S+", s or ''))


def host(url):
    try:
        h = urlparse(url).netloc.lower()
    except ValueError:
        return ''
    return h[4:] if h.startswith('www.') else h


def url_ok(url):
    u = str(url or '').strip()
    return bool(re.match(r'^https?://[^\s/]+\.[^\s]+', u)) or u.startswith('brand/facts.md')


def cell(s):
    """A value safe inside a markdown table cell."""
    return str(s if s is not None else '').replace('|', '\\|').replace('\n', ' ').strip()


def sources_path(project):
    return project / FILE


def load(project):
    """(data, findings). data is a dict with an "entries" list, or None when the file is missing or unreadable."""
    p = sources_path(project)
    if not p.exists():
        return None, [('ERROR', 'NO-FILE', FILE, f'no {FILE} in this reel: run /script-research (or  sources.py <reel> init)')]
    try:
        data = json.loads(p.read_text(encoding='utf-8'))
    except ValueError as e:
        return None, [('ERROR', 'BAD-JSON', FILE, f'not valid JSON: {e}')]
    if isinstance(data, list):                         # a bare list of entries is accepted
        data = {'entries': data}
    if not isinstance(data, dict) or not isinstance(data.get('entries', []), list):
        return None, [('ERROR', 'BAD-FILE', FILE, 'the file must be an object with an "entries" list')]
    data.setdefault('entries', [])
    return data, []


def stale_limit(data, flags):
    raw = flags.get('stale-days')
    if raw is not None and raw is not True:
        try:
            return max(0, int(raw))
        except ValueError:
            fail(TOOL, '--stale-days takes a whole number of days')
    v = data.get('stale_days') if data else None
    return v if isinstance(v, int) and v >= 0 else STALE_DAYS


def is_stale(e, today, limit):
    if e.get('volatile') is not True:
        return False
    d = parse_day(e.get('date_read'))
    return bool(d and (today - d).days > limit)


def validate(data, today, limit):
    """Entry-level findings, plus the set of entry ids with an entry-level error."""
    out, bad, seen = [], set(), set()
    for k in data:
        if k not in TOP_FIELDS:
            out.append(('WARN', 'UNKNOWN-FIELD', FILE, f'"{k}" is not a field of the file (typo?)'))
    entries = data.get('entries', [])
    if not entries:
        out.append(('WARN', 'NO-ENTRIES', FILE, 'no entries yet: the script can only use rows already cleared in brand/facts.md'))
    for i, e in enumerate(entries, 1):
        if not isinstance(e, dict):
            out.append(('ERROR', 'BAD-ENTRY', f'entry {i}', 'each entry must be an object'))
            continue
        eid = str(e.get('id') or '').strip()
        where = f'entry {eid or i}'
        status = e.get('status')
        strict = status == 'verified'
        # a rule that blocks a verified entry is only a warning on a draft; a rejected entry is kept for the record
        hard = 'ERROR' if strict else 'WARN'

        def add(level, code, msg, key=eid or f'#{i}', where=where):
            out.append((level, code, where, msg))
            if level == 'ERROR':
                bad.add(key)

        for k in e:
            if k not in FIELDS:
                add('WARN', 'UNKNOWN-FIELD', f'"{k}" is not an entry field (typo? the fields are {", ".join(sorted(FIELDS))})')
        if not eid:
            add('ERROR', 'NO-ID', 'the entry has no id (S1, S2 ...)')
        elif eid in seen:
            add('ERROR', 'DUPLICATE-ID', f'the id {eid} is used twice')
        seen.add(eid)
        claim = str(e.get('claim') or '').strip()
        if not claim:
            add('ERROR', 'NO-CLAIM', 'the entry has no claim (the exact wording the reel may use)')
        kind = e.get('kind')
        if kind not in KINDS:
            add('ERROR', 'BAD-KIND', f'kind "{kind}" is not one of {", ".join(KINDS)}')
        if status not in STATUSES:
            add('ERROR', 'BAD-STATUS', f'status "{status}" is not one of {", ".join(STATUSES)}')
        role = e.get('role')
        if role is not None and role not in ROLE_GROUP:
            add('WARN', 'BAD-ROLE', f'role "{role}" is not one of {", ".join(sorted(ROLE_GROUP))}')
        quote = str(e.get('exact_text') or '')
        n_words = word_count(quote)
        if n_words > QUOTE_MAX_WORDS:      # any status: a long copy of someone's page is never kept
            add('ERROR', 'QUOTE-TOO-LONG', f'exact_text is {n_words} words; keep the passage the claim rests on, at most {QUOTE_MAX_WORDS} words, verbatim')
        if status == 'rejected':
            if not str(e.get('notes') or '').strip():
                add('WARN', 'REJECTED-NO-REASON', 'a rejected entry should say why in notes (so it is not researched again)')
            continue
        if status == 'draft':
            add('WARN', 'DRAFT', f'"{claim[:60]}" is still a draft: verify it or reject it before the script uses it')
        url = str(e.get('source_url') or '').strip()
        if not url:
            if kind in NUMBER_KINDS:
                add(hard, 'NO-URL', f'a {kind} needs the URL of the page it was read on')
            elif strict:
                add('ERROR', 'NO-URL', 'a verified entry needs source_url (a page, or brand/facts.md for a cleared row)')
        elif not url_ok(url):
            add(hard, 'BAD-URL', f'source_url "{url[:60]}" is not an http(s) address or brand/facts.md')
        if not e.get('date_read'):
            add(hard, 'NO-DATE-READ', 'date_read is missing: the day the page was read (yyyy-mm-dd)')
        for f in ('date_read', 'date_published'):
            v = e.get(f)
            if v in (None, ''):
                continue
            d = parse_day(v)
            if not d:
                add(hard, 'BAD-DATE', f'{f} "{v}" is not a yyyy-mm-dd day')
            elif d > today:
                add(hard, 'FUTURE-DATE', f'{f} {v} is after today')
        if strict and not quote.strip():
            add('ERROR', 'NO-QUOTE', 'a verified entry needs exact_text: the passage it rests on, verbatim')
        value = '' if e.get('value') is None else str(e.get('value'))
        if kind in NUMBER_KINDS:
            if not re.search(r'\d', value):
                add(hard, 'NO-VALUE', f'a {kind} needs its value (the number itself)')
            else:
                vnums = numbers_in(value)
                if vnums and not (vnums & numbers_in(claim)) and not any(F.number_is_cleared(v, numbers_in(claim), claim) for v in vnums):
                    add('WARN', 'VALUE-NOT-IN-CLAIM', f'the value {value} is not in the claim wording "{claim[:60]}"')
                if quote and vnums and not (vnums & numbers_in(quote)):
                    add('WARN', 'QUOTE-NO-VALUE', f'the quote does not show the value {value}: is it the passage the number rests on?')
            second = str(e.get('second_source') or '').strip()
            if not second:
                add('WARN', 'NO-SECOND-SOURCE', f'the {kind} "{claim[:50]}" has one source: confirm it on a second, independent page')
            elif not url_ok(second):
                add('WARN', 'BAD-URL', f'second_source "{second[:60]}" is not an http(s) address')
            elif host(second) and host(second) == host(url):
                add('WARN', 'SAME-SITE', 'second_source is on the same site as source_url: it is not independent')
        vol = e.get('volatile')
        if vol is not None and not isinstance(vol, bool):
            add('ERROR', 'BAD-VOLATILE', 'volatile must be true or false')
        if vol is not True and (kind == 'price' or VOLATILE_HINT.search(claim)):
            add('WARN', 'SHOULD-BE-VOLATILE', f'"{claim[:60]}" looks like it goes stale (a price, a count, a rank, a release): set volatile true')
        if strict and is_stale(e, today, limit):
            age = (today - parse_day(e.get('date_read'))).days
            add('ERROR', 'STALE', f'volatile claim "{claim[:60]}" was read {age} days ago (limit {limit}): read the page again and update date_read, value and exact_text')
    return out, bad


def cleared_rows(facts_path):
    if not facts_path.exists():
        return [], False
    rows, _ = F.parse_facts(facts_path.read_text(encoding='utf-8'))
    return [r for r in rows if r['claim'] and r['source'] and r['cleared']], True


def brand_words(project):
    try:
        b = json.loads((brand_of(project) / 'brand' / 'brand.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return ''
    return ' '.join(str(b.get(k) or '') for k in ('name', 'handle', 'company'))


def not_claim_texts(data):
    out = []
    for n in (data or {}).get('not_claims', []) or []:
        t = n.get('text') if isinstance(n, dict) else n
        if t:
            out.append(str(t))
    return out


def has_word(word, blob):
    return re.search(r'(?<![A-Za-z0-9])' + re.escape(word.lower()) + r'(?![A-Za-z0-9])', blob) is not None


def names_in(sentence):
    """Product and company names: capitalised words not at the start of the sentence, and words with an inner capital or a
    digit (ChatGPT, iOS, GPT-5) anywhere. Neighbouring ones are joined (Google Drive). Returns [(name, start, end)]."""
    toks = list(NAME_TOKEN.finditer(sentence))
    found, cur = [], []
    for i, m in enumerate(toks):
        w = m.group(0)
        base = re.sub(r"'s$", '', w)
        inner = bool(re.search(r'[a-z][A-Z]|\d', base)) or (base[:1].islower() and re.search(r'[A-Z]', base) is not None)
        cap = base[:1].isupper()
        first = i == 0 or re.search(r'[:;"(]\s*$', sentence[:m.start()]) is not None
        is_name = (inner or (cap and not first)) and base not in NAME_STOP and not base.isdigit()
        if is_name and cur and sentence[cur[-1].end():m.start()] == ' ':
            cur.append(m)
            continue
        if cur:
            found.append(cur)
        cur = [m] if is_name else []
    if cur:
        found.append(cur)
    return [(' '.join(re.sub(r"'s$", '', x.group(0)) for x in g), g[0].start(), g[-1].end()) for g in found]


def build_index(entries, rows):
    """What the script may rest on: verified entries and cleared facts rows."""
    ver = [e for e in entries if isinstance(e, dict) and e.get('status') == 'verified']
    draft = [e for e in entries if isinstance(e, dict) and e.get('status') == 'draft']
    items = []
    for e in ver:
        text = f"{e.get('claim', '')} {e.get('value', '') if e.get('value') is not None else ''}"
        items.append({'kind': 'entry', 'id': str(e.get('id', '')), 'text': text,
                      'support': f"{text} {e.get('exact_text', '')}".lower(), 'claim': str(e.get('claim', '')),
                      'nums': numbers_in(text)})
    for i, r in enumerate(rows, 1):
        text = f"{r['claim']} {r['notes']}"
        items.append({'kind': 'facts', 'id': f'facts row {i}', 'text': text, 'support': text.lower(), 'claim': r['claim'],
                      'nums': numbers_in(text)})
    date_extra = []                      # a verified entry's publication day backs "in March" or "March 2026"
    for e in ver:
        d = parse_day(e.get('date_published'))
        if d:
            date_extra.append(f'{MONTHS[d.month - 1]} {d.year} {d.day}')
    blob = ' '.join(it['text'] for it in items).lower()
    names_blob = blob + ' ' + ' '.join(f"{e.get('source_title', '')} {e.get('publisher', '')}" for e in ver).lower()
    nums = set().union(*[it['nums'] for it in items]) if items else set()
    draft_nums = {}
    for e in draft:
        for n in numbers_in(f"{e.get('claim', '')} {e.get('value', '')}"):
            draft_nums.setdefault(n, str(e.get('id', '?')))
    return {'items': items, 'blob': blob, 'names_blob': names_blob, 'nums': nums, 'dates_blob': blob + ' ' + ' '.join(date_extra),
            'draft_nums': draft_nums}


def best_item(sentence, sent_nums, items):
    st = F.tokens(sentence)
    best, score = None, 0.0
    for it in items:
        sc = 1.0 if sent_nums & it['nums'] else (len(st & F.tokens(it['text'])) / len(st) if st else 0.0)
        if sc > score or (sc == score and best is not None and best['kind'] == 'facts' and it['kind'] == 'entry'):
            best, score = it, sc
    return best, score


def check_script(project, data, idx, extra_ok):
    """Map the spoken words of script.txt to the evidence. Returns (findings, mapped sentence list)."""
    out, mapped = [], []
    p = project / 'script.txt'
    if not p.exists() or not F.strip_notes(p.read_text(encoding='utf-8')).strip():
        out.append(('SKIP', 'NO-SCRIPT', 'script.txt', 'no script yet: checked the evidence file alone (run check again on the draft)'))
        return out, mapped
    text = F.strip_notes(p.read_text(encoding='utf-8'))
    if re.search(r'\{\{\s*needs cleared fact.*?\}\}', text, re.I):
        out.append(('ERROR', 'NEEDS-FACT', 'script.txt', 'a {{needs cleared fact}} marker is still in the script: find a source or cut the line'))
    ok_blob = (' '.join(extra_ok)).lower()
    for sent in F.sentences(text):
        short = sent if len(sent) <= 120 else sent[:117] + '...'
        names = names_in(sent)
        dates = [m for m in DATE_RE.finditer(sent) if not (m.group(1) == 'May' and not (m.group(2) or m.group(3)))]
        covered = [(a, b) for _, a, b in names] + [(m.start(), m.end()) for m in dates]
        inside = lambda s, e: any(a <= s and e <= b for a, b in covered)   # noqa: E731
        sent_nums, problems = set(), []
        for n in F.NUMBER.finditer(sent):
            if inside(n.start(), n.end()):
                continue
            tok = norm_num(n.group(0))
            sent_nums.add(tok)
            if F.number_is_cleared(tok, idx['nums'], idx['blob']) or has_word(n.group(0).strip(), ok_blob):
                continue
            what = 'year' if YEAR_RE.match(tok) else 'price' if re.match('^[$\u00a3\u20ac]', tok) else 'number'
            hint = f' ({idx["draft_nums"][tok]} has it but is still a draft)' if tok in idx['draft_nums'] else ''
            problems.append(('ERROR', 'DATE-UNMAPPED' if what == 'year' else 'NUMBER-UNMAPPED',
                             f'the {what} "{n.group(0).strip()}" is not in a verified entry or a cleared facts row{hint}'))
        for surface, digit in F.spelled_numbers(sent):
            if F.number_is_cleared(digit, idx['nums'], idx['blob']) or F.number_is_cleared(surface, idx['nums'], idx['blob']):
                sent_nums.add(digit)
                continue
            problems.append(('ERROR', 'NUMBER-UNMAPPED', f'"{surface}" (spoken {digit}) is not in a verified entry or a cleared facts row'))
        for m in dates:
            parts = [m.group(1).lower()] + re.findall(r'\d+', (m.group(2) or '') + (m.group(3) or ''))
            parts = [re.sub(r'(st|nd|rd|th)$', '', x) for x in parts]
            if all(has_word(x, idx['dates_blob']) or has_word(x, ok_blob) for x in parts):
                continue
            problems.append(('ERROR', 'DATE-UNMAPPED', f'the date "{m.group(0).strip()}" is not in a verified entry or a cleared facts row'))
        for name, _, _ in names:
            words = [w.lower() for w in name.split()]
            if all(has_word(w, idx['names_blob']) or has_word(w, ok_blob) for w in words):
                continue
            problems.append(('ERROR', 'NAME-UNMAPPED', f'the name "{name}" is not in a verified entry or a cleared facts row '
                             f'(if it is not a product or a claim, add it to "not_claims" with why)'))
        item, score = best_item(sent, sent_nums, idx['items'])
        rests = item is not None and score >= 0.34
        sup = [m for m in SUPERLATIVE.finditer(sent) if (m.group(1) or '#1').lower() not in NOT_SUPERLATIVE]
        for m in sup:
            word = (m.group(1) or '#1').lower()
            core = word.replace('the ', '')
            if rests and has_word(core, item['support']):
                continue
            if any(has_word(core, it['support']) and len(F.tokens(sent) & F.tokens(it['text'])) >= 2 for it in idx['items']):
                continue
            if has_word(core, ok_blob):
                continue
            world = bool(names) or bool(sent_nums)
            problems.append(('ERROR' if world else 'WARN', 'SUPERLATIVE-UNMAPPED',
                             f'"{m.group(0)}" needs a source that says exactly that' + ('' if world else ' (if it is advice, not a claim, ignore this)')))
        if rests and item['kind'] == 'entry':
            for m in OVERREACH.finditer(sent):
                w = m.group(0).lower()
                stem = re.sub(r'(e[sd]|s)$', '', w) if w.startswith(('guarantee', 'prove')) else w
                if stem in item['support'] or has_word(w, item['support']):
                    continue
                problems.append(('ERROR', 'OVERREACH', f'"{m.group(0)}" is stronger than {item["id"]}, which says: "{item["claim"][:80]}"'))
            claim_l = item['claim'].lower()
            dropped = [h for h in HEDGES if has_word(h, claim_l) and not has_word(h, sent.lower())]
            if dropped:
                problems.append(('WARN', 'HEDGE-DROPPED', f'{item["id"]} says "{dropped[0]}" ("{item["claim"][:70]}"), the script does not: say it, or show it on screen'))
        mapped.append({'sentence': sent, 'rests_on': item['id'] if rests else None, 'overlap': round(score, 2)})
        for level, code, msg in problems:
            out.append((level, code, 'script.txt', f'{msg}. Sentence: {short}'))
    return out, mapped


def run_check(project, flags, facts_path):
    today = today_from(flags)
    data, findings = load(project)
    if data is None:
        return {'data': None, 'findings': findings, 'mapped': [], 'bad': set(), 'today': today, 'limit': STALE_DAYS}
    limit = stale_limit(data, flags)
    entry_findings, bad = validate(data, today, limit)
    findings += entry_findings
    rows, have_facts = cleared_rows(facts_path)
    if not have_facts:
        findings.append(('WARN', 'NO-FACTS-FILE', str(facts_path), 'no brand/facts.md found: only verified entries can back the script'))
    idx = build_index(data['entries'], rows)
    extra_ok = not_claim_texts(data) + [brand_words(project)]
    script_findings, mapped = check_script(project, data, idx, extra_ok)
    findings += script_findings
    return {'data': data, 'findings': findings, 'mapped': mapped, 'bad': bad, 'today': today, 'limit': limit}


def usable(data, bad, today, limit):
    """Verified entries with no entry-level error and not stale: the ones a pack or a proposal may carry."""
    out = []
    for e in data.get('entries', []):
        if not isinstance(e, dict) or e.get('status') != 'verified':
            continue
        if str(e.get('id') or '') in bad or is_stale(e, today, limit):
            continue
        out.append(e)
    return out


def render_md(project, data, today, limit):
    entries = [e for e in data.get('entries', []) if isinstance(e, dict)]
    L = [f'# Sources for {project.name}', '',
         f'Rendered from `{FILE}` on {today.isoformat()} by `sources.py render`. Edit the JSON, not this file.', '']
    if data.get('topic'):
        L.append(f'**Topic:** {data["topic"]}')
    if data.get('angle'):
        L.append(f'**Angle:** {data["angle"]}')
    qs = [q for q in data.get('questions', []) or [] if str(q).strip()]
    if qs:
        L += ['', '## Viewer questions', ''] + [f'{i}. {q}' for i, q in enumerate(qs, 1)]
    L += ['', '## Entries', '', '| id | status | kind | claim (exact wording) | value | source | read | volatile | role |',
          '|---|---|---|---|---|---|---|---|---|']
    for e in entries:
        src = ', '.join(x for x in (e.get('publisher'), e.get('source_title')) if x)
        url = e.get('source_url') or ''
        src = f'{src} <{url}>' if src and url else (src or url)
        vol = 'yes' + (' (STALE)' if e.get('status') == 'verified' and is_stale(e, today, limit) else '') if e.get('volatile') else ''
        L.append(f'| {cell(e.get("id"))} | {cell(e.get("status"))} | {cell(e.get("kind"))} | {cell(e.get("claim"))} | '
                 f'{cell(e.get("value"))} | {cell(src)} | {cell(e.get("date_read"))} | {vol} | {cell(e.get("role"))} |')
    L += ['', '## The passages they rest on', '']
    for e in entries:
        if e.get('exact_text'):
            extra = f'; second source <{e["second_source"]}>' if e.get('second_source') else ''
            L.append(f'- **{e.get("id")}**: "{str(e["exact_text"]).strip()}" ({e.get("source_url", "")}, read {e.get("date_read", "?")}{extra})')
        if e.get('notes'):
            L.append(f'  - notes: {e["notes"]}')
    (project / 'sources.md').write_text('\n'.join(L) + '\n', encoding='utf-8')


ANGLE_QUESTIONS = [
    'What does the viewer believe now that the evidence says is wrong or out of date?',
    'What changed recently (a release, a price, a rule), and what does it change for the viewer?',
    'What is the one number that makes the stakes concrete, and is it verified twice?',
    'Who is this for, and who is it not for?',
    'What would a sceptic in the comments ask first, and which entry answers it?',
    'What can the viewer do this week with what the reel tells them?',
    'Which claim is the reel tempted to overstate (only, best, all, never), and what does the source really say?',
]


def write_pack(project, data, bad, today, limit, rows):
    ok = usable(data, bad, today, limit)
    groups = {g: [] for g, _ in GROUPS}
    for e in ok:
        groups[ROLE_GROUP.get(e.get('role'), 'none')].append(e)
    L = [f'# Evidence pack: {project.name}', '',
         f'Written {today.isoformat()} by `sources.py pack` from `{FILE}`. /script-plan reads this at the brief step.',
         'Use only the wording below. A claim that is not here or in `brand/facts.md` goes into the plan as `{{needs cleared fact}}`.', '']
    if data.get('topic'):
        L.append(f'**Topic:** {data["topic"]}')
    if data.get('angle'):
        L.append(f'**Angle:** {data["angle"]}')
    qs = [q for q in data.get('questions', []) or [] if str(q).strip()]
    L += ['', '## Viewer questions (from the research)', '']
    L += [f'{i}. {q}' for i, q in enumerate(qs, 1)] or ['- (none recorded: /script-research writes them first)']
    L += ['', '## Angle questions (answer each in the brief)', ''] + [f'- {q}' for q in ANGLE_QUESTIONS]
    for g, title in GROUPS:
        L += ['', f'## {title}', '']
        if not groups[g]:
            L.append('- (none)')
            continue
        for e in groups[g]:
            flags_ = []
            if e.get('volatile'):
                flags_.append(f'volatile, read {e.get("date_read")}: re-read before the final if more than {limit} days pass')
            if e.get('kind') in NUMBER_KINDS and not e.get('second_source'):
                flags_.append('one source only')
            src = ', '.join(x for x in (e.get('publisher'), e.get('source_title')) if x) or 'source'
            L.append(f'- **{e.get("id")}** ({e.get("kind")}): say "{str(e.get("claim", "")).strip()}"'
                     + (f'. Value: {e.get("value")}' if e.get('value') not in (None, '') else ''))
            L.append(f'  - rests on: {src} <{e.get("source_url", "")}>, read {e.get("date_read")}'
                     + (f'; {"; ".join(flags_)}' if flags_ else ''))
    held = [e for e in data.get('entries', []) if isinstance(e, dict) and e not in ok]
    L += ['', '## Not usable yet (do not put these in the script)', '']
    if not held:
        L.append('- (none)')
    for e in held:
        why = ('stale: read it again' if e.get('status') == 'verified' and is_stale(e, today, limit)
               else 'has a check error (run sources.py check)' if e.get('status') == 'verified'
               else str(e.get('status') or 'no status') + (f': {e.get("notes")}' if e.get('notes') else ''))
        L.append(f'- {e.get("id")}: "{str(e.get("claim", ""))[:90]}" ({why})')
    L += ['', '## Already cleared in brand/facts.md', '']
    L += [f'- {r["claim"]} ({r["source"]}, cleared {r["cleared"]})' for r in rows] or ['- (none)']
    (project / 'evidence-pack.md').write_text('\n'.join(L) + '\n', encoding='utf-8')
    return groups, held


def write_proposal(project, data, bad, today, limit, facts_path):
    ok = usable(data, bad, today, limit)
    existing = facts_path.read_text(encoding='utf-8') if facts_path.exists() else ''
    rows, _ = F.parse_facts(existing) if existing else ([], [])
    have = {r['claim'].strip().lower() for r in rows}
    new, dup = [], []
    for e in ok:
        (dup if str(e.get('claim', '')).strip().lower() in have else new).append(e)
    header = ['| Claim (exact wording) | Source | Cleared for public use (date) | Notes / limits |', '|---|---|---|---|']
    table = []
    for e in new:
        src = ', '.join(x for x in (e.get('publisher'), e.get('source_title')) if x)
        src = f'{src}, {e.get("source_url", "")}' if src else str(e.get('source_url', ''))
        src += f' (read {e.get("date_read")})'
        if e.get('second_source'):
            src += f'; also {e["second_source"]}'
        notes = [f'{e.get("kind")}' + (f' {e.get("value")}' if e.get('value') not in (None, '') else ''),
                 f'quote: "{str(e.get("exact_text", "")).strip()}"',
                 f'from reels/{project.name}/{FILE} {e.get("id")}']
        if e.get('volatile'):
            notes.append(f'VOLATILE: re-read before each use (read {e.get("date_read")})')
        if e.get('notes'):
            notes.append(str(e['notes']))
        table.append(f'| {cell(e.get("claim"))} | {cell(src)} |  | {cell("; ".join(notes))} |')
    L = [f'# Proposed rows for brand/facts.md ({project.name}, {today.isoformat()})', '',
         'Written by `sources.py promote`. brand/facts.md was NOT changed: clearing a claim is the owner\'s decision.',
         'To clear a row: paste it into the table in brand/facts.md and write the date you cleared it in the third column.',
         'A row left with an empty date stays uncleared: the fact check refuses it.', '']
    L += (header + table) if table else ['(no verified, current entries to propose)']
    if dup:
        L += ['', 'Already in brand/facts.md (same wording), not proposed again:', ''] + [f'- {e.get("id")}: {e.get("claim")}' for e in dup]
    held = [e for e in data.get('entries', []) if isinstance(e, dict) and e not in ok]
    if held:
        L += ['', 'Not proposed (draft, rejected, stale or with a check error):', ''] + [f'- {e.get("id")} ({e.get("status")}): {e.get("claim")}' for e in held]
    (project / 'build').mkdir(exist_ok=True)
    (project / 'build' / 'facts-proposed.md').write_text('\n'.join(L) + '\n', encoding='utf-8')
    return header + table if table else [], new, dup


def print_findings(findings):
    order = {'ERROR': 0, 'WARN': 1, 'SKIP': 2}
    for lvl, code, where, msg in sorted(findings, key=lambda f: order[f[0]]):
        print(f'{lvl:5} {code:22} {where}: {msg}')


def main():
    flags = Flags()
    args = flags.positional()
    if args and args[0] == 'schema':
        print(json.dumps(SCHEMA, indent=2))
        return
    if not args:
        print(__doc__)
        raise SystemExit(1)
    project = resolve_reel(args[0])
    action = args[1] if len(args) > 1 else 'check'
    if action not in ('init', 'check', 'pack', 'promote', 'render'):
        fail(TOOL, 'second argument must be init, check, pack, promote or render')
    if not project.is_dir():
        fail(TOOL, f'{project} is not a folder: start the reel first (kit start reels/<slug> --style <style>)')
    fp = flags.get('facts')
    facts_path = F.project_paths(project, None if fp is True else fp)

    if action == 'init':
        p = sources_path(project)
        if p.exists():
            fail(TOOL, f'{p} already exists: it is never overwritten')
        p.write_text(json.dumps({'version': 1, 'reel': project.name, 'topic': '', 'angle': '', 'questions': [],
                                 'not_claims': [], 'stale_days': STALE_DAYS, 'entries': []}, indent=2) + '\n', encoding='utf-8')
        print(f'wrote {p}. The fields are listed by  sources.py schema ; /script-research fills it.')
        return

    res = run_check(project, flags, facts_path)
    data, today, limit = res['data'], res['today'], res['limit']
    errors = sum(1 for f in res['findings'] if f[0] == 'ERROR')
    warns = sum(1 for f in res['findings'] if f[0] == 'WARN')
    if data is None:
        print_findings(res['findings'])
        sys.exit(1)
    render_md(project, data, today, limit)

    if action == 'render':
        print(f'wrote {project / "sources.md"}')
        return

    if action == 'check':
        entries = [e for e in data['entries'] if isinstance(e, dict)]
        verified = sum(1 for e in entries if e.get('status') == 'verified')
        if flags.on('json'):
            print(json.dumps({'ok': not errors, 'errors': errors, 'warnings': warns, 'entries': len(entries), 'verified': verified,
                              'findings': [{'level': a, 'code': b, 'where': c, 'message': d} for a, b, c, d in res['findings']],
                              'sentences': res['mapped']}, indent=2))
        else:
            print_findings(res['findings'])
            print(f'SOURCES CHECK: {"FAIL" if errors else "OK"}  {errors} errors, {warns} warnings, {verified} verified of '
                  f'{len(entries)} entries (volatile limit {limit} days). Readable copy: sources.md')
            print('This checks the evidence file and maps the script to it. It does not know whether a page is true: '
                  '/reel-factcheck reads the sources again, fresh. Next: sources.py <reel> pack (for /script-plan), '
                  'then promote (rows for the owner to clear in brand/facts.md).')
        if errors:
            sys.exit(1)
        return

    rows, _ = cleared_rows(facts_path)
    if action == 'pack':
        groups, held = write_pack(project, data, res['bad'], today, limit, rows)
        counts = ', '.join(f'{title.split(" (")[0].lower()} {len(groups[g])}' for g, title in GROUPS)
        print(f'wrote {project / "evidence-pack.md"}: {counts}; {len(held)} not usable yet.')
        if errors:
            print(f'note: sources check has {errors} errors; entries with an error are left out of the pack (sources.py <reel> check).')
        return

    table, new, dup = write_proposal(project, data, res['bad'], today, limit, facts_path)
    if table:
        print('\n'.join(table))
        print()
    print(f'{len(new)} rows proposed, {len(dup)} already in facts.md. Wrote {project / "build" / "facts-proposed.md"}. '
          f'brand/facts.md was not changed: the owner pastes the rows they clear and writes the date.')


def selftest():
    assert names_in('I use Notion and Google Drive every day.') == [('Notion', 6, 12), ('Google Drive', 17, 29)], names_in('I use Notion and Google Drive every day.')
    assert [n for n, _, _ in names_in('ChatGPT can read a PDF in December.')] == ['ChatGPT']
    assert word_count('one two  three') == 3
    assert url_ok('https://example.com/a') and url_ok('brand/facts.md row 3') and not url_ok('example.com')
    assert host('https://www.github.com/x') == 'github.com'
    e = {'volatile': True, 'date_read': '2026-11-01'}
    assert is_stale(e, date(2026, 11, 5), 3) and not is_stale(e, date(2026, 11, 3), 3)
    print('sources selftest: ok')


if __name__ == '__main__':
    if '--selftest' in sys.argv:
        selftest()
    else:
        main()
