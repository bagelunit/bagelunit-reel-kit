# whip-pan: the camera whips in from the side with motion blur and lands on the object with a small overshoot, on the first beat
# word (or about 0.3 s in when there is none). After the landing it drifts.
META = {
    'id': 'whip-pan',
    'name': 'Whip-pan',
    'vocab': ['whip-pan (fast pan into the subject)'],
    'params': {'subject': 'any subject (default can)', 'finish': 'any finish', 'side': 'left (default) | right', 'punch': '0.05'},
    'good_for': 'an energetic arrival of a physical object, a change of place inside a 3D world',
    'not_for': 'a cut between two code scenes (the code wipe and whip are cheaper); anything that must be read during the move',
    'sec_per_frame_1080': 0.19,
}


def build(ctx):
    import math
    import bb
    s = ctx.subject('can')
    ctx.shadow(s)
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.64, elev=10)
    ctx.lights(s)
    land = ctx.landing(min_frame=8)
    c = info['centre']
    sign = -1.0 if ctx.p('side', 'left') == 'right' else 1.0
    half = bb.narrow_fov(cam) / 2
    off = math.tan(half) * info['dist'] * 0.95 * sign     # the aim starts beside the object: it is half in, at the frame edge

    def aim(f):
        if f <= land:
            u = bb.ease(f / float(max(1, land)), 'back')
            x = c[0] + off * (1 - u)
        else:
            x = c[0] - off * 0.015 * math.sin((f - land) / float(ctx.fps) * 2.2)
        return {'location': (x, c[1], c[2])}
    ctx.key_each(tgt, aim)
    c0 = cam.location.copy()
    ctx.key_each(cam, lambda f: {'location': (c0[0] + off * 0.12 * (1 - bb.ease(min(1.0, f / float(max(1, land))), 'out')), c0[1], c0[2])})
    ctx.motion_blur(True, 0.6)
    ctx.edge_ok = land                                      # entering from the side: edge contact is expected until it lands
    ctx.punch(s['root'], float(ctx.p('punch', 0.05)))
    ctx.notes.append('lands on frame %d' % land)
    return s
