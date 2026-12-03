# particle-burst (impact): on a beat word the object slams (squash and swell) and a burst of shards and a shock ring fly out of it.
# The shards are not a physics simulation: each one follows a seeded formula of time since its word, so any frame can be rendered
# alone and the same seed always gives the same burst.
META = {
    'id': 'particle-burst',
    'name': 'Particle burst (impact)',
    'vocab': ['impact (a frozen burst of particles)', 'paint-wave / powder-cloud (as shards, not smoke)'],
    'params': {'subject': 'any subject (default gem)', 'finish': 'any finish', 'count': '40 shards per burst', 'bursts': '2 (the first N beat words)',
               'spread': '1.2 (how far the shards fly, in subject radii)', 'punch': '0.1'},
    'good_for': 'the hit of a reveal or a number landing on a physical object: real depth, spin and light on every shard',
    'not_for': 'confetti over a card or a flat celebration (parts/fx.js confetti in code is cheaper and sharp); smoke or liquid (unsupported)',
    'sec_per_frame_1080': 0.16,
}


def build(ctx):
    import math
    import bpy
    import bb
    import beat
    s = ctx.subject('gem')
    ctx.shadow(s)
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.5, elev=10)
    ctx.lights(s)
    c = info['centre']
    r = info['radius']
    room = math.tan(bb.fov_xy(cam)[0] / 2) * info['dist'] * 0.82   # half the frame width at the subject: nothing flies past it
    spread = min(float(ctx.p('spread', 1.2)) * r, room) * 0.8
    cues = [q for q in ctx.cues if 0 <= q < ctx.n][: int(ctx.p('bursts', 2))] or [ctx.landing()]
    count = int(ctx.p('count', 40))
    col = ctx.colors
    mats = [bb.mat('shard_a', col['accent'], rough=0.3, emit=0.2), bb.mat('shard_p', col['paper'], rough=0.4, emit=0.15),
            bb.mat('shard_i', col['ink'], rough=0.35)]
    life = 1.1
    for bi, q in enumerate(cues):
        for i in range(count):
            rng = ctx.rng
            a = rng.uniform(0, 2 * math.pi)
            e = rng.uniform(-0.25, 0.9)
            v = (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e) * 0.6 - 0.25, math.sin(e))
            speed = rng.uniform(0.55, 1.0) * spread * 4.0
            size = rng.uniform(0.07, 0.15) * r
            spin = (rng.uniform(-9, 9), rng.uniform(-9, 9), rng.uniform(-9, 9))
            o = bb.ico('shard_%d_%d' % (bi, i), size, mats[i % 3], loc=c, subdiv=1)

            def key(f, v=v, speed=speed, spin=spin, q=q):
                t = beat.burst_time(f, q, ctx.fps)
                if t < 0:
                    return {'location': c, 'scale': (0.0, 0.0, 0.0), 'rotation_euler': (0, 0, 0)}
                k = 4.0                                                  # drag: fast out, then hanging in the air
                d = speed * (1 - math.exp(-k * t)) / k
                p = (c[0] + v[0] * d, c[1] + v[1] * d, c[2] + v[2] * d - 0.6 * r * t * t)
                sc = max(0.0, 1 - (t / life) ** 1.6)
                return {'location': p, 'scale': (sc, sc, sc), 'rotation_euler': (spin[0] * t, spin[1] * t, spin[2] * t)}
            ctx.key_each(o, key)
        ring = bb.torus('shock_%d' % bi, 1.0, 0.035, bb.mat_flat('shock_%d' % bi, col['accent'], 1.6), loc=c, rot=(math.radians(90), 0, 0))

        def rkey(f, q=q):
            t = beat.burst_time(f, q, ctx.fps)
            if t < 0 or t > 0.45:
                return {'scale': (0.0, 0.0, 0.0)}
            g = room * (0.35 + 0.6 * bb.ease(t / 0.45, 'out'))
            th = 1 - t / 0.45
            return {'scale': (g, g, max(0.01, th) * g)}
        ctx.key_each(ring, rkey)
    ctx.punch(s['root'], float(ctx.p('punch', 0.1)))
    c0 = cam.location.copy()
    ctx.key_each(cam, lambda f: {'location': tuple(c0[i] + (c[i] - c0[i]) * 0.05 * f / max(1, ctx.n - 1) for i in range(3))})
    return s
