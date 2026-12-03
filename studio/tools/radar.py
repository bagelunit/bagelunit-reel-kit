#!/usr/bin/env python3
"""radar.py: the content format radar (kit radar). It finds the reels in your niche that beat their own account's normal, sorts the winners by
FORMAT, and shows the formats that win but few accounts use. Local files only: it reads the posts the kit already saved for the accounts you
track (brand/research/<account>.csv, written by /content-calendar competitors sync or /account-audit --save-research) and never calls
anything. A gap is an idea to test, never a promise.

  python3 radar.py scan  [--brand <folder>] [--posts 25] [--winner 2] [--breakout 5] [--min-posts 8] [--json] [--no-write]
  python3 radar.py brief --format <id> [--brand <folder>] [--out <file>]
  python3 radar.py formats

scan   Per account it takes the last N reels (default 25) and compares each reel's views with the median of the account's OTHER reels
       (so a hit cannot lift its own bar). 2 times that median = WINNER, 5 times = BREAKOUT, so a small account's hit counts like a big one's.
       An account with fewer than --min-posts reels is listed but not ranked (too thin). Each winner gets a FORMAT: the tag Claude wrote in
       brand/radar-tags.json (the /radar skill), else a keyword guess from the caption. Then the formats are ranked: a format's hit rate
       (winners over posts), how many accounts use it, and how much YOU already use it (your own reels' reel.json format).
       GAPS: UNDERUSED WINNERS (a format whose hit rate beats the niche's overall rate while at most a quarter of the accounts use it) rank
       first; formats nobody posts are listed as UNTESTED (no evidence either way). Writes brand/radar.json and brand/radar.md.
brief  Turns one format into a brief for the hook and script stages (brand/radar-brief.md): the evidence (the winners with their ratios and
       links, never their words or footage), the section timeline of that format from studio/formats.json, and the rule: copy the idea and
       the structure, never the words, the footage or the voice.
Tags file brand/radar-tags.json: { "<post url>": { "format": "<id>", "hook": "<the hook in your own words>", "why": "<one line>" } }.
"""
import csv
import datetime
import json
import re
import statistics
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'radar'
FORMATS = {  # id: (label, caption pattern); first match in this order wins
    'list': ('a counted list (3 mistakes, 5 tools)', r'\b(\d+|three|four|five|six|seven|eight|nine|ten)\s+(mistakes|ways|tips|things|reasons|tools|steps|rules|signs|habits|hacks|secrets|apps|prompts)\b'),
    'steps': ('a how-to or tutorial', r'\b(step\s*\d|how to|tutorial|guide|walkthrough|in \d+ (minutes|steps))\b'),
    'myth-fact': ('a myth against the fact', r'\bmyths?\b|\b(stop|never)\s+\w+ing\b|\breality\b'),
    'before-after': ('a before and after', r'\bbefore\b.{0,20}\bafter\b|\btransformation\b'),
    'comparison': ('a comparison', r'\b(vs\.?|versus|better than|compared to|which is better)\b'),
    'take': ('an opinion or hot take', r"\b(unpopular|hot take|honestly|overrated|underrated|nobody (tells|talks)|the truth about)\b"),
    'news': ('news or a launch', r'\b(just (dropped|launched|released)|breaking|announced|new:|is out)\b'),
    'demo': ('a demo or screen recording', r'\b(demo|watch (me|this)|screen recording|i built|live build|building)\b'),
    'story': ('a personal story', r"\b(story|how i|i (was|lost|quit|made|spent|tried|built|got))\b"),
    'question': ('a question hook', r'\?'),
}
OTHER = 'other'
REEL_TYPES = {'', 'video', 'reel', 'reels', 'clips', 'clip', 'igtv'}


def num(v):
    try:
        return float(str(v).replace(',', '').strip())
    except (TypeError, ValueError):
        t = str(v or '').strip().lower().replace(',', '')
        m = re.match(r'^([\d.]+)\s*([km])$', t)
        return float(m.group(1)) * (1000 if m.group(2) == 'k' else 1e6) if m else None


def norm(h):
    return re.sub(r'[^a-z0-9]+', '_', str(h).strip().lower()).strip('_')


