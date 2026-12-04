#!/usr/bin/env python3
"""blenderfit.py: for every shot of a visual plan, should it be made in Blender, in code, or either? (kit blender-fit). No network.

  python3 blenderfit.py <reel> [--apply] [--json]

It reads each shot card in visual-plan.json (idea, hero, camera, zone, name, visual, beats, alive, new_props) and rates it:
  BLENDER  a physical hero object that needs what only real 3D gives: true rotation or an orbit, refraction, depth of field, a material
           or light study, 3D type, particles, a liquid, an exploded view.
  CODE     text, UI and screens, charts, diagrams, lists, maps, flat illustration, cards, mock windows, captions, and anything that must
           stay editable or sharp at 44 px. Code is also the default when nothing in the card asks for 3D.
  EITHER   a physical object with no true-3D need (a code drawing that slides or pops does the same), or a card that mixes both (then:
           a Blender subject UNDER code type, see playbook/blender-hybrid.md).
It also warns when a plan uses Blender for something code does better, or code to fake something plainly 3D, and suggests a recipe
(studio/blender/RECIPES.md) and a subject for every shot that is not CODE.

--apply writes tool "blender", "recipe", "asset" (build/3d/<shot>/clip.webm; clip.mov for a scenes style, whose ffmpeg overlay keeps
the alpha of ProRes 4444) and params.subject into the shots rated BLENDER with high confidence. It keeps a backup
(visual-plan.json.bak) and NEVER touches a shot the author already set: one whose tool is not code, that names an asset or a recipe,
or that says "tool_fixed": true. Without Blender on this computer it applies nothing and says to keep those shots in code.
Every run writes build/blender-fit.json.
"""
import json
import os
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'blender-fit'
RECIPE_DIR = kitcore.KIT_ROOT / 'blender' / 'recipes'

# words that name a physical object with a real shape (the hero Blender is for)
PHYSICAL = ('product bottle bottles can cans jar jars box boxes package packaging parcel device gadget machine machines engine gear gears cog cogs '
            'robot watch shoe shoes sneaker sneakers cup mug perfume lipstick cosmetic serum cream tube headphones speaker controller console '
            'toy trophy coin coins gem gems crystal crystals diamond cube cubes sphere orb globe planet capsule pill battery chip processor lamp '
            'bulb vase figurine sculpture statue blocks block dice ball bag backpack wallet key lock safe vault rocket drink soda bar soap candle '
            'tin pouch dispenser vending hopper funnel conveyor kettle bowl plate').split()
# what only real 3D gives
NEEDS = {
    'rotation': 'rotate rotates rotating rotation spin spins spinning turntable orbit orbits orbiting 360 revolve revolves tumble tumbles tumbling half-turn',
    'optics': 'refraction refract refracts reflection reflections reflective bokeh depth-of-field rack-focus caustics',
    'material': 'glossy gloss shiny chrome metallic brushed glass transparent material materials finish matte satin velvet texture grain',
    'light': 'light-sweep glint glints gleam highlight highlights rim-light studio-light lit sweep shine shines',
    'type3d': '3d-text 3d-type 3d-title 3d-logo 3d-word extruded extrude extrudes',
    'particles': 'particles burst bursts explode explodes explosion shatter shatters shattering impact sparks debris shards splash splashes liquid pour pours drip drips',
    'exploded': 'exploded exploded-view disassemble disassembles apart x-ray cutaway inside-view',
    'camera3d': 'crane pedestal plinth macro dolly whip-pan orbit-cam',
}
# what code does better
CODE = ('text word words headline title caption captions quote list lists checklist bullet bullets chart charts graph graphs bars pie number numbers '
        'counter count stat stats percent percentage dashboard ui app screen screens screenshot window chat dm message messages comment comments '
        'notification notifications toast form button email inbox map maps route diagram flow flowchart arrow arrows timeline calendar card cards '
        'sticker stickers icon icons illustration flat doodle drawing drawn presenter host face mockup mock-window terminal code spreadsheet table '
        'browser website page receipt invoice logo badge tag chip toggle slider menu tab search keyword cta ask follow save subscribe tick ticks '
        'line lines label labels letter letters sentence paragraph emoji avatar profile feed post posts').split()
# phrases that turn a word into its code meaning (a phone SCREEN is UI, not an object)
CODE_PHRASES = [r'\b(phone|app|laptop|computer|tablet)\s+(screen|ui|app|page|notification)', r'\bon(\s+the)?\s+screen\b', r'\bscreen\s+(of|showing|shows)\b',
                r'\bmock[- ]?window\b', r'\bprogress bar\b', r'\bbar chart\b', r'\bline chart\b', r'\bpie chart\b']
