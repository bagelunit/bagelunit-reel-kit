/* 05-desk · wide again, from eye level: the whole desk answers the hit. Nothing new happens here; everything that 04-land started
   carries on and dies away, each thing at its own speed: the shade and the light on the desk swing, the stack shivers, a pencil
   knocked loose rolls toward the lens and slows, the dust thrown up comes back down. */
import { room, roomLight } from './01-counter.js';
import { landing, shadeSwing } from './02-lift.js';

export default {
  build(S, shot) { S.cue(shot.t0 + 0.1, 'tick', -12); },
  cam: (S, t, shot) => { const u = S.shape('drift')(shot.u(t)); return { x: S.lerp(70, 20, u), y: S.lerp(-30, 0, u), zoom: 1.14 - 0.08 * u }; },   // it eases back from the hit
  draw(S, t, shot) {
    const tLand = landing(S), since = t - tLand;
    room(S, t, { sheet: 1, onForm: true, swing: 0.16 * shadeSwing(S, t), shiver: S.follow(t, tLand, { swings: 5, life: 1.6, delay: 0.08 }),
      rattle: S.follow(t, tLand, { swings: 4, life: 1.2 }), roll: 190 * S.shape('drift')((since - 0.04) / 3.0), kick: Math.exp(-since * 1.1) });
  },
  light: (S, t) => roomLight(S, { swing: shadeSwing(S, t) }),
};
