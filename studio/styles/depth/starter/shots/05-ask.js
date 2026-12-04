// 05 · the ask. "Comment BAKE and I'll send you the whole setup."
// The bakery from the street at dusk: string lights, a round blade sign, BAKERY in gold on the window, a queue on the
// pavement, Bix waving from the stoop (left out when the reel has no presenter).
// The lens stands back and looks low, so the comment box sits over the facade and the people stay whole below it.
// The comment box rises, BAKE types on the spoken word, Post presses and hearts float up; the queue hops.
export default {
  build(k, shot) {
    const S = (shot.s = {}), cta = k.reel.cta || {};
    shot.set = k.rooms.street(shot.root, { sign: 'BAKERY', board: 'FRESH AT 6' });
    shot.set.wordAt = shot.t0 + 0.15;
    if (k.presenter) { S.bix = k.buddy({ ...k.LOOK }, shot.root); S.bix.root.position.copy(shot.set.host); }
    S.queue = k.crowd(8, shot.root, 0.42);
    S.x0 = k.presenter ? shot.set.queueFrom.x : shot.set.host.x;   // with no host the queue starts in the doorway
    S.queue.forEach((q, i) => { q.root.position.set(S.x0 + i * 0.5, shot.set.stoop, shot.set.queueFrom.z + (i % 2) * 0.12); q.root.rotation.y = -1.2; });
    const kw = cta.keyword || 'LINK';
    S.tKey = shot.at(kw, 0.25);
    shot.cta = { keyword: kw, at: S.tKey, sub: String(cta.text || cta.sub || '').trim().slice(0, 48) };   // cta.text (or the older cta.sub) is the line under the box
    k.sound(S.tKey + 0.75, 'click', -6);
  },

  frame(k, t, shot) {
    const S = shot.s, b = S.bix, u = t - shot.t0;
    shot.set.frame(t);
    if (b) { b.idle(t, 8); b.wave(t, shot.t0, 'right'); b.arm('left', 0.12); b.blink(t, [shot.t0 + 1.6]); b.hop(t - S.tKey - 0.25, 0.14); }
    S.queue.forEach((q, i) => { q.idle(t, i); q.hop(t - S.tKey - 0.35 - i * 0.07, 0.14); q.hop(t - S.tKey - 1.55 - i * 0.06, 0.12); q.root.position.x = S.x0 + i * 0.5 - 0.15 * k.ease.out(u / 1.2); });
  },

  view: () => ({ from: [1.55, 1.25, 5.6], to: [1.4, 1.2, 5.0], look0: [1.45, 1.55, -2.4], look1: [1.4, 1.58, -2.4], fov: 42, ap: 0.0014, focus: [1.05, 0.9, -2.25] }),
};
