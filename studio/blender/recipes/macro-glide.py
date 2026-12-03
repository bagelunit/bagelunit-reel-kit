# macro-glide (texture-track): the lens is right up against the surface and glides across it with a shallow depth of field, so the
# grain, the edge and the light on the material carry the shot. Each beat word is a waypoint of the glide.
META = {
    'id': 'macro-glide',
    'name': 'Macro glide / texture track',
    'vocab': ['macro-glide (a move across a surface)', 'texture-track', 'label-trace (a move across logo and text)'],
    'params': {'subject': 'any subject (default box)', 'finish': 'grain (default) | metal | gloss | matte', 'fstop': '2.0', 'punch': '0.02'},
    'good_for': 'the feel of a material (paper grain, brushed metal, a soft-touch finish) and premium detail between wider shots',
    'not_for': 'the first shot (nothing reads as a whole object), or a surface that is flat colour in real life',
    'sec_per_frame_1080': 0.23,
    'fills_frame': True,
}


def build(ctx):
    import bb
    s = ctx.subject('box', finish=ctx.p('finish', 'grain'))
    cam, tgt, info = ctx.frame_camera(s, lens=85, fill=0.66, elev=6)
    ctx.lights(s, key=1100, rim=700)
    prog = ctx.progress(glide=0.45)
    lo, hi, mid, r = bb.bounds([s['body']])
    face_y = lo.y
    z = lo.z + (hi.z - lo.z) * 0.55
    span = (hi.x - lo.x) * 0.3
    dist = info['dist'] * 0.17
    ctx.key_each(cam, lambda f: {'location': (-span + 2 * span * prog[f], face_y - dist, z + 0.15 * (hi.z - lo.z) * (prog[f] - 0.5))})
    ctx.key_each(tgt, lambda f: {'location': (-span * 0.7 + 1.4 * span * prog[f], face_y, z)})
    bb.dof(cam, None, dist * 1.02, float(ctx.p('fstop', 2.0)))
    ctx.edge_ok = True
    ctx.coverage = [0.05, 1.0]
    ctx.punch(s['root'], float(ctx.p('punch', 0.02)))
    return s
