# push-in (and pull-back): a dolly toward the object (or away from a detail), with a touch of sideways travel for parallax. Each
# beat word is a waypoint the dolly eases into, so the frame tightens ON the words and keeps creeping between them.
META = {
    'id': 'push-in',
    'name': 'Push-in',
    'vocab': ['push-in', 'dolly-zoom'],
    'params': {'subject': 'any subject (default can)', 'finish': 'any finish', 'direction': 'in (default) | out (same as pull-back)',
               'amount': 'how far: 0.4 (in) means the frame ends 40 percent closer', 'punch': '0.04'},
    'good_for': 'leaning in on a physical object as the voice gets to the point; real perspective and parallax',
    'not_for': 'pushing in on text, a chart or a screen: the code camera (driftCam, kick) does that sharper and cheaper',
    'sec_per_frame_1080': 0.18,
}


def build(ctx, direction=None):
    import bb
    direction = direction or ctx.p('direction', 'in')
    s = ctx.subject('can')
    ctx.shadow(s)
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.66, elev=10)
    ctx.lights(s)
    prog = ctx.progress(glide=0.35)
    amount = float(ctx.p('amount', 0.4))
    if direction == 'out':
        d0, d1, y0, y1 = 1.0 - amount * 1.1, 1.08, -76.0, -96.0
        ctx.edge_ok = max(1, int(ctx.n * 0.5))       # it starts tight on a detail: the subject may touch the edge in the first half
    else:
        d0, d1, y0, y1 = 1.0 + amount, 1.0 - amount * 0.45, -100.0, -86.0
    c = info['centre']
    lo, hi, mid, r = bb.bounds([s['root']])
    detail_z = lo.z + (hi.z - lo.z) * 0.62

    def cam_at(f):
        u = prog[f]
        return {'location': ctx.orbit_point(info, y0 + (y1 - y0) * u, 10 - 3 * u, info['dist'] * (d0 + (d1 - d0) * u))}
    ctx.key_each(cam, cam_at)
    if direction == 'out':
        ctx.key_each(tgt, lambda f: {'location': (c[0], c[1], detail_z + (c[2] - detail_z) * prog[f])})
    ctx.punch(s['root'], float(ctx.p('punch', 0.04)))
    return s
