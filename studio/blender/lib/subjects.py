# subjects.py: the hero objects the recipes can put in front of the camera, all built from primitives and procedural materials
# (no image textures, no downloaded models). Each one stands on the floor (z 0), is centred on x and y, and comes back as
#   {'root': empty, 'parts': [(object, (dx, dy, dz)), ...], 'body': main object, 'height': h, 'tokens': [...]}
# where each part's vector is the direction it travels in an exploded view. A brand's own model (a .glb inside the reel folder)
# can stand in for any of them with params "model".
import math
import bb

SUBJECTS = ('box', 'can', 'bottle', 'phone', 'orb', 'gem', 'machine', 'blocks')


def body_material(name, hexstr, finish, colors):
    """The main material for a subject in a finish: gloss (default), matte, metal, glass, toon or grain."""
    if finish == 'matte':
        return bb.mat(name, hexstr, rough=0.7)
    if finish == 'metal':
        return bb.mat_metal(name, bb.mix_hex(hexstr, 'D8DADF', 0.35), rough=0.25)
    if finish == 'glass':
        return bb.mat_glass(name, bb.mix_hex(hexstr, 'FFFFFF', 0.7))
    if finish == 'toon':
        return bb.mat_toon(name, hexstr)
    if finish == 'grain':
        return bb.mat_noise(name, hexstr, rough=0.55, scale=80, bump=0.35)
    return bb.mat(name, hexstr, rough=0.32, coat=0.4, emit=0.06)


def trim_material(name, hexstr, finish):
    if finish == 'toon':
        return bb.mat_toon(name, hexstr)
    return bb.mat(name, hexstr, rough=0.45)


def _finish_root(parts, body, height, tokens=None):
    root = bb.target_empty((0, 0, 0), 'subject')
    for o, _ in parts:
        o.parent = root
    return {'root': root, 'parts': parts, 'body': body, 'height': height, 'tokens': tokens or []}


def box(c, finish='gloss'):
    body = bb.rounded_box('box', 2.6, 1.8, 3.4, 0.22, body_material('box_body', c['accent'], finish, c), loc=(0, 0, 1.7))
    lid = bb.rounded_box('lid', 2.7, 1.9, 0.5, 0.12, trim_material('box_lid', c['ink'], finish), loc=(0, 0, 3.55))
    label = bb.rounded_box('label', 1.9, 0.06, 1.5, 0.05, bb.mat('box_label', c['paper'], rough=0.6, emit=0.15), loc=(0, -0.92, 1.75))
    stripe = bb.rounded_box('stripe', 1.5, 0.05, 0.16, 0.02, trim_material('box_stripe', c['accent'], finish), loc=(0, -0.96, 2.1))
    parts = [(body, (0, 0, 0)), (lid, (0, 0, 1.6)), (label, (0, -1.4, 0)), (stripe, (0, -2.0, 0.3))]
    return _finish_root(parts, body, 3.8)


def can(c, finish='gloss'):
    body = bb.cylinder('can', 1.15, 3.4, body_material('can_body', c['accent'], finish, c), loc=(0, 0, 1.7), bevel=0.08)
    top = bb.cylinder('can_top', 1.12, 0.16, bb.mat_metal('can_top'), loc=(0, 0, 3.48), bevel=0.04)
    bottom = bb.cylinder('can_bottom', 1.1, 0.14, bb.mat_metal('can_bottom'), loc=(0, 0, 0.07), bevel=0.04)
    band = bb.cylinder('can_band', 1.17, 0.7, bb.mat('can_band', c['paper'], rough=0.5, emit=0.1), loc=(0, 0, 1.9), bevel=0.0)
    tab = bb.torus('can_tab', 0.22, 0.05, bb.mat_metal('can_tab'), loc=(0.3, 0, 3.6))
    parts = [(body, (0, 0, 0)), (top, (0, 0, 1.2)), (bottom, (0, 0, -1.0)), (band, (0, -1.6, 0)), (tab, (0.4, 0, 2.0))]
    return _finish_root(parts, body, 3.7)