def read_posts(path):
    text = Path(path).read_text(encoding='utf-8-sig')
    rows = list(csv.DictReader(text.splitlines()))
    if not rows:
        return []
    heads = {norm(h): h for h in rows[0].keys()}
    pick = lambda *names: next((heads[n] for n in names if n in heads), None)       # noqa: E731
    vc, tc = pick('views', 'plays', 'video_views', 'videoplaycount', 'play_count'), pick('timestamp', 'date', 'publish_time', 'publish_date', 'taken_at')
    uc, cc, ty = pick('url', 'permalink', 'link'), pick('caption', 'title', 'description'), pick('type', 'product_type', 'media_type')
    if not vc or not tc:
        return []
    out = []
    for r in rows:
        v = num(r.get(vc))
        if v is None:
            continue
        if str(r.get(ty) or '').strip().lower() not in REEL_TYPES and ty:
            continue
        out.append({'views': v, 'when': str(r.get(tc) or '').strip(), 'url': str(r.get(uc) or '').strip(), 'caption': ' '.join(str(r.get(cc) or '').split())})
    out.sort(key=lambda p: p['when'], reverse=True)
    return out


def guess_format(caption):
    c = (caption or '').lower()
    for fid, (_, rx) in FORMATS.items():
        if re.search(rx, c):
            return fid
    return OTHER


def score_account(posts, n, winner, breakout, min_posts):
    recent = posts[:n]
    rows = []
    for i, p in enumerate(recent):
        others = [q['views'] for j, q in enumerate(recent) if j != i]
        base = statistics.median(others) if len(others) >= 3 else None
        ratio = (p['views'] / base) if base else None
        tier = 'breakout' if ratio and ratio >= breakout else 'winner' if ratio and ratio >= winner else 'normal'
        rows.append({**p, 'ratio': round(ratio, 2) if ratio else None, 'tier': tier, 'baseline': base})
    return rows, len(recent) >= min_posts


def load_tags(brand):
    t = kitcore.read_json(brand / 'brand' / 'radar-tags.json', {}) or {}
    return t if isinstance(t, dict) else {}


def own_formats(brand):
    counts = {}
    for _, d in kitcore.list_reels(brand):
        cfg = kitcore.read_json(d / 'reel.json', {}) or {}
        f = cfg.get('radar_format') or cfg.get('format')
        if not f and (d / 'script.txt').is_file():
            first = (d / 'script.txt').read_text(encoding='utf-8').strip().splitlines()[:1]
            f = guess_format(first[0] if first else '')
        if f:
            counts[f] = counts.get(f, 0) + 1
    return counts


def analyse(brand, a):
    files = sorted((brand / 'brand' / 'research').glob('*.csv')) if (brand / 'brand' / 'research').is_dir() else []
    tags = load_tags(brand)
    accounts, allrows = {}, []
    for f in files:
        posts = read_posts(f)
        if not posts:
            continue
        name = f.stem
        rows, ranked = score_account(posts, a['posts'], a['winner'], a['breakout'], a['min_posts'])
        for r in rows:
            tg = tags.get(r['url']) if r['url'] else None
            r['format'] = (tg or {}).get('format') or guess_format(r['caption'])
            r['tagged'] = bool(tg and tg.get('format'))
            r['hook'] = (tg or {}).get('hook', '')
            r['account'] = name
        accounts[name] = {'posts': len(rows), 'ranked': ranked, 'median': statistics.median([r['views'] for r in rows]) if rows else None,
                          'winners': sum(1 for r in rows if r['tier'] != 'normal'), 'breakouts': sum(1 for r in rows if r['tier'] == 'breakout')}
        if ranked:
            allrows += rows
    n_posts = len(allrows)
    overall = (sum(1 for r in allrows if r['tier'] != 'normal') / n_posts) if n_posts else 0.0
    mine = own_formats(brand)
    my_total = sum(mine.values()) or 1
    n_acc = max(1, len([x for x in accounts.values() if x['ranked']]))
    fmts = []
    for fid in list(FORMATS) + [OTHER]:
        rows = [r for r in allrows if r['format'] == fid]
        win = [r for r in rows if r['tier'] != 'normal']
        accs = {r['account'] for r in rows}
        wacc = {r['account'] for r in win}
        rate = (len(win) / len(rows)) if rows else 0.0
        used_by = len(accs) / n_acc
        own_share = mine.get(fid, 0) / my_total
        fmts.append({'format': fid, 'label': FORMATS.get(fid, ('everything else',))[0], 'posts': len(rows), 'winners': len(win), 'breakouts': sum(1 for r in win if r['tier'] == 'breakout'),
                     'accounts_using': len(accs), 'accounts_winning': len(wacc), 'hit_rate': round(rate, 3), 'you_used': mine.get(fid, 0),
                     'underused_winner': bool(fid != OTHER and len(rows) >= 2 and win and rate >= max(overall * 1.5, 0.2) and used_by <= 0.25 + 1e-9),
                     'score': round(rate * len(win) * (1 - own_share), 3), 'untested': bool(fid != OTHER and not rows)})
    gaps = sorted([f for f in fmts if f['underused_winner']], key=lambda f: -f['score'])
    untested = [f['format'] for f in fmts if f['untested']]
    winners = sorted([r for r in allrows if r['tier'] != 'normal'], key=lambda r: -(r['ratio'] or 0))
    return {'observed': datetime.date.today().isoformat(), 'settings': a, 'accounts': accounts, 'ranked_accounts': n_acc if n_posts else 0, 'reels_scored': n_posts,
            'overall_winner_rate': round(overall, 3), 'winners': winners[:40], 'formats': fmts, 'gaps': gaps, 'untested': untested,
            'untagged_winners': sum(1 for r in winners if not r['tagged']), 'tags_applied': sum(1 for r in winners if r['tagged'])}


