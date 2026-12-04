#!/usr/bin/env python3
"""localize.py: the ad localizer's two halves (kit localize). It does NOT translate: Claude translates, this tool prepares the work and checks it.
Local files only, no network, no key, nothing is voiced or rendered.

  python3 localize.py prepare <reel> --to es[,de,...] [--json]
  python3 localize.py check <reel-or-variant> --from <slug> [--lang es] [--json]

prepare makes a sibling reel folder <slug>-<lang> for each language (next to the reel, so a dated brand layout works): reel.json with
"language" and "localized_from", the script-plan and the visual-plan (the same shot ids), and <slug>-<lang>/translation-brief.md for the
translator: every sentence numbered, the PROTECTED items that must stay exactly as they are (brand and product names, numbers and units,
the call-to-action keyword, @handles, URLs), the sentence count and the beat count to keep, the cue words of every beat (cues are words that
must really be spoken, so each one is re-chosen in the new language), the length budget (the original's seconds with a 25 percent allowance,
because some languages run longer), the script's glyph coverage (which font the language needs and whether it is already here) and the voice
note (the voice must speak the language). It writes no script.txt: a script in the wrong language must never reach the voice. It never
overwrites a folder.

check compares the translation (<folder>/script.txt and its script-plan.json) with the source and prints PASS, WARN or FAIL for each rule:
the same number of sentences and of beats, the numbers preserved, the protected items intact, the length ratio, the glyph coverage, every
cue word present in the new script, no sentence left in the source language (a cheap heuristic: a sentence unchanged from the source or one
made of English function words), and no em dashes. Exit code 1 when any rule FAILs, 2 when it cannot run.
"""
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402
import glyphs             # noqa: E402  (only its tables: nothing is fetched here)
import scriptlint         # noqa: E402

TOOL = 'localize'
ALLOWANCE = 1.25
EM_DASH = chr(0x2014)

LANGUAGES = {
    'es': 'Spanish', 'de': 'German', 'fr': 'French', 'pt': 'Portuguese', 'it': 'Italian', 'nl': 'Dutch', 'pl': 'Polish', 'tr': 'Turkish',
    'sv': 'Swedish', 'da': 'Danish', 'no': 'Norwegian', 'fi': 'Finnish', 'cs': 'Czech', 'ro': 'Romanian', 'hu': 'Hungarian', 'id': 'Indonesian',
    'ms': 'Malay', 'vi': 'Vietnamese', 'ru': 'Russian', 'uk': 'Ukrainian', 'bg': 'Bulgarian', 'el': 'Greek', 'ar': 'Arabic', 'he': 'Hebrew',
    'hi': 'Hindi', 'bn': 'Bengali', 'ta': 'Tamil', 'th': 'Thai', 'ka': 'Georgian', 'hy': 'Armenian', 'ja': 'Japanese', 'ko': 'Korean',
    'zh': 'Chinese', 'en': 'English',
}
LANG_SCRIPT = {'ar': 'arabic', 'he': 'hebrew', 'hi': 'devanagari', 'bn': 'bengali', 'ta': 'tamil', 'th': 'thai', 'ka': 'georgian', 'hy': 'armenian',
               'ja': 'japanese', 'ko': 'korean', 'zh': 'chinese', 'ru': 'cyrillic', 'uk': 'cyrillic', 'bg': 'cyrillic', 'el': 'greek'}
# rough letters (or characters) spoken per second, only used as a ratio against English to turn a text length into a time
LETTERS_PER_SECOND = {'en': 15.0, 'ja': 6.5, 'zh': 5.0, 'ko': 8.0, 'th': 12.0, 'ar': 13.0, 'he': 13.0, 'hi': 14.0}
# letters that ship with the kit (Latin and its extensions, Vietnamese, Greek, Cyrillic) and common punctuation and symbols
SHIPPED = [(0x0020, 0x024F), (0x1E00, 0x1EFF), (0x0370, 0x03FF), (0x1F00, 0x1FFF), (0x0400, 0x052F), (0x2000, 0x206F), (0x20A0, 0x20CF), (0x2190, 0x21FF), (0x2600, 0x27BF),
           (0x3000, 0x303F), (0xFF00, 0xFFEF), (0x00A0, 0x00FF)]