def bottle(c, finish='gloss'):
    glass = body_material('bottle_body', c['accent'], finish, c)
    body = bb.cylinder('bottle', 0.95, 2.6, glass, loc=(0, 0, 1.3), bevel=0.15)
    shoulder = bb.cone('bottle_shoulder', 0.95, 0.38, 0.9, glass, loc=(0, 0, 3.05))
    neck = bb.cylinder('bottle_neck', 0.36, 0.7, glass, loc=(0, 0, 3.8), bevel=0.04)
    cap = bb.cylinder('bottle_cap', 0.42, 0.45, trim_material('bottle_cap', c['ink'], finish if finish == 'toon' else 'gloss'), loc=(0, 0, 4.35), bevel=0.06)
    label = bb.cylinder('bottle_label', 0.97, 1.1, bb.mat('bottle_label', c['paper'], rough=0.6, emit=0.12), loc=(0, 0, 1.4), bevel=0.0)
    parts = [(body, (0, 0, 0)), (shoulder, (0, 0, 1.0)), (neck, (0, 0, 1.7)), (cap, (0, 0, 2.6)), (label, (0, -1.5, 0))]
    return _finish_root(parts, body, 4.6)


def phone(c, finish='gloss'):
    shell = bb.rounded_box('phone', 2.0, 0.22, 4.1, 0.28, trim_material('phone_shell', c['ink'], finish), loc=(0, 0, 2.05))
    screen = bb.rounded_box('phone_screen', 1.82, 0.04, 3.9, 0.22, bb.mat_gradient_screen('phone_glow', c['accent'], bb.mix_hex(c['accent'], c['paper'], 0.75), 1.2), loc=(0, -0.12, 2.05))
    bump = bb.rounded_box('phone_camera', 0.7, 0.12, 0.7, 0.15, bb.mat_metal('phone_cam', '3A3A40'), loc=(-0.45, 0.16, 3.45))
    lens = bb.cylinder('phone_lens', 0.18, 0.1, bb.mat('lens', '0B0B10', rough=0.1, coat=1.0), loc=(-0.45, 0.24, 3.45), rot=(math.radians(90), 0, 0), bevel=0.02)
    parts = [(shell, (0, 0, 0)), (screen, (0, -1.6, 0)), (bump, (0, 1.2, 0.4)), (lens, (0, 2.0, 0.4))]
    return _finish_root(parts, shell, 4.1)


def orb(c, finish='grain'):
    core = bb.sphere('orb', 1.5, body_material('orb_body', c['accent'], finish, c), loc=(0, 0, 1.6))
    ring = bb.torus('orb_ring', 2.2, 0.08, bb.mat_metal('orb_ring', bb.mix_hex(c['paper'], 'C8A15A', 0.6)), loc=(0, 0, 1.6), rot=(math.radians(72), 0, math.radians(18)))
    moon = bb.sphere('orb_moon', 0.28, bb.mat('orb_moon', c['paper'], rough=0.5, emit=0.1), loc=(2.2, 0, 1.6))
    parts = [(core, (0, 0, 0)), (ring, (0, 0, 1.4)), (moon, (1.6, 0, 0.6))]
    return _finish_root(parts, core, 3.2)


def gem(c, finish='gloss'):
    g = bb.ico('gem', 1.6, body_material('gem_body', c['accent'], finish, c), loc=(0, 0, 1.7), subdiv=1)
    base = bb.cylinder('gem_base', 1.1, 0.25, trim_material('gem_base', c['ink'], finish if finish == 'toon' else 'gloss'), loc=(0, 0, 0.12), bevel=0.06)
    parts = [(g, (0, 0, 0.6)), (base, (0, 0, -0.6))]
    return _finish_root(parts, g, 3.3)


def blocks(c, finish='gloss'):
    cols = [c['accent'], bb.mix_hex(c['accent'], c['paper'], 0.45), c['ink']]
    parts = []
    for i, col in enumerate(cols):
        b = bb.rounded_box('block%d' % i, 2.4 - i * 0.35, 2.4 - i * 0.35, 0.9, 0.18, body_material('block_mat%d' % i, col, finish, c), loc=(0, 0, 0.45 + i * 0.95))
        parts.append((b, (0, 0, 0.9 * (i + 1))))
    return _finish_root(parts, parts[0][0], 2.9)


