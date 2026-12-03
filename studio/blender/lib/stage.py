# stage.py: runs ONE stage of a Blender shot, headless. Each stage is its own Blender process and writes its own numbered file, so a
# later stage restarts from the saved scene without redoing the earlier ones:
#
#   build   runs the recipe on params.json and saves the scene as scene.blend, plus build.json (the keyed beat frames, measured)
#   clay    opens scene.blend, swaps every material for plain grey clay, renders one small frame       -> 00-clay.png
#   still   opens scene.blend, renders one small colour frame (few samples)                              -> 01-still.png
#   test    opens scene.blend, renders ONE frame at full size and quality, timed                         -> 02-test.png, stage-test.json
#   frames  opens scene.blend, renders every frame as RGBA PNG                                           -> frames/0000.png ..., stage-frames.json
#
#   blender -b --factory-startup -P studio/blender/lib/stage.py -- --stage build --dir <reel>/build/3d/<shot> [--frame N] [--cut wide]
#
# The kit tool (tools/blender.py) writes params.json and runs these; you rarely call this by hand. --cut wide renders the same scene
# as a 16:9 cut (frames-wide/, 02-test-wide.png) with the camera widened so the subject keeps the same framing.
import sys, os, json, time, math, random, importlib.util, hashlib, pathlib

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bpy                                    # noqa: E402
import bb                                     # noqa: E402
import beat                                   # noqa: E402
import subjects                               # noqa: E402

RECIPES = HERE.parent / 'recipes'


def say(msg):
    print('BB ' + msg, flush=True)


