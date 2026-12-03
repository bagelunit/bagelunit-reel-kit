# light-sweep: a narrow band of light crosses the object, its highlight sliding over the surface; each sweep crosses the middle of
# the object exactly on a beat word. The camera creeps in meanwhile.
META = {
    'id': 'light-sweep',
    'name': 'Light sweep',
    'vocab': ['light-sweep (a band of light crossing the object)', 'sunrise-pass (dark to warm light)', 'ice-capsule / glass / metal material studies'],
    'params': {'subject': 'any subject (default can)', 'finish': 'metal | gloss (default) | glass', 'power': '2500 (watts of the sweeping light)', 'punch': '0.03'},
    'good_for': 'a premium beat on a glossy or metal product: the highlight that only real light gives',
    'not_for': 'matte or flat subjects (there is no highlight to sweep); text or UI (a code shine over a card is sharper)',
    'sec_per_frame_1080': 0.22,
}


def build(ctx):
    import bpy
    import bb
    s = ctx.subject('can', finish=ctx.p('finish', 'gloss'))
    ctx.shadow(s)
    cam, tgt, info = ctx.frame_camera(s, lens=55, fill=0.64, elev=8)
    ctx.lights(s, key=420, fill=260, rim=380)
    c = info['centre']
    r = info['radius']
    bpy.ops.object.light_add(type='AREA', location=(c[0], c[1] - r * 2.2, c[2] + r * 0.6))
    L = bpy.context.view_layer.objects.active
    L.name = 'sweep'
    L.data.shape = 'RECTANGLE'
    L.data.size, L.data.size_y = r * 0.12, r * 3.0
    L.data.energy = float(ctx.p('power', 2500)) * (r / 2.4) ** 2
    t = L.constraints.new('TRACK_TO')
    t.target, t.track_axis, t.up_axis = bb.target_empty(c, 'sweep_aim'), 'TRACK_NEGATIVE_Z', 'UP_Y'
    cues = [q for q in ctx.cues if 0 <= q < ctx.n] or [ctx.landing()]
    width = max(4, int(ctx.fps * 0.45))                    # a sweep takes about 0.9 s, centred on its word

    def x_of(f):
        best = None
        for q in cues:
            if abs(f - q) <= width:
                best = (f - q) / float(width)
        if best is None:                                      # parked off to the side between sweeps
            nxt = [q for q in cues if q > f]
            best = -1.0 if nxt else 1.0
        return c[0] + best * r * 2.6
    ctx.key_each(L, lambda f: {'location': (x_of(f), c[1] - r * 2.2, c[2] + r * 0.6)})
    c0 = cam.location.copy()
    ctx.key_each(cam, lambda f: {'location': tuple(c0[i] + (c[i] - c0[i]) * 0.08 * f / max(1, ctx.n - 1) for i in range(3))})
    ctx.punch(s['root'], float(ctx.p('punch', 0.03)))
    return s
