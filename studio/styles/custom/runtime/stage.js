/* custom · your own look on a blank stage (styles/custom/GUIDE.md).

   Every other style comes with a world. This one comes with none: the look is written for the reel, from the plan's direction
   (studio/playbook/directing.md), in two places the reel owns: look.js (the palette, the type, the parts every shot shares) and
   shots/<id>.js (one file per shot). This file is the stage under them. It loads the words and the plan, times every shot on its
   words, lights each frame from one source, puts the captions on after the light, and tells the kit's tools what they need
   (window.studio: ready, length, show(t), grab 'canvas', cues, shots). A reel never edits it.

   A frame, in order: the look's ground, the shot's picture (its layers, back to front), the light, the shot's words, the
   captions, the finish (vignette, grain). Everything is a pure function of t.
   ?t=3.2 one frame · ?play real time with the voice · ?only=<shotId> one shot · ?guides the safe area */
import * as moves from '/studio/styles/_core/moves.js';
import * as light from '/studio/styles/_core/light.js';

const W = 1080, H = 1920, FPS = 30;
const SAFE = { x0: 60, y0: 250, x1: 960, y1: 1620 };
const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
const query = new URLSearchParams(location.search);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, u) => a + (b - a) * u;
const norm = (w) => String(w).toLowerCase().replace(/[^\p{L}\p{N}']+/gu, '');
const isHex = (c) => typeof c === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
const getJSON = async (u, fallback) => { try { const r = await fetch(u); return r.ok ? await r.json() : fallback; } catch { return fallback; } };
const getText = async (u) => { try { const r = await fetch(u); return r.ok ? await r.text() : ''; } catch { return ''; } };
const problems = [];
const complain = (msg) => { problems.push(msg); console.error('custom: ' + msg); };

function rgb(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex, a = 1) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
// a colour moved toward another: tint('#804020', '#000000', 0.3) is 30 % of the way to black
function tint(a, b, u) { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], clamp(u)))).join(',')})`; }
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// with no voice yet, a draft clock from the script: about 2.7 words a second, a breath after each sentence
function draftWords(text) {
  const out = [];
  let t = 0.12;
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const d = 1 / 2.7 + Math.max(0, norm(w).length - 6) * 0.03;
    out.push({ w, s: +t.toFixed(3), e: +(t + d * 0.9).toFixed(3) });
    t += d + (/[.?!]$/.test(w) ? 0.35 : /[,;:]$/.test(w) ? 0.15 : 0);
  }
  return out;
}
const spoken = (raw) => raw.split('\n').map((l) => l.trim()).filter((l) => l && !/^(#|\/\/|\[)/.test(l)).join(' ')
  .replace(/\{[^{}]*\}/g, ' ').replace(/\*/g, '');
// the kit's one timing rule (tools/plan.py cut_at): a shot starts 0.1 s before its first word, never inside the word before it
const cutAt = (words, i) => (i <= 0 ? 0 : +Math.min(words[i].s, Math.max(words[i].s - 0.1, words[i - 1].e)).toFixed(3));
function findPhrase(words, phrase, after = 0, nth = 1) {
  const toks = String(phrase).trim().split(/\s+/).map(norm).filter(Boolean);
  let seen = 0;
  for (let i = Math.max(0, after); toks.length && i <= words.length - toks.length; i++)
    if (toks.every((tk, k) => norm(words[i + k].w) === tk) && ++seen === nth) return i;
  return -1;
}

const studio = (window.studio = { grab: 'canvas', length: 0, cues: [], fps: FPS, shots: () => [] });
let resolveReady;
studio.ready = new Promise((r) => { resolveReady = r; });

async function boot() {
  const reel = (await getJSON('reel.json', {})) || {};
  let words = await getJSON('build/words.json', null);
  if (!Array.isArray(words) || !words.length) words = draftWords(spoken(await getText('script.txt')) || 'Write your script in script.txt.');
  words = words.filter((w) => w && String(w.w || '').trim()).map((w) => ({ w: String(w.w), s: +w.s, e: +w.e }));
  const plan = await getJSON('visual-plan.json', null);
  const tail = Number.isFinite(+reel.tail) ? +reel.tail : 0.8;
  const length = words[words.length - 1].e + tail;
  const direction = (plan && plan.direction) || {};
  const pal = direction.palette || {};
  const look = await loadModule('look.js') || {};
  const theme = typeof reel.theme === 'object' && reel.theme ? reel.theme : {};
  const P = {
    dark: isHex(pal.dark) ? pal.dark : isHex(look.palette?.dark) ? look.palette.dark : '#10131c',
    light: isHex(pal.light) ? pal.light : isHex(look.palette?.light) ? look.palette.light : '#f3ead8',
    accent: isHex(pal.accent) ? pal.accent : isHex(look.palette?.accent) ? look.palette.accent : isHex(theme.accent) ? theme.accent : '#ff6a3d',
    ...(look.palette || {}),
  };
  if (isHex(pal.dark)) P.dark = pal.dark;
  if (isHex(pal.light)) P.light = pal.light;
  if (isHex(pal.accent)) P.accent = pal.accent;

  // the shots: the plan's when there is one (it is the source of truth), else cuts.json ([{ "id": "01-x", "from": 0 | "a phrase" }])
  let list = [];
  if (plan && Array.isArray(plan.shots) && plan.shots.length) {
    list = plan.shots.filter((s) => s && Array.isArray(s.words)).map((s) => ({ id: String(s.id), i0: clamp(s.words[0] | 0, 0, words.length - 1), card: s }));
  } else {
    const cuts = (await getJSON('cuts.json', null)) || [{ id: '01-intro', from: 0 }];
    let after = 0;
    for (const c of cuts) {
      let i0 = typeof c.from === 'number' ? c.from : c.from ? findPhrase(words, c.from, after) : 0;
      if (i0 < 0) { complain(`cuts.json: "${c.from}" is not spoken after word ${after}; shot ${c.id} starts where the one before ends`); i0 = after; }
      list.push({ id: String(c.id), i0: clamp(i0, 0, words.length - 1), card: null });
      after = i0 + 1;
    }
  }
  list.sort((a, b) => a.i0 - b.i0);
  const cues = [];
  const shots = list.map((s, k) => {
    const i1 = k + 1 < list.length ? list[k + 1].i0 - 1 : words.length - 1;
    const t0 = k === 0 ? 0 : cutAt(words, s.i0), t1 = k + 1 < list.length ? cutAt(words, list[k + 1].i0) : length;
    const shot = { id: s.id, n: k, i0: s.i0, i1, t0, t1, len: t1 - t0, card: s.card, direct: (s.card && s.card.direct) || {}, s: {} };
    shot.words = words.slice(s.i0, i1 + 1);
    shot.line = shot.words.map((w) => w.w).join(' ');
    shot.u = (t) => clamp((t - t0) / Math.max(1e-6, t1 - t0));
    // when a word is said in this shot (nth time), else a point inside the shot (fallback 0..1)
    shot.at = (word, fallback = 0.5, nth = 1) => {
      const i = findPhrase(shot.words, word, 0, nth);
      if (i < 0) { complain(`${s.id}: "${word}" is not spoken in this shot ("${shot.line.slice(0, 60)}"); using a point inside it`); return lerp(t0, t1, clamp(fallback)); }
      return shot.words[i].s;
    };
    // the plan's beats by word, so the code reads the direction instead of repeating it: shot.beat('lands').ease
    shot.beats = ((s.card && s.card.beats) || []).filter((b) => b && Number.isInteger(b.index) && words[b.index]).map((b) => ({ ...b, t: words[b.index].s }));
    shot.beat = (word, nth = 1) => shot.beats.filter((b) => norm(b.word) === norm(word))[nth - 1] || { word, t: shot.at(word), ease: 'settle', before: '', after: '', action: '' };
    return shot;
  });

  /* ── what a shot (and look.js) draws with ── */
  const S = {
    W, H, FPS, SAFE, ctx, canvas, reel, plan, direction, P, words, length, shots, look,
    clamp, lerp, hash, rgb, rgba, tint, ...moves,
    // a word time anywhere in the reel (nth time it is said, at or after word index `after`); -1 when it is never said
    at: (word, nth = 1, after = 0) => { const i = findPhrase(words, word, after, nth); return i < 0 ? -1 : words[i].s; },
    cue: (t, name, gain = -6) => { if (Number.isFinite(t) && t >= 0) cues.push({ t: +t.toFixed(3), name, gain }); },
    // the camera of the shot being drawn: { x, y, zoom } in px and scale, set by the shot's cam() before its draw()
    cam: { x: 0, y: 0, zoom: 1 },
    /* layer(depth, draw): draws under the shot's camera at a depth. 0.3 is far (it barely moves), 1 is the subject, 1.8 is near the
       lens (it moves most). That difference is what reads as depth when the camera moves. */
    layer(depth, draw) {
      const c = S.cam, z = 1 + (c.zoom - 1) * depth;
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(z, z);
      ctx.translate(-W / 2 - c.x * depth, -H / 2 - c.y * depth);
      try { draw(ctx); } finally { ctx.restore(); }
    },
    pool: (o = {}) => light.pool(ctx, W, H, { dark: P.dark, warm: P.light, ...o }),
    haze: (o = {}) => light.haze(ctx, W, H, { color: P.dark, ...o }),
    contact: (x, y, o = {}) => light.contact(ctx, x, y, o),
    vignette: (a) => light.vignette(ctx, W, H, a),
    grain: (o) => light.grain(ctx, W, H, o),
    /* text(str, x, y, o): one line of text, measured by the kit's text checks. o: size, font, weight, color, align, kind ('caption'
       for the spoken words, 'chrome' for small tags that are decoration), alpha, spacing, shadow. Returns its width. */
    text(str, x, y, o = {}) {
      ctx.save();
      ctx.font = `${o.weight ?? 800} ${o.size ?? 64}px ${o.font ?? S.font}`;
      ctx.textAlign = o.align ?? 'left';
      ctx.textBaseline = o.baseline ?? 'alphabetic';
      if (o.alpha != null) ctx.globalAlpha *= o.alpha;
      if (o.spacing) ctx.letterSpacing = o.spacing + 'px';
      if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.blur ?? 0; ctx.shadowOffsetX = o.dx ?? 0; ctx.shadowOffsetY = o.dy ?? 6; }
      ctx.fillStyle = o.color ?? P.light;
      window.__ontextKind = o.kind ?? null;
      ctx.fillText(str, x, y);
      window.__ontextKind = null;
      const w = ctx.measureText(str).width;
      ctx.restore();
      return w;
    },
    width(str, o = {}) { ctx.save(); ctx.font = `${o.weight ?? 800} ${o.size ?? 64}px ${o.font ?? S.font}`; if (o.spacing) ctx.letterSpacing = o.spacing + 'px'; const w = ctx.measureText(str).width; ctx.restore(); return w; },
    font: look.font || '"Inter", "Fallback", sans-serif',
    /* Pictures made outside the canvas: a photo, a generated image, a still or a clip rendered in Blender. Load them in build()
       (or look.js setup) so every frame finds them ready; nothing is fetched while frames are drawn.
         const img = await S.load('assets/desk.png');            then  S.image(img, x, y, w, h, { fit: 'cover' })
         const clip = await S.plate('03-machine');               a Blender render made with  kit blender <reel> render --shot 03-machine
                                                                 then  clip.draw(t, { x, y, w, h, fit, alpha })  inside a layer */
    load: (src) => new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => { complain(`the picture ${src} did not load`); res(null); };
      im.src = src;
    }),
    image(img, x = 0, y = 0, w = W, h = H, o = {}) {
      if (!img || !img.width) return null;
      const k = (o.fit ?? 'cover') === 'contain' ? Math.min(w / img.width, h / img.height) : o.fit === 'stretch' ? null : Math.max(w / img.width, h / img.height);
      const dw = k ? img.width * k : w, dh = k ? img.height * k : h, dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
      ctx.save();
      if (o.alpha != null) ctx.globalAlpha *= o.alpha;
      if (k && o.fit !== 'contain') { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      return { x: dx, y: dy, w: dw, h: dh };
    },
    /* plate(shot, o): the frames of a Blender render (build/3d/<shot>/frames/0000.png ..., with build/3d/<shot>/cues.json saying the
       rate, the count and when frame 0 falls on the reel's clock). The frame drawn is the nearest one for t, so it is a pure
       function of t like everything else. o: dir, fps, frames, from (only to override the cue file), before 'hide'|'hold', after 'hold'|'hide'. */
    async plate(shot, o = {}) {
      const m = (await getJSON(`build/3d/${shot}/cues.json`, null)) || {};
      const fps = o.fps || m.fps || FPS, count = o.frames || m.frames || 0, from = o.from ?? m.clip_start ?? 0;
      const dir = o.dir || m.frames_dir || `build/3d/${shot}/frames`;
      if (!count) complain(`plate: no frames for "${shot}" (no build/3d/${shot}/cues.json): run  kit blender <reel> render --shot ${shot}`);
      const frames = await Promise.all(Array.from({ length: count }, (_, i) => S.load(`${dir}/${String(i).padStart(4, '0')}.png`)));
      const place = m.place || { x: 0, y: 0, w: W, h: H };
      return {
        id: shot, fps, frames: count, from, place,
        draw(t, box = {}) {
          let i = Math.round((t - from) * fps);
          if (i < 0) { if ((o.before ?? 'hide') === 'hide') return null; i = 0; }
          if (i >= count) { if ((o.after ?? 'hold') === 'hide') return null; i = count - 1; }
          return S.image(frames[i], box.x ?? place.x, box.y ?? place.y, box.w ?? place.w, box.h ?? place.h, { fit: box.fit ?? 'contain', alpha: box.alpha });
        },
      };
    },
  };

  // each shot's own file: shots/<id>.js  →  export default { build(S, shot), cam(S, t, shot), draw(S, t, shot), light(S, t, shot), words(S, t, shot) }
  for (const shot of shots) {
    shot.mod = (await loadModule(`shots/${shot.id}.js`)) || null;
    if (!shot.mod) complain(`there is no shots/${shot.id}.js for the plan's shot ${shot.id}: a placeholder is drawn`);
  }
  for (const f of look.fonts || []) { try { await document.fonts.load(f, 'ABC abc 123'); } catch { /* a missing face falls back */ } }
  try { await document.fonts.ready; } catch { /* no font loading here */ }
  try { if (look.setup) await look.setup(S); } catch (e) { complain('look.js setup failed: ' + (e.stack || e)); }
  for (const shot of shots) { try { if (shot.mod && shot.mod.build) await shot.mod.build(S, shot); } catch (e) { complain(`build failed in ${shot.id}: ` + (e.stack || e)); } }

  // captions: the spoken words in short phrases, the word being said in the accent. look.js "captions" sets them, false turns them off.
  const cap = look.captions === false || reel.captions === false ? null : { y: 1500, size: 66, weight: 800, max: 3, chars: 18, plate: true, ...(look.captions || {}) };
  const phrases = [];
  if (cap) {
    let cur = [];
    const chars = () => cur.reduce((n, w) => n + w.w.length + 1, 0);
    words.forEach((w, i) => {
      cur.push(w);
      const next = words[i + 1];
      const cutHere = shots.some((s) => s.i0 === i + 1);
      if (!next || cutHere || /[.?!,;:]$/.test(w.w) || cur.length >= cap.max || (next && chars() + next.w.length > cap.chars)) { phrases.push(cur); cur = []; }
    });
  }
  function captions(t) {
    if (!cap) return;
    const k = phrases.findIndex((p, i) => t >= p[0].s - 0.06 && t < (phrases[i + 1] ? phrases[i + 1][0].s - 0.06 : p[p.length - 1].e + 0.5));
    if (k < 0) return;
    const p = phrases[k], o = { size: cap.size, weight: cap.weight, font: cap.font || S.font };
    const gap = cap.size * 0.28, ws = p.map((w) => S.width(w.w, o));
    const total = ws.reduce((a, b) => a + b, 0) + gap * (p.length - 1);
    let x = (SAFE.x0 + SAFE.x1) / 2 - total / 2;
    const rise = 14 * (1 - moves.shape('snap')((t - (p[0].s - 0.06)) / 0.16));
    if (cap.plate) {
      ctx.save();
      ctx.fillStyle = rgba(P.dark, 0.72);
      const pad = cap.size * 0.42, h = cap.size * 1.32;
      ctx.beginPath();
      ctx.roundRect(x - pad, cap.y - cap.size * 0.98 + rise, total + pad * 2, h, h * 0.24);
      ctx.fill();
      ctx.restore();
    }
    p.forEach((w, i) => {
      const said = t >= w.s - 0.02, now = said && (i === p.length - 1 || t < p[i + 1].s - 0.02);
      const pop = now ? 1 + 0.07 * (1 - clamp((t - w.s) / 0.14)) : 1;
      ctx.save();
      ctx.translate(x + ws[i] / 2, cap.y + rise);
      ctx.scale(pop, pop);
      S.text(w.w, 0, 0, { ...o, align: 'center', kind: 'caption', color: now ? (cap.accent || P.accent) : said ? (cap.color || P.light) : rgba(cap.color || P.light, 0.5) });
      ctx.restore();
      x += ws[i] + gap;
    });
  }

  const finish = { vignette: 0.3, grain: 0.1, ...(look.finish || {}) };
  const only = query.get('only');
  function show(t) {
    t = clamp(t, 0, length - 1e-6);
    let k = 0;
    shots.forEach((s, i) => { if (t >= s.t0 - 1e-6) k = i; });
    if (only) { const j = shots.findIndex((s) => s.id === only); if (j >= 0) k = j; }
    const shot = shots[k], m = shot.mod;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = P.dark;
    ctx.fillRect(0, 0, W, H);
    S.shot = shot;
    // the camera never stops dead: with no cam() of its own a shot gets a slow push
    S.cam = { x: 0, y: 0, zoom: 1 + 0.035 * moves.shape('drift')(shot.u(t)) };
    try {
      if (m && m.cam) S.cam = { x: 0, y: 0, zoom: 1, ...(m.cam(S, t, shot) || {}) };
      if (look.ground) look.ground(S, t, shot);
      if (m && m.draw) m.draw(S, t, shot);
      else placeholder(shot);
      const L = m && m.light ? m.light(S, t, shot) : look.light ? look.light(S, t, shot) : null;
      if (L) S.pool(L);
      if (m && m.words) m.words(S, t, shot);
    } catch (e) { complain(`draw failed in ${shot.id} at ${t.toFixed(2)} s: ` + (e.stack || e)); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    captions(t);
    if (finish.vignette) S.vignette(finish.vignette);
    if (finish.grain) S.grain({ amount: finish.grain });
    if (query.has('guides')) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0,255,200,0.8)';
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 10]);
      ctx.strokeRect(SAFE.x0, SAFE.y0, SAFE.x1 - SAFE.x0, SAFE.y1 - SAFE.y0);
      ctx.restore();
    }
  }
  function placeholder(shot) {
    S.text(shot.id, W / 2, H / 2 - 30, { size: 72, align: 'center', color: P.light });
    S.text('no shots/' + shot.id + '.js yet', W / 2, H / 2 + 50, { size: 44, weight: 500, align: 'center', color: rgba(P.light, 0.7) });
  }

  // a soft swoosh on every cut (none on frame 0), unless reel.json "sfx" is "off"; a shot adds its own with S.cue()
  if (reel.sfx !== 'off') shots.forEach((s, i) => { if (i) cues.push({ t: +Math.max(0, s.t0 - 0.08).toFixed(3), name: 'swoosh', gain: -8 }); });
  studio.length = length;
  studio.show = show;
  studio.cues = cues.filter((c) => c.t < length - 0.1).sort((a, b) => a.t - b.t);
  studio.shots = () => shots.map((s) => ({ id: s.id, t0: s.t0, t1: s.t1, layout: (s.card && s.card.zone) || null, face: false, props: (s.card && s.card.new_props) || null }));
  studio.problems = problems;
  window.S = S;

  if (query.has('play')) play(show, length);
  else show(query.has('t') ? Number(query.get('t')) : 0);
  resolveReady();
}

// a file of the reel as a module (look.js, shots/<id>.js); null when it is not there or does not load
async function loadModule(file) {
  try {
    const head = await fetch(file, { method: 'GET' });
    if (!head.ok) return null;
    const mod = await import('/' + file + '?v=' + Date.now());
    return mod.default || mod;
  } catch (e) { complain(`${file} did not load: ` + (e.stack || e)); return null; }
}

// ?play: real time with the voice; a click starts it (browsers need one before sound)
function play(show, length) {
  document.body.classList.add('fit');
  const audio = new Audio('audio/vo.mp3');
  let t0 = null, started = false;
  const tick = (now) => {
    if (!started) return;
    const t = audio.duration && !audio.paused ? audio.currentTime : (now - t0) / 1000;
    show(Math.min(t, length - 0.001));
    if (t < length) requestAnimationFrame(tick);
  };
  show(0);
  document.body.addEventListener('click', () => { if (started) return; started = true; t0 = performance.now(); audio.play().catch(() => {}); requestAnimationFrame(tick); });
}

boot().catch((e) => { complain('the stage did not start: ' + (e.stack || e)); resolveReady(); });
