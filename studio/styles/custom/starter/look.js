/* look.js · the look of THIS reel, shared by every shot. The starter's example is "Night Counter": a post office counter at night
   under one green lamp. Replace all of it with the look your plan's direction describes (studio/playbook/directing.md).

   What a look file gives the stage (every part optional):
     palette    your named colours (the plan's dark, light and accent win over the same names here)
     font       the CSS font stack for S.text;  fonts: faces to wait for before the first frame
     captions   { y, size, weight, font, max, chars, plate, color, accent } or false
     finish     { vignette, grain }
     light(S, t, shot)   the reel's key light as S.pool options; a shot's own light() wins
     ground(S, t, shot)  drawn before every shot's picture
     setup(S)            once, before the shots build
   Everything else you export is your own parts kit: the shots import it. */

const palette = {
  dark: '#0b1220', light: '#f6e7c8', accent: '#e2412b',
  wall: '#13202e', wallDeep: '#0a121c', cubby: '#0c1622', brass: '#c79a3e', brassDark: '#7a5a1c', brassLight: '#f3d98a',
  wood: '#7a4c2a', woodDark: '#3f2413', woodLight: '#a56d3c', glass: '#1f7a55', glassDark: '#0d3d2b', glassLight: '#58c796',
  paper: '#f4e6c6', paperShade: '#d9c69c', rule: '#9db0c0', rubber: '#16161b', tin: '#7b1f17', tinDark: '#4a120d', warm: '#ffd9a0',
};

const TAU = Math.PI * 2;
// draw `fn` at (x, y), scaled and turned about that point
function at(ctx, x, y, s, rot, fn) { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (s !== 1) ctx.scale(s, s); fn(); ctx.restore(); }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/* the back layer: a wall of pigeonholes, far and dark, a brass rail under it */
export function wall(S, edge) {
  const { ctx, W, P } = S;
  const g = ctx.createLinearGradient(0, 0, 0, edge);
  g.addColorStop(0, P.wallDeep); g.addColorStop(1, P.wall);
  ctx.fillStyle = g;
  ctx.fillRect(-200, -200, W + 400, edge + 200);
  const cw = 210, ch = 170, x0 = -60, y0 = edge - 4 * ch - 150;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
    const x = x0 + c * (cw + 14), y = y0 + r * (ch + 14);
    ctx.fillStyle = S.tint(P.cubby, P.wall, 0.25 + 0.5 * r / 3);   // the rows nearer the lamp catch a little more of it
    rr(ctx, x, y, cw, ch, 10); ctx.fill();
    const n = 1 + Math.floor(S.hash(r * 7 + c * 13) * 3);          // a few letters in each, some empty
    for (let k = 0; k < n; k++) {
      if (S.hash(r * 31 + c * 17 + k) < 0.3) continue;
      ctx.fillStyle = S.rgba(P.paper, 0.16 + 0.12 * S.hash(k + r + c * 3));
      at(ctx, x + 30 + k * 48, y + ch - 18, 1, (S.hash(k * 5 + c) - 0.5) * 0.18, () => ctx.fillRect(0, -92, 40, 92));
    }
    ctx.fillStyle = S.rgba(P.brass, 0.22);
    ctx.fillRect(x + cw / 2 - 26, y + ch - 4, 52, 8);
  }
  ctx.fillStyle = S.rgba(P.brass, 0.35);
  ctx.fillRect(-200, edge - 86, W + 400, 10);
}