def load_recipe(rid):
    path = RECIPES / (rid + '.py')
    if not path.is_file():
        raise SystemExit('stage: no recipe "%s" in %s' % (rid, RECIPES))
    spec = importlib.util.spec_from_file_location('recipe_' + rid.replace('-', '_'), str(path))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Ctx:
    """What a recipe gets: the params, the brand colours, the frame count, the cue frames and helpers that keep every recipe on
    the same contract (transparent film, framed subject, a move that lands on the words, a measured beat probe)."""

    def __init__(self, P):
        self.P = P
        self.n = int(P['frames'])
        self.fps = int(P.get('fps', 30))
        self.cues = [int(c) for c in P.get('cues', [])]
        self.colors = P.get('colors') or dict(bb.DEFAULT_COLORS)
        self.seed = int(P.get('seed', 7))
        self.rng = random.Random(self.seed)
        self.probe = None
        self.animated = []
        self.edge_ok = False
        self.coverage = None
        self.notes = []
        self.measured = {}
        self.raytrace = False

    def p(self, name, default=None):
        own = self.P.get('params') or {}
        if name in own:
            return own[name]
        return self.P.get(name, default)

    def env(self, f):
        return beat.envelope(f, self.cues)

    def progress(self, glide=0.3):
        return beat.waypoints(self.n, self.cues, glide)

    def first_cue(self, fallback=None):
        inside = [c for c in self.cues if 0 <= c < self.n]
        if inside:
            return inside[0]
        return int(self.n * 0.35) if fallback is None else fallback

    def landing(self, min_frame=6):
        """The frame a reveal, a whip or an explosion lands on: the first cue at or after min_frame (a move needs a few frames to
        travel), else 40 percent into the shot."""
        min_frame = min(min_frame, max(1, self.n // 3))
        for c in self.cues:
            if min_frame <= c < self.n:
                return c
        return max(1, min(self.n - 1, int(round(self.n * 0.4))))

    def recipe(self, rid):
        return load_recipe(rid)

    def subject(self, default='box', finish=None):
        model = self.P.get('model')
        if model:
            s = subjects.from_model(model, float(self.p('model_height', 3.6)))
        else:
            s = subjects.build(self.p('subject', default) or default, self.colors, self.p('finish', finish))
        if (self.p('finish', finish) or '') == 'glass' or self.p('raytrace', False):
            self.raytrace = True
        for t in s.get('tokens', []):
            for o in [t] + list(t.children):
                o.hide_render = True
        return s

    def tokens_out(self, s, skip=1):
        """Cards out of the machine: token i shoots out of the chute on beat word i + skip (the first beat is the landing) and lands
        on the floor in front of it, then stays. Does nothing for a subject without tokens."""
        toks = s.get('tokens') or []
        cues = [c for c in self.cues if 0 <= c < self.n][skip:]
        for i, (tok, q) in enumerate(zip(toks, cues)):
            for o in [tok] + list(tok.children):
                o.hide_render = False
            tok.parent = s['root']
            start = (0.0, -1.45, 0.82)
            end = (-0.55 + 0.55 * i, -2.05 - 0.12 * i, 0.04)

            def key(f, q=q, start=start, end=end, i=i):
                u = (f - (q - 3)) / 12.0
                if u < 0:
                    return {'location': start, 'scale': (0.0, 0.0, 0.0), 'rotation_euler': (0.0, 0.0, 0.0)}
                u = min(1.0, u)
                e = bb.ease(u, 'out')
                arc = 0.55 * math.sin(math.pi * min(1.0, u * 1.1))
                loc = (start[0] + (end[0] - start[0]) * e, start[1] + (end[1] - start[1]) * e, start[2] + (end[2] - start[2]) * e + arc)
                return {'location': loc, 'scale': (1.0, 1.0, 1.0), 'rotation_euler': (math.radians(-90 * e), 0.0, math.radians((i - 1) * 14 * e))}
            self.key_each(tok, key)

    def shadow(self, s, strength=0.45):
        lo, hi, mid, r = bb.bounds([s['root']])
        w = max(hi.x - lo.x, 1.0) * 1.5
        d = max(hi.y - lo.y, 1.0) * 1.5
        sh = bb.blob_shadow((mid.x, mid.y, 0.005), w, d, strength)
        return sh

    def lights(self, s, warm=True, key=900, fill=350, rim=500):
        lo, hi, mid, r = bb.bounds([s['root']])
        return bb.studio_lights(key=key, fill=fill, rim=rim, center=tuple(mid), warm=warm, scale=max(0.6, r / 2.6))

    def frame_camera(self, s, lens=50, fill=0.7, elev=12.0, yaw=-90.0, extra=()):
        """Put the camera in front of the subject (yaw -90 looks along +Y), at the distance where the subject, free to turn, spans
        `fill` of the frame's width or height, whichever is tighter (bb.fit_box with its true footprint). Returns (cam, target, info)
        with info = {centre, radius, dist, elev, yaw}."""
        lo, hi, mid, r = bb.bounds([s['root']] + list(extra))
        cam, tgt = bb.camera((0, -10, 2), tuple(mid), lens=lens)
        objs = [s['root']] + list(extra)
        dist = bb.fit_box(cam, lo, hi, fill, elev, bb.footprint(objs, (mid.x, mid.y)))
        info = {'centre': tuple(mid), 'radius': r, 'dist': dist, 'elev': elev, 'yaw': yaw}
        cam.location = self.orbit_point(info, yaw, elev, dist)
        return cam, tgt, info

    @staticmethod
    def orbit_point(info, yaw_deg, elev_deg, dist):
        c = info['centre']
        a, e = math.radians(yaw_deg), math.radians(elev_deg)
        return (c[0] + dist * math.cos(e) * math.cos(a), c[1] + dist * math.cos(e) * math.sin(a), c[2] + dist * math.sin(e))

    def key_each(self, obj, fn, data=False):
        """Key fn(f) -> {prop: value} on obj (or obj.data with data=True) on every frame 0..n-1."""
        holder = obj.data if data else obj
        for f in range(self.n):
            for k, v in fn(f).items():
                setattr(holder, k, v)
                holder.keyframe_insert(k, frame=f)
        if obj not in self.animated:
            self.animated.append(obj)

    def punch(self, obj, amount=0.06, base=None):
        """The beat hit: obj swells by `amount` exactly on each cue frame and rings back (beat.envelope). It is the shot's beat probe:
        the build stage reads obj's scale back from the animated scene on every frame and records where it peaks."""
        b = tuple(base or obj.scale)
        self.key_each(obj, lambda f: {'scale': tuple(x * (1 + amount * self.env(f)) for x in b)})
        self.set_probe(obj, 'scale', 0)

    def set_probe(self, obj, path, index=None, data=False):
        self.probe = (obj, path, index, data)

    def motion_blur(self, on=True, shutter=0.5):
        bb.motion_blur(on, shutter)


def params_sha(P):
    return hashlib.sha256(json.dumps(P, sort_keys=True).encode('utf-8')).hexdigest()[:16]


def read_probe(ctx):
    obj, path, index, data = ctx.probe
    holder = obj.data if data else obj
    sc = bpy.context.scene
    vals = []
    for f in range(ctx.n):
        sc.frame_set(f)
        v = getattr(holder, path)
        vals.append(float(v[index] if index is not None else v))
    lo, hi = min(vals), max(vals)
    if hi - lo < 1e-9:
        return vals, []
    norm = [(v - lo) / (hi - lo) for v in vals]
    return vals, beat.peaks(norm, 0.5)


def stage_build(d, P):
    rec = load_recipe(P['recipe'])
    bb.setup(P['width'], P['height'], P['frames'], P.get('fps', 30), transparent=True, samples=P.get('samples', 32),
             frame_start=0, engine=P.get('engine', getattr(rec, 'ENGINE', 'eevee')))
    ctx = Ctx(dict(P, _dir=str(d)))
    rec.build(ctx)
    if ctx.raytrace and P.get('engine') != 'eevee':
        # glass: Cycles, with "transparent glass" so the background seen THROUGH the glass is the code-drawn design under it
        # (EEVEE refracts only the grey world on a transparent film, and the glass turns muddy)
        sc = bpy.context.scene
        bb.set_engine(sc, 'cycles', P.get('samples', 32))
        sc.cycles.film_transparent_glass = True
        sc.cycles.film_transparent_roughness = 0.1
        bb.gpu_if_any()
        ctx.notes.append('glass: rendered with Cycles (transparent glass)')
    if ctx.probe is None:
        raise SystemExit('stage: recipe %s set no beat probe (call ctx.punch or ctx.set_probe)' % P['recipe'])
    for o in ctx.animated:
        bb.linear_keys(o)
    vals, keyed = read_probe(ctx)
    bpy.context.scene.frame_set(0)
    cam = bpy.context.scene.camera
    out = {'recipe': P['recipe'], 'params_sha': params_sha(P), 'frames': ctx.n, 'fps': ctx.fps, 'cues': ctx.cues,
           'keyed_beats': keyed, 'probe': {'object': ctx.probe[0].name, 'path': ctx.probe[1], 'values': [round(v, 5) for v in vals]},
           'edge_ok': ctx.edge_ok, 'coverage': ctx.coverage, 'notes': ctx.notes, 'measured': ctx.measured, 'camera': {'lens': cam.data.lens if cam else None},
           'blender': bpy.app.version_string, 'built_at': time.strftime('%Y-%m-%dT%H:%M:%S')}
    (d / 'build.json').write_text(json.dumps(out, indent=1), encoding='utf-8')
    bpy.ops.wm.save_as_mainfile(filepath=str(d / 'scene.blend'), compress=True)
    say('BUILT %s frames=%d keyed=%s cues=%s' % (P['recipe'], ctx.n, keyed, ctx.cues))


def open_scene(d):
    blend = d / 'scene.blend'
    if not blend.is_file():
        raise SystemExit('stage: no scene.blend in %s: run the build stage first' % d)
    bpy.ops.wm.open_mainfile(filepath=str(blend))
    return bpy.context.scene


def to_clay():
    clay = bb.mat_clay()
    for o in bpy.context.scene.objects:
        if o.type not in ('MESH', 'CURVE', 'FONT', 'SURFACE', 'META') or o.get('bb_keep_material'):
            continue
        if len(o.material_slots) == 0:
            o.data.materials.append(clay)
        for slot in o.material_slots:
            slot.material = clay
        for m in list(o.modifiers):
            if m.name == 'outline':
                o.modifiers.remove(m)


def widen(sc):
    """The 16:9 cut of a vertical scene: the frame turns wide, and the camera's narrow-side field of view stays the same, so the
    subject keeps its size and stays inside the frame."""
    w, h = sc.render.resolution_x, sc.render.resolution_y
    cam = sc.camera
    narrow_mm = cam.data.sensor_width * min(w, h) / max(w, h) if cam.data.sensor_fit == 'AUTO' else cam.data.sensor_width
    long_side = max(w, h)
    sc.render.resolution_x, sc.render.resolution_y = long_side, int(round(long_side * 9 / 16 / 2) * 2)
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.sensor_height = narrow_mm


def look_frame(P, frame):
    if frame is not None:
        return int(frame)
    cues = [c for c in P.get('cues', []) if 0 <= c < int(P['frames'])]
    return cues[0] if cues else int(P['frames']) // 2


def timed_render(fn):
    t0 = time.time()
    fn()
    return time.time() - t0


def main():
    stage = bb.opt('--stage', None)
    d = pathlib.Path(bb.opt('--dir', '.')).resolve()
    P = json.loads((d / 'params.json').read_text(encoding='utf-8'))
    frame = bb.opt('--frame', None)
    cut = bb.opt('--cut', 'vertical')
    sfx = '-wide' if cut == 'wide' else ''
    if stage == 'build':
        return stage_build(d, P)
    sc = open_scene(d)
    if sc.render.engine == 'CYCLES':
        bb.gpu_if_any()
    if cut == 'wide':
        widen(sc)
    f = look_frame(P, frame)
    full = int(P.get('samples', 32))
    small = min(1.0, 540.0 / max(sc.render.resolution_x, 1))
    if stage == 'clay':
        to_clay()
        bb.set_engine(sc, 'eevee', 8)
        sc.render.resolution_percentage = int(round(small * 100))
        secs = timed_render(lambda: bb.render_still(str(d / ('00-clay%s.png' % sfx)), f))
    elif stage == 'still':
        if sc.render.engine == 'CYCLES':
            sc.cycles.samples = max(8, min(32, full))
        else:
            sc.eevee.taa_render_samples = max(4, min(16, full))
        sc.render.resolution_percentage = int(round(small * 100))
        secs = timed_render(lambda: bb.render_still(str(d / ('01-still%s.png' % sfx)), f))
    elif stage == 'test':
        secs = timed_render(lambda: bb.render_still(str(d / ('02-test%s.png' % sfx)), f))
    elif stage == 'frames':
        secs = timed_render(lambda: bb.render_sequence(str(d / ('frames%s' % sfx))))
    else:
        raise SystemExit('stage: --stage must be build, clay, still, test or frames')
    built = json.loads((d / 'build.json').read_text(encoding='utf-8')) if (d / 'build.json').is_file() else {}
    rec = {'stage': stage, 'build': built.get('params_sha'), 'cut': cut, 'frame': f, 'seconds': round(secs, 3), 'width': sc.render.resolution_x, 'height': sc.render.resolution_y,
           'percent': sc.render.resolution_percentage, 'frames': int(P['frames']) if stage == 'frames' else 1,
           'engine': sc.render.engine, 'at': time.strftime('%Y-%m-%dT%H:%M:%S')}
    (d / ('stage-%s%s.json' % (stage, sfx))).write_text(json.dumps(rec, indent=1), encoding='utf-8')
    say('DONE %s %.2fs' % (stage, secs))


if __name__ == '__main__':
    try:
        main()
    except SystemExit as e:
        if e.code not in (None, 0):
            print('BB ERROR ' + str(e.code), flush=True)
            sys.stdout.flush()
            os._exit(3)
        raise
    except Exception as e:                    # report and exit non-zero (Blender would otherwise exit 0 after a script error)
        import traceback
        traceback.print_exc()
        print('BB ERROR %s: %s' % (type(e).__name__, e), flush=True)
        os._exit(3)
    sys.stdout.flush()
    os._exit(0)
