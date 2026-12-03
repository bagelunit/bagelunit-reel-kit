#!/usr/bin/env python3
"""stylepick.py: which style should this reel use? (kit pick). No network, no key. It reads what the reel is ABOUT and how it is BUILT, the
constraints of the brand and the reel, and what this brand's own numbers say, and prints the best three styles with the reason for each and
why the runner-ups lost. Claude makes the final call (one line, with a reason) from this evidence; the tool never silently overrides a style
the owner chose.

  python3 stylepick.py <reel | script.txt> [--topic "words"] [--brand <folder>] [--json] [--top 3]
  python3 stylepick.py --topic "how a company grew into an empire"        (no reel yet: pick from the idea alone)

Evidence, in order of weight:
  1. DOMAIN  keywords in the topic and script give each domain a share (tech, business, history, body, geography, safety, story, ...). A style's
             "fit.domains" in styles/STYLES.json says which domains it is made for (weight 1 to 3). The score is the sum of share x weight.
  2. SHAPE   how the script is built: steps/list ("mistake one", "step", "three ways"), story (past tense and people), explain (how/why),
             compare (versus, better than), timeline (years), rules ("don't", "never"), take (opinion). Matching fit.shapes adds points.
  3. FORMAT  no-face reels (reel.json presenter false / motion constant / brand host none) drop styles that need a presenter and calm styles
             (they cannot pass the motion floor); a reel with a face video wants "talking"; a brand's own style list (brand.json "styles")
             is the only pool when it names one; reel.json "style" that already exists is kept (the owner chose it) and only checked.
  4. LEARNED brand/learnings.json (kit learn): a style that beat the brand's median by a clear margin gets a small boost, a style that lost one a
             small penalty. Never more than the topic fit, and only when kit learn had 8 or more reels.
It also says how sure it is: CLEAR when the top style leads the next by 25 percent or more, else CLOSE (then say the runner-up out loud).
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'pick'
REGISTRY = HERE.parent / 'styles' / 'STYLES.json'
DOMAIN_WORDS = {
    'tech': 'software app apps code coding api server servers cloud database website internet device phone laptop computer algorithm technology tech tool tools platform workflow',
    'ai': 'ai artificial intelligence automation automate automated bot chatbot model prompt agent agents machine learning gpt claude',
    'business': 'business company startup revenue profit customers customer sales marketing brand client clients pricing price signup signups freelance side hustle growth',
    'finance': 'money invest investing stock stocks budget tax savings debt bank credit loan income wealth',
    'economics': 'economy economics inflation market markets trade supply demand cost costs prices recession gdp',
    'supply_chain': 'supply chain shipping factory factories warehouse logistics port ports freight',
    'tips': 'tip tips mistake mistakes steps step ways way hack hacks habits rule rules avoid secret secrets checklist how-to',
    'education': 'learn learning lesson lessons teach student study school course explain explained basics beginner beginners',
    'how_it_works': 'works work engine machine mechanism inside powered gears circuit signal process works pipeline system',
    'science': 'science scientist atoms atom molecule molecules cell cells energy physics chemistry quantum particle particles experiment',
    'space': 'space planet planets star stars galaxy orbit moon sun universe cosmic black hole',
    'matter': 'atom molecule crystal ice glass metal water microscopic quark nucleus',
    'body': 'body muscle muscles brain heart bone bones blood sleep immune organ organs nerves',
    'fitness': 'gym workout workouts train training lift lifting strength protein reps squat sets exercise fitness',
    'health': 'health healthy diet disease doctor medicine sick vitamin',
    'geography': 'country countries continent border borders ocean river mountains region capital island desert map geography coast',
    'politics': 'government president election war treaty law policy politics nation nations empire',
    'history': 'history historical century centuries ancient medieval empire kingdom revolution era dynasty',
    'war_history': 'war battle battles army armies soldier soldiers general siege troops invasion navy military',
    'prehistory': 'caveman cave prehistoric stone age tribe tribes fire hunters',
    'civilisation': 'egypt egyptian roman rome greek greece pharaoh empire civilization civilisations',
    'city': 'city cities skyline building buildings urban metro skyscraper downtown population',
    'infrastructure': 'railway rail bridge bridges roads highway tunnel infrastructure subway power grid',
    'mystery': 'mystery mysterious secret classified memo archive evidence conspiracy cover-up declassified disappearance unsolved',
    'crime': 'crime criminal murder detective heist fraud scam trial',
    'safety': 'danger dangerous safety survive survival emergency warning protocol rules never dont avoid creepy',
    'story': 'once story tale legend fable journey adventure hero villain',
    'kids': 'children kids child bedtime fairy sleepy dream bunny bear',
    'fiction': 'hero villain quest wizard demon sword fantasy anime power',
    'games': 'game games gaming level boss player rpg arcade',
    'comedy': 'funny joke jokes sarcastic deadpan awkward embarrassing lol',
    'opinion': 'honestly unpopular overrated underrated truth nobody tells opinion take',
    'company_story': 'founder founders founded ceo origin empire billion bankrupt acquired acquisition headquarters',
    'cars': 'car cars engine engines vehicle vehicles turbo transmission brake',
}
ALIAS = {'tech_company': 'tech', 'startup': 'business', 'company': 'business', 'founder': 'business', 'brand_history': 'business', 'investigation': 'mystery',
         'secrets': 'mystery', 'survival': 'safety', 'rules': 'safety', 'protocol': 'safety', 'urban': 'city', 'architecture': 'city', 'history_city': 'city',
         'growth': 'business', 'cities': 'city', 'travel': 'geography', 'countries': 'geography', 'borders': 'geography', 'data': 'tech', 'muscle': 'body',
         'training': 'fitness', 'lesson': 'education', 'news': 'tech', 'hype': 'fiction', 'fun': 'games', 'facts': 'education', 'take': 'opinion', 'social': 'opinion',
         'craft': 'story', 'folk': 'story', 'fable': 'story', 'evolution': 'prehistory', 'future': 'science', 'adventure': 'story', 'calm': 'kids', 'horror': 'safety'}


def words(text):
    return re.findall(r"[a-z][a-z'-]+", str(text).lower())


def domain_shares(text):
    toks = words(text)
    n = max(1, len(toks))
    counts = {}
    for dom, lex in DOMAIN_WORDS.items():
        vocab = set(lex.split())
        hits = sum(1 for t in toks if t in vocab)
        # two-word phrases in the lexicon
        for phrase in (w for w in lex.split() if '-' in w):
            hits += text.lower().count(phrase.replace('-', ' '))
        if hits:
            counts[dom] = hits
    tot = sum(counts.values()) or 1
    return {k: v / tot for k, v in sorted(counts.items(), key=lambda kv: -kv[1])}, n


def shape_of(text):
    t = text.lower()
    sents = [s for s in re.split(r'(?<=[.!?])\s+', t) if s.strip()]
    sh = {}
    steps = len(re.findall(r'\b(mistake|step|way|tip|rule|reason|thing|lesson|secret)s?\s+(one|two|three|four|five|1|2|3|4|5)\b', t)) + len(re.findall(r'\b(first|second|third|next|then)\b', t)) // 3
    if steps >= 2 or re.search(r'\b(three|four|five|seven|ten)\s+(mistakes|steps|ways|tips|rules|reasons|things)\b', t):
        sh['steps'] = sh['list'] = 1.0
    past = len(re.findall(r'\b(was|were|had|did|became|built|founded|lost|won|died|born|started|began|grew)\b', t))
    years = len(re.findall(r'\b(1[0-9]{3}|20[0-9]{2})\b', t))
    if past >= max(4, len(sents) // 3):
        sh['story'] = 1.0
    if years >= 3:
        sh['timeline'] = 1.0
    if re.search(r'\b(versus|vs\.?|better than|worse than|compared to|difference between)\b', t):
        sh['compare'] = 1.0
    if re.search(r"\b(don'?t|never|do not|stay|avoid|if you see|run)\b", t) and len(re.findall(r"\b(don'?t|never|do not)\b", t)) >= 3:
        sh['rules'] = 1.0
    if re.search(r'\b(how|why)\b.*\b(works?|happens?|made|get)\b', t) or t.count('?') >= 2:
        sh['explain'] = sh['how-it-works'] = 1.0
    if re.search(r'\b(i think|honestly|in my opinion|unpopular|overrated|the truth)\b', t):
        sh['take'] = 1.0
    if re.search(r'\b(flows?|pipeline|conveyor|belt|from .* to .*|then it)\b', t):
        sh['flow'] = 1.0
    return sh


def load_registry():
    return json.loads(REGISTRY.read_text(encoding='utf-8'))['styles']


def constraints(project, brand, cfg):
    c = {'no_face': False, 'constant': False, 'face_video': False, 'pool': None, 'chosen': None, 'why': []}
    bj = kitcore.read_json(Path(brand) / 'brand' / 'brand.json', {}) if brand else {}
    bj = bj if isinstance(bj, dict) else {}
    host = (bj.get('host') or {}) if isinstance(bj.get('host'), dict) else {}
    if cfg.get('presenter') is False or str(host.get('type', '')).lower() == 'none' or host.get('enabled') is False:
        c['no_face'] = True
        c['why'].append('no face on screen (reel or brand host is off)')
    if cfg.get('motion') == 'constant' or ((bj.get('qa') or {}).get('motion') == 'constant'):
        c['constant'] = True
        c['why'].append('constant motion required')
    if project and (Path(project) / 'assets').is_dir() and any(Path(project, 'assets').glob('face*.*')):
        c['face_video'] = True
    st = bj.get('styles')
    if isinstance(st, list) and st:
        c['pool'] = [str(x) for x in st]
        c['why'].append('the brand allows only: ' + ', '.join(c['pool']))
    if cfg.get('style'):
        c['chosen'] = cfg['style']
    return c


def score_styles(styles, shares, shapes, con, learned):
    top_domain = next(iter(shares), None)
    rows = []
    for s in styles:
        f = s.get('fit') or {}
        sid = s['id']
        if con['pool'] is not None and sid not in con['pool']:
            continue
        reasons, drop = [], None
        best = {}                                              # one weight per topic: several fit.domains may alias to the same topic
        for d, w in (f.get('domains') or {}).items():
            key = ALIAS.get(d, d)
            if key in shares:
                best[key] = max(best.get(key, 0), w)
        dom = 0.0
        for key, w in best.items():
            dom += shares[key] * w
            if shares[key] >= 0.12:
                reasons.append(f'{key} topic ({shares[key]:.0%} of the key words) suits it (weight {w})')
        dom = dom / 3.0 * 10          # 0..10
        shp = 0.0
        hit = [x for x in (f.get('shapes') or []) if x in shapes]
        if hit:
            shp = min(3.0, 1.5 * len(hit))
            reasons.append('the script is built as ' + ', '.join(hit) + ', which it handles well')
        form = 0.0
        pres = f.get('presenter', 'none')
        if con['no_face'] and pres == 'required':
            drop = 'needs a face on screen and this reel has none'
        if con['constant'] and f.get('energy') == 'calm':
            drop = drop or 'is a calm, slow style and this reel must never be still'
        if sid == 'talking' and not con['face_video']:
            drop = drop or 'needs the person\'s own face video (none in assets/)'
        if con['face_video'] and sid == 'talking':
            form += 6
            reasons.append('a face video is in assets/')
        if f.get('energy') == 'high' and con['constant']:
            form += 0.8
            reasons.append('a high-energy style for a constant-motion reel')
        lrn = learned.get(sid, 0.0)
        if lrn:
            reasons.append(f'this brand\'s own numbers: {"better" if lrn > 0 else "worse"} than its median with it')
        total = dom + shp + form + lrn
        rows.append({'id': sid, 'name': s.get('name', sid), 'score': round(total, 2), 'domain': round(dom, 2), 'shape': round(shp, 2), 'learned': lrn,
                     'reasons': reasons, 'dropped': drop, 'best_for': f.get('best_for', '')})
    kept = sorted([r for r in rows if not r['dropped']], key=lambda r: -r['score'])
    out = sorted([r for r in rows if r['dropped']], key=lambda r: -r['score'])
    return kept, out, top_domain


def learned_boosts(brand):
    if not brand:
        return {}
    d = kitcore.read_json(Path(brand) / 'brand' / 'learnings.json', {}) or {}
    if not isinstance(d, dict) or not d.get('enough'):
        return {}
    out = {}
    for p in d.get('patterns') or []:
        if p.get('kind') == 'style' and p.get('best') and p.get('worst'):
            out[p['best']] = out.get(p['best'], 0) + 1.0
            out[p['worst']] = out.get(p['worst'], 0) - 1.0
    return out


def read_input(arg, flags):
    project = None
    text = ''
    topic = flags.get('topic')
    topic = '' if not topic or topic is True else str(topic)
    cfg = {}
    if arg:
        p = Path(arg)
        if p.is_file():
            text = p.read_text(encoding='utf-8')
            project = p.parent
        else:
            project = kitcore.resolve_reel(arg)
            if (project / 'script.txt').is_file():
                text = (project / 'script.txt').read_text(encoding='utf-8')
            cfg = kitcore.read_json(project / 'reel.json', {}) or {}
        if project and (project / 'script-brief.md').is_file():
            topic = topic + ' ' + (project / 'script-brief.md').read_text(encoding='utf-8')
    return project, topic, text, cfg


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if not pos and not flags.get('topic'):
        print(__doc__)
        return 2
    project, topic, text, cfg = read_input(pos[0] if pos else None, flags)
    given = flags.get('brand')
    brand = Path(given).expanduser().resolve() if given and given is not True else (kitcore.brand_root(project or Path.cwd()))
    body = (topic + '\n' + topic + '\n' + text).strip()           # the topic counts double: it is what the reel is about
    shares, n = domain_shares(body)
    shapes = shape_of(text or topic)
    con = constraints(project, brand, cfg)
    kept, dropped, top_domain = score_styles(load_registry(), shares, shapes, con, learned_boosts(brand))
    nt = int(flags.get('top')) if str(flags.get('top') or '').isdigit() else 3
    sure = 'CLOSE'
    if len(kept) >= 2 and kept[0]['score'] > 0 and (kept[0]['score'] - kept[1]['score']) / kept[0]['score'] >= 0.25:
        sure = 'CLEAR'
    if not shares:
        sure = 'UNSURE (no topic words found: give --topic "what the reel is about")'
    res = {'domains': {k: round(v, 2) for k, v in list(shares.items())[:5]}, 'shapes': sorted(shapes), 'constraints': con['why'], 'confidence': sure,
           'chosen_in_reel': con['chosen'], 'picks': kept[:nt], 'dropped': dropped[:6]}
    if flags.on('json'):
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0
    print('about: ' + (', '.join(f'{k} {v:.0%}' for k, v in list(shares.items())[:4]) or 'no clear topic words') + ' | built as: ' + (', '.join(sorted(shapes)) or 'plain narration'))
    if con['why']:
        print('constraints: ' + '; '.join(con['why']))
    for i, r in enumerate(kept[:nt], 1):
        print(f'{i}. {r["id"]}  ({r["score"]:g})  {r["best_for"]}')
        for w in r['reasons'][:3]:
            print('     + ' + w)
    for r in dropped[:3]:
        print(f'   out: {r["id"]} {r["dropped"]}')
    print(f'confidence: {sure}' + ('' if sure != 'CLOSE' or len(kept) < 2 else f'  (say why {kept[0]["id"]} over {kept[1]["id"]} in one line)'))
    if con['chosen'] and kept and con['chosen'] != kept[0]['id']:
        mine = next((r for r in kept if r['id'] == con['chosen']), None)
        print(f'note: reel.json already uses "{con["chosen"]}"' + (f' (rank {kept.index(mine) + 1} here)' if mine else ' (not a fit here: ' + next((r['dropped'] for r in dropped if r['id'] == con['chosen']), 'check its fit') + ')') + '; the owner chose it, so it stays unless they say so')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