/* night through a tall window, off to one side: the only other thing in the room, and it is cold and far. (x, y) is its top left */
export function nightWindow(S, x, y, w = 300, h = 520, t = 0) {
  const { ctx, P } = S;
  ctx.fillStyle = '#070b12'; rr(ctx, x - 16, y - 16, w + 32, h + 32, 10); ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#1f3a5c'); g.addColorStop(1, '#12233a');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let i = 0; i < 34; i++) {                                    // snow, slow, never the same twice
    const u = S.hash(i * 3.3), sp = 60 + 70 * S.hash(i * 1.7), yy = y + ((S.hash(i * 9.1) * h + t * sp) % h), xx = x + u * w + 12 * S.idle(t, i, 0.7);
    ctx.fillStyle = S.rgba('#dfeaf8', 0.5 + 0.4 * S.hash(i * 5.9));
    ctx.beginPath(); ctx.arc(xx, yy, 3 + 4 * S.hash(i * 2.1), 0, TAU); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#070b12';
  ctx.fillRect(x + w / 2 - 6, y, 12, h); ctx.fillRect(x, y + h * 0.42, w, 12);
}

/* the wall clock: brass rim, a pale face that catches a little of the lamp, a second hand that ticks. (x, y) is its middle */
export function clock(S, x, y, r, t) {
  const { ctx, P } = S;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(x + 8, y + 12, r + 8, 0, TAU); ctx.fill();
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, P.brassLight); g.addColorStop(0.5, P.brass); g.addColorStop(1, P.brassDark);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r + 10, 0, TAU); ctx.fill();
  ctx.fillStyle = '#cfc4a2'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2a2a30'; ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12; ctx.lineWidth = i % 3 ? 3 : 6; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82); ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93); ctx.stroke(); }
  const hand = (a, len, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len); ctx.stroke(); };
  hand(TAU * 0.17, r * 0.5, 8, '#2a2a30'); hand(TAU * 0.02, r * 0.74, 6, '#2a2a30');
  const sec = Math.floor(t) + S.shape('snap')((t - Math.floor(t)) * 5);                    // it ticks: a snap each second, then it waits
  hand(sec * TAU / 60, r * 0.8, 3, P.accent);
  ctx.fillStyle = '#2a2a30'; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
}

/* the counter: a wooden top seen from above its edge. `edge` is the y of its far edge */
export function counter(S, edge) {
  const { ctx, W, H, P } = S;
  const g = ctx.createLinearGradient(0, edge, 0, H + 200);
  g.addColorStop(0, P.woodLight); g.addColorStop(0.25, P.wood); g.addColorStop(1, P.woodDark);
  ctx.fillStyle = g;
  ctx.fillRect(-300, edge, W + 600, H - edge + 400);
  ctx.save();
  ctx.beginPath(); ctx.rect(-300, edge, W + 600, H - edge + 400); ctx.clip();
  for (let i = 0; i < 9; i++) {                                    // plank seams fan out toward the lens
    const xf = -200 + i * 190, xn = W / 2 + (xf - W / 2) * 2.1;
    ctx.strokeStyle = S.rgba(P.woodDark, 0.55); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(xf, edge); ctx.lineTo(xn, H + 300); ctx.stroke();
  }
  for (let i = 0; i < 150; i++) {                                  // grain: short strokes that follow the planks
    const u = S.hash(i * 3.1), v = S.hash(i * 7.7), y = edge + 20 + v * v * (H - edge + 200);
    const x = -200 + u * (W + 400), len = 60 + 240 * S.hash(i * 1.9), sl = (x - W / 2) / W * 0.9;
    ctx.strokeStyle = S.rgba(S.hash(i) > 0.5 ? P.woodDark : P.woodLight, 0.10 + 0.14 * S.hash(i * 5.3));
    ctx.lineWidth = 1.5 + 2 * S.hash(i * 2.3);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sl * len, y + len); ctx.stroke();
  }
  ctx.restore();
  const e = ctx.createLinearGradient(0, edge - 6, 0, edge + 26);    // the lit front bevel of the far edge
  e.addColorStop(0, S.rgba(P.brassLight, 0)); e.addColorStop(0.3, S.rgba('#ffe2b0', 0.5)); e.addColorStop(1, S.rgba('#ffe2b0', 0));
  ctx.fillStyle = e;
  ctx.fillRect(-300, edge - 6, W + 600, 32);
}