def short(text, n=70):
    t = ' '.join(str(text).split())
    return t if len(t) <= n else t[:n - 1] + '...'


def markdown(res):
    L = ['# Content format radar', '',
         f'Read from the posts saved in brand/research on {res["observed"]}. Each reel is scored against the median of its own account\'s other reels '
         f'(winner {res["settings"]["winner"]:g}x, breakout {res["settings"]["breakout"]:g}x), so a small account\'s hit counts like a big one\'s. '
         'A gap is an idea to test, not a promise: it comes from a small sample.', '',
         f'**{res["reels_scored"]} reels scored across {res["ranked_accounts"]} ranked account(s); {int(round(res["overall_winner_rate"] * 100))}% beat their own normal by the winner bar.**']
    thin = [a for a, d in res['accounts'].items() if not d['ranked']]
    if thin:
        L.append(f'Too few reels to rank (under {res["settings"]["min_posts"]}): {", ".join("@" + a for a in thin)}.')
    L += ['']
    if not res['reels_scored']:
        L += ['Nothing to score yet: track accounts first (`/content-calendar competitors add <handle>` then `sync`), or import a file (`competitors.mjs import <handle> <file.csv>`).']
        return '\n'.join(L) + '\n'
    L += ['## Formats, by how often they beat their account\'s normal', '', '| format | reels | winners | accounts using | hit rate | you used |', '|---|---|---|---|---|---|']
    for f in sorted(res['formats'], key=lambda f: (-f['hit_rate'], -f['posts'])):
        if f['posts']:
            L.append(f'| {f["format"]} ({f["label"]}) | {f["posts"]} | {f["winners"]} ({f["breakouts"]} breakout) | {f["accounts_using"]} | {int(round(f["hit_rate"] * 100))}% | {f["you_used"]} |')
    L += ['', '## Gaps: formats that win while few accounts use them', '']
    L += [f'- **{g["format"]}** ({g["label"]}): {g["winners"]} of {g["posts"]} reels beat their account\'s normal ({int(round(g["hit_rate"] * 100))}%) and only {g["accounts_using"]} account(s) post it; you have used it {g["you_used"]} time(s). `kit radar brief --format {g["format"]}`' for g in res['gaps']] or ['- None clear yet: no format wins more than the niche\'s overall rate while staying rare.']
    if res['untested']:
        L += ['', f'Formats nobody tracked posts (no evidence either way): {", ".join(res["untested"])}.']
    L += ['', '## The top winners (small accounts count as much as big ones)', '']
    for r in res['winners'][:12]:
        L.append(f'- {r["ratio"]:g}x ({r["tier"]}) @{r["account"]}, {r["format"]}{"" if r["tagged"] else " (guessed)"}: {short(r["hook"] or r["caption"])} {r["url"]}')
    if res['untagged_winners']:
        L += ['', f'{res["untagged_winners"]} winner(s) are tagged by a keyword guess. Run /radar so Claude reads them and tags each format and hook in its own words (brand/radar-tags.json), then scan again.']
    return '\n'.join(L) + '\n'


