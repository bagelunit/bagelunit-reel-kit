// depth · blenderlayer: a Blender render (build/3d/<shot>/frames/0000.png ..., RGBA, made by `kit blender <reel> render`) as a card
// standing in the lit set, locked to the voice. The frame shown is a pure function of the reel time t (no <video>, no seeking), and all
// frames are loaded in build(), before frame 0, because the stage awaits build().
//
//   import { blenderPlane } from '/style/parts/blenderlayer.js';
//   export default {
//     async build(k, shot) {
//       shot.s = { bl: await blenderPlane(k, shot, { id: '03-machine', at: [0, 1.2, -1.2], height: 2.0 }) };
//     },
//     frame(k, t, shot) { shot.s.bl.frame(t); },
//     view: () => ({ from: [0, 1.4, 3.4], to: [0, 1.3, 2.9], look0: [0, 1.2, -1.2], look1: [0, 1.2, -1.2], focus: [0, 1.2, -1.2] }),
//   };
//
// Options: id (the shot folder; default shot.id), at [x, y, z] in set metres (default [0, 1.2, -1.2]), height in metres (default 1.8; the
// width follows the frames), from (default cues.json clip_start: the shot's cut), billboard (default true: it turns to the lens),
// dim (default 0.92: keeps paper whites under the bloom threshold), before 'hide' | 'hold', after 'hold' | 'hide'.
// Keep it in focus (the view's focus at the card, or a small ap), or the film finish blurs it like any other prop.
import * as THREE from 'three';

const pad = (i) => String(i).padStart(4, '0');

// the frame index for reel time t (the nearest rendered frame), or null when nothing should show
export function frameAt(clip, t, before = 'hide', after = 'hold') {
  if (!clip || !clip.frames) return null;
  const f = Math.floor((t - clip.from) * clip.fps + 0.5);
  if (f < 0) return before === 'hold' ? 0 : null;
  if (f >= clip.frames) return after === 'hide' ? null : clip.frames - 1;
  return f;
}

function loadImage(src) {
  return new Promise((done) => {
    const im = new Image();
    im.onload = () => (im.decode ? im.decode().catch(() => {}).then(() => done(im)) : done(im));
    im.onerror = () => { console.warn('blenderPlane: missing frame ' + src); done(null); };
    im.src = src;
  });
}

export async function blenderPlane(k, shot, o = {}) {
  const id = o.id || shot.id;
  const base = new URL(`build/3d/${id}/`, location.href);
  const m = (await fetch(new URL('cues.json', base)).then((r) => (r.ok ? r.json() : null)).catch(() => null)) || {};
  const clip = { id, fps: o.fps || m.fps || 30, frames: o.frames || m.frames || 0, from: o.from ?? m.clip_start ?? shot.t0 };
  if (!clip.frames) console.warn(`blenderPlane: no frames for "${id}": run kit blender <reel> render --shot ${id}`);
  if (m.clip_start != null && o.from != null && Math.abs(o.from - m.clip_start) * clip.fps > 1)
    console.warn(`blenderPlane: "${id}" was rendered to start at ${m.clip_start} s, not ${o.from} s: its beats will miss their words`);
  const dir = new URL(`${m.frames_dir ? m.frames_dir.replace(/^build\/3d\/[^/]+\//, '') : 'frames'}/`, base);
  const imgs = await Promise.all(Array.from({ length: clip.frames }, (_, i) => loadImage(new URL(`${pad(i)}.png`, dir).href)));
  const first = imgs.find(Boolean);
  const tex = new THREE.Texture(first || undefined);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = Boolean(first);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  mat.color.setScalar(o.dim ?? 0.92);
  const aspect = first ? first.naturalWidth / first.naturalHeight : 9 / 16;
  const height = o.height ?? 1.8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(height * aspect, height), mat);
  const at = o.at || [0, 1.2, -1.2];
  mesh.position.set(at[0], at[1], at[2]);
  mesh.renderOrder = o.order ?? 5;
  mesh.userData.billboard = o.billboard !== false;
  (o.parent || shot.root).add(mesh);
  let cur = -1;
  return {
    mesh, clip,
    frameAt: (t) => frameAt(clip, t, o.before, o.after),
    frame(t) {
      const i = frameAt(clip, t, o.before, o.after);
      mesh.visible = i != null && Boolean(imgs[i]);
      if (mesh.visible && i !== cur) { tex.image = imgs[i]; tex.needsUpdate = true; cur = i; }
      return i;
    },
  };
}