SPELLED_EN = {'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'twelve': 12, 'twenty': 20}
SPELLED = {
    'es': {'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5, 'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9, 'diez': 10, 'doce': 12, 'veinte': 20, 'uno': 1, 'una': 1},
    'de': {'zwei': 2, 'drei': 3, 'vier': 4, 'fünf': 5, 'sechs': 6, 'sieben': 7, 'acht': 8, 'neun': 9, 'zehn': 10, 'zwölf': 12, 'zwanzig': 20, 'eins': 1},
    'fr': {'deux': 2, 'trois': 3, 'quatre': 4, 'cinq': 5, 'six': 6, 'sept': 7, 'huit': 8, 'neuf': 9, 'dix': 10, 'douze': 12, 'vingt': 20, 'un': 1, 'une': 1},
    'pt': {'dois': 2, 'duas': 2, 'três': 3, 'tres': 3, 'quatro': 4, 'cinco': 5, 'seis': 6, 'sete': 7, 'oito': 8, 'nove': 9, 'dez': 10, 'doze': 12, 'vinte': 20, 'um': 1, 'uma': 1},
    'it': {'due': 2, 'tre': 3, 'quattro': 4, 'cinque': 5, 'sei': 6, 'sette': 7, 'otto': 8, 'nove': 9, 'dieci': 10, 'dodici': 12, 'venti': 20, 'uno': 1},
    'nl': {'twee': 2, 'drie': 3, 'vier': 4, 'vijf': 5, 'zes': 6, 'zeven': 7, 'acht': 8, 'negen': 9, 'tien': 10, 'twaalf': 12, 'twintig': 20, 'één': 1, 'een': 1},
}
ENGLISH_WORDS = set('the and you your are this that with for have they what how why but from not can would should will were been just your our their'.split())
ENGLISH_NOT_FOR = {'nl': {'are'}, 'de': {'will', 'was', 'were'}, 'sv': {'are'}, 'da': set(), 'no': set()}   # words that are also real words in that language
NOT_NAMES = scriptlint.NAMES_OK | {'I', "I'm", "I'll", "I've", "I'd"}
NUM_RE = re.compile(r'(?<![\w.,])[$€£]?\d+(?:[   ]\d{3})*(?:[.,]\d{3})*(?:[.,]\d+)?\s?%?')
URL_RE = re.compile(r'(?:https?://|www\.)[^\s,;)]+|\b[\w-]+\.(?:com|org|net|io|ai|co|app|shop|store|me)(?:/[^\s,;)]*)?\b', re.I)
HANDLE_RE = re.compile(r'(?<![\w@])@[A-Za-z0-9_.]{2,}')


def refuse(msg, code=2):
    print(f'{TOOL}: {msg}', file=sys.stderr)
    sys.exit(code)


# ── text ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
def is_note(line):
    return line.strip().startswith(('#', '//', '['))


def clean(line):
    try:
        import direction
        return direction.clean_line(line)
    except ImportError:
        return line


def spoken_lines(raw, markers=False):
    out = [l.strip() for l in raw.splitlines() if l.strip() and not is_note(l)]
    return out if markers else [clean(l) for l in out]


def split_sentences(line):
    return [s.strip() for s in re.split(r'(?<=[.!?…؟।])\s+|(?<=[。！？])\s*', line.strip()) if s.strip()]


def sentences_of(raw, markers=False):
    return [s for l in spoken_lines(raw, markers) for s in split_sentences(l)]


def has_item(text, item):
    """Is `item` in `text` as a whole word or phrase (BAKE is not found inside BagelBake), ignoring case?"""
    return bool(re.search(r'(?<![\w@])' + re.escape(fold(item)) + r'(?![\w])', fold(text)))


def fold(s):
    return unicodedata.normalize('NFC', s).casefold()


def tokens(s):
    return re.findall(r"[^\W_]+(?:['’][^\W_]+)*", fold(s))


def ascii_digits(s):
    return ''.join(str(unicodedata.decimal(c, c)) if not c.isascii() and unicodedata.decimal(c, None) is not None else c for c in s)


def norm_num(tok):
    t = re.sub(r'[   ]', '', tok.strip().lstrip('$€£').rstrip('%').strip())
    try:
        if re.fullmatch(r'\d{1,3}(?:[.,]\d{3})+', t):
            return float(re.sub(r'[.,]', '', t))
        if re.fullmatch(r'\d+[.,]\d+', t):
            return float(t.replace(',', '.'))
        return float(t)
    except ValueError:
        return None


def numbers_in(text):
    """[(value, shown)] digit numbers of a text, thousands separators and decimal commas understood."""
    out = []
    for m in NUM_RE.finditer(ascii_digits(text)):
        v = norm_num(m.group(0))
        if v is not None:
            out.append((v, m.group(0).strip()))
    return out


def spelled_in(sents, lang):
    """Spelled-out numbers as [value]: in English only the clear ones (two to ten, twelve, twenty, and a sentence that is just "One."), in a
    dictionary language the same words, and a one only when it is the whole sentence (an enumerator)."""
    table = SPELLED_EN if lang == 'en' else SPELLED.get(lang)
    if table is None:
        return None
    out = []
    for s in sents:
        toks = tokens(s)
        if len(toks) == 1 and (toks[0] in table or (lang == 'en' and toks[0] == 'one')):
            out.append(1 if lang == 'en' and toks[0] == 'one' else table[toks[0]])
            continue
        out += [table[t] for t in toks if t in table and table[t] > 1]
    return out


def letters(text):
    return sum(1 for c in text if c.isalpha())


def script_of_char(c):
    o = ord(c)
    for name, (ranges, _) in glyphs.SYSTEMS.items():
        if any(a <= o <= b for a, b in ranges):
            return name
    return None


def in_shipped(c):
    o = ord(c)
    return any(a <= o <= b for a, b in SHIPPED)


def systems_used(text):
    needed = [name for name, (ranges, _) in glyphs.SYSTEMS.items() if glyphs.uses(text, ranges)]
    if 'japanese' in needed and 'chinese' in needed:
        needed.remove('chinese')
    return needed


# ── what the source holds ────────────────────────────────────────────────────────────────────────────────────────────
def protected_items(reel, cfg, sents):
    """[{kind, text, sentences}] that must survive a translation untouched."""
    brand = {}
    root = kitcore.brand_root(reel)
    if root:
        brand = kitcore.read_json(root / 'brand' / 'brand.json', {}) or {}
    wanted = []

    def add(kind, text):
        t = str(text or '').strip()
        if len(t) >= 2 and fold(t) not in {fold(w[1]) for w in wanted}:
            wanted.append((kind, t))
    cta = cfg.get('cta') if isinstance(cfg.get('cta'), dict) else {}
    add('cta keyword', cta.get('keyword'))
    b = cfg.get('brand') if isinstance(cfg.get('brand'), dict) else {}
    add('brand name', b.get('name'))
    add('brand name', brand.get('name'))
    add('handle', b.get('handle'))
    add('handle', brand.get('handle'))
    add('product name', cfg.get('product'))
    prods = brand.get('products') or cfg.get('products') or []
    for p in prods if isinstance(prods, list) else []:
        add('product name', p.get('name') if isinstance(p, dict) else p)
    extra = cfg.get('protected')
    for p in extra if isinstance(extra, list) else []:
        add('protected (reel.json)', p)
    text = ' '.join(sents)
    for m in URL_RE.finditer(text):
        add('url', m.group(0).rstrip('.,;)'))
    for m in HANDLE_RE.finditer(text):
        add('handle', m.group(0).rstrip('.'))
    items = []
    for kind, t in wanted:
        hits = [i + 1 for i, s in enumerate(sents) if has_item(s, t)]
        if kind in ('brand name', 'handle', 'product name') and not hits and kind != 'handle':
            pass                                          # a name from brand.json that this script never says is simply not in this ad
        if hits or kind in ('cta keyword', 'protected (reel.json)'):
            items.append({'kind': kind, 'text': t, 'sentences': hits})
    return items


def likely_names(sents, known):
    """Capitalised words in the middle of a sentence, and ALL-CAPS words: probably names or acronyms. Reported, only a WARN when they vanish."""
    found, seen = [], {fold(k['text']) for k in known}
    for i, s in enumerate(sents):
        words = re.findall(r"[A-Za-z0-9][A-Za-z0-9'’-]*", s)
        for j, w in enumerate(words):
            if w in NOT_NAMES or fold(w) in seen or len(w) < 2:
                continue
            if (j > 0 and w[0].isupper() and not w.isupper() and not re.fullmatch(r'\d+\w*', w)) or (w.isupper() and len(w) >= 2 and not w.isdigit()):
                seen.add(fold(w))
                found.append({'text': w, 'sentences': [i + 1]})
    return found


def plan_beats(folder):
    plan = kitcore.read_json(Path(folder) / 'script-plan.json')
    beats = plan.get('beats') if isinstance(plan, dict) else None
    return beats if isinstance(beats, list) else None


def cues_of(beat):
    c = beat.get('cue') if isinstance(beat, dict) else None
    return [str(x) for x in (c if isinstance(c, list) else [c]) if str(x or '').strip()]


def cue_spoken(cue, spoken_text):
    if re.search(r'[぀-ヿ㐀-鿿가-힯฀-๿]', cue):
        return fold(cue) in fold(spoken_text)
    ct, st = tokens(cue), tokens(spoken_text)
    return bool(ct) and any(st[i:i + len(ct)] == ct for i in range(len(st) - len(ct) + 1))


def source_seconds(src, sents):
    words = kitcore.load_words(src)
    if isinstance(words, list) and len(words) > 3:
        try:
            return round(float(words[-1]['e']) - float(words[0]['s']), 1), 'measured from build/words.json'
        except (KeyError, TypeError, ValueError):
            pass
    root = kitcore.brand_root(src)
    pace, how = scriptlint.pace_for(root)
    n = sum(len(scriptlint.words(s)) for s in sents)
    return round(n / pace, 1), f'estimated: {n} words at {pace} words a second ({how})'


def lang_rate(lang):
    return LETTERS_PER_SECOND.get(lang, LETTERS_PER_SECOND['en'])


# ── prepare ──────────────────────────────────────────────────────────────────────────────────────────────────────────
def glyph_note(lang):
    script = LANG_SCRIPT.get(lang)
    if script in glyphs.SYSTEMS:
        fname = glyphs.SYSTEMS[script][1][1]
        have = (glyphs.FONT_DIR / fname).exists()
        return (f'{LANGUAGES.get(lang, lang)} is written in the {script} script, so the kit needs the font {fname}: '
                + ('it is already in studio/fonts.' if have else 'it is not installed yet; `python3 tools/glyphs.py check <folder>` downloads it once (needs the network) after the script is written.')
                + ' Write the script in that script, not in Latin letters.'), script, have
    if script in ('cyrillic', 'greek'):
        return f'{LANGUAGES.get(lang, lang)} is written in the {script} script, which ships with the kit: no font to fetch.', script, True
    return f'{LANGUAGES.get(lang, lang)} uses the Latin alphabet (with its accents), which ships with the kit: no font to fetch. Keep every accent and special letter the language needs{" (and the opening marks ¿ and ¡)" if lang == "es" else ""}.', 'latin', True


def voice_note(folder, lang):
    v = kitcore.voice_settings(folder)
    prov = v.get('provider', 'elevenlabs')
    bits = [f'provider {prov}', f'model {v.get("model", "?")}']
    if v.get('voice_id'):
        bits.append(f'voice_id {v["voice_id"]}' + (f' ({v["voice_name"]})' if v.get('voice_name') else ''))
    else:
        bits.append('no voice_id in reel.json or brand.json: the saved default voice is used')
    L = [f'This reel will be voiced with: {", ".join(bits)}; the language code sent is "{v.get("language", lang)}" (from reel.json "language").',
         f'The voice must speak {LANGUAGES.get(lang, lang)}. Look for one made for it before spending credits: `python3 tools/voicebank.py search "warm clear narrator" --lang {lang}`, then `python3 tools/voicebank.py use <voice_id> --language {lang}` '
         '(reel.json "voice" for this folder only). A voice that speaks only English reads the new words with an English accent.']
    if prov in ('local', 'auto', 'command'):
        L.append('The built-in or command voice may not speak this language: test a sentence first (`kit suggest elevenlabs` lists the upgrade).')
    return L


def brief_md(src, dest, lang, cfg):
    raw = (src / 'script.txt').read_text(encoding='utf-8')
    sents = sentences_of(raw, markers=True)
    plain = [clean(s) for s in sents]
    items = protected_items(src, cfg, plain)
    names = likely_names(plain, items)
    beats = plan_beats(src)
    secs, how = source_seconds(src, plain)
    name = LANGUAGES.get(lang, lang)
    nums = [(i + 1, shown) for i, s in enumerate(plain) for _, shown in numbers_in(s)]
    L = [f'# Translation brief: {src.name} into {name} ({lang})', '',
         f'Translate the {len(sents)} numbered sentences below into {name}. Write the result to `{dest.name}/script.txt`. This brief is for the translator (Claude): '
         'no tool translates for you, and `kit localize check` only compares what you write with the source. This is an ad: keep it as plain, spoken and short as the original, not a literal word-for-word copy, '
         'and keep every claim exactly as cleared (no new claim, no stronger promise).', '',
         '## Rules', '',
         f'- Keep exactly {len(sents)} sentences, in the same order, one source sentence to one translated sentence (a sentence ends with . ! or ?). Keep the same line breaks. Do not merge or split.',
         '- Keep every PROTECTED item below exactly as written. Do not translate, respell or move them out of their sentence.',
         '- Keep every number with the same value. Write numbers as digits (10,000 or 10.000 are both fine; the value must not change). Keep % and currency symbols.',
         '- No em dashes anywhere; use a comma, a full stop or a hyphen.',
         '- Keep the voice markers in the same places (`*stress*`, `{pause 0.3}`, `{slow}...{/slow}`): they are not words. Lines that start with # or // are notes and are not spoken; leave them as they are.',
         '- Re-write nothing about the offer. The call to action names the button the platform shows; keep its meaning and its keyword.', '',
         f'## The {len(sents)} sentences', '']
    for i, s in enumerate(sents, 1):
        tags = [it['text'] for it in items if i in it['sentences']]
        nm = [shown for n, shown in nums if n == i]
        extra = (f'   [keep: {", ".join(tags)}]' if tags else '') + (f'   [numbers: {", ".join(nm)}]' if nm else '')
        L.append(f'{i}. {s}{extra}')
    L += ['', '## PROTECTED (must stay untouched)', '']
    if items:
        L += ['| kind | item | in sentence(s) |', '|---|---|---|']
        for it in items:
            L.append(f'| {it["kind"]} | `{it["text"]}` | {", ".join(map(str, it["sentences"])) or "(not spoken: keep it wherever it appears, for example on screen)"} |')
    else:
        L.append('No brand name, product name, keyword, handle or URL was found in this script or its reel.json. If a name must stay in English, add `"protected": ["Name"]` to reel.json and prepare again.')
    if names:
        L += ['', 'Likely names or acronyms (capitalised in the middle of a sentence, or ALL CAPS). Probably keep them; `check` warns if one disappears:', '']
        L += [f'- `{n["text"]}` (sentence {", ".join(map(str, n["sentences"]))})' for n in names]
    L += ['', '## Numbers (same value in the translation)', '']
    L += [f'- sentence {n}: {shown}' for n, shown in nums] or ['None in the script.']
    L += ['', '## Keep the shape', '',
          f'- Sentences: {len(sents)}.',
          f'- Beats in script-plan.json: {len(beats) if beats is not None else "no script-plan.json in the source, so none to keep"}.', '']
    if beats:
        L += ['## Cue words, per beat (re-choose each in the new language)', '',
              f'A cue is the word the picture changes on. It must be a word that is REALLY spoken in that beat\'s sentence, in the translated script: the plan cannot cue a word the voice never says. '
              f'After translating, open `{dest.name}/script-plan.json` and change every beat\'s `cue` (and `says`, `visual` if they quote words) to a word of the translation. Keep the beats, their ids and their order.', '',
              '| beat | role | source cue | spoken in source sentence | new cue (you choose, from the translated sentence) |', '|---|---|---|---|---|']
        for b in beats:
            cs = cues_of(b)
            where = []
            for c in cs:
                hit = next((i + 1 for i, s in enumerate(plain) if cue_spoken(c, s)), None)
                where.append(str(hit) if hit else '?')
            L.append(f'| {b.get("id", "?")} | {b.get("role", "")} | {", ".join(cs) or "-"} | {", ".join(where) or "-"} | |')
        L.append('')
    est_note = f'{secs} s ({how})'
    L += ['## Length budget', '',
          f'- The source runs {est_note}. A language may run longer: the budget is {round(secs * ALLOWANCE, 1)} s (25 percent more). '
          f'`check` estimates the translation\'s time from its letters against the source\'s, so a translation over the budget FAILs and one close to it WARNs.',
          f'- If a sentence runs long, cut a word that carries no claim, not a number or a protected item. The first sentence (the hook) must still land in about 5 s.', '']
    g, script, have = glyph_note(lang)
    L += ['## Glyph coverage', '', f'- {g}', '']
    L += ['## Voice', ''] + [f'- {x}' for x in voice_note(dest, lang)] + ['']
    L += ['## After you translate', '',
          f'1. Write `{dest.name}/script.txt` and update the cues in `{dest.name}/script-plan.json`.',
          f'2. `kit localize check {dest.name} --from {src.name}` until nothing FAILs; answer each WARN in a line.',
          f'3. `kit script {dest.name}`, then the usual gates for this reel (Gate A before any voice credits: the words are new, so the old approval does not carry over).',
          f'4. `python3 tools/glyphs.py check {dest.name}` for the font, then voice it once with a voice that speaks {name}.',
          f'5. visual-plan.json was copied with the same shot ids, but its word indices and times belong to the source voice: after the voice, re-map each shot\'s `words` and every beat\'s `word` and `index` to the new build/words.json '
          '(the shots keep their ideas, heroes and zones), then `kit plan <folder> check`. Text that is baked into a shot as a string (a headline, a button) is also in the source language until you change it in that shot\'s code.', '']
    return '\n'.join(L)


def prepare(argv):
    f = kitcore.Flags(argv)
    pos = f.positional()
    if not pos:
        refuse('which reel? kit localize prepare <reel> --to es[,de,...]')
    src = kitcore.resolve_reel(pos[0])
    cfg = kitcore.read_json(src / 'reel.json')
    if not isinstance(cfg, dict):
        refuse(f'{src} has no reel.json, so it is not a reel')
    script = src / 'script.txt'
    if not script.is_file() or not spoken_lines(script.read_text(encoding='utf-8')):
        refuse(f'{src.name} has no script.txt with spoken lines: there is nothing to translate yet')
    to = f.get('to')
    if not isinstance(to, str) or not to.strip():
        refuse('say the languages: --to es or --to es,de,fr')
    langs = []
    for x in to.split(','):
        x = x.strip().lower()
        if not re.fullmatch(r'[a-z]{2,3}(?:-[a-z0-9]{2,8})?', x):
            refuse(f'"{x}" is not a language code (use es, de, fr, pt-br ...)')
        if x not in langs:
            langs.append(x)
    own = str(cfg.get('language') or 'en').lower()
    brand = kitcore.brand_root(src)
    dests = {x: src.parent / f'{src.name}-{x}' for x in langs}
    taken = [d.name for x, d in dests.items() if d.exists() or (brand and kitcore.find_reel(brand, d.name))]
    if taken:
        refuse('a folder already exists, so nothing was written (a translation is never overwritten): ' + ', '.join(taken))
    if own in langs:
        refuse(f'the source is already in "{own}": pick other languages')
    made = []
    for x, d in dests.items():
        d.mkdir(parents=True)
        c = dict(cfg)
        c['language'] = x
        c['localized_from'] = src.name
        (d / 'reel.json').write_text(json.dumps(c, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        for name in ('script-plan.json', 'visual-plan.json'):
            if (src / name).is_file():
                (d / name).write_bytes((src / name).read_bytes())
        (d / 'translation-brief.md').write_text(brief_md(src, d, x, c), encoding='utf-8')
        made.append({'language': x, 'folder': str(d), 'brief': str(d / 'translation-brief.md')})
    if f.on('json'):
        print(json.dumps({'source': str(src), 'made': made}, indent=2))
    else:
        for m in made:
            print(f'made {Path(m["folder"]).name}: {m["brief"]}')
        print('next: Claude translates each brief into its script.txt (and updates the cues in script-plan.json), then:')
        for m in made:
            print(f'  kit localize check {Path(m["folder"]).name} --from {src.name}')
    return 0


# ── check ────────────────────────────────────────────────────────────────────────────────────────────────────────────
class Rules:
    def __init__(self):
        self.rows = []

    def add(self, level, rule, detail):
        self.rows.append({'level': level, 'rule': rule, 'detail': detail})


def english_ratio(sentence, lang):
    toks = tokens(sentence)
    block = ENGLISH_NOT_FOR.get(lang, set())
    hits = [t for t in toks if t in ENGLISH_WORDS and t not in block]
    return len(hits), len(toks)


def check(argv):
    f = kitcore.Flags(argv)
    pos = f.positional()
    if not pos:
        refuse('which folder? kit localize check <reel> --from <slug>')
    tgt = kitcore.resolve_reel(pos[0])
    tcfg = kitcore.read_json(tgt / 'reel.json')
    if not isinstance(tcfg, dict):
        refuse(f'{tgt} has no reel.json, so it is not a reel')
    from_slug = f.get('from')
    if not isinstance(from_slug, str):
        from_slug = tcfg.get('localized_from')
    if not from_slug:
        refuse('which reel is the source? --from <slug> (a folder made by kit localize prepare remembers it)')
    src = kitcore.resolve_reel(from_slug, cwd=tgt.parent)
    if not (src / 'script.txt').is_file():
        refuse(f'the source {src} has no script.txt')
    lang = str(f.get('lang') if isinstance(f.get('lang'), str) else tcfg.get('language') or '').lower()
    R = Rules()
    if not lang:
        R.add('FAIL', 'language', 'reel.json has no "language": the voice and the captions would use the source language (set it, or pass --lang)')
        lang = 'en'
    elif lang == str(kitcore.read_json(src / 'reel.json', {}).get('language') or 'en').lower():
        R.add('WARN', 'language', f'the translation says "{lang}", the same language as the source')
    else:
        R.add('PASS', 'language', f'reel.json language is "{lang}" ({LANGUAGES.get(lang, "language code not in the kit\'s list")})')
    src_raw = (src / 'script.txt').read_text(encoding='utf-8')
    src_s = sentences_of(src_raw)
    t_file = tgt / 'script.txt'
    t_raw = t_file.read_text(encoding='utf-8') if t_file.is_file() else ''
    t_s = sentences_of(t_raw)
    if not t_s:
        R.add('FAIL', 'script', f'{tgt.name}/script.txt is missing or has no spoken lines: the translation is not written yet')
        return finish(R, tgt, src, lang, f)
    R.add('PASS', 'script', f'{len(t_s)} translated sentence(s) read from {tgt.name}/script.txt')
    # sentence count
    if len(t_s) == len(src_s):
        R.add('PASS', 'sentences', f'{len(t_s)} sentences, the same as the source')
    else:
        R.add('FAIL', 'sentences', f'the source has {len(src_s)} sentences and the translation {len(t_s)}: keep one translated sentence to each source sentence (the beats and the cues follow the sentences)')
    # beats
    sb, tb = plan_beats(src), plan_beats(tgt)
    if sb is None:
        R.add('PASS', 'beats', 'the source has no script-plan.json beats, nothing to keep')
    elif tb is None:
        R.add('WARN', 'beats', f'{tgt.name} has no script-plan.json: copy the source plan and re-choose its cues')
    elif len(sb) != len(tb):
        R.add('FAIL', 'beats', f'the source plan has {len(sb)} beats and the translation\'s plan {len(tb)}: keep the beats')
    else:
        R.add('PASS', 'beats', f'{len(tb)} beats, the same as the source')
    # numbers
    s_nums, t_nums = numbers_in(' '.join(src_s)), numbers_in(' '.join(t_s))
    s_d, t_d = Counter(v for v, _ in s_nums), Counter(v for v, _ in t_nums)
    s_sp = spelled_in(src_s, 'en')
    t_sp = spelled_in(t_s, lang)
    t_all = t_d + Counter(t_sp or [])
    miss_d = s_d - t_all
    if miss_d:
        shown = ', '.join(next(sh for v, sh in s_nums if v == k) for k in miss_d)
        R.add('FAIL', 'numbers', f'number(s) missing or changed in the translation: {shown}. Every number keeps its value (a changed number is a changed claim)')
    else:
        R.add('PASS', 'numbers', f'{len(s_nums)} digit number(s) in the source, every one is in the translation' if s_nums else 'no digit numbers in the source')
    extra = t_d - s_d - Counter(s_sp)
    if extra and not miss_d:
        R.add('WARN', 'numbers', 'the translation has number(s) the source does not: ' + ', '.join(next(sh for v, sh in t_nums if v == k) for k in extra))
    if s_sp:
        if t_sp is None:
            R.add('WARN', 'spelled numbers', f'the source spells out {sorted(set(s_sp))}; the kit cannot read spelled numbers in "{lang}": write them as digits so they can be checked')
        else:
            rem = t_all - s_d
            miss_s = Counter(s_sp) - rem
            if miss_s:
                R.add('WARN', 'spelled numbers', f'the source spells out {sorted(miss_s)} and the translation shows no matching number (a digit or the word): check the count')
            else:
                R.add('PASS', 'spelled numbers', 'every spelled-out number of the source is there')
    if '%' in src_raw and '%' not in t_raw:
        R.add('WARN', 'units', 'the source uses % and the translation does not')
    # protected
    cfg = kitcore.read_json(src / 'reel.json', {}) or {}
    items = protected_items(src, cfg, src_s)
    t_fold = fold(' '.join(t_s))
    lost = [it for it in items if not has_item(t_fold, it['text']) and it['sentences']]
    if lost:
        R.add('FAIL', 'protected', 'protected item(s) not found as written: ' + ', '.join(f'{it["text"]} ({it["kind"]}, sentence {",".join(map(str, it["sentences"]))})' for it in lost))
    else:
        R.add('PASS', 'protected', f'{len(items)} protected item(s), all intact' if items else 'no protected items found in the source')
    cta = [it for it in items if it['kind'] == 'cta keyword' and not it['sentences']]
    for it in cta:
        if not has_item(t_fold, it['text']):
            R.add('WARN', 'protected', f'the call-to-action keyword {it["text"]} is in reel.json but not spoken in the source or the translation')
    names = likely_names(src_s, items)
    gone = [n['text'] for n in names if not has_item(t_fold, n['text'])]
    if gone:
        R.add('WARN', 'names', 'name or acronym from the source not in the translation (keep it unless it must be translated): ' + ', '.join(gone))
    # cues
    if tb is not None:
        bad, count = [], 0
        for b in tb:
            for c in cues_of(b):
                count += 1
                if not cue_spoken(c, ' '.join(t_s)):
                    bad.append(f'{b.get("id", "?")}: "{c}"')
        if bad:
            R.add('FAIL', 'cues', 'cue word(s) not spoken in the new script (a cue must be a word the voice really says; re-choose it): ' + '; '.join(bad))
        else:
            R.add('PASS', 'cues', f'{count} cue word(s), every one is spoken in the new script' if count else 'the plan has no cues')
    else:
        R.add('WARN', 'cues', 'no script-plan.json in the translation, so the cues were not checked')
    # length
    secs, how = source_seconds(src, src_s)
    s_let, t_let = letters(' '.join(src_s)), letters(' '.join(t_s))
    src_lang = str(cfg.get('language') or 'en').lower()
    rate_src = s_let / secs if secs > 0 and s_let else lang_rate(src_lang)
    est = t_let / (rate_src * lang_rate(lang) / lang_rate(src_lang)) if rate_src else 0
    ratio = est / secs if secs else 0
    msg = f'about {est:.1f} s against the source\'s {secs} s ({how}): ratio {ratio:.2f}, allowance {ALLOWANCE:.2f} (a letter-count estimate; the real time comes with the voice)'
    if ratio > ALLOWANCE:
        R.add('FAIL', 'length', msg + '. Cut words that carry no claim')
    elif ratio > ALLOWANCE - 0.1:
        R.add('WARN', 'length', msg + '. Close to the limit')
    elif ratio < 0.6:
        R.add('WARN', 'length', msg + '. Much shorter than the source: was something dropped?')
    else:
        R.add('PASS', 'length', msg)
    # glyphs
    used = systems_used(' '.join(t_s))
    odd = sorted({c for c in ' '.join(t_s) if c.isalpha() and not in_shipped(c) and script_of_char(c) is None})
    expect = LANG_SCRIPT.get(lang)
    if odd:
        R.add('FAIL', 'glyphs', 'characters no font of the kit covers: ' + ' '.join(odd[:12]))
    elif used:
        missing = [n for n in used if not (glyphs.FONT_DIR / glyphs.SYSTEMS[n][1][1]).exists()]
        if missing:
            R.add('WARN', 'glyphs', f'the text needs the {", ".join(used)} font(s), not downloaded yet: `python3 tools/glyphs.py check {tgt.name}` fetches them once (network needed)')
        else:
            R.add('PASS', 'glyphs', f'the {", ".join(used)} font(s) the text needs are installed')
    else:
        R.add('PASS', 'glyphs', 'every character is covered by the fonts that ship with the kit')
    if expect in glyphs.SYSTEMS and expect not in used and not (expect == 'chinese' and 'japanese' in used):
        R.add('FAIL', 'glyphs', f'language "{lang}" is written in the {expect} script but the text has none of it: it is not translated, or it is written in Latin letters')
    # leftover source-language sentences
    left = []
    if lang != 'en':
        src_norm = {re.sub(r'\W+', '', fold(s)): i + 1 for i, s in enumerate(src_s)}
        for i, s in enumerate(t_s, 1):
            stripped = s
            for it in items:
                stripped = re.sub(re.escape(it['text']), '', stripped, flags=re.I)
            stripped = re.sub(r'\d[\d.,%]*', '', stripped)
            words_left = tokens(stripped)
            key = re.sub(r'\W+', '', fold(s))
            if len(words_left) >= 2 and key in src_norm:
                left.append(f"sentence {i} is word for word the source's sentence {src_norm[key]}")
                continue
            hits, total = english_ratio(stripped, lang)
            if total >= 4 and hits >= 3 and hits / total >= 0.3:
                left.append(f'sentence {i} still looks English ("{s[:50]}")')
    if left:
        R.add('FAIL' if any('word for word' in x for x in left) else 'WARN', 'leftover', '; '.join(left[:6]) + (f' (and {len(left) - 6} more)' if len(left) > 6 else ''))
    else:
        R.add('PASS', 'leftover', 'no sentence left in the source language' if lang != 'en' else 'the target is English: not checked')
    # em dashes
    anyd = t_raw.count(EM_DASH)
    if anyd:
        R.add('FAIL', 'em dashes', f'{anyd} em dash(es) in script.txt: use a comma, a full stop or a hyphen')
    else:
        R.add('PASS', 'em dashes', 'none')
    return finish(R, tgt, src, lang, f)


def finish(R, tgt, src, lang, f):
    fails = sum(1 for r in R.rows if r['level'] == 'FAIL')
    warns = sum(1 for r in R.rows if r['level'] == 'WARN')
    if f.on('json'):
        print(json.dumps({'target': str(tgt), 'source': str(src), 'language': lang, 'fails': fails, 'warnings': warns, 'rules': R.rows}, indent=2, ensure_ascii=False))
    else:
        print(f'localize check: {tgt.name} against {src.name} ({lang})')
        for r in R.rows:
            print(f'  {r["level"]:<4}  {r["rule"]}: {r["detail"]}')
        print(f'{"FAIL" if fails else "PASS"}: {fails} fail(s), {warns} warning(s)')
    return 1 if fails else 0


def main(argv):
    if not argv or argv[0] in ('-h', '--help', 'help'):
        print(__doc__)
        return 2
    if argv[0] == 'prepare':
        return prepare(argv[1:])
    if argv[0] == 'check':
        return check(argv[1:])
    refuse(f'unknown step "{argv[0]}": use prepare or check')


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