def brief(brand, fid, res):
    data = json.loads((HERE.parent / 'formats.json').read_text(encoding='utf-8'))
    f = next((x for x in res['formats'] if x['format'] == fid), None)
    if not f:
        kitcore.fail(TOOL, f'no format "{fid}". Formats: ' + ', '.join(x['format'] for x in res['formats']))
    wins = [r for r in res['winners'] if r['format'] == fid][:8]
    L = [f'# Radar brief: {fid} ({f["label"]})', '',
         f'Why this: {f["winners"]} of {f["posts"]} reels in this format beat their own account\'s normal ({int(round(f["hit_rate"] * 100))}%, the niche overall is {int(round(res["overall_winner_rate"] * 100))}%), '
         f'and only {f["accounts_using"]} of {res["ranked_accounts"]} tracked account(s) post it. You have used it {f["you_used"]} time(s). Small sample: it is an idea to test, not a promise.', '',
         '## The rule', '', '- Copy the IDEA and the STRUCTURE, never the words, the footage, the voice or the look. Write your own hook in your own voice from brand/facts.md.', '- Pick the winner from the SMALLEST account: it won on the idea, not the followers.', '',
         '## Evidence (what won, in short)', '']
    L += [f'- {r["ratio"]:g}x @{r["account"]}: {short(r["hook"] or r["caption"], 90)} {r["url"]}' for r in wins] or ['- (no winners tagged with this format yet)']
    sec = next((x for x in data['formats'] if x['id'] == 'explainer'), None)
    if sec:
        L += ['', '## Shape (an organic explainer; use `kit format` if this is an ad or a UGC reel)', ''] + [f'- {n} ({int(s * 100)}%): {j}' for n, s, j in sec['sections']]
    L += ['', '## Next', '', '1. `/viral-hook-writer` with this brief for the hook, in the ladder shape (`kit hook`).', '2. `/reel-scripter`, then the gates as usual (`kit fix`, `kit gate`).', '3. Post it as a trial reel (`/reel-loop`), read it after 72 hours and 500 views, and record whether it beat your normal (`kit learn`).']
    return '\n'.join(L) + '\n'


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    verb = pos[0] if pos else 'scan'
    if verb == 'formats':
        for fid, (lab, _) in FORMATS.items():
            print(f'{fid:<13} {lab}')
        return 0
    if verb not in ('scan', 'brief'):
        print(__doc__)
        return 2
    given = flags.get('brand')
    brand = Path(given).expanduser().resolve() if given and given is not True else kitcore.brand_root(Path.cwd())
    if not brand or not (brand / 'brand' / 'brand.json').is_file():
        kitcore.fail(TOOL, 'run it inside a brand folder (the one holding brand/brand.json), or give --brand <folder>')
    g = lambda k, d: float(flags.get(k)) if flags.get(k) and flags.get(k) is not True else d    # noqa: E731
    a = {'posts': int(g('posts', 25)), 'winner': g('winner', 2.0), 'breakout': g('breakout', 5.0), 'min_posts': int(g('min-posts', 8))}
    res = analyse(brand, a)
    if verb == 'brief':
        f = flags.get('format')
        if not f or f is True:
            kitcore.fail(TOOL, 'brief needs --format <id> (kit radar scan lists the gaps; kit radar formats lists the ids)')
        text = brief(brand, f, res)
        out = Path(flags.get('out')).expanduser() if flags.get('out') and flags.get('out') is not True else brand / 'brand' / 'radar-brief.md'
        out.write_text(text, encoding='utf-8')
        print(text)
        print(f'({out})')
        return 0
    if not flags.on('no-write'):
        (brand / 'brand' / 'radar.json').write_text(json.dumps(res, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        (brand / 'brand' / 'radar.md').write_text(markdown(res), encoding='utf-8')
    if flags.on('json'):
        print(json.dumps(res, indent=2, ensure_ascii=False))
    else:
        print(markdown(res))
        if not flags.on('no-write'):
            print('(brand/radar.md and brand/radar.json)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
