# bb.py: the engine's Blender helper library (the canonical copy; the brand template keeps its own copy in brand/library/3d/lib/bb.py
# working for the older /blender-shot scripts). It runs INSIDE Blender (blender -b --factory-startup -P script.py -- ...).
#
# What it does for every recipe: brand colours in linear space (a straight sRGB hex looks washed out), a transparent film so the
# render can sit under code-drawn design, a soft studio light rig, a camera that tracks a target and frames the subject so it never
# touches the edge, procedural materials (no image textures: clay, plastic, metal, glass, toon, a noise-bumped surface), a contact
# shadow that works on a transparent background, easing, and the output (a still or a numbered RGBA PNG sequence).
# Blender's Python has no PIL; nothing here needs it.
import bpy, math, os, sys, json, re, pathlib, random
from mathutils import Vector

HERE = pathlib.Path(__file__).resolve().parent                       # .../studio/blender/lib
STUDIO = HERE.parents[1]                                              # .../studio
FONT_DIRS = [STUDIO / 'fonts', pathlib.Path.home() / '.claude/skills/bagelunit-reels/fonts']


# ---- arguments ----------------------------------------------------------------------------------------------------------------------
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def opt(name, default=None, cast=str):
    """--name value from the command line after --, cast to the type of default (or cast) when one is given."""
    if name in ARGV:
        i = ARGV.index(name)
        if i + 1 < len(ARGV):
            v = ARGV[i + 1]
            return cast(v) if cast is not str or default is None else type(default)(v)
    return default


def flag(name):
    return name in ARGV


# ---- colour ---------------------------------------------------------------------------------------------------------------------------
def lin(c):
    return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92


def rgba(hexstr, a=1.0):
    """'#E23B2E' or 'E23B2E' -> linear (r, g, b, a). Blender wants linear: sRGB hexes straight in look washed out."""
    h = str(hexstr).lstrip('#')
    if not re.fullmatch(r'[0-9A-Fa-f]{6}', h):
        h = '888888'
    return (lin(int(h[0:2], 16) / 255), lin(int(h[2:4], 16) / 255), lin(int(h[4:6], 16) / 255), a)


def mix_hex(a, b, k):
    """A hex k of the way from a to b (in sRGB, good enough for a darker or lighter shade of a brand colour)."""
    a, b = str(a).lstrip('#'), str(b).lstrip('#')
    ca = [int(a[i:i + 2], 16) for i in (0, 2, 4)]
    cb = [int(b[i:i + 2], 16) for i in (0, 2, 4)]
    return ''.join('%02X' % round(x + (y - x) * k) for x, y in zip(ca, cb))


DEFAULT_COLORS = {'paper': 'FBF5E6', 'ink': '15110E', 'accent': 'E23B2E'}


def brand_colors(path=None):
    """The brand's colours from a brand.json (colors: background, ink, accent), else the kit's Print look. Hex strings without #."""
    d = dict(DEFAULT_COLORS)
    path = path or os.environ.get('BB_BRAND_JSON')
    if not path:
        return d
    try:
        c = json.loads(pathlib.Path(path).read_text()).get('colors', {})
        for k, src in (('paper', 'background'), ('ink', 'ink'), ('accent', 'accent')):
            h = str(c.get(src) or '').lstrip('#')
            if re.fullmatch(r'[0-9A-Fa-f]{6}', h):
                d[k] = h.upper()
    except Exception:
        pass
    return d


# ---- scene ---------------------------------------------------------------------------------------------------------------------------
def eevee_id():
    engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    return next(e for e in engines if e.startswith('BLENDER_EEVEE'))


