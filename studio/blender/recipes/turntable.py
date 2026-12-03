# turntable: the hero object turns on the spot (a half turn, a full 360) or the camera orbits it. Each spoken beat word is a waypoint
# the turn lands on, and the object swells a little on the word.
META = {
    'id': 'turntable',
    'name': 'Turntable (orbit, half turn, 360)',
    'vocab': ['orbit / half-turn / 360 spin', 'floating roll (slow zero-gravity rotation)'],
    'params': {'subject': 'box | can | bottle | phone | orb | gem | machine | blocks (or "model")', 'finish': 'gloss | matte | metal | glass | toon | grain',
               'turn': 'half (180, default) | full (360) | orbit (the camera swings 80 degrees round it) | float (a slow roll)', 'punch': '0.06'},
    'good_for': 'a physical product or object the viewer must see from more than one side; true rotation that code cannot fake',
    'not_for': 'flat things (a card, a screen capture, a logo that is only a picture): a 2D turn in code reads the same and stays sharp',
    'sec_per_frame_1080': 0.17,
}


def build(ctx):
    import math
    s = ctx.subject('box')
    ctx.shadow(s)
    turn = ctx.p('turn', 'half')
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.66, elev=14)
    ctx.lights(s)
    prog = ctx.progress()
    root = s['root']
    if turn == 'orbit':
        ctx.key_each(cam, lambda f: {'location': ctx.orbit_point(info, -130 + 80 * prog[f], 14 + 6 * math.sin(prog[f] * math.pi), info['dist'])})
    else:
        sweep = {'full': 360.0, 'float': 50.0}.get(turn, 180.0)
        start = -35.0 if turn != 'full' else -20.0

        def rot(f):
            r = math.radians(start + sweep * prog[f])
            tilt = math.radians(6 * math.sin(f / ctx.fps * 1.3)) if turn == 'float' else 0.0
            return {'rotation_euler': (tilt, 0.0, r)}
        ctx.key_each(root, rot)
        if turn == 'float':
            ctx.key_each(root, lambda f: {'location': (0, 0, 0.25 * math.sin(f / ctx.fps * 1.1))})
        # a slow push so the frame never parks
        c0 = cam.location.copy()
        ctx.key_each(cam, lambda f: {'location': tuple(c0[i] + (tgt.location[i] - c0[i]) * 0.06 * f / max(1, ctx.n - 1) for i in range(3))})
    ctx.tokens_out(s)
    ctx.punch(root, float(ctx.p('punch', 0.06)))
    return s
