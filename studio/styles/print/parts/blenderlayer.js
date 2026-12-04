/* BagelUnit Reel Kit print · blenderlayer
   A Blender render as ONE layer of a Print scene, locked to the voice. `kit blender <reel> render` writes the shot's frames as RGBA PNGs
   (build/3d/<shot>/frames/0000.png ...) and build/3d/<shot>/cues.json (fps, frame count, the clip's start on the reel clock, the
   placement box). This part draws the right frame for the reel time t, so it is a pure function of t like everything else in Print:
   no <video> element, no seeking, no race between the clock and a decoder.

   Two calls:
     const CLIP = blenderClip('03-machine')                 at scene load (inside the scene's IIFE): registers every frame with ASSETS,
                                                           so the engine has loaded them all before the first frame is drawn
     blenderLayer(T, K, t, { shot: '03-machine', x, y, w, h, fit })     in draw(): draws the frame for t into the box (scene space)

   blenderClip(shot, o) options (all optional; cues.json fills them):
     from     the reel time of the clip's frame 0. Default: cues.json clip_start, the shot's cut (the same moment the plan's shot starts).
              Only override it when the scene starts elsewhere, and then re-render: a beat lands on its word only if from matches the
              render (a warning says so when they differ by more than a frame).
     frames, fps, dir   the frame count, the rate (30) and the folder (build/3d/<shot>/frames)
   blenderLayer(T, K, t, o) options:
     shot     the shot id given to blenderClip (or clip: the object it returned)
     x, y, w, h   the box in scene space (default: cues.json place, the zone the plan put the hero in)
     fit      'contain' (default: the whole frame inside the box), 'cover' (fills the box, crops) or 'stretch'
     to       stop drawing at this reel time (default: never; the last frame holds while the scene lasts)
     before   'hide' (default) or 'hold' (show frame 0 before the clip starts)
     after    'hold' (default) or 'hide' (nothing once the last frame has passed)
     alpha    0..1 (default 1)
     tone     false (default: the render is laid on the ink layer K exactly as rendered, in full colour) | true (it goes on the tone
              layer T and PRINTS as engraving in the reel's inks: render the clay or a grey finish for it)
   Returns { x, y, w, h, frame } of what it drew (anchor callouts and arrows to it), or null when nothing was drawn.

   Layer order in a scene: the code backdrop (back, or the first thing in draw), then blenderLayer, then code type, callouts and
   arrows drawn AFTER it in draw (they land on top), then the engine's captions and chrome. The scene's camera (cam, driftCam, kick)
   moves the whole stage, the render included, because draw() runs in scene space. */

const BLENDER = {};
const blenderPad = i => String(i).padStart(4, '0');
const blenderWarned = new Set();
const blenderWarn = msg => {
  if (blenderWarned.has(msg)) return;
  blenderWarned.add(msg);
  console.warn(msg);
};

// build/3d/<shot>/cues.json, read once while the scene file loads (a synchronous request: scene files load in order, before frame 0)
const blenderManifest = shot => {
  try {
    const req = new XMLHttpRequest();
    req.open('GET', `build/3d/${shot}/cues.json`, false);
    req.send(null);
    if (req.status >= 200 && req.status < 300) return JSON.parse(req.responseText);
  } catch (e) {
    /* falls through to the options */
  }
  return null;
};

const blenderClip = (shot, o = {}) => {
  if (BLENDER[shot]) return BLENDER[shot];
  const m = blenderManifest(shot) || {};
  const fps = o.fps || m.fps || 30;
  const frames = o.frames || m.frames || 0;
  const from = o.from ?? m.clip_start ?? 0;
  const dir = o.dir || m.frames_dir || `build/3d/${shot}/frames`;
  if (!frames) blenderWarn(`blenderClip: no frames for shot "${shot}" (no build/3d/${shot}/cues.json): run kit blender <reel> render --shot ${shot}`);
  if (m.clip_start != null && o.from != null && Math.abs(o.from - m.clip_start) * fps > 1)
    blenderWarn(`blenderClip: shot "${shot}" was rendered to start at ${m.clip_start} s, not ${o.from} s: its beats will miss their words (re-render or drop "from")`);
  const keys = [];
  for (let i = 0; i < frames; i++) {
    const key = `blender:${shot}:${i}`;
    ASSETS.push([key, `${dir}/${blenderPad(i)}.png`]);
    keys.push(key);
  }
  return (BLENDER[shot] = { id: shot, fps, frames, from, keys, place: m.place || null, cues: m.cues || [] });
};

// the frame index for reel time t (the nearest rendered frame), or null when nothing should show
const blenderFrameAt = (clip, t, before = 'hide', after = 'hold') => {
  if (!clip || !clip.frames) return null;
  const f = Math.floor((t - clip.from) * clip.fps + 0.5);
  if (f < 0) return before === 'hold' ? 0 : null;
  if (f >= clip.frames) return after === 'hide' ? null : clip.frames - 1;
  return f;
};

const blenderLayer = (T, K, t, o = {}) => {
  const clip = o.clip || BLENDER[o.shot];
  if (!clip) {
    blenderWarn(`blenderLayer: shot "${o.shot}" is not registered: call blenderClip('${o.shot}') at scene load`);
    return null;
  }
  if (o.to != null && t >= o.to) return null;
  const f = blenderFrameAt(clip, t, o.before, o.after);
  if (f == null) return null;
  const im = IMG[clip.keys[f]];
  if (!hasPixels(im)) {
    blenderWarn(`blenderLayer: frame ${f} of shot "${clip.id}" did not load`);
    return null;
  }
  const p = clip.place || { x: 60, y: 250, w: 900, h: 1370 };
  const [x, y, w, h] = [o.x ?? p.x, o.y ?? p.y, o.w ?? p.w, o.h ?? p.h];
  const ctx = o.tone ? T : K;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  let box = { x, y, w, h };
  if (o.fit === 'cover') coverImg(ctx, im, x, y, w, h, { fx: 0.5, fy: 0.5 });
  else if (o.fit === 'stretch') ctx.drawImage(im, x, y, w, h);
  else box = containImg(ctx, im, x, y, w, h) || box;
  ctx.restore();
  return { ...box, frame: f };
};