/* the banker's lamp. (x, y) is the middle of its base on the counter; `swing` turns the shade about the top of the stem (radians) */
export function lamp(S, x, y, s = 1, swing = 0, on = 1) {
  const { ctx, P } = S;
  at(ctx, x, y, s, 0, () => {
    S.contact(0, 6, { rx: 150, ry: 26, amount: 0.5 });
    let g = ctx.createLinearGradient(-110, 0, 110, 0);
    g.addColorStop(0, P.brassDark); g.addColorStop(0.35, P.brassLight); g.addColorStop(1, P.brassDark);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, 120, 26, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -16, 86, 18, 0, 0, TAU); ctx.fill();
    g = ctx.createLinearGradient(-12, 0, 12, 0);
    g.addColorStop(0, P.brassDark); g.addColorStop(0.4, P.brassLight); g.addColorStop(1, P.brassDark);
    ctx.fillStyle = g;
    ctx.fillRect(-11, -330, 22, 320);
    ctx.save();
    ctx.translate(0, -330); ctx.rotate(swing);
    ctx.fillStyle = g; ctx.fillRect(-11, -6, 120, 18);                // the arm out to the shade
    ctx.translate(120, 8);
    if (on > 0) {                                                  // the beam: a cone that widens down to the counter and thins out
      const c = ctx.createLinearGradient(0, 46, 0, 380);
      c.addColorStop(0, S.rgba(P.warm, 0.34 * on)); c.addColorStop(0.5, S.rgba(P.warm, 0.12 * on)); c.addColorStop(1, S.rgba(P.warm, 0));
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(-178, 46); ctx.lineTo(178, 46); ctx.lineTo(360, 380); ctx.lineTo(-360, 380); ctx.closePath(); ctx.fill();
      const b = ctx.createRadialGradient(0, 52, 0, 0, 52, 120);
      b.addColorStop(0, S.rgba('#fff2c4', 0.9 * on)); b.addColorStop(1, S.rgba('#fff2c4', 0));
      ctx.save(); ctx.beginPath(); ctx.rect(-260, 46, 520, 200); ctx.clip();
      ctx.fillStyle = b; ctx.beginPath(); ctx.ellipse(0, 52, 170, 70, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    const sh = ctx.createLinearGradient(0, -74, 0, 44);
    sh.addColorStop(0, P.glassLight); sh.addColorStop(0.35, P.glass); sh.addColorStop(1, P.glassDark);
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.moveTo(-196, 40); ctx.bezierCurveTo(-196, -70, 196, -70, 196, 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = S.rgba('#ffffff', 0.22);                        // one highlight on the glass, lamp side
    ctx.beginPath(); ctx.ellipse(-92, -26, 46, 12, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = P.brass; ctx.fillRect(-200, 36, 400, 10);
    ctx.fillStyle = S.rgba('#fff6d8', 0.9 * on); ctx.fillRect(-180, 46, 360, 6);
    ctx.restore();
  });
}
// where the lamp's light falls from, for S.pool: just under the shade
export const lampLight = (x, y, s = 1) => ({ x: x + 120 * s, y: y - 250 * s });

/* a form. (x, y) is its middle. `flat` squeezes it for a low camera (1: from straight above) */
export function paper(S, x, y, o = {}) {
  const { ctx, P } = S, w = o.w ?? 420, h = o.h ?? 560, flat = o.flat ?? 1;
  ctx.save();
  ctx.translate(x, y); ctx.scale(1, flat); ctx.rotate(o.rot ?? 0);
  if (o.shadow !== false) { ctx.fillStyle = 'rgba(0,0,0,0.32)'; rr(ctx, -w / 2 + 10, -h / 2 + 14, w, h, 6); ctx.fill(); }
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, P.paper); g.addColorStop(1, P.paperShade);
  ctx.fillStyle = g; rr(ctx, -w / 2, -h / 2, w, h, 6); ctx.fill();
  if (o.lines !== false) {
    ctx.fillStyle = S.rgba('#3a3f4a', 0.5); ctx.fillRect(-w / 2 + 34, -h / 2 + 40, w * 0.46, 22);      // a header, no words
    ctx.fillStyle = S.rgba('#3a3f4a', 0.25); ctx.fillRect(-w / 2 + 34, -h / 2 + 74, w * 0.28, 12);
    ctx.strokeStyle = S.rgba(P.rule, 0.55); ctx.lineWidth = 2.5;
    for (let i = 0; i < 7; i++) { const yy = -h / 2 + 130 + i * (h - 300) / 7; ctx.beginPath(); ctx.moveTo(-w / 2 + 34, yy); ctx.lineTo(w / 2 - 34, yy); ctx.stroke(); }
    if (o.box !== false) {                                                                              // the box that waits for the stamp
      ctx.strokeStyle = S.rgba('#3a3f4a', 0.45); ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
      rr(ctx, w / 2 - 230, h / 2 - 150, 196, 112, 8); ctx.stroke();
    }
  }
  ctx.restore();
}

/* the ink pad: a red tin. (x, y) is the middle of its top */
export function inkpad(S, x, y, s = 1, rot = 0) {
  const { ctx, P } = S;
  at(ctx, x, y, s, rot, () => {
    S.contact(0, 34, { rx: 150, ry: 22, amount: 0.45 });
    ctx.fillStyle = P.tinDark; rr(ctx, -130, 0, 260, 44, 8); ctx.fill();
    const g = ctx.createLinearGradient(0, -30, 0, 14);
    g.addColorStop(0, '#a3271c'); g.addColorStop(1, P.tin);
    ctx.fillStyle = g; rr(ctx, -130, -30, 260, 44, 10); ctx.fill();
    ctx.fillStyle = '#2a0b08'; rr(ctx, -108, -22, 216, 26, 6); ctx.fill();
    ctx.fillStyle = S.rgba('#ffffff', 0.12); ctx.fillRect(-120, -27, 150, 4);
  });
}

/* the stamp. (x, y) is the middle of its rubber face (where it touches); sq is { x, y } squash from S.squash */
export function stamp(S, x, y, o = {}) {
  const { ctx, P } = S, s = o.s ?? 1, sq = o.sq ?? { x: 1, y: 1 };
  ctx.save();
  ctx.translate(x, y); ctx.rotate(o.rot ?? 0); ctx.scale(s * sq.x, s * sq.y);
  ctx.fillStyle = P.rubber; rr(ctx, -112, -44, 224, 44, 8); ctx.fill();
  ctx.fillStyle = P.accent; ctx.fillRect(-112, -8, 224, 8);                                              // wet ink on its face
  let g = ctx.createLinearGradient(-90, 0, 90, 0);
  g.addColorStop(0, P.brassLight); g.addColorStop(0.5, P.brass); g.addColorStop(1, P.brassDark);
  ctx.fillStyle = g; rr(ctx, -92, -72, 184, 30, 6); ctx.fill();
  g = ctx.createLinearGradient(-80, 0, 80, 0);                                                           // turned wood, lit from the lamp side
  g.addColorStop(0, '#e0a25e'); g.addColorStop(0.3, '#b5763a'); g.addColorStop(1, '#5d3416');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-44, -72); ctx.bezierCurveTo(-30, -130, -34, -170, -40, -200);
  ctx.bezierCurveTo(-118, -224, -118, -336, 0, -340);
  ctx.bezierCurveTo(118, -336, 118, -224, 40, -200);
  ctx.bezierCurveTo(34, -170, 30, -130, 44, -72); ctx.closePath(); ctx.fill();
  ctx.fillStyle = S.rgba('#fff1d6', 0.35);
  ctx.beginPath(); ctx.ellipse(-40, -292, 20, 30, -0.4, 0, TAU); ctx.fill();
  ctx.restore();
}

/* the mark the stamp leaves. (x, y) is its middle; `ink` 0..1 is how much of it has taken */
export function mark(S, x, y, o = {}) {
  const { ctx, P } = S, ink = S.clamp(o.ink ?? 1), s = o.s ?? 1;
  if (ink <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(o.rot ?? -0.12); ctx.scale(s, s);
  ctx.globalAlpha *= 0.35 + 0.6 * ink;
  ctx.strokeStyle = P.accent; ctx.lineWidth = 9; rr(ctx, -178, -74, 356, 148, 16); ctx.stroke();
  ctx.lineWidth = 3; rr(ctx, -160, -58, 320, 116, 10); ctx.stroke();
  S.text(o.word ?? 'DONE', 0, 34, { size: 104, font: '"Anton", "Inter", sans-serif', weight: 400, align: 'center', color: P.accent, spacing: 10 });
  ctx.globalCompositeOperation = 'destination-out';                  // a real stamp never inks evenly: a few dry specks
  for (let i = 0; i < 46; i++) {
    ctx.globalAlpha = 0.5 * (1 - ink * 0.4);
    ctx.beginPath(); ctx.arc(-176 + 352 * S.hash(i * 3.7), -72 + 144 * S.hash(i * 9.1), 2 + 5 * S.hash(i * 1.3), 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* a pencil lying across the counter; `roll` (px) is how far it has rolled toward the lens. (x, y) is its middle */
export function pencil(S, x, y, roll = 0, len = 330) {
  const { ctx, P } = S;
  ctx.save();
  ctx.translate(x, y + roll * 0.9); ctx.rotate(-0.16 + roll * 0.0006);
  S.contact(0, 16, { rx: len * 0.52, ry: 12, amount: 0.4 });
  ctx.fillStyle = '#c9a227'; ctx.fillRect(-len / 2, -9, len, 18);
  const turn = (roll / 18) % 1;                                      // its painted flats come round as it rolls
  for (let i = -1; i < 2; i++) { ctx.fillStyle = S.rgba(i === 0 ? '#fff1a8' : '#7d6212', 0.55); ctx.fillRect(-len / 2, -9 + ((turn + i + 1) % 1) * 18 - 3, len, 3); }
  ctx.fillStyle = '#e8d2a6'; ctx.beginPath(); ctx.moveTo(len / 2, -9); ctx.lineTo(len / 2 + 34, 0); ctx.lineTo(len / 2, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#26262b'; ctx.beginPath(); ctx.moveTo(len / 2 + 22, -3); ctx.lineTo(len / 2 + 34, 0); ctx.lineTo(len / 2 + 22, 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.brass; ctx.fillRect(-len / 2 - 22, -9, 22, 18);
  ctx.fillStyle = '#d98a86'; ctx.fillRect(-len / 2 - 44, -9, 22, 18);
  ctx.restore();
}

/* dust in the lamp's beam: the place is never still. `kick` (0..1) throws it outward for a moment after a hit */
export function dust(S, t, cx, cy, kick = 0) {
  const { ctx, P } = S;
  for (let i = 0; i < 46; i++) {
    const a = S.hash(i * 2.3) * TAU, r = 60 + 420 * S.hash(i * 5.1);
    const x = cx + Math.cos(a) * r * (1 + 0.5 * kick) + 46 * S.idle(t, i, 0.7), y = cy + Math.sin(a) * r * 0.8 * (1 + 0.5 * kick) + 60 * S.idle(t, i + 50, 0.6) - 60 * kick;
    ctx.fillStyle = S.rgba(P.warm, (0.22 + 0.4 * S.hash(i * 7.9)) * (1 - r / 560));
    ctx.beginPath(); ctx.arc(x, y, 2.2 + 3.4 * S.hash(i * 4.4), 0, TAU); ctx.fill();
  }
}

export default {
  palette,
  font: '"Inter", "Fallback", sans-serif',
  fonts: ['800 60px "Inter"', '400 60px "Anton"'],
  captions: { y: 1560, size: 62, max: 3, chars: 18 },
  finish: { vignette: 0.34, grain: 0.1 },
};