def setup(width=1080, height=1080, frames=90, fps=30, transparent=True, samples=48, world_strength=0.5, world_hex='C8CCD2',
          frame_start=1, engine='eevee'):
    """A clean empty scene with EEVEE (or Cycles), a transparent film and a soft world (only seen in reflections when transparent).
    frame_start=0 numbers the frames 0..frames-1, so frame f of the clip is at f / fps seconds."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    set_engine(sc, engine, samples)
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = int(width), int(height), 100
    sc.render.film_transparent = bool(transparent)
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '8'
    sc.frame_start, sc.frame_end, sc.render.fps = int(frame_start), int(frame_start) + int(frames) - 1, int(fps)
    sc.view_settings.view_transform = 'Standard'                    # Filmic/AgX wash out brand colours
    w = bpy.data.worlds.new('world')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = rgba(world_hex)
    bg.inputs['Strength'].default_value = world_strength
    sc.world = w
    return sc


def set_engine(sc, engine='eevee', samples=48):
    if engine == 'cycles':
        sc.render.engine = 'CYCLES'
        sc.cycles.samples = max(4, int(samples))
        sc.cycles.seed = 0
        try:
            sc.cycles.use_denoising = True
        except Exception:
            pass
    else:
        sc.render.engine = eevee_id()
        try:
            sc.eevee.taa_render_samples = max(1, int(samples))
        except Exception:
            pass


def gpu_if_any():
    """Let Cycles use the GPU (Metal, CUDA, OptiX, HIP, oneAPI) when there is one; the CPU otherwise. Deterministic either way."""
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
            try:
                prefs.compute_device_type = kind
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type == kind]
                if devs:
                    for d in devs:
                        d.use = True
                    bpy.context.scene.cycles.device = 'GPU'
                    return kind
            except Exception:
                continue
    except Exception:
        pass
    return 'CPU'


def collection_objects():
    return [o for o in bpy.context.scene.objects]


# ---- materials (all procedural: no image textures) --------------------------------------------------------------------------------------
def _principled(m):
    m.use_nodes = True
    return m.node_tree.nodes['Principled BSDF']


def mat(name, hexstr, rough=0.4, metal=0.0, emit=0.0, coat=0.0, alpha=1.0):
    """A Principled material in a brand hex. emit > 0 keeps the colour true under any light (good for UI and printed colour)."""
    m = bpy.data.materials.new(name)
    b = _principled(m)
    c = rgba(hexstr)
    b.inputs['Base Color'].default_value = c
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = emit
    if coat:
        try:
            b.inputs['Coat Weight'].default_value = coat
            b.inputs['Coat Roughness'].default_value = 0.1
        except Exception:
            pass
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    return m


def mat_metal(name, hexstr='D8DADF', rough=0.22):
    return mat(name, hexstr, rough=rough, metal=1.0)


def mat_glass(name, hexstr='DDEBFF', rough=0.02, ior=1.45):
    """Clear glass with a tint. It refracts in Cycles and in EEVEE with ray tracing on (setup turns it on when a recipe asks)."""
    m = bpy.data.materials.new(name)
    b = _principled(m)
    b.inputs['Base Color'].default_value = rgba(hexstr)
    b.inputs['Roughness'].default_value = rough
    for k in ('Transmission Weight', 'Transmission'):
        if k in b.inputs:
            b.inputs[k].default_value = 1.0
            break
    b.inputs['IOR'].default_value = ior
    for attr, val in (('surface_render_method', 'DITHERED'), ('use_raytrace_refraction', True), ('use_screen_refraction', True)):
        try:
            setattr(m, attr, val)
        except Exception:
            pass
    return m


def mat_noise(name, hexstr, rough=0.5, scale=60.0, bump=0.25, detail=6.0, metal=0.0, streak=1.0):
    """A surface with procedural grain (a noise texture into a bump): paper, brushed metal (streak > 1 stretches the grain),
    stone, soft plastic. Good for macro glides, where a flat colour looks fake."""
    m = bpy.data.materials.new(name)
    b = _principled(m)
    nt = m.node_tree
    b.inputs['Base Color'].default_value = rgba(hexstr)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0, float(streak), float(streak))
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = detail
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    # a faint colour variation so it never reads as a flat fill
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = rgba(mix_hex(hexstr, '000000', 0.12))
    ramp.color_ramp.elements[1].color = rgba(mix_hex(hexstr, 'FFFFFF', 0.08))
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m


def mat_toon(name, hexstr, steps=3, shade=0.55):
    """Cel shading (EEVEE): the lit colour is quantised into a few flat bands, like a cartoon. Pair it with outline()."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    dif = nt.nodes.new('ShaderNodeBsdfDiffuse')
    dif.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = nt.nodes.new('ShaderNodeShaderToRGB')
    bw = nt.nodes.new('ShaderNodeRGBToBW')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    els = ramp.color_ramp.elements
    dark, lit_ = mix_hex(hexstr, '000000', shade), hexstr
    els[0].position, els[0].color = 0.0, rgba(dark)
    els[1].position, els[1].color = 0.5, rgba(lit_)
    if steps >= 3:
        e = els.new(0.22)
        e.color = rgba(mix_hex(hexstr, '000000', shade * 0.5))
    if steps >= 4:
        e = els.new(0.85)
        e.color = rgba(mix_hex(hexstr, 'FFFFFF', 0.25))
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(dif.outputs['BSDF'], s2r.inputs['Shader'])
    nt.links.new(s2r.outputs['Color'], bw.inputs['Color'])
    nt.links.new(bw.outputs['Val'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def mat_flat(name, hexstr, strength=1.0):
    """Pure emission: the colour exactly as given, unlit (outlines, screens, tiny glowing dots)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = rgba(hexstr)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def mat_gradient_screen(name, top_hex, bottom_hex, strength=1.0):
    """A self-lit vertical gradient (a phone or monitor screen drawn without any image)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = rgba(bottom_hex)
    ramp.color_ramp.elements[1].color = rgba(top_hex)
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


CLAY_HEX = 'B9B6B0'


def mat_clay():
    """The plain grey clay used by the clay stage: judges shape, light and framing before any colour is spent."""
    return mat('clay', CLAY_HEX, rough=0.75)


def outline(obj, thickness=0.04, hexstr='15110E'):
    """An ink outline around obj (the inverted-hull trick: a slightly bigger copy, flipped, only its back faces show)."""
    m = mat_flat('outline_' + obj.name, hexstr)
    try:
        m.use_backface_culling = True
    except Exception:
        pass
    obj.data.materials.append(m)
    sol = obj.modifiers.new('outline', 'SOLIDIFY')
    sol.thickness = -abs(thickness)
    sol.use_flip_normals = True
    sol.material_offset = len(obj.data.materials) - 1
    sol.offset = 1.0
    return m


# ---- objects --------------------------------------------------------------------------------------------------------------------------
def _smooth(o):
    if getattr(o, 'type', '') == 'MESH':
        for p in o.data.polygons:
            p.use_smooth = True


def _active():
    return bpy.context.view_layer.objects.active


def rounded_box(name, w, d, h, radius=0.2, material=None, loc=(0, 0, 0), segments=6):
    """A box w (x) by d (y) by h (z) with rounded edges. radius is capped to a third of the thinnest side."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = _active()
    o.name = name
    o.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)   # keep the origin where the box is
    r = min(radius, min(w, d, h) / 3)
    if r > 0:
        bv = o.modifiers.new('bevel', 'BEVEL')
        bv.width, bv.segments, bv.limit_method = r, segments, 'NONE'
        bpy.ops.object.modifier_apply(modifier='bevel')
    _smooth(o)
    if material:
        o.data.materials.append(material)
    return o


def cylinder(name, radius, height, material=None, loc=(0, 0, 0), bevel=0.05, verts=64, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=height, vertices=verts, location=loc, rotation=rot)
    o = _active()
    o.name = name
    if bevel:
        bv = o.modifiers.new('bevel', 'BEVEL')
        bv.width, bv.segments = bevel, 3
        bpy.ops.object.modifier_apply(modifier='bevel')
    _smooth(o)
    if material:
        o.data.materials.append(material)
    return o


def cone(name, r1, r2, height, material=None, loc=(0, 0, 0), verts=64, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=height, vertices=verts, location=loc, rotation=rot)
    o = _active()
    o.name = name
    _smooth(o)
    if material:
        o.data.materials.append(material)
    return o


def sphere(name, radius, material=None, loc=(0, 0, 0), segments=48, rings=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=segments, ring_count=rings, location=loc)
    o = _active()
    o.name = name
    _smooth(o)
    if material:
        o.data.materials.append(material)
    return o


def ico(name, radius, material=None, loc=(0, 0, 0), subdiv=1, smooth=False):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=radius, subdivisions=subdiv, location=loc)
    o = _active()
    o.name = name
    if smooth:
        _smooth(o)
    if material:
        o.data.materials.append(material)
    return o


def torus(name, major, minor, material=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot, major_segments=64, minor_segments=18)
    o = _active()
    o.name = name
    _smooth(o)
    if material:
        o.data.materials.append(material)
    return o


def plane(name, w, h, material=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    """A flat w by h plane (faces +Z; rotate it to stand up: rot=(90deg,0,0) faces -Y, toward a camera at -Y)."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = _active()
    o.name = name
    o.scale = (w, h, 1)
    if material:
        o.data.materials.append(material)
    return o


def font_path(name='Anton-Regular.ttf'):
    for d in FONT_DIRS:
        p = d / name
        if p.exists():
            return str(p)
    return None


def text3d(text, size=1.0, extrude=0.08, material=None, loc=(0, 0, 0), rot=(math.radians(90), 0, 0), font=None, align='CENTER', bevel=0.01):
    """3D text standing up, facing -Y (toward a camera at -Y). font: a .ttf path; default is the engine's Anton."""
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = _active()
    o.name = 'text_' + re.sub(r'\W+', '_', text)[:20]
    o.data.body = text
    o.data.size = size
    o.data.extrude = extrude
    o.data.bevel_depth = bevel
    o.data.bevel_resolution = 3
    o.data.align_x = align
    o.data.align_y = 'CENTER'
    f = font or font_path('Anton-Regular.ttf')
    if f and os.path.exists(f):
        o.data.font = bpy.data.fonts.load(f)
    if material:
        o.data.materials.append(material)
    return o


def import_model(path, scale_to=None, loc=(0, 0, 0)):
    """Bring in a .glb/.gltf/.obj/.fbx model, centre it, optionally scale its longest side to scale_to. Returns the root empty.
    Only models whose licence allows it (CC0 or your own), recorded in brand/library/INDEX.md."""
    ext = pathlib.Path(path).suffix.lower()
    before = set(bpy.data.objects)
    if ext in ('.glb', '.gltf'):
        bpy.ops.import_scene.gltf(filepath=os.path.abspath(path))
    elif ext == '.obj':
        bpy.ops.wm.obj_import(filepath=os.path.abspath(path))
    elif ext == '.fbx':
        bpy.ops.import_scene.fbx(filepath=os.path.abspath(path))
    else:
        raise SystemExit(f'import_model: {ext} is not supported (use .glb, .obj or .fbx)')
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new('model', None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
    if pts:
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        mid = (lo + hi) / 2
        for o in new:
            if o.parent is root:
                o.location -= mid
        if scale_to:
            k = scale_to / max((hi - lo).x, (hi - lo).y, (hi - lo).z)
            root.scale = (k, k, k)
    root.location = loc
    return root


def blob_shadow(loc=(0, 0, 0), w=4.0, h=2.0, strength=0.55, name='shadow'):
    """A soft contact shadow that works on a transparent background: a black ellipse that fades to nothing at its edge."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = _active()
    o.name = name
    o.scale = (w, h, 1)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    gr = nt.nodes.new('ShaderNodeTexGradient')
    gr.gradient_type = 'SPHERICAL'
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (-1, -1, 0)                   # uv * 2 - 1: centred
    mp.inputs['Scale'].default_value = (2, 2, 2)                        # the gradient reaches 0 at the middle of each edge
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'EASE'
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0, 0, 0, 0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0, 0, 0, strength)
    bs = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0, 0, 0, 1)
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], gr.inputs['Vector'])
    nt.links.new(gr.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Alpha'], mix.inputs['Fac'])
    nt.links.new(bs.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    for attr, val in (('surface_render_method', 'BLENDED'), ('blend_method', 'BLEND')):
        try:
            setattr(m, attr, val)
        except Exception:
            pass
    try:
        m.use_backface_culling = False
    except Exception:
        pass
    o.data.materials.append(m)
    o['bb_keep_material'] = True                                       # the clay stage leaves the shadow as it is
    return o


# ---- light and camera -----------------------------------------------------------------------------------------------------------------
def studio_lights(key=900, fill=350, rim=500, size=6.0, center=(0, 0, 0), warm=True, scale=1.0):
    """A soft three-light rig around center: a big key from the front-left and above, a fill from the right, a rim from behind.
    scale multiplies the distances (and the energy by scale squared) for a bigger subject."""
    cx, cy, cz = center
    rig = []
    for name, loc, energy, tint in (('key', (-6, -8, 7), key, (1.0, 0.96, 0.9) if warm else (1, 1, 1)),
                                    ('fill', (8, -6, 2), fill, (0.9, 0.95, 1.0)),
                                    ('rim', (4, 7, 6), rim, (1, 1, 1))):
        bpy.ops.object.light_add(type='AREA', location=(cx + loc[0] * scale, cy + loc[1] * scale, cz + loc[2] * scale))
        L = _active()
        L.name = name
        L.data.energy, L.data.size = energy * scale * scale, size * scale
        L.data.color = tint
        t = L.constraints.new('TRACK_TO')
        t.target = target_empty(center, 'lightaim_' + name)
        t.track_axis, t.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'
        rig.append(L)
    return rig


def target_empty(loc=(0, 0, 0), name='target'):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    bpy.context.scene.collection.objects.link(e)
    return e


def camera(loc=(0, -14, 1.5), look_at=(0, 0, 0), lens=55, name='camera'):
    """A camera at loc that always looks at a target empty (returned too, so a move can animate it)."""
    bpy.ops.object.camera_add(location=loc)
    c = _active()
    c.name = name
    c.data.lens = lens
    c.data.sensor_fit = 'AUTO'
    tgt = target_empty(look_at, 'camera_target')
    t = c.constraints.new('TRACK_TO')
    t.target, t.track_axis, t.up_axis = tgt, 'TRACK_NEGATIVE_Z', 'UP_Y'
    bpy.context.scene.camera = c
    return c, tgt


def narrow_fov(cam):
    """The camera's field of view (radians) across the NARROW side of the frame (the width of a vertical frame)."""
    sc = bpy.context.scene
    w, h = sc.render.resolution_x, sc.render.resolution_y
    fit = cam.data.sensor_fit
    if fit == 'VERTICAL':                                               # the sensor height covers the frame height
        narrow_mm = cam.data.sensor_height if h <= w else cam.data.sensor_height * w / h
    elif fit == 'HORIZONTAL':                                           # the sensor width covers the frame width
        narrow_mm = cam.data.sensor_width if w <= h else cam.data.sensor_width * h / w
    else:                                                               # AUTO: the sensor width covers the LONG side
        narrow_mm = cam.data.sensor_width * min(w, h) / max(w, h)
    return 2 * math.atan(narrow_mm / 2 / cam.data.lens)


def fov_xy(cam):
    """(horizontal, vertical) field of view of the camera in radians, for the scene's frame size and the camera's sensor fit."""
    sc = bpy.context.scene
    w, h = sc.render.resolution_x, sc.render.resolution_y
    lens, fit = cam.data.lens, cam.data.sensor_fit
    if fit == 'VERTICAL':
        vh = cam.data.sensor_height
        hw = vh * w / float(h)
    elif fit == 'HORIZONTAL':
        hw = cam.data.sensor_width
        vh = hw * h / float(w)
    elif w >= h:
        hw = cam.data.sensor_width
        vh = hw * h / float(w)
    else:
        vh = cam.data.sensor_width
        hw = vh * w / float(h)
    return 2 * math.atan(hw / 2 / lens), 2 * math.atan(vh / 2 / lens)


def footprint(objs, centre):
    """Twice the largest horizontal distance from centre to any vertex of the meshes in objs (and their children): the width a
    turning object can ever show. Curves and text use their bounding box corners."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    best = 0.0
    seen = set()

    def walk(o):
        nonlocal best
        if o.name in seen:
            return
        seen.add(o.name)
        if not o.get('bb_keep_material') and not o.hide_render:
            if o.type == 'MESH':
                ev = o.evaluated_get(dg)
                mw = ev.matrix_world
                for v in ev.data.vertices:
                    p = mw @ v.co
                    best = max(best, math.hypot(p.x - centre[0], p.y - centre[1]))
            elif o.type in ('CURVE', 'FONT', 'SURFACE', 'META'):
                for c in o.bound_box:
                    p = o.matrix_world @ Vector(c)
                    best = max(best, math.hypot(p.x - centre[0], p.y - centre[1]))
        for ch in o.children:
            walk(ch)
    for o in objs:
        walk(o)
    return 2 * best


def fit_box(cam, lo, hi, fill=0.7, elev_deg=10.0, foot=None):
    """How far the camera must be so an object with bounds lo..hi, seen from elev_deg and free to turn, spans `fill` of the frame's
    width or height (whichever is tighter). The footprint diagonal stands in for the width, so a turn never pushes it out."""
    hf, vf = fov_xy(cam)
    foot = foot or math.hypot(hi.x - lo.x, hi.y - lo.y)
    e = math.radians(elev_deg)
    tall = (hi.z - lo.z) * math.cos(e) + foot * abs(math.sin(e))
    dw = (foot / 2) / (math.tan(hf / 2) * fill)
    dv = (tall / 2) / (math.tan(vf / 2) * fill)
    return max(dw, dv) + foot / 2


def fit_distance(cam, radius, fill=0.72):
    """How far the camera must be from a subject of bounding radius `radius` so the subject spans `fill` of the narrow side."""
    half = narrow_fov(cam) / 2
    return radius / max(1e-4, math.tan(half) * fill)


def bounds(objs):
    """World-space bounding box (lo, hi, centre, radius) of meshes, curves and text in objs (and their children)."""
    bpy.context.view_layer.update()
    pts = []
    seen = set()

    def walk(o):
        if o.name in seen:
            return
        seen.add(o.name)
        if o.type in ('MESH', 'CURVE', 'FONT', 'SURFACE', 'META') and not o.get('bb_keep_material'):
            pts.extend(o.matrix_world @ Vector(c) for c in o.bound_box)
        for ch in o.children:
            walk(ch)
    for o in objs:
        walk(o)
    if not pts:
        return Vector((0, 0, 0)), Vector((0, 0, 0)), Vector((0, 0, 0)), 1.0
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    mid = (lo + hi) / 2
    return lo, hi, mid, max((p - mid).length for p in pts)


def smooth(t):
    """Ease in and out, 0..1 -> 0..1."""
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def ease(t, kind='smooth'):
    """0..1 -> 0..1. kind: 'linear', 'smooth' (in and out), 'smoother' (a longer, gentler in and out), 'in', 'out' or 'back' (overshoot)."""
    t = max(0.0, min(1.0, t))
    if kind == 'linear':
        return t
    if kind == 'in':
        return t * t
    if kind == 'out':
        return 1 - (1 - t) * (1 - t)
    if kind == 'smoother':
        return t * t * t * (t * (t * 6 - 15) + 10)
    if kind == 'back':
        s = 1.70158
        u = t - 1
        return 1 + u * u * ((s + 1) * u + s)
    return t * t * (3 - 2 * t)


def key(obj, frame, **props):
    """Set properties (location=(x,y,z), rotation_euler=(...), scale=(...)) on obj and keyframe them at frame."""
    for k, v in props.items():
        setattr(obj, k, v)
        obj.keyframe_insert(k, frame=frame)


def linear_keys(obj):
    """Make every keyframe on obj linear: the recipes key every frame, so Blender's own easing between them must not add wobble."""
    ad = obj.animation_data if hasattr(obj, 'animation_data') else None
    acts = []
    if ad and ad.action:
        acts.append(ad.action)
    for act in acts:
        for fc in _fcurves(act):
            for kp in fc.keyframe_points:
                kp.interpolation = 'LINEAR'


def _fcurves(action):
    """F-curves of an action in Blender 4 (action.fcurves) and Blender 5 (layered actions: layers > strips > channelbags)."""
    out = list(getattr(action, 'fcurves', []) or [])
    for layer in getattr(action, 'layers', []) or []:
        for strip in getattr(layer, 'strips', []) or []:
            for bag in getattr(strip, 'channelbags', []) or []:
                out.extend(bag.fcurves)
    return out


# Camera paths are plain maths (no Blender objects), so they can be checked without Blender.
def orbit_points(center, radius, height, start_deg, end_deg, n, ease_kind='smooth'):
    """n camera positions on an arc around center (degrees; -90 is straight in front, looking along +Y)."""
    pts = []
    for f in range(n):
        t = ease(f / max(1, n - 1), ease_kind)
        a = math.radians(start_deg + (end_deg - start_deg) * t)
        pts.append((center[0] + radius * math.cos(a), center[1] + radius * math.sin(a), center[2] + height))
    return pts


def line_points(start, end, n, ease_kind='smooth'):
    """n camera positions on a straight line from start to end (a dolly)."""
    pts = []
    for f in range(n):
        t = ease(f / max(1, n - 1), ease_kind)
        pts.append(tuple(start[i] + (end[i] - start[i]) * t for i in range(3)))
    return pts


def orbit(cam, center=(0, 0, 0), radius=14.0, height=1.5, start_deg=-100, end_deg=-80, frames=None, ease=True, first=1):
    """Move the camera on an arc around center from start_deg to end_deg (degrees; -90 is straight in front, looking along +Y)."""
    n = frames or (bpy.context.scene.frame_end - first + 1)
    kind = 'smooth' if ease is True else ('linear' if ease is False else ease)
    for f, p in enumerate(orbit_points(center, radius, height, start_deg, end_deg, n, kind), first):
        key(cam, f, location=p)


def push_in(cam, start, end, frames=None, ease=True, first=1):
    """Dolly the camera from the start location to the end location (ease as in orbit)."""
    n = frames or (bpy.context.scene.frame_end - first + 1)
    kind = 'smooth' if ease is True else ('linear' if ease is False else ease)
    for f, p in enumerate(line_points(start, end, n, kind), first):
        key(cam, f, location=p)


# ---- depth of field, motion blur, handheld -------------------------------------------------------------------------------------------
def dof(cam, focus=None, distance=None, fstop=2.8):
    """Depth of field: blur what is nearer or farther than the focus. focus = an object to keep sharp (it follows the object),
    or distance = scene units from the camera. Lower fstop = blurrier (1.4 strong, 2.8 soft, 8 barely)."""
    d = cam.data.dof
    d.use_dof = True
    d.aperture_fstop = float(fstop)
    if focus is not None:
        d.focus_object = focus
    elif distance is not None:
        d.focus_distance = float(distance)
    return d


def motion_blur(on=True, shutter=0.5, steps=None):
    """Motion blur on moving things (a 0.5 shutter is the film look). Needs an animated shot; a still has none."""
    sc = bpy.context.scene
    for owner in (sc.render, getattr(sc, 'eevee', None)):
        if owner is not None and hasattr(owner, 'use_motion_blur'):
            owner.use_motion_blur = bool(on)
            if hasattr(owner, 'motion_blur_shutter'):
                owner.motion_blur_shutter = float(shutter)
            if steps and hasattr(owner, 'motion_blur_steps'):
                owner.motion_blur_steps = int(steps)


def handheld_offsets(n, amount=1.0, seed=1, fps=30):
    """n small, smooth, repeatable shakes: (camera dx,dy,dz, aim dx,dy,dz) per frame. Same seed, same shake; amount scales it."""
    rng = random.Random(seed)
    chans = [[(rng.uniform(0.4, 1.8), rng.uniform(0, 2 * math.pi), rng.uniform(0.4, 1.0)) for _ in range(3)] for _ in range(6)]
    scale = (0.045, 0.045, 0.03, 0.06, 0.06, 0.04)
    out = []
    for f in range(n):
        t = f / float(fps)
        row = []
        for c, k in zip(chans, scale):
            v = sum(a * math.sin(2 * math.pi * hz * t + ph) for hz, ph, a in c) / 3.0
            row.append(v * k * amount)
        out.append(tuple(row))
    return out


# ---- output ---------------------------------------------------------------------------------------------------------------------------
def render_still(path, frame):
    sc = bpy.context.scene
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    sc.frame_set(int(frame))
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def render_sequence(out_dir, prefix=''):
    """Every frame of the scene's range to out_dir/<prefix>NNNN.png (RGBA). With frame_start 0 the files are 0000.png ..."""
    sc = bpy.context.scene
    os.makedirs(out_dir, exist_ok=True)
    sc.render.filepath = os.path.join(out_dir, prefix + '####')
    sc.render.use_file_extension = True
    bpy.ops.render.render(animation=True)
    return out_dir


def render(out_dir, still=None, name='f_'):
    """Kept for the older shot scripts: still=N renders frame N to out_dir/still.png; otherwise the range to out_dir/f_0001.png ..."""
    if still:
        return render_still(os.path.join(out_dir, 'still.png'), still)
    return render_sequence(out_dir, name)
