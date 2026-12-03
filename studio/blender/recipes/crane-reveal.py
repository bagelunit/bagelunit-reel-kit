# crane-reveal: the camera starts low at the object's foot (or high, looking down) and cranes to the hero framing, landing on the
# first beat word; after that it keeps drifting up a little so it never parks.
META = {
    'id': 'crane-reveal',
    'name': 'Crane reveal',
    'vocab': ['crane-reveal (a vertical move that reveals)', 'topdown-dive (overhead to close)'],
    'params': {'subject': 'any subject (default bottle)', 'finish': 'any finish', 'direction': 'up (from the floor, default) | down (from overhead)', 'punch': '0.05'},
    'good_for': 'the first sight of a hero object: it rises into view and lands on the word that names it',
    'not_for': 'anything the viewer must read at once (the reveal hides it for the first half second); a flat card',
    'sec_per_frame_1080': 0.17,
}


def build(ctx):
    import math
    import bb
    s = ctx.subject('bottle')
    ctx.shadow(s)
    cam, tgt, info = ctx.frame_camera(s, lens=45, fill=0.68, elev=12)
    ctx.lights(s)
    down = ctx.p('direction', 'up') == 'down'
    land = ctx.landing()
    c = info['centre']
    lo, hi, mid, r = bb.bounds([s['root']])
    base_z = lo.z + (hi.z - lo.z) * (0.85 if down else 0.18)

    def u_of(f):
        return bb.ease(min(1.0, f / float(max(1, land))), 'out') if f <= land else 1.0

    def cam_at(f):
        u = u_of(f)
        after = max(0, f - land) / float(max(1, ctx.n - 1 - land))
        elev = (78 if down else 2) + ((12 - (78 if down else 2)) * u) + 4 * after
        dist = info['dist'] * ((1.12 if down else 0.82) + ((1.0 - (1.12 if down else 0.82)) * u)) * (1 - 0.04 * after)
        return {'location': ctx.orbit_point(info, -90 + 8 * after, elev, dist)}

    ctx.key_each(cam, cam_at)
    ctx.key_each(tgt, lambda f: {'location': (c[0], c[1], base_z + (c[2] - base_z) * u_of(f))})
    ctx.edge_ok = land                                      # it starts close: the top may be out of frame until it lands
    ctx.punch(s['root'], float(ctx.p('punch', 0.05)))
    ctx.notes.append('lands on frame %d' % land)
    return s
