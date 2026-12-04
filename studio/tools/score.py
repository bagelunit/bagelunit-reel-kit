#!/usr/bin/env python3
"""Gate A from the command line, with no Claude Code and nothing uploaded.

  python3 score.py <script.md | script.txt | reel-folder> [--seconds 45] [--facts facts.md] [--json]
  python3 score.py --selftest
  node tools/kit.mjs score <the same>

From a brand folder the same command is `kit score`. It is what an outside writer runs on a draft
before a person reads it. It does not write the Gate A line: /script-score still does that, in a fresh
context, and kit gate record --gate A still requires that line plus a fact-check PASS.

Checks, in order
  lint            scriptlint.py. Any ERROR fails.
  human floor     ig-human/detect.py. The floor is brand.json writing.human_score_min (default 70).
                  It measures how machine-written the draft looks. It is not the goal.
  facts structure Digits and spelled-out numbers must be in facts.md. Note lines are ignored.
                  With no facts file this is skipped, and the line says so: a real Gate A still needs
                  /reel-factcheck PASS. When a facts file is in play, a missing number fails.
  retention       The 80 bar. See WEIGHTS.

Retention weights (they add to 100). A short reel is won or lost on the first line and on whether the
tease pays off, so those two are 45 points. The human-sound checks are the floor above, not these points.

  criterion             weight  measured by code                                  judged part (/script-score)
  Hook                     25   hook.py structure + hookscore.py, caps for a       up to +3, with a quote from the first
                                greeting, a long first sentence, hookscore < 50     three sentences
  Open loop and payoff     20   the plan's opens/closes, lint loop and count        up to +3, with a quote after the hook
                                errors, the cold read's "never answered"
  Pace                     15   words per sentence, spread, seconds at the brand's  may only lower it
                                pace, a new concrete thing every 5 s
  Payoff                   15   an action in the last lines, a concrete detail in   up to +2, with a quote from the last 40%
                                it, so_what coverage, the brief's takeaway
  One viewer               10   one viewer in the plan, one audience in the         up to +2, only with a valid cold read
                                script, the cold read's "who is it for"
  Clear aloud              10   lint (menu paths, jargon, sentence length) and the  may only lower it
                                cold read's lines heard twice / words not known
  Call to action            5   the last line asks, one ask, tested keyword, goal   may only lower it

So the most a judge can add on top of the code is 10 points, and only with quotes that are really in the
script (case and punctuation ignored) and in the right place. A single quote that is not in the script makes
the whole judgment untrusted: nothing is raised. One viewer and Clear aloud are capped at 4 of 10 unless
build/coldread.md is a real retell (key terms of the plan's promise and the brief's takeaway, its own words,
newer than the script). Any lint ERROR caps the total at 89: a must-pass failure cannot meet the bar.

The judged part comes from build/script-judgment.json (or --judgment FILE), written by /script-score:
  {"script": "<12 hex from kit script --hash>",
   "criteria": {"hook": {"points": 23, "quotes": ["a line from the script"], "why": "..."}, ...}}
Ids: hook, loop, pace, payoff, viewer, clear, cta. A judgment for other words (another hash) is ignored.
For a reel folder the result is written to build/script-score.json (per criterion: code points, cap, judged,
final, evidence), and Gate A recomputes it: a "Script review" line may not claim more than this number.

What the score does NOT prove: that the reel will get views. It measures structure that tends to hold
viewers; the face, the picture, the sound and who the app shows it to decide the rest.

A markdown file is scored from its spoken script block (the fenced block with the most spoken lines),
not from the commentary around it. Lines starting with #, // or [ are notes, not voiceover.
Options: --plan FILE --brief FILE --coldread FILE --judgment FILE (a reel folder finds them itself),
--no-write (do not write build/script-score.json). Exit 1 when the result is FAIL.
"""
import importlib.util
import json
import math
import re
import statistics
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import facts as factlib  # noqa: E402
import kitcore  # noqa: E402
import scriptlint  # noqa: E402

BAR = 80          # the owner's bar (2026-12-03: lowered from 90); kitcore.MIN_SCORE says the same
FLOOR_DEFAULT = 70
# id, name, weight, how far /script-score may RAISE the code's number (with evidence). Lowering is always allowed.
CRITERIA = (
    ('hook', 'Hook', 25, 3),
    ('loop', 'Open loop and payoff', 20, 3),
    ('pace', 'Pace', 15, 0),
    ('payoff', 'Payoff', 15, 2),
    ('viewer', 'One viewer', 10, 2),
    ('clear', 'Clear aloud', 10, 0),
    ('cta', 'Call to action', 5, 0),
)
WEIGHTS = tuple((name, w) for _i, name, w, _u in CRITERIA)
NO_COLDREAD_CAP = 4          # One viewer and Clear aloud without a valid cold read
LINT_ERROR_CAP = BAR - 1     # a must-pass failure cannot meet the bar
MIN_QUOTE_WORDS = 4

SNAP = re.compile(r"^(?:the catch|the good news|the twist|the kicker|the best part)\??", re.I)
ASK = re.compile(r"\b(save this|save it|follow for|follow (?:me|us|along)|send (?:this|it) to|share this|share it|comment\s+[a-z0-9]+)\b", re.I)
ACTION = re.compile(r"\b(save|send|share|follow|comment|start|sign|grab|check|import|download|use|try|open|turn|set|write|book|call|switch)\b", re.I)
DO_VERB = re.compile(r"\b(open|check|call|ask|write|set|turn|cancel|switch|book|match|count|move|pick|add|delete|remove|change|compare|look|find|test|try|use|start|stop|put|send|text|email|pay|price|raise|cut|keep|list|read|run|grab|download|sign|tell|log|mark|note|plan|block|record|save|slow|type|ring|phone|print|sort|label|unplug|update|clear|hold|wait|skip|search|bake|stay|fix|drop|charge|post|reply|show|take|bring|make|give)\b", re.I)
TIME_ANCHOR = re.compile(r"\b(today|tonight|tomorrow|this week|this month|before (?:friday|monday|you|the|your)|by (?:friday|monday)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next time|every (?:night|morning|week|month|day))\b", re.I)
ROLE = re.compile(r"\b(owners?|founders?|creators?|parents?|students?|developers?|marketers?|freelancers?|managers?|nurses?|teachers?|beginners?|designers?|coaches?|agenc(?:y|ies)|clinics?|landlords?|tenants?|drivers?|bakers?|accountants?|retirees?|investors?|employees?|bosses?|recruiters?|writers?|artists?|doctors?|lawyers?|realtors?)\b", re.I)
STOPWORDS = set('''a an the of to in on for and or is are be been it its this that these those with your you yours my our how why what when who whom
i we they at by as from about into than then so if not no yes do does did can could will would should just only also very really more most
some any all each every one get got have has had was were their them there here what's it's you're you'll that's let's which while
before after over under out up down off again once own same too few such both through during because until per via like make made
know need want say said tell told thing things way ways reel video watch see look'''.split())


NEG_BEFORE = re.compile(r"\b(?:nothing|neither|none|no one|nobody|not a single|no tease|isn'?t|wasn'?t|weren'?t|aren'?t|was nothing|is nothing)\b[^.\n]{0,30}$", re.I)


def never_answered_claim(d):
    """True when the cold reader says a tease was NEVER answered. "Nothing is never answered" and "Neither was never answered" say the
    opposite, so a match with a negation just before it does not count (found 2026-12-03: it capped open loop at 8 of 20 for scripts whose
    readers had answered every tease)."""
    for m in re.finditer(r'never answered|not answered|was not answered|never paid off|not paid off', d, re.I):
        if NEG_BEFORE.search(d[max(0, m.start() - 40):m.start()]):
            continue
        return True
    return False