FLAT_RX = re.compile(r'\b(flat|2d|two-dimensional|drawn|doodle|sticker|paper cut-?out|illustrat\w*)\b')
NO3D_RX = re.compile(r'\b(no|not|without)\s+3d\b')

RECIPE_RULES = [
    ('liquid-splash', r'\b(liquid|splash\w*|pour\w*|drip\w*|drink splash)\b'),
    ('exploded-view', r'\b(exploded|explodes? apart|disassembl\w*|comes apart|apart|layers? (lift|rise|separate)\w*|x-ray|cutaway|inside[- ]view)\b'),
    ('particle-burst', r'\b(particles?|burst\w*|explo\w*|shatter\w*|impact|sparks?|debris|shards?)\b'),
    ('text-extrude', r'\b(3d[- ](text|type|title|logo|word)|extru\w*|logo sting)\b'),
    ('toon', r'\b(toon|cartoon|cel[- ]?shad\w*)\b'),
    ('light-sweep', r'\b(light[- ]sweep|glint\w*|gleam\w*|highlight\w*|shine\w*|rim[- ]light|sweep\w*)\b'),
    ('macro-glide', r'\b(macro|texture|grain|surface|close[- ]up detail|texture[- ]track)\b'),
    ('whip-pan', r'\bwhip\w*'),
    ('crane-reveal', r'\b(crane|rises? into view|from below|overhead|top[- ]?down|reveal\w* from)\b'),
    ('pull-back', r'\b(pull[- ]?back|pulls? back|zoom\w* out|reveal\w* wide)\b'),
    ('pedestal', r'\b(pedestal|plinth|hero shot|product shot|on a stand)\b'),
    ('turntable', r'\b(rotat\w*|spin\w*|turntable|orbit\w*|360|half[- ]turn|turns? around|revolv\w*|tumbl\w*)\b'),
    ('push-in', r'\b(push(es|ing)?[- ]?in|push|close[s]? in|leans? in|dolly)\b'),
]
SUBJECT_RULES = [
    ('machine', r'\b(machine\w*|engine|gears?|cogs?|conveyor|hopper|funnel|vending|dispenser|robot)\b'),
    ('bottle', r'\b(bottle\w*|perfume|serum|jar|vase)\b'),
    ('can', r'\b(cans?|soda|drink|tin|cups?|mugs?|candles?|tubes?)\b'),
    ('phone', r'\b(phone|smartphone|handset)\b'),
    ('orb', r'\b(orb|planet|globe|ball|sphere)\b'),
    ('gem', r'\b(gem\w*|crystal\w*|diamond\w*)\b'),
    ('blocks', r'\b(blocks?|stack\w*|cubes?|bricks?)\b'),
    ('box', r'\b(box\w*|package\w*|packaging|parcel|product)\b'),
]


def norm(text):
    t = str(text or '').lower()
    t = re.sub(r'depth of field', 'depth-of-field', t)
    t = re.sub(r'rack focus', 'rack-focus', t)
    t = re.sub(r'light sweep', 'light-sweep', t)
    t = re.sub(r'rim light', 'rim-light', t)
    t = re.sub(r'studio light', 'studio-light', t)
    t = re.sub(r'exploded view', 'exploded-view', t)
    t = re.sub(r'whip[- ]pan', 'whip-pan', t)
    t = re.sub(r'half turn', 'half-turn', t)
    t = re.sub(r'\b3d (text|type|title|logo|word)s?\b', r'3d-\1', t)
    t = re.sub(r'inside view', 'inside-view', t)
    t = re.sub(r'mock window', 'mock-window', t)
    return t


def tokens(text):
    return re.findall(r"[a-z0-9][a-z0-9'-]*", norm(text))


def text_of(v):
    if isinstance(v, list):
        return ' '.join(text_of(x) for x in v)
    if isinstance(v, dict):
        return ' '.join(text_of(x) for x in v.values())
    return str(v or '')


def card_text(shot):
    beats = shot.get('beats') if isinstance(shot.get('beats'), list) else []
    return {
        'hero': text_of(shot.get('hero')),
        'idea': text_of(shot.get('idea')),
        'camera': text_of(shot.get('camera')),
        'other': ' '.join([text_of(shot.get('name')), text_of(shot.get('visual')), text_of(shot.get('new_props')), text_of(shot.get('alive')),
                           text_of(shot.get('on_stage')), ' '.join(text_of(b.get('action')) for b in beats if isinstance(b, dict))]),
    }


def hits(words, vocab):
    """The vocabulary words found, each counted once (a plural counts as its singular)."""
    v = set(vocab)
    out = set()
    for w in words:
        if w.endswith('s') and w[:-1] in v:
            out.add(w[:-1])
        elif w in v:
            out.add(w)
    return sorted(out)


