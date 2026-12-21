/* moves.js: directed motion, shared by every style (studio/playbook/directing.md).

   A move that only eases from A to B reads as cheap: nothing gets ready and nothing carries on. These helpers give a move the
   three parts a plan's beat names: the wind-up ("before"), the move itself (its "ease") and the follow-through ("after").
   Every function is a pure function of time, so any frame can be drawn in any order.

     act(t, at, dur, o)        0 -> 1 with a wind-up before `at` and the plan's ease after it
     follow(t, at, o)          a swing that starts when something lands and dies away (bells, a lid, a cable, dust)
     squash(t, at, o)          { x, y } scale for the moment of contact
     shape(name)               the ease a plan names: settle, snap, glide, drop, drift, step, linear
     lag(i, gap)               the delay of part i of a thing whose parts do not all move at once
     idle(t, seed, speed)      -1..1, never still and never repeating in a reel's length (breathing, sway, a hover)

   Where a style serves it: depth `k.act`, `k.follow`, `k.squash`, `k.shape`, `k.lag`, `k.idle`; print `MV.act(...)`; a scenes style
   `V.moves.act(...)`; a custom page imports /studio/styles/_core/moves.js. */

export const clamp01 = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);

/* the eases a plan names. Each takes 0..1 and returns progress; settle, snap and drop go past or bounce on purpose. */
export const SHAPES = {
  // arrives fast, goes about 4 % past its mark and settles: a landing, a card, anything with weight
  settle: (u) => (u >= 1 ? 1 : u <= 0 ? 0 : 1 - Math.exp(-7 * u) * Math.cos(u * Math.PI * 2.2) * (1 - u)),
  // there in two or three frames, about 2 % past: a click, a cut, interface
  snap: (u) => { u = clamp01(u) - 1; const c = 0.9; return 1 + (c + 1) * u * u * u + c * u * u; },
  // out of rest and into rest, never past its mark: a camera, a door, a slow pan
  glide: (u) => { u = clamp01(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; },
  // speeds up all the way down, hits at 62 % of its time, bounces 14 % back up once and lands: gravity
  drop: (u) => { u = clamp01(u); if (u < 0.62) { const v = u / 0.62; return v * v; } const v = (u - 0.62) / 0.38; return 1 - 0.14 * 4 * v * (1 - v); },
  // moving from the first frame and slowing all the way: a float, smoke, a slow push
  drift: (u) => Math.sin(clamp01(u) * Math.PI / 2),
  // held poses (five by default): stop motion, a counter, a flip board
  step: (u, n = 5) => (u >= 1 ? 1 : Math.floor(clamp01(u) * n + 1e-9) / n),
  // one speed from start to end: only for a machine that really moves like that
  linear: (u) => clamp01(u),
};

export function shape(name) {
  if (typeof name === 'function') return name;
  const key = String(name || 'settle').split(/[\s:,;]/)[0].toLowerCase();
  return SHAPES[key] || SHAPES.settle;
}

/* act: progress 0 -> 1 for a move of `dur` seconds, with the wind-up before it.
     at      the word time (seconds). By default the move STARTS on the word.
     o.land  true: the move ENDS on the word, so the contact (a stamp, a landing) is on the word itself.
     o.lead  seconds of wind-up before the move starts. Heavier things wind up longer; 0 for none.
     o.back  how far it pulls back first, as a share of the whole move (0.08 = 8 % the other way).
     o.ease  a name from the plan (settle, snap, glide, drop, drift, step, linear) or your own function.
   Use it wherever you would have written an eased 0..1:  x = lerp(x0, x1, act(t, tWord, 0.45, { ease: 'drop' })). */
export function act(t, at, dur = 0.4, o = {}) {
  const lead = o.lead ?? Math.min(0.32, 0.1 + dur * 0.4);
  const back = lead > 0 ? (o.back ?? 0.08) : 0;
  const f = shape(o.ease);
  const start = o.land ? at - dur : at;
  if (t <= start - lead) return 0;
  if (t < start) {                                    // the wind-up: ease out to the pulled-back pose and hold it a beat
    const u = (t - (start - lead)) / lead;
    return -back * (1 - (1 - u) * (1 - u));
  }
  return -back + (1 + back) * f(clamp01((t - start) / Math.max(1e-6, dur)));   // clamped, so your own ease function never runs past its end
}

/* follow: what keeps moving after the main move lands. Returns -1..1, starting at `at`, swinging `swings` times and dying to
   exactly 0 after `life` seconds. Multiply it by an angle or a distance:  bell.rotation = 0.5 * follow(t, tLand, { swings: 3 }). */
export function follow(t, at, o = {}) {
  const life = o.life ?? 0.9, swings = o.swings ?? 2.5, dt = t - at - (o.delay ?? 0);
  if (dt <= 0 || dt >= life) return 0;
  const v = dt / life;
  return Math.sin(v * swings * Math.PI * 2) * (1 - v) * (1 - v);
}

/* squash: the scale of a soft or heavy thing at the moment of contact. Flat and wide on the hit, a small stretch back, then 1. */
export function squash(t, at, o = {}) {
  const life = o.life ?? 0.32, amount = o.amount ?? 0.18, dt = t - at;
  if (dt < 0 || dt >= life) return { x: 1, y: 1 };
  const v = dt / life, q = amount * Math.exp(-4 * v) * Math.cos(v * Math.PI * 1.5) * (1 - v);
  return { x: 1 + q * 0.6, y: 1 - q };
}

/* lag: parts of one thing never move together. Part i starts `gap` seconds after part i - 1 (ears after the head, a tail after the body). */
export const lag = (i, gap = 0.06) => i * gap;

/* idle: -1..1, smooth, never still and never visibly repeating in a reel's length. speed 1 is about one sway every 3 s. */
export function idle(t, seed = 0, speed = 1) {
  const s = seed * 12.9898;
  return 0.6 * Math.sin(t * speed * 2.1 + s) + 0.3 * Math.sin(t * speed * 3.7 + s * 1.7 + 1.3) + 0.1 * Math.sin(t * speed * 7.3 + s * 0.6 + 2.1);
}
