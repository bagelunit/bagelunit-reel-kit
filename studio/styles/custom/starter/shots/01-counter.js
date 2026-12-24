/* 01-counter · wide, from eye level: the whole counter at night, one lamp, a form that waits.
   Layers: back = the wall of pigeonholes (far, hazed), subject = the counter with the lamp, the forms and the stamp,
   front = the service bell near the lens, dark, crossing the corner. The eye goes to the sheet that slides into the light. */
import { wall, nightWindow, clock, counter, lamp, lampLight, paper, inkpad, stamp, pencil, dust } from '../look.js';

const EDGE = 1180, LAMP = [250, 1262];

// the brass bell on the customer's side, close to the lens: a shape in shadow with one edge of light
export function bell(S, x, y, s = 1) {
  const { ctx, P } = S;
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#0a0d14';
  ctx.beginPath(); ctx.ellipse(0, 0, 190, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#141109';
  ctx.beginPath(); ctx.moveTo(-150, -6); ctx.bezierCurveTo(-150, -190, 150, -190, 150, -6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = S.rgba(P.brassLight, 0.55); ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-142, -40); ctx.bezierCurveTo(-130, -150, -40, -168, 10, -168); ctx.stroke();
  ctx.fillStyle = '#1b160b'; ctx.fillRect(-10, -206, 20, 44);
  ctx.beginPath(); ctx.ellipse(0, -210, 26, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/* the whole room, used by the two wide shots. o: sheet (0..1, how far the top sheet has slid), flutter, lean and swing (the lamp),
   roll (px the pencil has rolled), onForm (the stamp has landed on the form), shiver (the stack answering a hit) */
export function room(S, t, o = {}) {
  const sheet = o.sheet ?? 0, swing = (o.swing ?? 0) - 0.05 * (o.lean ?? 0) + 0.012 * S.idle(t, 1, 0.6);
  S.layer(0.35, () => { wall(S, EDGE); nightWindow(S, 50, 90, 360, 560, t); clock(S, 790, 300, 130, t); });
  S.haze({ amount: 0.26 });                                      // the wall sits back
  S.layer(1, () => {
    counter(S, EDGE);
    inkpad(S, 872, 1322, 0.9, 0.04 * (o.rattle ?? 0));
    if (!o.onForm) stamp(S, 872, 1296, { s: 0.9 });
    for (let i = 2; i >= 0; i--) paper(S, 690 + i * 7, 1458 - i * 9 - 7 * (o.shiver ?? 0) * (i + 1), { flat: 0.4, rot: 0.03 * (i - 1) + 0.02 * (o.shiver ?? 0) * (i - 1), lines: i !== 0, w: 400, h: 540 });
    paper(S, S.lerp(690, 470, sheet), S.lerp(1440, 1408, sheet) - 9 * Math.max(0, o.shiver ?? 0), { flat: 0.4, rot: S.lerp(0.02, -0.08, Math.max(0, sheet)) + 0.03 * (o.flutter ?? 0), w: 400, h: 540 });
    if (o.onForm) { S.contact(470, 1420, { rx: 120, ry: 18, amount: 0.55 }); stamp(S, 470, 1410, { s: 0.9 }); }
    if (o.roll != null) pencil(S, 300, 1560, o.roll, 300);
    lamp(S, LAMP[0], LAMP[1], 1, swing);
    const L = lampLight(LAMP[0], LAMP[1]);
    dust(S, t, L.x + 90, L.y + 170, o.kick ?? 0);
  });
  S.layer(1.7, () => bell(S, 930, 1850, 1.5));
}
// the room's one light: the lamp. `swing` moves the pool with the shade, `lean` brightens it a little
export function roomLight(S, o = {}) {
  const L = lampLight(LAMP[0], LAMP[1]);
  return { x: L.x + 60 + 170 * (o.swing ?? 0), y: L.y + 120, r: 720 + 60 * (o.lean ?? 0), fall: 0.8, glow: 0.2 + 0.1 * (o.lean ?? 0), warm: S.P.warm };
}

export default {
  build(S, shot) {
    shot.s.tForm = shot.at('form', 0.2);                           // the top sheet slides out from the stack
    shot.s.tOne = shot.at('one', 0.7);                             // the lamp leans toward it
    S.cue(shot.s.tForm, 'swoosh', -10);
  },
  // the lens only glides: a slow push toward the form
  cam: (S, t, shot) => { const u = S.shape('glide')(shot.u(t)); return { x: S.lerp(-60, 60, u), y: S.lerp(20, -24, u), zoom: 1 + 0.12 * u }; },
  draw(S, t, shot) {
    const { tForm, tOne } = shot.s;
    // the sheet: the reel opens on it, so it has no wind-up; it slides under the lamp and its far corner flutters once as it stops
    room(S, t, { sheet: S.act(t, tForm, 0.7, { ease: 'glide', lead: 0 }), flutter: S.follow(t, tForm + 0.7, { swings: 2, life: 0.55 }),
      lean: S.act(t, tOne, 0.5, { ease: 'settle', lead: 0.18 }) });
  },
  // one light: the lamp. It brightens a little as it leans in on "one"; the rest of the room stays in the dark
  light: (S, t, shot) => roomLight(S, { lean: Math.max(0, S.act(t, shot.s.tOne, 0.5, { ease: 'settle', lead: 0 })) }),
};