def load_py(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def walk_file(start, rel_parts):
    """Find a skill file: beside the script (a brand folder), from the working directory, or in this repo's template."""
    starts = []
    if start:
        p = Path(start).resolve()
        starts.append(p if p.is_dir() else p.parent)
    starts.append(Path.cwd().resolve())
    seen = set()
    for base in starts:
        for folder in [base, *base.parents]:
            key = str(folder)
            if key in seen:
                continue
            seen.add(key)
            cand = folder.joinpath(*rel_parts)
            if cand.is_file():
                return cand
            if (folder / 'brand' / 'brand.json').is_file() and folder != base:
                break
    bundled = REPO / 'template'
    cand = bundled.joinpath(*rel_parts)
    return cand if cand.is_file() else None


def brand_near(start):
    bases = []
    if start:
        p = Path(start).resolve()
        bases.append(p if p.is_dir() else p.parent)
    bases.append(Path.cwd().resolve())
    seen = set()
    for base in bases:
        for folder in [base, *base.parents]:
            if str(folder) in seen:
                continue
            seen.add(str(folder))
            f = folder / 'brand' / 'brand.json'
            if f.is_file():
                try:
                    data = json.loads(f.read_text(encoding='utf-8'))
                except Exception:
                    return {}
                return data if isinstance(data, dict) else {}
    return {}


def extract_script(path, text):
    """A reel folder uses script.txt. A markdown write-up uses the fenced block that is the script."""
    if path.is_dir():
        f = path / 'script.txt'
        if not f.is_file():
            sys.exit(f'score: {path} has no script.txt')
        return f.read_text(encoding='utf-8'), f
    fences = re.findall(r'```[^\n]*\n(.*?)```', text, re.S)
    if fences and path.suffix.lower() in {'.md', '.markdown'}:
        def spoken_n(block):
            return len(scriptlint.spoken_text(block))
        best = max(fences, key=spoken_n)
        if spoken_n(best):
            return best if best.endswith('\n') else best + '\n', path
    return text, path


def spoken_block(text):
    return '\n'.join(scriptlint.spoken_text(text))


def first_line(text):
    lines = scriptlint.spoken_text(text)
    return lines[0] if lines else ''


def facts_path_for(target, explicit):
    if explicit:
        p = Path(explicit)
        if not p.is_file():
            sys.exit(f'score: no facts file at {p}')
        return p
    start = target if target.is_dir() else target.parent
    for folder in [start, *start.parents]:
        for cand in (folder / 'brand' / 'facts.md', folder / 'facts.md'):
            if cand.is_file():
                return cand
        if (folder / 'brand' / 'brand.json').is_file():
            break
    return None


def facts_structure(spoken, facts_file):
    if facts_file is None:
        return 'SKIP', 'no facts.md beside the script. Gate A still needs /reel-factcheck PASS', []
    rows, _never = factlib.parse_facts(facts_file.read_text(encoding='utf-8'))
    blob = ' '.join((r.get('claim') or '') + ' ' + (r.get('notes') or '') for r in rows)
    nums = {re.sub(r'[\s,]', '', n.group(0).lower()) for n in factlib.NUMBER.finditer(blob)}
    missing = []
    for n in factlib.NUMBER.finditer(spoken):
        tok = n.group(0).strip()
        if re.fullmatch(r'(19|20)\d\d', re.sub(r'[\s,]', '', tok)):
            continue
        if not factlib.number_is_cleared(tok, nums, blob):
            missing.append(tok)
    for surface, digit in factlib.spelled_numbers(spoken):
        if factlib.number_is_cleared(digit, nums, blob) or factlib.number_is_cleared(surface, nums, blob):
            continue
        missing.append(f'{surface} ({digit})')
    absolutes = sorted({h.lower() for h in factlib.ABSOLUTES.findall(spoken)})
    extra = ''
    if absolutes:
        extra = f' {len(absolutes)} absolute word(s) ({", ".join(absolutes[:6])}): keep one only when the source says exactly that.'
    if missing:
        shown = ', '.join(missing[:8])
        return 'FAIL', f'{len(missing)} spoken number(s) not in facts.md: {shown}.{extra}', missing
    return 'PASS', f'every spoken number is in {facts_file.name} ({len(rows)} rows). This is structure only; /reel-factcheck still re-reads the sources.{extra}', []



# ---------------------------------------------------------------- text helpers (evidence, cold read, plan coverage)

def norm(s):
    """Lower case, curly quotes made straight, every run of punctuation one space. Quotes are matched on this."""
    s = str(s or '').lower().replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
    return re.sub(r"[^a-z0-9$%']+", ' ', s).strip()


def stem(w):
    w = w.lower().strip("'")
    if w.endswith("'s"):
        w = w[:-2]
    if len(w) > 4 and w.endswith('ies'):
        return w[:-3] + 'y'
    if len(w) > 5 and w.endswith('ing'):
        return w[:-3]
    if len(w) > 3 and w.endswith('es') and w[-3] in 'sxz':
        return w[:-2]
    if len(w) > 3 and w.endswith('s') and not w.endswith(('ss', 'us', 'is')):
        return w[:-1]
    return w


def terms(text):
    """The key terms of a text: words of 3 letters or more that are not filler, stemmed (owners -> owner)."""
    out = set()
    for w in re.findall(r"[a-z0-9']+", norm(text)):
        if len(w) < 3 or w in STOPWORDS:
            continue
        s = stem(w)
        if s not in STOPWORDS:
            out.add(s)
    return out


def text_hash(raw):
    """The same fingerprint as kitcore.spoken_hash (kit script --hash), from text instead of a file."""
    import hashlib
    lines = [l.strip() for l in str(raw or '').splitlines() if l.strip() and not l.strip().startswith(('#', '//', '['))]
    return hashlib.sha256(re.sub(r'\s+', ' ', ' '.join(lines)).strip().lower().encode()).hexdigest()[:12]


def sentence_spans(sents):
    """The normalised spoken text (sentences joined by one space) and where each sentence starts in it."""
    starts, parts, pos = [], [], 0
    for s in sents:
        n = norm(s)
        starts.append(pos)
        parts.append(n)
        pos += len(n) + 1
    return ' '.join(parts), starts


def quote_where(quote, flat, starts):
    """The sentence index a quote starts in, or None when the quote is not in the script (case and punctuation ignored)."""
    q = norm(quote)
    if not q:
        return None
    i = (' ' + flat + ' ').find(' ' + q + ' ')
    if i < 0:
        return None
    idx = 0
    for k, st in enumerate(starts):
        if st <= i:
            idx = k
    return idx


# where a quote has to be for the judged points it backs
REGION = {
    'hook': (lambda k, n: k <= 2, 'the first three sentences (the hook)'),
    'loop': (lambda k, n: k >= 1, 'after the first sentence (where the tease is paid off)'),
    'payoff': (lambda k, n: k >= int(n * 0.6), 'the last 40% of the script'),
    'viewer': (lambda k, n: True, 'the script'),
}


def check_evidence(cid, quotes, flat, starts, n):
    """Every quote must be in the script; at least one of 4+ words must sit where this criterion is earned."""
    rows, fabricated, placed = [], [], False
    want, where = REGION.get(cid, (lambda k, n: True, 'the script'))
    for q in quotes:
        q = str(q or '')
        k = quote_where(q, flat, starts)
        nwords = len(norm(q).split())
        in_place = k is not None and want(k, n)
        rows.append({'quote': q, 'found': k is not None, 'sentence': None if k is None else k + 1, 'in_place': in_place})
        if k is None:
            fabricated.append(q)
        elif in_place and nwords >= MIN_QUOTE_WORDS:
            placed = True
    if not quotes:
        problem = 'no quote'
    elif fabricated:
        problem = 'quote not in the script: "' + fabricated[0][:60] + '"'
    elif not placed:
        problem = f'no quote of {MIN_QUOTE_WORDS} or more words from {where}'
    else:
        problem = ''
    return {'ok': not problem, 'problem': problem, 'quotes': rows, 'fabricated': fabricated}


# ---------------------------------------------------------------- the brief, the cold read, the goal

def read_brief(text):
    """Viewer, Promise and Takeaway lines of script-brief.md ("- **Promise:** ..." or "Promise: ...")."""
    got = {}
    for line in str(text or '').splitlines():
        m = re.match(r'^\s*(?:[-*]\s*)?\**\s*(viewer|promise|takeaway)\s*\**\s*:\s*\**\s*(.+?)\s*$', line, re.I)
        if m and m.group(1).lower() not in got:
            got[m.group(1).lower()] = m.group(2).strip('* ')
    return got


def read_goal(approvals_text):
    """The one goal /script-plan wrote into approvals.md (save, share, follow or lead), or None."""
    for line in str(approvals_text or '').splitlines():
        m = re.match(r'^\s*(?:[-*]\s*)?\**\s*goal\b[^:\n]*:\s*\**\s*(.+?)\s*$', line, re.I)
        if m and '|' not in m.group(1):
            w = re.match(r'[a-z]+', m.group(1).lower())
            if w and w.group(0) in GOAL_ASK:
                return w.group(0)
    return None


GOAL_ASK = {'save': {'save'}, 'share': {'share', 'send'}, 'follow': {'follow'}, 'lead': {'comment'}}
COLDREAD_PROMPTS = {
    'a': 'What is this about, in one sentence?',
    'b': 'Who is it for?',
    'c': 'What should I do after hearing it?',
    'd': 'What did the opening promise or tease? Was each of those answered later? Quote the line that answers each, or say "never answered".',
    'e': 'Lines I had to hear twice or did not follow (quote them).',
    'f': 'Words or names I did not know.',
    'g': 'Anything that did not connect to what came just before (quote it).',
    'h': 'Retell it in three sentences, as you would to a friend.',
}


def parse_coldread(text):
    """The answers (a) to (h) of build/coldread.md, with the question text taken off when the reader repeated it."""
    parts, cur = {}, None
    for line in str(text or '').splitlines():
        m = re.match(r'^\s*(?:[-*]\s+)?[*_#]*\s*\(?([a-hA-H])\)[*_:.]*\s*(.*)$', line)
        if m:
            cur = m.group(1).lower()
            parts[cur] = m.group(2)
        elif cur:
            parts[cur] += '\n' + line
    for k, v in parts.items():
        words_p = re.findall(r"[A-Za-z']+", COLDREAD_PROMPTS[k])
        rx = r'^[\s*_]*' + r'\W+'.join(re.escape(w) for w in words_p) + r'\W*'
        parts[k] = re.sub(rx, '', v.strip(), flags=re.I).strip()
    return parts


NONE_RX = r"(?i)[\s*_-]*(none|nothing|n/?a\b|no\b|nope|all (?:clear|fine)|everything (?:was|made)|it all|i did(?: not|n't) have to|i did(?: not|n't) need)"


FINE_RX = re.compile(r"\b(?:so (?:it'?s |that'?s )?fine|is fine|are fine|explained|enough to follow|understandable|understood|clear from|clear enough|i (?:could|can) follow|works as|explains it)\b", re.I)


def listed(section):
    """How many lines or words the cold reader listed in (e), (f) or (g). "None" is zero, even when the reader then explains itself with
    quoted words. With bullets each bullet is one complaint (a bullet that quotes two things is still one), and a bullet that says
    nothing was wrong ("I did not have to hear any line twice") is not a complaint."""
    s = str(section or '').strip()
    if not s:
        return []
    if re.match(NONE_RX, s):
        return []
    bullets = [l for l in s.splitlines() if re.match(r'\s*[-*]\s+\S', l)]
    if bullets:
        return [b for b in bullets if not re.match(r'\s*[-*]\s*' + NONE_RX[4:], b, re.I) and not FINE_RX.search(b)]
    if FINE_RX.search(s) and len(re.findall(r'["“][^"”]{2,}["”]', s)) <= 1 and not re.search(r'\b(?:but|however|still|though)\b[^.]*\b(?:unclear|confus|lost|twice)', s, re.I):
        return []                      # one name or line, and the reader says it was explained / easy to follow: not a complaint
    quoted = re.findall(r'["“]([^"”]{2,})["”]', s)
    if quoted:
        return quoted
    return [x for x in re.split(r'[,;]\s*', s) if x.strip()]


def coldread_state(text, promise, takeaway, viewer, sents, stale=False):
    """Is build/coldread.md a real retell? Its (a), (c) and (h) must carry the key terms of the plan's promise and the brief's
    takeaway, in the reader's own words (no 12-word run copied from the script, not the promise word for word), and (b) must
    name the plan's viewer. Only then do One viewer and Clear aloud count past NO_COLDREAD_CAP."""
    st = {'present': text is not None, 'ok': False, 'viewer_ok': False, 'recall': 0.0, 'matched': [], 'missing': [],
          'problems': [], 'never_answered': False, 'unclear': 0, 'unknown': 0}
    if text is None:
        st['problems'].append('no build/coldread.md (run /script-coldread)')
        return st
    parts = parse_coldread(text)
    retell = parts.get('h', '')
    if stale:
        st['problems'].append('the cold read is older than script.txt: read the new words again')
    if len(scriptlint.words(retell)) < 15:
        st['problems'].append('no retell of 15 words or more in (h)')
    said = norm(' '.join(sents)).split()
    grams = {' '.join(said[i:i + 12]) for i in range(max(0, len(said) - 11))}
    rw = norm(retell).split()
    if any(' '.join(rw[i:i + 12]) in grams for i in range(max(0, len(rw) - 11))):
        st['problems'].append('the retell copies 12 or more words of the script in a row: it has to be the reader\'s own words')
    told = ' '.join(parts.get(k, '') for k in ('a', 'c', 'h'))
    if promise and len(norm(promise).split()) >= 6 and norm(promise) in norm(told):
        st['problems'].append('the cold read repeats the plan\'s promise word for word: the reader never saw the plan')
    target = terms(promise) | terms(takeaway)
    if not target:
        st['problems'].append('no promise or takeaway to compare with (script-plan.json "promise", script-brief.md "Takeaway:")')
    else:
        got = terms(told)
        matched = sorted(target & got)
        st['matched'], st['missing'] = matched, sorted(target - got)
        st['recall'] = round(len(matched) / len(target), 2)
        need = 2 if len(target) >= 2 else 1
        if st['recall'] < 0.35 or len(matched) < need:
            st['problems'].append(f'the retell carries {len(matched)} of {len(target)} key terms of the promise and takeaway '
                                  f'({", ".join(matched) or "none"}): the script did not land what it promised')
    vterms = terms(viewer)
    st['viewer_ok'] = bool(vterms and (vterms & terms(parts.get('b', ''))))
    if not vterms:
        st['problems'].append('no viewer in the plan or brief to compare (b) with')
    elif not st['viewer_ok']:
        st['problems'].append(f'(b) "who is it for" does not name the plan\'s viewer ({viewer})')
    st['never_answered'] = never_answered_claim(parts.get('d', ''))
    st['unclear'] = len(listed(parts.get('e', ''))) + len(listed(parts.get('g', '')))
    st['unknown'] = len(listed(parts.get('f', '')))
    st['ok'] = not st['problems']
    return st


# ---------------------------------------------------------------- the code's points, one function per criterion
# Each returns (points, cap, detail). points is what the code measured; cap is the most the criterion can be for this
# script whatever the judgment says (a greeting caps the hook, a menu path caps clear aloud, and so on).

def hook_points(score):
    """70 is 20 of 25. 100 is 25. Under 70 scales down to 0."""
    score = max(0.0, min(100.0, score))
    if score >= 70:
        return 20 + (score - 70) / 30 * 5
    return score / 70 * 20


def hook_tool():
    path = HERE / 'hook.py'
    return load_py(path, 'hook_workbench_score') if path.is_file() else None


def hook_row(sents, findings, hookscore_mod, workbench):
    if not sents:
        return 0.0, 0.0, 'no hook line', {}
    first = sents[0]
    window = first + (' ' + sents[1] if len(sents) > 1 and len(scriptlint.words(first)) <= 13 else '')
    a = workbench.analyze(window) if workbench else None
    S = float(a['score']) if a else None
    H, verdict = None, None
    if hookscore_mod:
        _r, H, verdict, _f = hookscore_mod.run(first)
    parts = [x for x in (S, H) if x is not None]
    m = sum(parts) / len(parts) if parts else 0.0
    pts, cap, why = hook_points(m), 25.0, []
    greeting = bool(a and a['errors']) or any(l == 'ERROR' and 'greeting' in msg for l, _w, msg in findings)
    if greeting:
        cap = 5.0
        why.append('opens with a greeting or a preamble (cap 5)')
    if len(scriptlint.words(first)) > 20:
        cap = min(cap, 15.0)
        why.append('first sentence over 20 words (cap 15)')
    if H is not None and H < 50:
        cap = min(cap, 20.0)
        why.append('hookscore under 50, so not full marks (cap 20)')
    bits = []
    if a:
        bits.append(f"hook.py {a['score']} ({'+'.join(a['rungs']) or 'no rungs'}{', tension' if a['tension'] else ''}{', viewer' if a['viewer'] else ''})")
    if H is not None:
        bits.append(f'hookscore {H:.1f} {verdict}')
    detail = '; '.join(bits + why) or 'no hook tool found'
    info = {'workbench': a and {k: a[k] for k in ('score', 'rungs', 'tension', 'viewer', 'words_first', 'errors')}, 'hookscore': H and round(H, 1)}
    return pts, cap, detail, info


LOOP_ERR = ('bait', 'snapback', 'named episode', 'never pays off', 'no later beat closes', 'closes before it opens')
COUNT_ERR = ('announces', 'never announced', 'the list is numbered', 'not numbered out loud')


def loop_row(findings, sents, plan, cold):
    errs = [m for lvl, _w, m in findings if lvl == 'ERROR']
    cap, notes = 20.0, []
    if any(k in m for m in errs for k in LOOP_ERR):
        pts, cap = 4.0, 6.0
        notes.append('a tease is opened and not paid off (cap 6)')
    elif isinstance(plan, dict) and plan.get('beats'):
        beats = plan.get('beats') or []
        opens = {o for b in beats for o in (b.get('opens') or [])}
        closes = {c for b in beats for c in (b.get('closes') or [])}
        payoff = [i for i, b in enumerate(beats) if b.get('role') == 'payoff']
        if not payoff:
            pts = 8.0
            notes.append('the plan has no payoff beat')
        elif opens and opens <= closes:
            pts = 17.0
            notes.append(f'the plan opens {len(opens)} loop(s) and closes every one in this reel')
        elif opens:
            pts = 15.0
            notes.append('a loop is paid off in a named later episode')
        else:
            pts = 12.0
            notes.append('the plan opens no loop: nothing makes the viewer stay for an answer')
        if payoff and payoff[-1] < len(beats) - 2:
            pts -= 2
            notes.append('the payoff beat is not near the end')
    else:
        cap = 16.0
        text = ' '.join(m for _, _, m in findings)
        if any(lvl == 'INFO' and ('paid off' in m or 'named next episode' in m or 'named later episode' in m) for lvl, _w, m in findings):
            pts = 16.0
            notes.append('the tease is paid off in this reel or in a named next episode')
        elif ACTION.search(' '.join(sents[-2:])):
            pts = 14.0
            notes.append('no tease, and the ending tells the viewer what to do')
        elif 'empty tease' in text:
            pts = 11.0
            notes.append('the tease is answered, but the phrase itself withholds nothing you can use')
        else:
            pts = 8.0
            notes.append('no clear tease and no clear action at the end')
        notes.append('no script-plan.json, so closure is not checked (cap 16)')
    if any(k in m for m in errs for k in COUNT_ERR):
        cap = min(cap, 8.0)
        notes.append('the announced count is not what the list says (cap 8)')
    if cold and cold.get('never_answered'):
        cap = min(cap, 8.0)
        notes.append('the cold reader says a tease was never answered (cap 8)')
    return pts, cap, '; '.join(notes)


NUMWORD = re.compile(r'\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|thousand|million|half|double|twice)\b', re.I)


def concrete(s):
    if re.search(r'\d|\$|%', s) or NUMWORD.search(s):
        return True
    for w in s.split()[1:]:
        w2 = w.strip('.,:;!?"“”’\'()')
        if w2[:1].isupper() and w2 not in scriptlint.NAMES_OK and len(w2) > 2:
            return True
    return False


def pace_row(sents, est, seconds, pace, plan, findings):
    lens = [len(scriptlint.words(s)) for s in sents if s.strip()]
    if not lens:
        return 0.0, 0.0, 'no sentences'
    n = len(lens)
    in_band = sum(1 for x in lens if 6 <= x <= 14)
    over22 = sum(1 for x in lens if x > 22)
    over28 = sum(1 for x in lens if x > 28)
    p_band = 6 * min(1.0, (in_band / n) / 0.6)
    p_speak = max(0.0, 3.0 - over22)
    sd = statistics.pstdev(lens) if n >= 4 else None
    p_spread = 1.0 if sd is None else 2.0 if 2.0 <= sd <= 7.0 else 1.0 if sd > 7.0 else 0.5
    p_time = 2.0 if 0.5 * seconds <= est <= seconds else 1.0 if est < 0.5 * seconds else 0.0
    # a new concrete thing (a number, a name, a picture change) about every 5 seconds
    per_win = max(1.0, 5 * pace)
    windows = max(1, math.ceil(est / 5))
    hit, pos = set(), 0
    for s in sents:
        if concrete(s):
            hit.add(int(pos // per_win))
        pos += len(scriptlint.words(s))
    share = len(hit) / windows
    p_dense = 2.0 if share >= 0.6 else 1.0 if share >= 0.4 else 0.0
    if isinstance(plan, dict):
        seen = [b for b in plan.get('beats') or [] if str(b.get('visual', '')).strip()]
        if seen and est / len(seen) <= 6:
            p_dense = 2.0
        elif seen and est / len(seen) <= 9:
            p_dense = max(p_dense, 1.0)
    pts = p_band + p_speak + p_spread + p_time + p_dense
    if any('very short fragments' in m for _l, _w, m in findings):
        pts -= 1
    cap = 6.0 if over28 else 15.0
    sd_txt = 'n/a' if sd is None else f'{sd:.1f}'
    detail = (f'{in_band} of {n} sentences are 6 to 14 words, {over22} over 22, spread {sd_txt} words, '
              f'about {est:.0f} s of {seconds:.0f} at {pace} words a second, something concrete in {len(hit)} of {windows} five-second windows')
    if over28:
        detail += f'; {over28} sentence(s) over 28 words (cap 6)'
    return max(0.0, pts), cap, detail


def is_action(s):
    """An instruction: a clause that starts with a doing verb ("Open the statement", "next time it happens, slow down"), or
    "you can / should / need to" + a doing verb. The save, send or follow ask itself does not count: that is the call to action."""
    rest = ASK.sub(' ', s)
    lead = r"^\s*(?:(?:so|then|now|just|and|or|first|next|last|finally|tonight|today|tomorrow|this week|before you \w+)[,]?\s+)*"
    for part in re.split(r'[,;:]\s*', rest):
        if re.match(lead + DO_VERB.pattern, part, re.I):
            return True
    return bool(re.search(r"\byou(?:'ll| will| can| should| need to| have to| want to)\s+(?:\w+\s+)?" + DO_VERB.pattern, rest, re.I))


def payoff_row(sents, plan, brief):
    n = len(sents)
    if not n:
        return 0.0, 0.0, 'no ending'
    tail = sents[max(0, min(int(n * 0.6), n - 3)):]
    acts = [s for s in tail if is_action(s)]
    p_act = 0.0 if not acts else 4.0 if len(acts) == 1 else 6.0
    p_conc = 2.0 if any(concrete(s) or TIME_ANCHOR.search(s) or len(DO_VERB.findall(s)) >= 2 for s in acts) else 0.0
    notes = [f'{len(acts)} action line(s) in the ending' + (', one is concrete' if p_conc else '')]
    flat_terms = terms(' '.join(sents))
    tail_terms = terms(' '.join(sents[int(n * 0.6):]))
    p_plan = p_take = 0.0
    if isinstance(plan, dict) and plan.get('beats'):
        items = [b for b in plan['beats'] if b.get('role') == 'item']
        group = items or [b for b in plan['beats'] if b.get('role') == 'payoff']
        covered = 0
        for b in group:
            t = terms(b.get('so_what') or ('' if items else b.get('says')))
            if t and len(t & flat_terms) >= max(1, math.ceil(0.3 * len(t))):
                covered += 1
        cov = covered / len(group) if group else 0.0
        p_plan = 4.0 * cov
        notes.append(f'{covered} of {len(group)} {"items" if items else "payoff beats"} have a so-what the script says')
    else:
        notes.append('no plan, so so-what coverage is not checked')
    takeaway = (brief or {}).get('takeaway') or (plan.get('takeaway') if isinstance(plan, dict) else None)
    if takeaway:
        t = terms(takeaway)
        r = len(t & tail_terms) / len(t) if t else 0.0
        p_take = 3.0 if r >= 0.4 else 1.5 if r >= 0.2 else 0.0
        notes.append(f'the ending carries {round(r * 100)}% of the brief\'s takeaway')
    else:
        notes.append('no takeaway in the brief to check the ending against')
    return p_act + p_conc + p_plan + p_take, 15.0, '; '.join(notes)


GENERIC_VIEWER = re.compile(r'\b(everyone|everybody|anyone|anybody|all of you|people in general|the general public)\b', re.I)


def viewer_row(sents, plan, brief, cold):
    viewer = str((plan.get('viewer') if isinstance(plan, dict) else '') or (brief or {}).get('viewer') or '').strip()
    notes = []
    vroles = {stem(m) for m in ROLE.findall(viewer)}
    if not viewer:
        p_plan = 0.0
        notes.append('no viewer in a plan or brief')
    elif GENERIC_VIEWER.search(viewer) or len(vroles) >= 2:
        p_plan = 0.0
        notes.append(f'the plan\'s viewer is not one person ("{viewer[:40]}")')
    else:
        p_plan = 3.0
        notes.append('one viewer in the plan')
    flat = ' '.join(sents)
    others = {stem(m) for m in ROLE.findall(flat)} - vroles
    p_roles = 2.0 if not others else 1.0 if len(others) == 1 else 0.0
    if others:
        notes.append('the script also names ' + ', '.join(sorted(others)))
    qs = [s for s in sents[1:] if s.rstrip().endswith('?') and len(scriptlint.words(s)) <= 8 and not SNAP.match(s.strip())]
    p_q = 1.0 if len(qs) <= 1 else 0.5 if len(qs) == 2 else 0.0
    if len(qs) >= 2:
        notes.append(f'{len(qs)} short questions after the hook')
    you = sum(1 for s in sents if re.search(r"\byou(?:r|'re|'ll|'ve)?\b", s, re.I)) / max(1, len(sents))
    p_you = 1.0 if you >= 0.3 else 0.0
    p_cold = 3.0 if cold and cold.get('viewer_ok') else 0.0
    notes.append('the cold reader named this viewer' if p_cold else 'the cold reader did not name this viewer')
    return p_plan + p_roles + p_q + p_you + p_cold, 10.0, '; '.join(notes)


def clear_row(findings, cold):
    pts, cap, notes, soft = 10.0, 10.0, [], 0
    for lvl, _w, msg in findings:
        hard = any(k in msg for k in ('jargon', 'menu path', 'too long to say', 'command is spoken'))
        if lvl == 'ERROR' and hard:
            pts -= 3
            notes.append(msg.split(':')[0][:50])
            if 'menu path' in msg:
                cap = min(cap, 4.0)
        elif lvl == 'WARN' and (hard or 'words in one sentence' in msg):
            pts -= 1
            notes.append(msg.split(':')[0][:50])
        elif lvl == 'WARN' and any(k in msg for k in ('very short fragments', 'different names spoken', 'numbers spoken', 'qualifiers in the voice', 'say nearly the same thing')):
            soft += 1
    pts -= min(3, soft)
    if soft:
        notes.append(f'{soft} lint warning(s) about fragments, numbers, names or qualifiers')
    if cold and cold.get('present'):
        u, k = min(4, cold.get('unclear', 0)), min(2, cold.get('unknown', 0))
        pts -= u + k
        if u or k:
            notes.append(f'the cold reader quoted {cold.get("unclear", 0)} unclear line(s) and {cold.get("unknown", 0)} unknown word(s)')
    if 'menu path' in ' '.join(notes):
        notes.append('a spoken menu path or link (cap 4)')
    return max(0.0, pts), cap, '; '.join(notes) or 'no spoken link, command, jargon or run-on'


def ask_kinds(s):
    kinds = set()
    for m in ASK.finditer(s or ''):
        w = m.group(0).lower().split()[0]
        kinds.add('comment' if w == 'comment' else w)
    return kinds


def cta_row(sents, findings, goal=None):
    if not sents:
        return 0.0, 0.0, 'no ending'
    if any(lvl == 'ERROR' and 'tested keyword' in m for lvl, _w, m in findings):
        return 1.0, 1.0, 'the keyword is not one the brand has tested (cap 1)'
    last, prev = sents[-1], sents[-2] if len(sents) > 1 else ''
    k_last, k_prev = ask_kinds(last), ask_kinds(prev)
    if k_last:
        pts, note = 5.0, 'the last line asks: ' + ', '.join(sorted(k_last))
    elif k_prev:
        pts, note = 3.0, 'the ask is in the second-to-last line, not the last'
    else:
        return 0.0, 5.0, 'the last lines do not ask for anything'
    cap = 5.0
    if len(k_last | k_prev) >= 3:
        cap, note = 3.0, note + '; more than two asks (cap 3)'
    if any(lvl == 'WARN' and ('cta.keyword' in m or 'more than one keyword' in m) for lvl, _w, m in findings):
        cap, note = 3.0, note + '; the keyword does not match reel.json or there are two (cap 3)'
    if goal in GOAL_ASK and not ((k_last | k_prev) & GOAL_ASK[goal]):
        cap, note = 3.0, note + f'; the goal is {goal} and the ask does not match it (cap 3)'
    return pts, cap, note


# ---------------------------------------------------------------- the judged part

NAME_TO_ID = {name.lower(): cid for cid, name, _w, _u in CRITERIA}
NAME_TO_ID.update({cid: cid for cid, *_ in CRITERIA})
NAME_TO_ID.update({'open loop': 'loop', 'payoff, usable this week': 'payoff', 'payoff usable this week': 'payoff', 'so-what': 'payoff',
                   'call to action': 'cta', 'clear': 'clear', 'one-viewer': 'viewer'})


def load_judgment(path):
    """(data or None, problem). The judgment /script-score writes: build/script-judgment.json."""
    p = Path(path) if path else None
    if not p or not p.is_file():
        return None, ''
    try:
        data = json.loads(p.read_text(encoding='utf-8'))
    except Exception as e:
        return None, f'{p.name} is not valid JSON: {e}'
    if not isinstance(data, dict) or not isinstance(data.get('criteria'), dict):
        return None, f'{p.name} has no "criteria" object'
    return data, ''


def apply_judgment(rows, judgment, sents, cold_ok, script_hash, problem=''):
    """Fill each row's final points. The judgment may lower any criterion; it may raise one only within that criterion's band,
    only with quotes that are in the script and in the right place, and only when no quote anywhere in it is made up."""
    flat, starts = sentence_spans(sents)
    n = len(sents)
    state = {'status': 'none', 'problems': [problem] if problem else [], 'fabricated': []}
    crit = {}
    if judgment is not None:
        if str(judgment.get('script') or '') != script_hash:
            state['status'] = 'stale'
            state['problems'].append(f'the judgment is for script {judgment.get("script") or "(no hash)"}, these words are {script_hash}: score them again')
        else:
            state['status'] = 'applied'
            for key, val in judgment['criteria'].items():
                cid = NAME_TO_ID.get(str(key).strip().lower())
                if cid and isinstance(val, dict):
                    crit[cid] = val
                elif cid and isinstance(val, (int, float)):
                    crit[cid] = {'points': val}
    evid = {}
    for cid, val in crit.items():
        quotes = val.get('quotes') or ([val['quote']] if val.get('quote') else [])
        if isinstance(quotes, str):
            quotes = [quotes]
        evid[cid] = check_evidence(cid, quotes, flat, starts, n)
        state['fabricated'] += evid[cid]['fabricated']
    if state['fabricated']:
        state['status'] = 'untrusted'
        state['problems'].append(f'{len(state["fabricated"])} quote(s) are not in the script, so nothing is raised: "{state["fabricated"][0][:60]}"')
    for r in rows:
        code = min(r['code'], r['cap'])
        r['code'] = round(code, 1)
        r['raise_to'] = round(min(r['cap'], code + r['up']) if (r['id'] not in ('viewer', 'clear') or cold_ok) else code, 1)
        val = crit.get(r['id'])
        r['judged'] = None
        r['evidence'] = evid.get(r['id'])
        r['why'] = str((val or {}).get('why') or '')[:300]
        final, note = code, ''
        if val is not None and isinstance(val.get('points'), (int, float)):
            j = max(0.0, min(float(r['weight']), float(val['points'])))
            r['judged'] = j
            if j <= code:
                final = j
            elif r['up'] == 0:
                note = 'measured by code: the judgment may only lower it'
            elif state['status'] == 'untrusted':
                note = 'not raised: the judgment quotes words that are not in the script'
            elif r['id'] == 'viewer' and not cold_ok:
                note = 'not raised: no valid cold read'
            elif not evid[r['id']]['ok']:
                note = 'not raised: ' + evid[r['id']]['problem']
            else:
                final = min(j, r['raise_to'])
                if j > final:
                    note = f'raised only to {final:g}: the band for this criterion is +{r["up"]} on the code\'s {code:g}'
        r['points'] = round(final, 1)
        r['judge_note'] = note
    return state


def combine(rows, findings):
    errors = [m for lvl, _w, m in findings if lvl == 'ERROR']
    code_total = round(sum(r['code'] for r in rows), 1)
    total = round(sum(r['points'] for r in rows), 1)
    most = round(sum(r['raise_to'] for r in rows), 1)
    capped = bool(errors) and total > LINT_ERROR_CAP
    if errors:
        total = min(total, LINT_ERROR_CAP)
        most = min(most, LINT_ERROR_CAP)
        code_total = min(code_total, LINT_ERROR_CAP)
    return code_total, total, most, capped


def hooks_module(start):
    path = walk_file(start, ('.claude', 'skills', 'ig-reel', 'hookscore.py'))
    if not path:
        return None
    return load_py(path, 'hookscore_gate')


def detect_module(start):
    path = walk_file(start, ('.claude', 'skills', 'ig-human', 'detect.py'))
    if not path:
        return None, None
    mod = load_py(path, 'ig_human_detect_gate')
    lex_path = path.with_name('slop.json')
    lex = json.loads(lex_path.read_text(encoding='utf-8')) if lex_path.is_file() else {'words': [], 'phrases': [], 'structures': []}
    return mod, lex


def human_score(text, start, brand):
    mod, lex = detect_module(start)
    if not mod:
        return None
    _results, overall, verdict = mod.run(text, lex, brand=brand or {})
    checks = {k: {'score': round(v[0], 1), 'detail': v[1]} for k, v in _results.items()}
    return {'score': round(overall, 1), 'verdict': verdict, 'checks': checks}


def human_for(raw_text, project):
    """(score, floor) for gate.py, or None when the detector is not in this folder."""
    brand = brand_near(project)
    got = human_score(raw_text, project, brand)
    if not got:
        return None
    try:
        floor = float((brand.get('writing') or {}).get('human_score_min', FLOOR_DEFAULT))
    except (TypeError, ValueError):
        floor = FLOOR_DEFAULT
    return got['score'], floor


def keyword_list(brand):
    cta = brand.get('cta') if isinstance(brand.get('cta'), dict) else {}
    words = [str(k) for k in (cta.get('tested_keywords') or [])]
    for item in cta.get('keywords') or []:
        word = item.get('word') if isinstance(item, dict) else item
        if str(word or '').strip():
            words.append(str(word).strip())
    return words


def first_comment(text, brand):
    """The comment to put in out/first-comment.txt when the script says Comment WORD."""
    spoken = spoken_block(text)
    said = re.findall(r'\bcomment\s+([A-Za-z][A-Za-z0-9]{1,24})\b', spoken, re.I)
    if not said:
        return None
    word = said[-1].upper()
    cta = brand.get('cta') if isinstance(brand.get('cta'), dict) else {}
    sends = 'it'
    template = str(cta.get('first_comment') or "Comment {keyword} and I'll send {sends}.")
    for item in cta.get('keywords') or []:
        if isinstance(item, dict) and str(item.get('word') or '').strip().upper() == word:
            if item.get('sends'):
                sends = str(item['sends'])
            if item.get('first_comment'):
                template = str(item['first_comment'])
    try:
        line = template.format(keyword=word, sends=sends)
    except (KeyError, IndexError, ValueError):
        line = f"Comment {word} and I'll send {sends}."
    return {'keyword': word, 'line': line}



def reel_flags(target, brand):
    """(constant motion, explainer) for the reel the script belongs to, the same way `kit script` decides: constant motion when reel.json
    or the brand asks for it; the no-face explainer rules apply to a reel with the presenter off or constant motion and never to talking."""
    try:
        base = Path(target)
        d = base if base.is_dir() else base.parent
        cfg = json.loads((d / 'reel.json').read_text(encoding='utf-8')) if (d / 'reel.json').is_file() else {}
    except Exception:
        cfg = {}
    cfg = cfg if isinstance(cfg, dict) else {}
    qa = brand.get('qa') if isinstance(brand, dict) and isinstance(brand.get('qa'), dict) else {}
    constant = str(cfg.get('motion', '')).lower() == 'constant' or str(qa.get('motion', '')).lower() == 'constant'
    if str(cfg.get('style', '')).lower() == 'talking':
        return constant, False
    return constant, (True if (cfg.get('presenter') is False or constant) else None)


def score_text(raw, target, seconds=45, facts_file=None, brand=None, plan=None, cta_keyword=None, series=None, pace=None,
               brief=None, coldread=None, coldread_stale=False, judgment=None, judgment_problem='', goal=None):
    """brief: the dict read_brief() returns; coldread: the text of build/coldread.md or None; judgment: the parsed
    build/script-judgment.json or None. With none of them this is the code's score alone."""
    brand = brand if brand is not None else brand_near(target)
    spoken = spoken_block(raw)
    sents = scriptlint.sentences(scriptlint.spoken_text(raw))
    # Outside a brand folder there is no keyword list, so a draft is not failed for Comment WORD.
    # An empty list is a real list: no keyword has been tested, so Comment WORD fails.
    cta = brand.get('cta') if isinstance(brand, dict) and isinstance(brand.get('cta'), dict) else None
    tested = keyword_list(brand) if cta is not None else None
    pace_n = pace if pace else scriptlint.pace_for(scriptlint.find_root(Path(target) if not Path(target).is_dir() else Path(target)))[0]
    constant, explainer = reel_flags(target, brand)
    findings, nwords, est = scriptlint.lint(raw, plan, (), seconds, pace_n, cta_keyword, tested, series, visuals_required=constant, explainer=explainer)
    errors = [f for f in findings if f[0] == 'ERROR']
    warns = [f for f in findings if f[0] == 'WARN']
    try:
        floor = float((brand.get('writing') or {}).get('human_score_min', FLOOR_DEFAULT))
    except (TypeError, ValueError):
        floor = FLOOR_DEFAULT
    human = human_score(raw, target, brand)
    facts_status, facts_detail, facts_missing = facts_structure(spoken, facts_file)
    hook_mod = hooks_module(target)
    line = first_line(raw)
    h_score, h_verdict = 0.0, 'WEAK'
    if line and hook_mod:
        _r, h_score, h_verdict, _flags = hook_mod.run(line)
    brief = brief or {}
    promise = str((plan.get('promise') if isinstance(plan, dict) else '') or brief.get('promise') or '')
    viewer = str((plan.get('viewer') if isinstance(plan, dict) else '') or brief.get('viewer') or '')
    takeaway = str(brief.get('takeaway') or (plan.get('takeaway') if isinstance(plan, dict) else '') or '')
    cold = coldread_state(coldread, promise, takeaway, viewer, sents, coldread_stale)
    measured = {
        'hook': hook_row(sents, findings, hook_mod, hook_tool()),
        'loop': loop_row(findings, sents, plan, cold),
        'pace': pace_row(sents, est, seconds, pace_n, plan, findings),
        'payoff': payoff_row(sents, plan, brief),
        'viewer': viewer_row(sents, plan, brief, cold),
        'clear': clear_row(findings, cold),
        'cta': cta_row(sents, findings, goal),
    }
    rows = []
    for cid, name, weight, up in CRITERIA:
        got = measured[cid]
        pts, cap, detail = got[0], got[1], got[2]
        if cid in ('viewer', 'clear') and not cold['ok']:
            cap = min(cap, NO_COLDREAD_CAP)
            detail += f'; no valid cold read (cap {NO_COLDREAD_CAP})'
        rows.append({'id': cid, 'name': name, 'weight': weight, 'up': up, 'code': max(0.0, min(float(weight), pts)),
                     'cap': float(cap), 'detail': detail})
    script_hash = text_hash(raw)
    jstate = apply_judgment(rows, judgment, sents, cold['ok'], script_hash, judgment_problem)
    code_total, total, most, capped = combine(rows, findings)
    meta = scriptlint.series_meta(raw, plan, series)
    comment = first_comment(raw, brand or {})
    fails = []
    if errors:
        fails.append('lint')
    if human is None:
        fails.append('human')
    elif human['score'] < floor:
        fails.append('human')
    if facts_status == 'FAIL':
        fails.append('facts')
    if total < BAR:
        fails.append('retention')
    weakest = min(rows, key=lambda r: (r['points'] / r['weight'], r['weight'])) if rows else None
    return {
        'result': 'PASS' if not fails else 'FAIL',
        'fails': fails,
        'words': nwords,
        'seconds': round(est, 1),
        'script': script_hash,
        'lint': {'errors': len(errors), 'warnings': len(warns), 'findings': [{'level': a, 'where': b, 'message': c} for a, b, c in findings]},
        'human': None if human is None else {**human, 'floor': floor, 'met': human['score'] >= floor},
        'facts': {'status': facts_status, 'detail': facts_detail, 'missing': facts_missing},
        'retention': {'score': total, 'bar': BAR, 'met': total >= BAR, 'code_score': code_total, 'most_with_judgment': most,
                      'capped_by_lint': capped, 'line_max': int(math.floor(total + 1e-9)),
                      'weakest': weakest['name'] if weakest else None,
                      'checks': [{'id': r['id'], 'name': r['name'], 'weight': r['weight'], 'points': r['points'], 'code': r['code'],
                                  'cap': r['cap'], 'raise_to': r['raise_to'], 'judged': r['judged'], 'judge_note': r['judge_note'],
                                  'evidence': r['evidence'], 'why': r['why'], 'detail': r['detail']} for r in rows]},
        'coldread': cold,
        'judgment': jstate,
        'goal': goal,
        'series': meta,
        'first_comment': comment,
        'hook': {'line': line, 'score': round(h_score, 1), 'verdict': h_verdict},
    }


def render(report, label):
    L = [f'Gate A score: {label}', f'Words: {report["words"]} (about {report["seconds"]} s)  script {report.get("script", "?")}', '']
    lint = report['lint']
    L.append(f"Lint: {'PASS' if lint['errors'] == 0 else 'FAIL'}  ({lint['errors']} errors, {lint['warnings']} warnings)")
    for f in lint['findings']:
        if f['level'] == 'INFO':
            continue
        L.append(f"  {f['level']}: {f['message']}")
    h = report['human']
    if h is None:
        L.append('Human: FAIL  ig-human/detect.py was not found')
    else:
        L.append(f"Human: {h['score']:.1f}  floor {h['floor']:.0f}  {'MET' if h['met'] else 'NOT MET'}  ({h['verdict']})")
        for name, row in h['checks'].items():
            L.append(f"  {name}: {row['score']:.1f}  {row['detail']}")
    facts = report['facts']
    L.append(f"Facts: {facts['status']}  {facts['detail']}")
    cold = report.get('coldread') or {}
    if cold.get('ok'):
        L.append(f"Cold read: VALID  (retell carries {', '.join(cold['matched'])}; the reader named the viewer)")
    else:
        L.append(f"Cold read: NOT VALID  ({'; '.join(cold.get('problems') or ['missing'])}). One viewer and Clear aloud stay at {NO_COLDREAD_CAP} or under")
    j = report.get('judgment') or {}
    jtxt = {'none': 'none yet (the code\'s points only; /script-score writes build/script-judgment.json)',
            'applied': 'applied', 'stale': 'IGNORED', 'untrusted': 'UNTRUSTED (only lowerings count)'}.get(j.get('status'), j.get('status'))
    L.append(f"Judgment: {jtxt}" + (f"  ({'; '.join(j['problems'])})" if j.get('problems') else ''))
    r = report['retention']
    L.append(f"Retention: {r['score']:.1f} / 100  bar {r['bar']}  {'MET' if r['met'] else 'NOT MET'}"
             f"  (code alone {r['code_score']:.1f}; the most a judgment with evidence could make it {r['most_with_judgment']:.1f})")
    if r.get('capped_by_lint'):
        L.append(f'  capped at {LINT_ERROR_CAP}: the script has a lint ERROR (a must-pass failure)')
    for c in r['checks']:
        judged = '' if c['judged'] is None else f", judged {c['judged']:g}"
        L.append(f"  {c['name']} ({c['weight']}): {c['points']:.1f}  [code {c['code']:g}, cap {c['cap']:g}, up to {c['raise_to']:g} with evidence{judged}]  {c['detail']}")
        if c.get('judge_note'):
            L.append(f"      {c['judge_note']}")
    if report.get('series', {}).get('name'):
        ep = report['series'].get('episode')
        L.append(f"Series: {report['series']['name']}" + (f", episode {ep}" if ep else ''))
    if report.get('first_comment'):
        L.append(f"First comment: {report['first_comment']['line']}")
    if r['met']:
        L.append(f"Script review line may say at most {r['line_max']}/100 (weakest: {r['weakest']}) [script {report.get('script')}]")
    L.append(f"Result: {report['result']}" + (f"  ({', '.join(report['fails'])})" if report['fails'] else ''))
    return '\n'.join(L)


def read_text(p):
    p = Path(p) if p else None
    return p.read_text(encoding='utf-8') if p and p.is_file() else None


def read_plan(p):
    t = read_text(p)
    if t is None:
        return None
    try:
        return json.loads(t)
    except Exception as e:
        sys.exit(f'score: {Path(p).name} is not valid JSON: {e}')


def score_path(target, seconds=45, facts_explicit=None, plan_file=None, brief_file=None, coldread_file=None, judgment_file=None, write=True):
    path = Path(target)
    if path.is_dir() and seconds == 45:
        seconds = kitcore.reel_seconds(path)   # a reel folder says how long it is (reel.json "seconds"); the default 45 only applies without it
    if path.is_dir():
        raw, src = extract_script(path, '')
        plan = read_plan(plan_file or path / 'script-plan.json')
        series = cta_kw = None
        rj = path / 'reel.json'
        if rj.is_file():
            try:
                cfg = json.loads(rj.read_text(encoding='utf-8')) or {}
                series = cfg.get('series')
                cta = cfg.get('cta') if isinstance(cfg.get('cta'), dict) else {}
                cta_kw = cta.get('keyword')
            except Exception:
                pass
        cold_p = Path(coldread_file) if coldread_file else path / 'build' / 'coldread.md'
        stale = cold_p.is_file() and cold_p.stat().st_mtime + 1 < src.stat().st_mtime
        judgment, jprob = load_judgment(judgment_file or path / 'build' / 'script-judgment.json')
        facts_file = facts_path_for(path, facts_explicit)
        report = score_text(raw, path, seconds, facts_file, brand_near(path), plan, cta_kw, series,
                            brief=read_brief(read_text(brief_file or path / 'script-brief.md')), coldread=read_text(cold_p),
                            coldread_stale=stale, judgment=judgment, judgment_problem=jprob,
                            goal=read_goal(read_text(path / 'approvals.md')))
        if write:
            (path / 'build').mkdir(exist_ok=True)
            side = {'tool': 'kit score', 'script': report['script'], 'result': report['result'], 'fails': report['fails'],
                    'retention': report['retention'], 'coldread': report['coldread'], 'judgment': report['judgment'],
                    'lint_errors': report['lint']['errors'], 'goal': report['goal']}
            (path / 'build' / 'script-score.json').write_text(json.dumps(side, indent=1) + '\n', encoding='utf-8')
        return report, path.name
    if not path.is_file():
        sys.exit(f'score: no such file or reel folder: {path}')
    raw, src = extract_script(path, path.read_text(encoding='utf-8'))
    facts_file = facts_path_for(path, facts_explicit)
    judgment, jprob = load_judgment(judgment_file)
    report = score_text(raw, path, seconds, facts_file, brand_near(path), read_plan(plan_file),
                        brief=read_brief(read_text(brief_file)), coldread=read_text(coldread_file),
                        judgment=judgment, judgment_problem=jprob)
    return report, path.name


def verify_for_gate(project, seconds=45):
    """For gate.py, Gate A: score the reel folder again from its own files (script, plan, brief, cold read, judgment) and return
    the report. Gate A refuses a Script review line that claims more than report['retention']['score']."""
    report, _label = score_path(project, seconds, None, write=False)
    return report


def selftest():
    brand = {'writing': {'human_score_min': 70}, 'cta': {
        'tested_keywords': ['KIT'],
        'keywords': [{'word': 'KIT', 'sends': 'the setup notes'}],
        'first_comment': 'Comment {keyword} and I will send {sends}.',
    }}
    strong = (
        "# Series: Shop Checks\n# Episode: 2\n"
        "You've got until Friday to cut the Stripe fee on your till.\n"
        "That fee is 2.9 percent of every sale, about forty dollars a week on a small till.\n"
        "The catch?\n"
        "Stripe only drops it when you ask, and eight owners in ten never ask.\n"
        "Open the fee page, match it to last month's statement, and write down the rate.\n"
        "Then call and ask for the rate they give a shop of your size.\n"
        "Save this, and send it to the person who pays the bill.\n"
    )
    weak = (
        "Hey guys, welcome back to the channel.\n"
        "In this video I am going to show you how to leverage AI to unlock seamless growth for your business.\n"
        "It is important to delve into the robust landscape of tools and the future of technology.\n"
        "There are many things you should consider when you think about all of this.\n"
        "Watch till the end.\n"
    )
    root = REPO / 'template'
    a = score_text(strong, root, brand=brand)
    b = score_text(weak, root, brand=brand)
    assert a['lint']['errors'] == 0, a['lint']
    assert a['human'] and a['human']['met'], a['human']
    assert a['retention']['score'] > b['retention']['score'] + 25, (a['retention']['score'], b['retention']['score'])
    assert b['result'] == 'FAIL', b
    assert 'lint' in b['fails'] or 'human' in b['fails'] or 'retention' in b['fails']
    assert a['first_comment'] is None
    # with no plan and no cold read, the code alone cannot reach the bar: an 80 needs the plan, the cold read and the review
    assert a['retention']['most_with_judgment'] < BAR, a['retention']
    # the judged part: a raise needs a quote that is in the script, in the right place, and stays inside the band
    sents = scriptlint.sentences(scriptlint.spoken_text(strong))
    h = text_hash(strong)
    good = {'script': h, 'criteria': {'hook': {'points': 25, 'quotes': ["You've got until Friday to cut the Stripe fee on your till."]}}}
    g = score_text(strong, root, brand=brand, judgment=good)
    hook = next(c for c in g['retention']['checks'] if c['id'] == 'hook')
    assert hook['points'] == min(hook['cap'], hook['code'] + 3), hook
    fake = {'script': h, 'criteria': {'hook': {'points': 25, 'quotes': ["You have until Friday to cut every fee you pay."]}}}
    f = score_text(strong, root, brand=brand, judgment=fake)
    assert f['judgment']['status'] == 'untrusted' and f['judgment']['fabricated'], f['judgment']
    assert next(c for c in f['retention']['checks'] if c['id'] == 'hook')['points'] == hook['code']
    stale = {'script': '000000000000', 'criteria': {'hook': {'points': 25, 'quotes': [sents[0]]}}}
    assert score_text(strong, root, brand=brand, judgment=stale)['judgment']['status'] == 'stale'
    misplaced = {'script': h, 'criteria': {'payoff': {'points': 15, 'quotes': [sents[0]]}}}
    m = score_text(strong, root, brand=brand, judgment=misplaced)
    pay = next(c for c in m['retention']['checks'] if c['id'] == 'payoff')
    assert pay['points'] == pay['code'] and 'last 40%' in pay['judge_note'], pay
    lower = {'script': h, 'criteria': {'pace': {'points': 3}}}
    assert next(c for c in score_text(strong, root, brand=brand, judgment=lower)['retention']['checks'] if c['id'] == 'pace')['points'] == 3
    commented = (
        "You've got until Friday to cut the card fee on your till.\n"
        "The catch?\n"
        "Your provider only drops it when you ask.\n"
        "Open the fee page and match it to last month.\n"
        "Comment KIT and I will send the notes.\n"
    )
    c = score_text(commented, root, brand=brand)
    assert c['first_comment'] and c['first_comment']['keyword'] == 'KIT', c['first_comment']
    assert 'setup notes' in c['first_comment']['line']
    bad_kw = commented.replace('KIT', 'FREEBIE')
    d = score_text(bad_kw, root, brand=brand)
    assert d['lint']['errors'] >= 1, d['lint']
    assert d['retention']['score'] <= LINT_ERROR_CAP
    # the cold read: a retell in the reader's own words that carries the promise counts; a copy of the script does not
    plan = {'viewer': 'a small shop owner', 'promise': 'cut the card fee on your till before Friday', 'beats': []}
    own = ("(a) Cutting the card fee a shop pays.\n(b) Small shop owners.\n(c) Ask my card company for a lower fee.\n(d) Answered.\n"
           "(e) None.\n(f) None.\n(g) None.\n(h) Your card company charges a fee on every sale. They only lower it if you call them. "
           "So check last month's rate and phone them before Friday.\n")
    ok = coldread_state(own, plan['promise'], '', plan['viewer'], sents)
    assert ok['ok'] and ok['viewer_ok'], ok
    copied = own.replace("(h) Your card", "(h) " + ' '.join(sents[3:5]) + " Your card")
    assert not coldread_state(copied, plan['promise'], '', plan['viewer'], sents)['ok']
    off = coldread_state(own.replace('Small shop owners', 'Teenagers'), plan['promise'], '', plan['viewer'], sents)
    assert not off['viewer_ok'] and not off['ok']
    print('score selftest: ok')
    print('strong retention', a['retention']['score'], 'code', a['retention']['code_score'], 'human', a['human']['score'])
    print('weak retention', b['retention']['score'], 'human', None if not b['human'] else b['human']['score'], 'fails', b['fails'])


def record_review(target, report):
    """kit score <reel> --record: write the "Script review:" line Gate A reads, from this score's OWN result and nothing typed by hand.
    Only when the whole score is a PASS (the bar, the human floor, no lint error, a current fact check) and the judgment was applied
    from a fresh blind judge (status "applied"); the line carries the fingerprint of the words as they are now and claims at most
    the points kit score gives. Anything else: nothing is written and it says why. Returns the exit code."""
    path = Path(target)
    if not path.is_dir():
        print('score --record: give a reel folder')
        return 2
    j = report.get('judgment') or {}
    cold = report.get('coldread') or {}
    why = []
    if report.get('result') != 'PASS':
        why.append('the score is not a PASS (' + ', '.join(report.get('fails') or ['see the report']) + ')')
    if j.get('status') != 'applied':
        why.append(f"the blind judgment is not applied (status {j.get('status')}): a fresh judge has to write build/script-judgment.json")
    if not cold.get('ok'):
        why.append('the cold read is not valid for these words')
    if why:
        print('score --record: nothing written, because ' + '; '.join(why))
        return 1
    r = report['retention']
    line = f"- Script review: meets the bar ({r['line_max']}/100; weakest: {r['weakest']}) [script {report.get('script')}] (written by kit score from its own result)"
    f = path / 'approvals.md'
    text = f.read_text(encoding='utf-8') if f.is_file() else '# Approvals\n\n'
    f.write_text(text.rstrip('\n') + '\n' + line + '\n', encoding='utf-8')
    print('score --record: wrote ' + line)
    return 0


def main():
    if '--selftest' in sys.argv:
        selftest()
        return
    args = sys.argv[1:]
    if not args or args[0].startswith('--'):
        sys.exit(__doc__)
    target = args[0]
    seconds = 45.0
    as_json = '--json' in args

    def opt(name):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else None
    if opt('--seconds'):
        seconds = float(opt('--seconds'))
    report, label = score_path(target, seconds, opt('--facts'), opt('--plan'), opt('--brief'), opt('--coldread'), opt('--judgment'),
                               write='--no-write' not in args)
    if as_json:
        print(json.dumps(report, indent=2))
    else:
        print(render(report, label))
    if '--record' in args:
        sys.exit(record_review(target, report))
    sys.exit(0 if report['result'] == 'PASS' else 1)


if __name__ == '__main__':
    main()