def machine(c, finish='gloss'):
    """A sign-up machine: a hopper on top takes people in, a window shows them being processed, a crank turns, and finished
    sign-up cards drop out of the chute at the front. The tokens (cards) come back too, for a recipe to animate."""
    ink_metal = bb.mat_metal('machine_metal', bb.mix_hex(c['ink'], 'C9CDD4', 0.8), rough=0.32) if finish != 'toon' else bb.mat_toon('machine_metal', bb.mix_hex(c['ink'], 'B8BCC4', 0.55))
    body = bb.rounded_box('machine', 3.0, 2.2, 2.8, 0.3, body_material('machine_body', c['accent'], finish, c), loc=(0, 0, 1.75))
    hopper = bb.cone('machine_hopper', 0.42, 1.2, 1.0, ink_metal, loc=(0, 0, 3.6))
    throat = bb.cylinder('machine_throat', 0.44, 0.3, ink_metal, loc=(0, 0, 3.12), bevel=0.04)
    window = bb.rounded_box('machine_window', 1.9, 0.06, 1.0, 0.12, bb.mat_gradient_screen('machine_glow', c['paper'], bb.mix_hex(c['paper'], c['accent'], 0.25), 1.0), loc=(0, -1.12, 2.1))
    chute = bb.rounded_box('machine_chute', 1.3, 0.9, 0.22, 0.08, trim_material('machine_chute', c['ink'], finish), loc=(0, -1.35, 0.85))
    chute.rotation_euler = (math.radians(-14), 0, 0)
    crank = bb.torus('machine_crank', 0.48, 0.09, ink_metal, loc=(1.6, 0, 2.0), rot=(0, math.radians(90), 0))
    hub = bb.cylinder('machine_hub', 0.16, 0.3, ink_metal, loc=(1.62, 0, 2.0), rot=(0, math.radians(90), 0), bevel=0.03)
    lamps = []
    for i, x in enumerate((-0.8, 0, 0.8)):
        lamps.append(bb.sphere('machine_lamp%d' % i, 0.13, bb.mat_flat('lamp%d' % i, c['paper'] if i != 1 else bb.mix_hex(c['accent'], 'FFFFFF', 0.3), 2.0), loc=(x, -1.12, 3.0)))
    feet = [bb.cylinder('machine_foot%d' % i, 0.17, 0.35, trim_material('machine_foot%d' % i, c['ink'], finish), loc=(x, y, 0.18), bevel=0.03)
            for i, (x, y) in enumerate(((-1.1, -0.7), (1.1, -0.7), (-1.1, 0.7), (1.1, 0.7)))]
    tokens = []
    card_mat = bb.mat('signup_card', c['paper'], rough=0.5, emit=0.12)
    mark_mat = bb.mat_flat('signup_mark', c['accent'], 1.0)
    for i in range(3):
        t = bb.rounded_box('signup_card%d' % i, 0.8, 0.05, 0.5, 0.06, card_mat, loc=(0, -1.6, 0.9))
        m = bb.rounded_box('signup_mark%d' % i, 0.18, 0.03, 0.18, 0.05, mark_mat, loc=(-0.2, -1.64, 0.9))
        m.parent = t
        m.location = (-0.2, -0.04, 0)
        tokens.append(t)
    parts = [(body, (0, 0, 0)), (hopper, (0, 0, 1.8)), (throat, (0, 0, 1.1)), (window, (0, -1.6, 0.2)), (chute, (0, -1.4, -0.6)), (crank, (1.6, 0, 0)),
             (hub, (1.1, 0, 0))] + [(l, (0, -0.4, 1.0)) for l in lamps] + [(f, (0.45 * (1 if f.location.x > 0 else -1), 0.3 * (1 if f.location.y > 0 else -1), -0.25)) for f in feet]
    return _finish_root(parts, body, 4.2, tokens)


def build(name, colors, finish=None):
    fn = {'box': box, 'can': can, 'bottle': bottle, 'phone': phone, 'orb': orb, 'gem': gem, 'machine': machine, 'blocks': blocks}.get(name)
    if not fn:
        raise SystemExit('subject "%s" is not one of: %s (or give params "model": a .glb inside the reel folder)' % (name, ', '.join(SUBJECTS)))
    return fn(colors, finish) if finish else fn(colors)


def from_model(path, height=3.6):
    root = bb.import_model(path, scale_to=height)
    bb.bpy.context.view_layer.update()
    lo, hi, mid, r = bb.bounds([root])
    root.location.z -= lo.z
    kids = [o for o in root.children]
    parts = [(o, (0, 0, 0.0)) for o in kids]
    return {'root': root, 'parts': parts, 'body': kids[0] if kids else root, 'height': hi.z - lo.z, 'tokens': []}
