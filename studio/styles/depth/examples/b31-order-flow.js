// b31 · a data-flow diagram in 3D, no host. Fits "Your phone sends the order, the server checks it, and the kitchen has it in a second."
// Three tiles float over a cool seamless stage (k.charts.flow): PHONE is there on the cut; on "sends" a glowing link draws
// to SERVER and packets start riding it; on "checks" the server gets a callout; on "kitchen" a second link draws down to
// KITCHEN, whose tile jolts as each packet lands, and the badge counts the orders that arrived. The camera drifts down
// the diagram on a spline as the story moves down it. Techniques: k.charts.flow (nodes, links that draw, packets, landing
// jolts), a k.label pinned beside a tile, a badge computed from the same timings, a drifting spline (parallax).
// Cue words: sends · checks · kitchen (fallbacks 20 %, 45 %, 65 %). Swap the labels for your own pipeline.
export default {
  build(k, shot) {
    const S = (shot.s = {});
    shot.set = k.rooms.stage(shot.root, { tone: 'cool', plinth: false });
    S.tSend = shot.at('sends', 0.2); S.tCheck = shot.at('checks', 0.45); S.tKitchen = shot.at('kitchen', 0.65);
    S.flow = k.charts.flow(shot.root, {
      nodes: [
        // a zig-zag from top right (the badge owns the top left) down to bottom right
        { id: 'phone', p: [0.2, 1.62, 0], label: 'PHONE', color: k.swatch.accent, w: 0.56, h: 0.3, show: shot.t0 },
        { id: 'server', p: [-0.18, 1.16, 0.15], label: 'SERVER', color: k.swatch.support, w: 0.56, h: 0.3 },
        { id: 'kitchen', p: [0.16, 0.7, 0.3], label: 'KITCHEN', color: '#2F8F83', w: 0.56, h: 0.3 },
      ],
      links: [
        { from: 'phone', to: 'server', at: S.tSend, bend: 0.12 },
        { from: 'server', to: 'kitchen', at: S.tKitchen, bend: 0.12 },
      ],
    });
    k.label('check', [0.1, 1.16, 0.15], 'Checks stock', { at: S.tCheck, side: 'right', dx: 90, dy: 10 });   // the server tile's right edge
    // packets on the second link start 0.45 s after it draws, one every 0.45 s, and take 0.6 s: count the ones that landed
    shot.badge = ['ORDERS IN', (t) => Math.max(0, Math.floor((t - (S.tKitchen + 0.45 + 0.6)) / 0.45) + 1)];
    k.sound(S.tSend, 'whoosh', -10); k.sound(S.tCheck, 'tick', -8); k.sound(S.tKitchen, 'whoosh', -10);
    k.punch(S.tKitchen, 0.5);
  },

  frame(k, t, shot) {
    shot.set.frame(t);
    shot.s.flow.frame(t);
  },

  // the lens drifts down and across the diagram as the story moves down it; the look point stays on the diagram's middle,
  // so all three tiles stay between the taped title and the caption tiles (and the parallax shows their depth)
  view: () => ({ path: [[-0.5, 1.4, 4.0], [-0.15, 1.25, 3.95], [0.3, 1.12, 3.9]], look: [0, 1.03, 0], fov: 36, ap: 0.0016 }),
};
