# toon: a cartoon material study. The object is cel shaded (three flat bands of the brand colour) with an ink outline, so a 3D
# object sits naturally next to flat, code-drawn design. A half turn that lands on the beat words, with a bounce on each.
META = {
    'id': 'toon',
    'name': 'Toon (cartoon) material study',
    'vocab': ['shape choreography (in 3D)', 'ice-capsule / glass / metal material studies (the cartoon member)'],
    'params': {'subject': 'any subject (default machine)', 'outline': '0.035 (ink line thickness, scene units)', 'turn': 'half (default) | quarter', 'punch': '0.08'},
    'good_for': 'a 3D object inside a flat or Print-style reel: real rotation, but it reads as drawn',
    'not_for': 'premium product realism (use pedestal or light-sweep); anything a 2D drawing does just as well',
    'sec_per_frame_1080': 0.17,
}


def build(ctx):
    import math
    import bb
    s = ctx.subject('machine', finish='toon')
    thick = float(ctx.p('outline', 0.035))
    for o, _ in s['parts']:
        if o.type == 'MESH':
            bb.outline(o, thick, ctx.colors['ink'])
    ctx.shadow(s, strength=0.35)
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.66, elev=14)
    ctx.lights(s, key=1300, fill=120, rim=600)
    prog = ctx.progress(glide=0.25)
    sweep = 90.0 if ctx.p('turn', 'half') == 'quarter' else 180.0
    ctx.key_each(s['root'], lambda f: {'rotation_euler': (0, 0, math.radians(-40 + sweep * prog[f]))})
    ctx.tokens_out(s)
    ctx.punch(s['root'], float(ctx.p('punch', 0.08)))
    return s
