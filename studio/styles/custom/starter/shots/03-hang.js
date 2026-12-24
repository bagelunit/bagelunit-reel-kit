/* 03-hang · macro, from straight above: the box on the form that is waiting, and the stamp's shadow over it. A cutaway in the
   middle of the move, so the wait is felt. Layers: back = the form and its empty box, subject = the shadow that sways and tightens,
   front = the stamp itself near the lens, out of focus, crossing the top right corner. The eye goes to the empty box in the light. */
import { counter, paper } from '../look.js';

const BOX = [560, 1060];

export default {
  build(S, shot) { shot.s.tHangs = shot.at('hangs', 0.3); S.cue(shot.t0 + 0.05, 'riser', -16); },     // a low riser into the quiet before the hit
  cam: (S, t, shot) => { const u = shot.u(t); return { x: S.lerp(30, -30, u), y: S.lerp(-20, 30, u), zoom: 1.04 + 0.1 * u }; },   // linear: a slow push that is still going at the cut
  draw(S, t, shot) {
    const { ctx, P } = S, u = shot.u(t), sway = S.idle(t, 3, 1.3);
    S.layer(0.7, () => counter(S, -300));
    S.layer(1, () => {
      paper(S, 540, 940, { w: 900, h: 1240, rot: -0.03, box: false });
      ctx.save();                                                    // the box that waits: the one thing drawn sharp
      ctx.translate(BOX[0], BOX[1]); ctx.rotate(-0.03);
      ctx.strokeStyle = S.rgba('#3a3f4a', 0.7); ctx.lineWidth = 5; ctx.setLineDash([22, 14]); ctx.lineDashOffset = -t * 26;     // its dashes crawl: it is waiting
      ctx.beginPath(); ctx.roundRect(-250, -120, 500, 240, 16); ctx.stroke();
      ctx.restore();
      // the shadow: it sways with the stamp and tightens as the wait runs out
      S.contact(BOX[0] + 60 * sway, BOX[1] + 30 + 26 * S.idle(t, 5, 1.0), { rx: S.lerp(420, 330, u), ry: S.lerp(250, 190, u), amount: S.lerp(0.22, 0.4, u) });
    });
    S.layer(1.9, () => {                                               // the stamp near the lens, soft
      ctx.save();
      ctx.filter = 'blur(16px)';
      ctx.translate(900 + 40 * sway, 420 + 20 * S.idle(t, 5, 1.0)); ctx.rotate(-0.1 + 0.05 * S.idle(t, 4, 1.1));
      ctx.fillStyle = P.rubber; ctx.beginPath(); ctx.roundRect(-420, -190, 840, 380, 26); ctx.fill();
      const g = ctx.createRadialGradient(-50, -50, 10, 0, 0, 190);
      g.addColorStop(0, '#e9b06e'); g.addColorStop(0.5, '#b5763a'); g.addColorStop(1, '#5d3416');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 186, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
  },
  light: (S, t, shot) => ({ x: 400, y: 900, r: S.lerp(760, 640, shot.u(t)), fall: 0.82, glow: 0.22, warm: S.P.warm }),
};