def rate(shot):
    """One shot -> {verdict, confidence, recipe, subject, reasons, physical, needs, code}."""
    parts = card_text(shot)
    whole = ' '.join(parts.values())
    hero_w, all_w = tokens(parts['hero']), tokens(whole)
    code_phr = [p for p in CODE_PHRASES if re.search(p, norm(whole))]
    hero_phys, all_phys = hits(hero_w, PHYSICAL), hits(all_w, PHYSICAL)
    hero_code, all_code = hits(hero_w, CODE), hits(all_w, CODE)
    if code_phr:
        all_code = sorted(set(all_code) | {'screen'})
        if any(re.search(p, norm(parts['hero'])) for p in code_phr):
            hero_code = sorted(set(hero_code) | {'screen'})
    needs = {k: hits(all_w, v.split()) for k, v in NEEDS.items()}
    needs = {k: v for k, v in needs.items() if v}
    type3d = 'type3d' in needs
    flat = bool(FLAT_RX.search(norm(whole))) or bool(NO3D_RX.search(norm(whole)))
    n_need = sum(len(v) for v in needs.values())
    reasons = []
    phys = hero_phys or all_phys or (['3d type'] if type3d else [])
    # a word like "glass" or "texture" is a need only next to a physical hero (a "glass of water" is a hero, a "glass UI" is not)
    if not phys and not type3d:
        needs.pop('material', None)
        n_need = sum(len(v) for v in needs.values())

    if type3d or ((hero_phys or all_phys) and n_need and not flat):
        verdict = 'BLENDER'
        strong_hero = bool(hero_phys or type3d) and not hero_code
        high = strong_hero and n_need >= 1 and len(all_code) <= 1
        if hero_code or len(all_code) >= 3 or (len(all_code) == 2 and not hero_phys):
            verdict, high = 'EITHER', False
            reasons.append('a physical hero that needs real 3D (%s), but the card also carries %s: make the object in Blender and draw the '
                           'type and UI in code over it' % (', '.join(sorted({w for v in needs.values() for w in v})) or '3d type', ', '.join(all_code[:5])))
        else:
            reasons.append('physical hero (%s) that needs real 3D: %s' % (', '.join(phys[:4]), '; '.join('%s: %s' % (k, ', '.join(v)) for k, v in needs.items())))
        confidence = 'high' if high else 'medium'
    elif (hero_phys or all_phys) and not hero_code and len(all_code) <= 1:
        verdict, confidence = 'EITHER', 'medium' if hero_phys else 'low'
        reasons.append('a physical object (%s), but nothing in the card needs true 3D (no turn, orbit, light, material, particles or '
                       'exploded view): a code drawing that slides or pops reads the same; Blender only if it must turn or be lit' % ', '.join(phys[:4]))
        if flat:
            verdict, confidence = 'CODE', 'medium'
            reasons.append('the card asks for a flat or drawn look')
    elif all_code or hero_code:
        verdict = 'CODE'
        confidence = 'high' if (hero_code or len(all_code) >= 2) else 'medium'
        reasons.append('text, UI, charts or diagrams (%s): code keeps them sharp at 44 px and editable' % ', '.join((hero_code or all_code)[:5]))
    else:
        verdict, confidence = 'CODE', 'low'
        reasons.append('nothing in the card asks for a physical 3D object: code is the default')
    out = {'verdict': verdict, 'confidence': confidence, 'reasons': reasons, 'physical': phys, 'needs': needs, 'code': all_code}
    if verdict != 'CODE':
        out['recipe'] = suggest_recipe(whole, needs)
        out['subject'] = suggest_subject(parts['hero'] + ' ' + whole)
    return out


def suggest_recipe(text, needs=None):
    t = norm(text)
    for rid, rx in RECIPE_RULES:
        if re.search(rx, t) and (RECIPE_DIR / (rid + '.py')).is_file():
            return rid
    return 'pedestal' if re.search(r'\bproduct\b', t) else 'turntable'


def suggest_subject(text):
    t = norm(text)
    for sid, rx in SUBJECT_RULES:
        if re.search(rx, t):
            return sid
    return 'box'


def author_set(shot):
    """True when a person chose this shot's tool: blender-fit --apply never changes it. A shot blender-fit itself set before
    (tool_by blender-fit) may be set again."""
    if shot.get('tool_fixed'):
        return True
    if shot.get('tool_by') == TOOL:
        return False
    tool = str(shot.get('tool') or '').strip().lower()
    return tool not in ('', 'code') or bool(str(shot.get('asset') or '').strip()) or 'recipe' in shot


def scene_style(style):
    try:
        reg = kitcore.read_json(kitcore.KIT_ROOT / 'styles' / 'STYLES.json', {}) or {}
        for s in reg.get('styles', []):
            if s.get('id') == style:
                return s.get('kind') == 'scenes'
    except Exception:
        pass
    return style not in ('print', 'depth', 'talking')


