/* 06-mark · macro, from straight above: the stamp lifts off and the mark is there.
   Layers: back = the counter's wood, subject = the form and its red mark, front = the lamp's green shade crossing the corner,
   out of focus. The light glides onto the mark on "purpose": the last thing lit is the one job. */
import { counter, paper, mark } from '../look.js';

const MARK = [610, 1180];

export default {
  build(S, shot) {
    shot.s.tPurpose = shot.at('purpose', 0.7);
    S.cue(shot.t0 + 0.1, 'pop', -12);
  },
  cam: (S, t, shot) => { const u = S.shape('drift')(shot.u(t)); return { x: S.lerp(-50, 30, u), y: S.lerp(40, -20, u), zoom: 1.16 - 0.14 * u }; },   // a pull back that is still moving on the last frame
  draw(S, t, shot) {
    const { ctx, P } = S, t0 = shot.t0 + 0.05;
    const off = S.act(t, t0, 0.8, { ease: 'glide', lead: 0.2, back: 0.04 });              // it presses once more, then lifts toward the lens
    const pulse = S.act(t, shot.s.tPurpose, 0.45, { ease: 'settle', lead: 0.12, back: 0.1 });
    S.layer(0.6, () => counter(S, -300));
    S.layer(1, () => {
      paper(S, 540, 1000, { w: 860, h: 1180, rot: 0.035, box: false });
      mark(S, MARK[0], MARK[1], { s: 1.5 * (1 + 0.05 * (pulse > 0 && pulse < 1 ? Math.sin(pulse * Math.PI) : 0)), ink: 0.75 + 0.25 * S.clamp(pulse), rot: -0.1 });
      // the stamp seen from above, leaving: it grows as it comes toward the lens and its shadow slides away from under it
      const up = S.clamp(off), s = S.lerp(1.5, 2.7, up) * (1 - 0.04 * Math.max(0, -off * 25));
      const x = S.lerp(MARK[0], 1040, up * up), y = S.lerp(MARK[1], 620, up * up);
      if (up < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - up * up;
        S.contact(MARK[0] + 90 * up, MARK[1] + 120 * up, { rx: 200 + 160 * up, ry: 120 + 90 * up, amount: 0.5 * (1 - up) });
        ctx.translate(x, y); ctx.rotate(-0.1); ctx.scale(s, s);
        ctx.fillStyle = P.rubber; ctx.beginPath(); ctx.roundRect(-190, -84, 380, 168, 12); ctx.fill();   // its rubber face is the size of the mark
        const g = ctx.createRadialGradient(-22, -22, 6, 0, 0, 84);
        g.addColorStop(0, '#e9b06e'); g.addColorStop(0.5, '#b5763a'); g.addColorStop(1, '#5d3416');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 82, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    });
    S.layer(1.8, () => {                                               // the lamp's shade near the lens: dark green, soft, one warm rim
      ctx.save();
      ctx.filter = 'blur(14px)';
      ctx.fillStyle = P.glassDark;
      ctx.beginPath(); ctx.ellipse(40, 150, 520, 300, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = S.rgba(P.warm, 0.5); ctx.lineWidth = 16;
      ctx.beginPath(); ctx.ellipse(40, 150, 512, 292, -0.25, 0.2, 1.5); ctx.stroke();
      ctx.restore();
    });
  },
  light(S, t, shot) {
    const u = S.shape('glide')(S.clamp((t - shot.s.tPurpose + 0.2) / 0.7));
    return { x: S.lerp(330, MARK[0], u), y: S.lerp(640, MARK[1], u), r: S.lerp(820, 620, u), fall: S.lerp(0.72, 0.86, u), glow: 0.2, warm: S.P.warm };
  },
};
