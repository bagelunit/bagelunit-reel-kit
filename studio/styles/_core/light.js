/* light.js: one light and what it does to the rest of the frame, for pages drawn on a 2D canvas (studio/playbook/directing.md).

   A frame that is evenly lit has nowhere to look. These draw the plan's "light": a pool where the key falls, a falloff to the
   plan's dark everywhere else, haze between the layers so far things sit back, a contact shadow under anything that stands on
   something, and a still grain so flat fills do not look like plastic. All of it is drawn in code, on the frame, every frame;
   nothing here moves by itself, so it never counts as motion and never makes a still shot pass a motion check.

     pool(ctx, W, H, o)        the key light: the frame falls to `dark` away from (x, y), and glows `warm` near it
     haze(ctx, W, H, o)        a thin veil of the far colour, drawn BETWEEN two layers so the back one sits back
     contact(ctx, x, y, o)     the soft shadow under a thing, on the surface it stands on
     vignette(ctx, W, H, a)    the corners a little darker (after everything else, before the grain)
     grain(ctx, W, H, o)       a still paper tooth over the whole frame (last)

   Draw order for a shot: back layer, haze, subject layer, contact shadows, front layer, pool, words, vignette, grain. Words go on
   after the pool so the light never dims what must be read. */

function rgb(hex) {
  let h = String(hex || '#000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };

/* pool: o = { x, y, r, warm, glow, dark, fall, reach }
     x, y   where the light is in the frame (px)      r      how far its bright part reaches (px)
     warm   the light's colour                        glow   how much it adds near the source, 0..1
     dark   the plan's dark (what the rest falls to)  fall   how far the rest falls toward it, 0 (not at all) .. 1 (fully)
     reach  how far out the falloff ends, as a multiple of r (1.9: the frame's far corner is at the full falloff) */
export function pool(ctx, W, H, o = {}) {
  const x = o.x ?? W / 2, y = o.y ?? H / 2, r = o.r ?? 700, reach = o.reach ?? 1.9;
  const fall = Math.max(0, Math.min(1, o.fall ?? 0.7)), glow = Math.max(0, Math.min(1, o.glow ?? 0.3));
  const [dr, dg, db] = rgb(o.dark ?? '#0b1026');
  const mix = (c) => Math.round(255 + (c - 255) * fall);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'multiply';                  // white leaves the picture as it is; the dark end pulls it down
  const f = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * reach);
  f.addColorStop(0, 'rgb(255,255,255)');
  f.addColorStop(0.55, `rgb(${Math.round((255 + mix(dr)) / 2)},${Math.round((255 + mix(dg)) / 2)},${Math.round((255 + mix(db)) / 2)})`);
  f.addColorStop(1, `rgb(${mix(dr)},${mix(dg)},${mix(db)})`);
  ctx.fillStyle = f;
  ctx.fillRect(0, 0, W, H);
  if (glow > 0) {
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(o.warm ?? '#ffd9a0', glow));
    g.addColorStop(0.5, rgba(o.warm ?? '#ffd9a0', glow * 0.35));
    g.addColorStop(1, rgba(o.warm ?? '#ffd9a0', 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/* haze: draw it after a back layer and before the layer in front of it. o = { color, amount, from, to }: a veil of `color`
   (the far colour, usually the plan's dark or a pale sky) at `amount` (0..1), optionally only between y `from` and `to` (a soft band). */
export function haze(ctx, W, H, o = {}) {
  const amount = Math.max(0, Math.min(1, o.amount ?? 0.25));
  if (!amount) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  if (o.from != null && o.to != null) {
    const g = ctx.createLinearGradient(0, o.from, 0, o.to);
    g.addColorStop(0, rgba(o.color ?? '#0b1026', amount));
    g.addColorStop(1, rgba(o.color ?? '#0b1026', 0));
    ctx.fillStyle = g;
  } else ctx.fillStyle = rgba(o.color ?? '#0b1026', amount);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* contact: the shadow a thing throws on what it stands on. (x, y) is the point under its middle; o = { rx, ry, amount, color }.
   Make it tighter and darker as the thing comes down, wider and paler as it lifts: that is what gives it weight. */
export function contact(ctx, x, y, o = {}) {
  const rx = o.rx ?? 120, ry = o.ry ?? 26, amount = Math.max(0, Math.min(1, o.amount ?? 0.45));
  if (!amount) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(o.color ?? '#000000', amount));
  g.addColorStop(0.6, rgba(o.color ?? '#000000', amount * 0.45));
  g.addColorStop(1, rgba(o.color ?? '#000000', 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function vignette(ctx, W, H, amount = 0.35) {
  if (!(amount > 0)) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.hypot(W, H) * 0.62);
  const v = Math.round(255 * (1 - Math.min(1, amount)));
  g.addColorStop(0, 'rgb(255,255,255)');
  g.addColorStop(1, `rgb(${v},${v},${v})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* grain: a still tooth, the same on every frame (so it is texture, never motion). o = { amount 0..1, size px, seed }. */
const TILES = new Map();
export function grain(ctx, W, H, o = {}) {
  const amount = Math.max(0, Math.min(1, o.amount ?? 0.12)), size = o.size ?? 2, seed = o.seed ?? 7;
  if (!amount || typeof document === 'undefined') return;
  const key = `${size}:${seed}`;
  let tile = TILES.get(key);
  if (!tile) {
    const n = 192;
    tile = document.createElement('canvas');
    tile.width = tile.height = n * size;
    const g = tile.getContext('2d');
    let s = (seed * 2654435761) >>> 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
      const v = (s >>> 8) & 255;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x * size, y * size, size, size);
    }
    TILES.set(key, tile);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = amount;
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