def blender_present():
    sys.path.insert(0, str(HERE))
    import blender as B          # noqa: E402  (the kit's blender tool: one finder for the whole kit)
    return B.find_blender()[0] is not None


def run(reel_dir, apply=False, as_json=False):
    reel_dir = Path(reel_dir)
    plan_path = reel_dir / 'visual-plan.json'
    plan = kitcore.read_json(plan_path, None)
    if not isinstance(plan, dict) or not isinstance(plan.get('shots'), list):
        print(f'{TOOL}: no visual-plan.json with shots in {reel_dir}: write the plan first (kit plan <reel> init)')
        return 1
    cfg = kitcore.reel_settings(reel_dir)
    style = str(plan.get('style') or cfg.get('style') or 'print')
    scenes = scene_style(style)
    ext = 'mov' if scenes else 'webm'
    rows = []
    for s in plan['shots']:
        if not isinstance(s, dict):
            continue
        sid = str(s.get('id') or '')
        r = rate(s)
        tool = str(s.get('tool') or 'code').strip().lower() or 'code'
        warn = []
        if tool == 'blender' and r['verdict'] == 'CODE':
            warn.append('uses Blender for something code does better (%s): text and UI must stay sharp at 44 px and editable' % ', '.join(r['code'][:4] or ['no 3D need']))
        if tool in ('code', '') and r['verdict'] == 'BLENDER' and r['confidence'] == 'high':
            warn.append('code is faking something plainly 3D (%s): a Blender subject under the code type would look right' % ', '.join(r['physical'][:3]))
        if tool == 'blender' and style == 'talking':
            warn.append('the talking style has no Blender layer: use a cutaway clip instead')
        rows.append({'id': sid, 'tool': tool, **r, 'warnings': warn, 'author_set': bool(author_set(s))})
    present = blender_present()
    applied, skipped = [], []
    if apply:
        todo = [(s, row) for s, row in zip([x for x in plan['shots'] if isinstance(x, dict)], rows)
                if row['verdict'] == 'BLENDER' and row['confidence'] == 'high']
        if not present:
            skipped = [row['id'] for _, row in todo]
        else:
            for s, row in todo:
                if row['author_set']:
                    skipped.append(row['id'])
                    continue
                s['tool'] = 'blender'
                s['recipe'] = row['recipe']
                s['asset'] = 'build/3d/%s/clip.%s' % (row['id'], ext)
                prm = s.get('params') if isinstance(s.get('params'), dict) else {}
                prm.setdefault('subject', row['subject'])
                s['params'] = prm
                s['tool_by'] = TOOL
                applied.append(row['id'])
            if applied:
                shutil.copyfile(plan_path, str(plan_path) + '.bak')
                plan_path.write_text(json.dumps(plan, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    out = {'reel': str(reel_dir), 'style': style, 'blender': present, 'shots': rows, 'applied': applied, 'skipped': skipped,
           'counts': {k: sum(1 for r in rows if r['verdict'] == k) for k in ('BLENDER', 'CODE', 'EITHER')}}
    (reel_dir / 'build').mkdir(parents=True, exist_ok=True)
    (reel_dir / 'build' / 'blender-fit.json').write_text(json.dumps(out, indent=2), encoding='utf-8')
    if as_json:
        print(json.dumps(out, indent=2))
        return 0
    print(f'blender-fit: {reel_dir.name} ({style}), {len(rows)} shots: ' + ', '.join(f'{v} {k}' for k, v in out['counts'].items()))
    for r in rows:
        tail = f'  recipe {r["recipe"]}, subject {r["subject"]}' if r.get('recipe') else ''
        print(f'  {r["id"]:<18} {r["verdict"]:<8} {r["confidence"]:<6} (now: {r["tool"]}){tail}')
        for why in r['reasons']:
            print(f'      why: {why}')
        for w in r['warnings']:
            print(f'      WARN: {w}')
    if not present:
        print('note: Blender is not on this computer (or BLENDER_PATH points nowhere). Keep every shot in code and say so in the plan '
              '("Blender missing: drawn in code"); install Blender from blender.org or set BLENDER_PATH to use the 3D recipes.')
    if apply:
        if applied:
            print(f'applied: {", ".join(applied)} -> tool blender (backup: visual-plan.json.bak). The plan changed: run kit plan <reel> check '
                  f'and kit animatic again, then kit blender <reel> plan.')
        else:
            print('applied: nothing' + (' (Blender is missing)' if not present and skipped else ''))
        if skipped and present:
            print(f'left alone (the author set them): {", ".join(skipped)}')
    return 0


def main(argv):
    f = kitcore.Flags(argv)
    pos = f.positional()
    if not pos:
        print(__doc__)
        return 1
    return run(kitcore.resolve_reel(pos[0]), apply=f.on('apply'), as_json=f.on('json'))


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
