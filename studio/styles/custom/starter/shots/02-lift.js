/* 02-lift and 04-land · close, from low: the stamp leaves its pad, and later comes down on the form. One file draws both, because it
   is one continuous move seen from one place; 03-hang cuts away in the middle of it and 04-land comes back for the hit.
   What a directed move is made of:
     before  it presses into the pad before it lifts, and pulls up a little before it drops
     ease    the lift glides; the drop only speeds up, and makes contact ON the word "lands"
     after   it squashes on the form, the paper jumps, the ink pad rattles and the lamp's shade starts to swing (05-desk carries it on)
   Layers: back = the dark wall and the window, subject = the counter, the form and the stamp, front = the bell near the lens. */
import { wall, nightWindow, counter, lamp, lampLight, paper, inkpad, stamp, dust } from '../look.js';
import { bell } from './01-counter.js';

const EDGE = 1236, LAMP = [150, 1320], PAD = [862, 1318], HOVER = [560, 880], FORM = [560, 1420];
// when the stamp lands, anywhere in the reel: the shots after the hit carry its follow-through on from the same moment
export const landing = (S) => S.at('lands');
export const shadeSwing = (S, t) => S.follow(t, landing(S), { swings: 4, life: 3.0, delay: 0.05 });

export default {
  build(S, shot) {
    if (shot.id === '02-lift') S.cue(S.at('lifts'), 'pop', -10);
    else { S.cue(landing(S), 'stamp', -2); S.cue(landing(S) + 0.12, 'shimmer', -14); }      // the hit on the word, then the shade ringing
  },
  cam(S, t, shot) {
    const u = S.shape('glide')(shot.u(t)), tLand = landing(S), hit = t >= tLand ? Math.exp(-(t - tLand) * 5) : 0;   // the lens leans in on the hit
    return shot.id === '02-lift' ? { x: S.lerp(60, 10, u), y: S.lerp(30, -30, u), zoom: 1.0 + 0.07 * u }
      : { x: S.lerp(-10, -50, u), y: S.lerp(-40, 16, u) + 10 * hit, zoom: 1.1 + 0.06 * u + 0.05 * hit };
  },
  draw(S, t, shot) {
    const tLift = S.at('lifts'), tLand = landing(S);
    const lift = S.act(t, tLift, 0.75, { ease: 'glide', lead: 0.3, back: 0.05 });                   // presses down first, then rises
    const drop = S.act(t, tLand, 0.2, { ease: (u) => u * u, land: true, lead: 0.3, back: 0.12 });    // pulls up, then falls: contact on the word
    const up = S.clamp(lift), hang = up * (1 - S.clamp(drop * 4));
    const x = S.lerp(PAD[0], HOVER[0], S.shape('glide')(up)) + 26 * hang * S.idle(t, 3, 1.3);
    const y = up < 1 ? S.lerp(PAD[1] - 24, HOVER[1], lift) : S.lerp(HOVER[1], FORM[1] - 26, drop) + 18 * hang * S.idle(t, 5, 1.0);
    const sq = t >= tLand ? S.squash(t, tLand, { amount: 0.22, life: 0.3 }) : { x: 1 + 0.08 * Math.max(0, -lift * 20), y: 1 - 0.14 * Math.max(0, -lift * 20) };
    const jump = S.follow(t, tLand, { swings: 1.5, life: 0.5 }), rattle = S.follow(t, tLand, { swings: 3, life: 0.6, delay: 0.03 });
    const kick = t >= tLand ? Math.exp(-(t - tLand) * 1.4) : 0;

    S.layer(0.35, () => { wall(S, EDGE - 40); nightWindow(S, 600, 40, 400, 600, t); });
    S.haze({ amount: 0.32 });
    S.layer(1, () => {
      counter(S, EDGE);
      lamp(S, LAMP[0], LAMP[1], 1.25, 0.11 * shadeSwing(S, t) + 0.012 * S.idle(t, 1, 0.6));
      paper(S, FORM[0], FORM[1] - 10 * Math.max(0, jump), { flat: 0.34, rot: -0.05 + 0.014 * jump, w: 560, h: 700 });
      inkpad(S, PAD[0], PAD[1] + 4, 1.25, 0.03 * rattle);
      // its shadow says how high it is: wide and pale while it hangs, tight and dark as it comes down
      const over = up > 0.6, surface = over ? FORM[1] - 22 : PAD[1], h = Math.max(0, surface - y);
      S.contact(over ? x : S.lerp(PAD[0], x, up), surface + 14, { rx: 150 + 0.3 * h, ry: 22 + 0.04 * h, amount: S.clamp(0.6 - h / 900, 0.12, 0.6) });
      stamp(S, x, y, { s: 1.45, sq, rot: 0.07 * hang * S.idle(t, 4, 1.1) - 0.05 * S.clamp(lift * (1 - up) * 4) });
      const L = lampLight(LAMP[0], LAMP[1], 1.25);
      dust(S, t, L.x + 240, L.y + 260, kick);
    });
    S.layer(1.7, () => bell(S, 1010, 1880, 1.7));
  },
  // when the shade swings, the light on the desk swings with it: that is what makes the hit feel like it happened in a room
  light(S, t) {
    const L = lampLight(LAMP[0], LAMP[1], 1.25);
    return { x: L.x + 150 + 190 * shadeSwing(S, t), y: L.y + 210, r: 760, fall: 0.84, glow: 0.24, warm: S.P.warm };
  },
};
