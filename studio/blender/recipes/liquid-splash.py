# liquid-splash: a blob of liquid in the brand accent drops onto the object and splashes over it. A real liquid simulation
# (Blender's Mantaflow), baked headless in the build stage into the shot folder, so every later stage reads the same baked frames.
# The drop height is worked out from the time to the beat word (free fall), then the bake is MEASURED: the frame where the liquid
# first touches the object is found in the baked mesh, and the height is corrected and re-baked once if it missed by more than a frame.
META = {
    'id': 'liquid-splash',
    'name': 'Liquid splash (simulated)',
    'vocab': ['liquid-wrap / water-splash crown (a splash, not a wrap)'],
    'params': {'subject': 'any subject (default can)', 'finish': 'any finish', 'resolution': '64 (simulation cells across; 96 looks finer, bakes about 3x longer)',
               'liquid': 'accent (default) | paper | glass', 'punch': '0.03'},
    'good_for': 'a drink, a sauce, a cosmetic: a product moment where real liquid sells it, landing on the word',
    'not_for': 'a quick test (it bakes a simulation first: seconds to minutes); anything where the exact shape of the splash matters (it is physics, not a drawing)',
    'sec_per_frame_1080': 0.25,
    'bake': True,
}


def _liquid_mesh_min_z(dom, frame):
    import bpy
    sc = bpy.context.scene
    sc.frame_set(frame)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = dom.evaluated_get(dg)
    me = ev.to_mesh()
    try:
        if not len(me.vertices):
            return None
        mw = ev.matrix_world
        return min((mw @ v.co).z for v in me.vertices)
    finally:
        ev.to_mesh_clear()


def build(ctx):
    import os
    import math
    import bpy
    import bb
    s = ctx.subject('can')
    ctx.shadow(s)
    lo, hi, mid, r = bb.bounds([s['root']])
    land = ctx.landing(min_frame=10)
    g = 9.81
    t_hit = land / float(ctx.fps)
    blob_r = max(0.25, r * 0.28)
    drop = max(0.3, 0.5 * g * t_hit * t_hit)
    top = hi.z
    room = r * 1.6
    dom_h = top + drop + blob_r * 2 + r * 0.6
    bpy.ops.mesh.primitive_cube_add(size=1, location=(mid.x, mid.y, dom_h / 2))
    dom = bpy.context.view_layer.objects.active
    dom.name = 'liquid'
    dom.scale = (room * 2, room * 2, dom_h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    m = dom.modifiers.new('fluid', 'FLUID')
    m.fluid_type = 'DOMAIN'
    ds = m.domain_settings
    ds.domain_type = 'LIQUID'
    ds.resolution_max = int(ctx.p('resolution', 64))
    ds.use_mesh = True
    ds.cache_type = 'ALL'
    ds.cache_frame_start = 0
    ds.cache_frame_end = ctx.n - 1
    ds.cache_directory = os.path.join(ctx.P['_dir'], 'cache')
    try:
        ds.mesh_scale = 2
        ds.use_diffusion = False
    except Exception:
        pass
    kind = ctx.p('liquid', 'accent')
    if kind == 'glass':
        lm = bb.mat_glass('liquid', bb.mix_hex(ctx.colors['accent'], 'FFFFFF', 0.6))
        ctx.raytrace = True
    else:
        lm = bb.mat('liquid', ctx.colors['paper'] if kind == 'paper' else ctx.colors['accent'], rough=0.08, coat=0.6, emit=0.05)
    dom.data.materials.append(lm)
    for p in dom.data.polygons:
        p.use_smooth = True
    for o, _ in s['parts']:
        if o.type == 'MESH':
            e = o.modifiers.new('fluid', 'FLUID')
            e.fluid_type = 'EFFECTOR'
    bpy.ops.mesh.primitive_uv_sphere_add(radius=blob_r, location=(mid.x, mid.y - r * 0.15, top + drop + blob_r))
    blob = bpy.context.view_layer.objects.active
    blob.name = 'liquid_source'
    f = blob.modifiers.new('fluid', 'FLUID')
    f.fluid_type = 'FLOW'
    f.flow_settings.flow_type = 'LIQUID'
    f.flow_settings.flow_behavior = 'GEOMETRY'
    blob.hide_render = True
    blob.display_type = 'WIRE'

    ctx.punch(s['root'], float(ctx.p('punch', 0.03)))           # keyed before the bake, so the liquid meets the object as it moves

    def bake():
        with bpy.context.temp_override(object=dom, active_object=dom):
            bpy.ops.fluid.free_all()
            bpy.ops.fluid.bake_all()

    def contact():
        for fr in range(0, ctx.n):
            z = _liquid_mesh_min_z(dom, fr)
            if z is not None and z <= top + blob_r * 0.15:
                return fr
        return None
    bake()
    hit = contact()
    rounds = 0
    while hit is not None and abs(hit - land) > 1 and rounds < 2:
        # measured correction: contact = a start-up delay + the free-fall time sqrt(2h / g). The delay is read off this bake, then the
        # height that makes the fall end on the beat frame is solved for, and the bake runs again.
        fall = math.sqrt(2 * drop / g) * ctx.fps
        delay = hit - fall
        want = max(1.0, land - delay)
        drop = max(0.05, 0.5 * g * (want / ctx.fps) ** 2)
        blob.location.z = top + drop + blob_r
        bake()
        hit = contact()
        rounds += 1
    ctx.notes.append('liquid touches the object on frame %s (beat frame %d, %d correction%s)' % (hit, land, rounds, '' if rounds == 1 else 's'))
    ctx.measured = {'liquid_contact_frame': hit, 'landing_frame': land, 'corrections': rounds}
    cam, tgt, info = ctx.frame_camera(s, lens=50, fill=0.62, elev=8)
    ctx.lights(s)
    c0 = cam.location.copy()
    ctx.key_each(cam, lambda fr: {'location': tuple(c0[i] + (tgt.location[i] - c0[i]) * 0.05 * fr / max(1, ctx.n - 1) for i in range(3))})
    ctx.edge_ok = land                                      # the falling blob enters from the top edge
    return s
