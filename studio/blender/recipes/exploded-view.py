# exploded-view: the object's parts lift apart along their own directions, landing fully apart on a beat word, float there while
# the camera turns a little, and (with reassemble) snap back together on a later beat word.
META = {
    'id': 'exploded-view',
    'name': 'Exploded view',
    'vocab': ['exploded-view', 'unboxing / inside-pack', 'detail-scan (details revealed in sequence)'],
    'params': {'subject': 'machine (default) | phone | box | can | bottle | blocks', 'finish': 'any finish', 'spread': '1.0', 'reassemble': 'false',
               'punch': '0.04'},
    'good_for': 'showing what a physical thing is made of, or "what is inside": each part separates in real depth',
    'not_for': 'a process or a flow chart (a code diagram with arrows explains steps better); a subject with one part',
    'sec_per_frame_1080': 0.16,
}


def build(ctx):
    import math
    import bb
    s = ctx.subject('machine')
    spread = float(ctx.p('spread', 1.0))
    parts = s['parts']
    base = {o.name: o.location.copy() for o, _ in parts}
    for o, v in parts:                                        # frame the fully exploded object so no part leaves the frame
        o.location = tuple(base[o.name][i] + v[i] * spread for i in range(3))
    sh = ctx.shadow(s)
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.8, elev=20)
    for o, _ in parts:
        o.location = base[o.name]
    ctx.lights(s)
    land = ctx.landing()
    back = None
    if str(ctx.p('reassemble', 'false')).lower() in ('1', 'true', 'yes'):
        later = [q for q in ctx.cues if q > land + 6 and q < ctx.n]
        back = later[0] if later else None

    def amt(f):
        if f <= land:
            return bb.ease(f / float(max(1, land)), 'back')
        if back is not None and f >= back - 8:
            return 1 - bb.ease(min(1.0, (f - (back - 8)) / 8.0), 'in')
        return 1 + 0.03 * math.sin((f - land) / float(ctx.fps) * 3.0)
    for o, v in parts:
        b = base[o.name]
        ctx.key_each(o, lambda f, b=b, v=v: {'location': tuple(b[i] + v[i] * spread * amt(f) for i in range(3))})
    ctx.key_each(cam, lambda f: {'location': ctx.orbit_point(info, -128 + 24 * f / max(1, ctx.n - 1), 20, info['dist'])})
    ctx.punch(s['root'], float(ctx.p('punch', 0.04)))
    ctx.notes.append('apart on frame %d%s' % (land, '' if back is None else ', together again on frame %d' % back))
    return s
