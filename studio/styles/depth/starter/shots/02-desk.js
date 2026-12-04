// 02 · the desk. "Every order lands on one laptop overnight."
// A desk by a window at night. The laptop screen is an order inbox drawn with k.ui: the first order is already landing on
// the cut, then a new card slides in on every beat from "order" on, the counter climbs and the window behind goes from
// night to sunrise. A chip types the command. Bix (when the reel has a presenter) sits on the desk beside the laptop,
// leans in on each order and hops on "laptop".
const ORDERS = [['Ana', '6 sourdough'], ['Cafe 12', '30 croissants'], ['Ben', '2 rye'], ['Mira', '1 birthday cake'], ['Hotel Rio', '48 rolls'], ['Leo', '4 baguettes']];

export default {
  build(k, shot) {
    const S = (shot.s = {});
    shot.set = k.rooms.desk(shot.root, { wall: 'denim', sky: 'night', neonWord: '24/7' });
    shot.set.dawn = [shot.t0 + 0.3, shot.t1];
    shot.set.signAt = shot.at('overnight', 0.75);
    S.tOrder = shot.at('order', 0.2);
    S.tLaptop = shot.at('laptop', 0.55);
    // the first card lands on the cut (the screen is never empty), the rest one every 0.28 s from "order"
    S.items = ORDERS.map(([title, sub], i) => ({ title, sub, at: i === 0 ? shot.t0 + 0.12 : S.tOrder + 0.1 + (i - 1) * 0.28 }));
    if (k.presenter) { S.bix = k.buddy({ ...k.LOOK, scale: 0.3 }, shot.root); S.bix.root.position.copy(shot.set.peek); S.bix.root.rotation.y = -0.6; S.bix.shadow.visible = false; }
    shot.chip = { text: 'orders --overnight', at: shot.t0 + 0.15 };
    shot.badge = ['ORDERS', (t) => S.items.filter((x) => t >= x.at).length * 8];
    S.items.slice(1).forEach((x) => k.sound(x.at, 'tick', -10));
    k.punch(S.tLaptop, 0.5);
  },

  frame(k, t, shot) {
    const S = shot.s, b = S.bix;
    shot.set.frame(t);
    k.ui.paint(shot.set.screen, t, (g, w, h) => {
      const r = k.ui.window(g, w, h, { title: 'New orders', head: 84, titleSize: 44, dark: true });   // dark: the laptop glass is bright
      k.ui.feed(g, { x: r.x - 8, y: r.y - 10, w: r.w + 16, h: r.h + 20 }, S.items, t, { size: 46, rowH: 118, dark: true, subColor: '#7fd69a' });
    });
    if (!b) return;
    b.idle(t, 1.4); b.blink(t, [shot.t0 + 0.7, shot.t0 + 2.2]); b.type(t); b.hop(t - S.tLaptop, 0.18);
    b.body.rotation.x = 0.12 + 0.06 * Math.max(0, Math.sin(Math.PI * k.clamp((t - S.tOrder) / 0.5)));
  },

  // the laptop and Bix both whole in the narrow frame: a little further back than the set's 'screen' view
  view: () => ({ from: [0.26, 1.46, 1.32], to: [0.12, 1.4, 1.02], look0: [0.02, 1.02, -1.3], look1: [0.0, 1.03, -1.3], fov: 40, ap: 0.0026, focus: [-0.08, 1.04, -1.3] }),
};
