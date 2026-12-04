# text-extrude: 3D type. The word stands flat, then extrudes into a solid block and swings to face the lens, landing on the beat
# word; front faces in the accent, sides in a darker shade. Use it for a logo sting or a one-word title, never for reading text.
META = {
    'id': 'text-extrude',
    'name': '3D text extrude',
    'vocab': ['kinetic-type (in 3D)', '3D type extrusion, glass or metal logo'],
    'params': {'text': 'the word or two (12 characters or fewer per line)', 'font': 'a font file name in the engine fonts (default Anton-Regular.ttf)',
               'depth': '0.35 (extrusion, in letter heights)', 'finish': 'gloss (default) | metal | toon', 'punch': '0.05'},
    'good_for': 'a one-word sting, a brand name or a big number as a solid object with real light and depth',
    'not_for': 'captions, sentences, lists or anything over two short lines: code type stays sharp at 44 px and is editable',
    'sec_per_frame_1080': 0.14,
}


def _two_tone(name, front, side):
    import bpy
    import bb
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.3
    try:
        b.inputs['Coat Weight'].default_value = 0.3
    except Exception:
        pass
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    vt = nt.nodes.new('ShaderNodeVectorTransform')
    vt.vector_type, vt.convert_from, vt.convert_to = 'NORMAL', 'WORLD', 'OBJECT'
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ab = nt.nodes.new('ShaderNodeMath')
    ab.operation = 'ABSOLUTE'
    gt = nt.nodes.new('ShaderNodeMath')
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = 0.8
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.inputs[6].default_value = bb.rgba(side)
    mix.inputs[7].default_value = bb.rgba(front)
    nt.links.new(geo.outputs['Normal'], vt.inputs['Vector'])
    nt.links.new(vt.outputs['Vector'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], ab.inputs[0])            # a text object's face points along its local Z
    nt.links.new(ab.outputs['Value'], gt.inputs[0])
    nt.links.new(gt.outputs['Value'], mix.inputs[0])
    nt.links.new(mix.outputs[2], b.inputs['Base Color'])
    return m


def build(ctx):
    import math
    import bb
    text = str(ctx.p('text', '') or 'HELLO').strip()[:40]
    words, lines, cur = text.split(), [], ''
    for w in words:
        if cur and len(cur) + 1 + len(w) > 12:
            lines.append(cur)
            cur = w
        else:
            cur = (cur + ' ' + w).strip()
    lines.append(cur)
    body = '\n'.join(lines[:2]).upper()
    finish = ctx.p('finish', 'gloss')
    col = ctx.colors
    if finish == 'toon':
        m = bb.mat_toon('type', col['accent'])
    elif finish == 'metal':
        m = bb.mat_metal('type', bb.mix_hex(col['accent'], 'D8DADF', 0.3))
    else:
        m = _two_tone('type', col['accent'], bb.mix_hex(col['accent'], col['ink'], 0.55))
    font = bb.font_path(str(ctx.p('font', 'Anton-Regular.ttf')))
    depth = float(ctx.p('depth', 0.35))
    o = bb.text3d(body, size=1.0, extrude=depth / 2, material=m, loc=(0, 0, 0), font=font, bevel=0.015)
    o.data.space_line = 0.9
    root = bb.target_empty((0, 0, 0), 'subject')
    o.parent = root
    lo, hi, mid, r = bb.bounds([o])
    o.location = (-mid.x, -mid.y, -mid.z + (hi.z - lo.z) / 2 + 0.05)
    s = {'root': root, 'parts': [(o, (0, 0, 0))], 'body': o, 'height': hi.z - lo.z, 'tokens': []}
    ctx.shadow(s, strength=0.35)
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.82, elev=6)
    ctx.lights(s)
    land = ctx.landing()

    def u_of(f):
        return bb.ease(min(1.0, f / float(max(1, land))), 'back') if f <= land else 1.0
    full = depth / 2
    ctx.key_each(o, lambda f: {'extrude': max(0.002, full * min(1.0, u_of(f)))}, data=True)
    ctx.key_each(root, lambda f: {'rotation_euler': (0, 0, math.radians(-38 * (1 - u_of(f)) + 4 * math.sin(f / float(ctx.fps) * 1.4)))})
    ctx.punch(root, float(ctx.p('punch', 0.05)))
    ctx.notes.append('solid on frame %d' % land)
    return s
