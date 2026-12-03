# pedestal: product-on-pedestal. The object stands on a round plinth, rim lit in the brand accent, turning a quarter while the
# camera rises and creeps in; it swells a little on each beat word. The default hero shot of a product reel.
META = {
    'id': 'pedestal',
    'name': 'Product on a pedestal',
    'vocab': ['product hero', 'floating roll (with the pedestal left out: pedestal false)'],
    'params': {'subject': 'any subject (default bottle)', 'finish': 'any finish', 'pedestal': 'true (default) | false', 'turn': '90 (degrees)', 'punch': '0.04'},
    'good_for': 'the product hero: a premium, lit, turning object the rest of the reel points at',
    'not_for': 'an idea that is not a physical product; a flat logo (use text-extrude or code)',
    'sec_per_frame_1080': 0.18,
}


def build(ctx):
    import math
    import bb
    s = ctx.subject('bottle')
    col = ctx.colors
    show = str(ctx.p('pedestal', 'true')).lower() not in ('0', 'false', 'no')
    extra = []
    lift = 0.0
    if show:
        lo, hi, mid, r = bb.bounds([s['root']])
        pr = max(hi.x - lo.x, hi.y - lo.y) * 0.85
        ped = bb.cylinder('pedestal', pr, 0.9, bb.mat_noise('pedestal', bb.mix_hex(col['paper'], col['ink'], 0.08), rough=0.6, scale=30, bump=0.08), loc=(0, 0, 0.45), bevel=0.06)
        ped['bb_pedestal'] = True
        lip = bb.cylinder('pedestal_lip', pr * 1.04, 0.08, bb.mat('pedestal_lip', col['ink'], rough=0.4), loc=(0, 0, 0.9), bevel=0.02)
        extra = [ped, lip]
        lift = 0.94
        s['root'].location.z = lift
        base_root = bb.target_empty((0, 0, 0), 'pedestal_root')
        ped.parent = base_root
        lip.parent = base_root
        sh = ctx.shadow({'root': base_root})
    else:
        ctx.shadow(s)
    cam, tgt, info = ctx.frame_camera(s, lens=55, fill=0.7, elev=9, extra=extra)
    ctx.lights(s, rim=900)
    rim = [o for o in bb.collection_objects() if o.name == 'rim']
    if rim:
        rim[0].data.color = tuple(x for x in bb.rgba(bb.mix_hex(col['accent'], 'FFFFFF', 0.35))[:3])
    prog = ctx.progress(glide=0.4)
    turn = float(ctx.p('turn', 90))
    ctx.key_each(s['root'], lambda f: {'rotation_euler': (0, 0, math.radians(-turn / 2 + turn * prog[f]))})
    ctx.key_each(cam, lambda f: {'location': ctx.orbit_point(info, -90, 9 + 5 * f / max(1, ctx.n - 1), info['dist'] * (1.04 - 0.08 * f / max(1, ctx.n - 1)))})
    ctx.tokens_out(s)                                         # a machine: a card shoots out on each beat after the first
    ctx.punch(s['root'], float(ctx.p('punch', 0.04)))
    return s
