// 04 · the wall. "By sunrise, the numbers are already up on the wall."
// The bakery's day board fills the frame: a bright paper-white screen drawn with k.ui. The header is up on the cut; on
// "numbers" the four bake rows grow and count up, the LIVE pill pulses from "already" and the week's line draws on "wall".
// Bix (when the reel has a presenter) pops up at the screen's bottom-left corner, clear of the line's head, and points at it.
// The monitor is the squat 0.9 x 1.1 m one so the whole board sits between the taped title and the caption tiles; screen type
// is big on purpose (the screen is about 700 px wide on the phone, so 58 px on the 900 px canvas reads as about 45).
const ROWS = [['SOURDOUGH', 40], ['CROISSANT', 64], ['ROLLS', 48], ['RYE', 12]];
const WEEK = [22, 30, 27, 41, 38, 52, 61];

export default {
  build(k, shot) {
    const S = (shot.s = {});
    shot.set = k.rooms.monitor(shot.root, { wall: 'oat', h: 1.1 });
    S.tNum = shot.at('numbers', 0.35);
    S.tLive = shot.at('already', 0.6);
    S.tWall = shot.at('wall', 0.85);
    if (k.presenter) { S.bix = k.buddy({ ...k.LOOK, scale: 0.3 }, shot.root); S.bix.root.position.copy(shot.set.peek).setX(-0.3); S.bix.root.rotation.y = 0.45; S.bix.shadow.visible = false; }
    k.sound(S.tNum, 'pop', -6);
    k.sound(S.tWall, 'tick', -6);
    k.punch(S.tWall, 0.5);
  },

  frame(k, t, shot) {
    const S = shot.s, b = S.bix;
    shot.set.frame(t);
    k.ui.paint(shot.set.screen, t, (g, w, h) => {
      const r = k.ui.window(g, w, h, { title: 'Bakery today', dots: false, live: S.tLive, t, titleSize: 62, head: 128 });
      k.ui.bars(g, { x: r.x, y: r.y, w: r.w, h: 560 }, ROWS, t, { at: S.tNum - 0.15, stagger: 0.08, size: 58, max: 70 });
      k.ui.line(g, { x: r.x, y: r.y + 600, w: r.w, h: r.h - 600 }, WEEK, t, { at: S.tWall - 0.5, dur: 0.9, color: k.swatch.support, size: 46 });
    });
    if (!b) return;
    b.idle(t, 3.3); b.blink(t, [shot.t0 + 1.2]);
    b.lift(-0.45 * (1 - k.settle(t - shot.t0 - 0.15, 2.4, 0.55)));          // pops up from behind the desk edge
    b.point(t, shot.t0 + 0.45, 'right', 1.45); b.hop(t - S.tWall, 0.12);
  },

  // the board sits between the taped title and the caption tiles: back a little from the set's 'screen' view, looking a touch low
  view: () => ({ from: [0.1, 1.38, 1.72], to: [0.02, 1.36, 1.5], look0: [0, 1.33, -1.6], look1: [0, 1.33, -1.6], fov: 40, ap: 0.0014 }),
};
