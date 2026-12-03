/* P21 · FLOW DIAGRAM. A no-face "how it works" beat: boxes and arrows that build on the voice. Each box pops in on the word that names
   it, each link draws itself on its verb and then keeps carrying packets (the diagram's idle life), the newest box has the accent
   edge, the miss link is dashed and crawls, and the database lights up on its word. Graph paper slides under it on the tone layer
   and the camera leans to each new box.
   Technique: flowDiagram + driftCam + ambientBackdrop({kind: 'grid'}) (parts/explain.js, parts/mockwindow.js); a readout that counts
   the hops; one kick on the payoff. Lay the boxes out on a zig-zag down the frame: a portrait frame reads top to bottom.
   The cue words come from this example's script ("The browser asks the server, the server asks the cache, and only a miss goes to
   the database."); use words from yours. */
(() => {
  const S0 = wordAt('browser', 0, 1, 3) - 0.12;
  const T_DB = wordAt('database', S0, 1, S0 + 4.5);
  const S1 = sentenceAfter(T_DB) - 0.1;
  const T_SERVER = wordAt('server', S0, 1, S0 + 0.8), T_CACHE = wordAt('cache', T_SERVER, 1, S0 + 2.2), T_MISS = wordAt('miss', T_CACHE, 1, S0 + 3.4);
  const NODES = [
    { id: 'browser', x: 300, y: 420, w: 400, label: 'browser', sub: 'you', t: S0 + 0.05 },
    { id: 'server', x: 740, y: 680, w: 380, label: 'server', sub: 'api', t: T_SERVER },
    { id: 'cache', x: 300, y: 940, w: 360, label: 'cache', sub: 'fast', t: T_CACHE, hot: [T_CACHE, T_MISS] },
    { id: 'db', x: 720, y: 1220, w: 440, label: 'database', sub: 'slow', t: T_DB - 0.05, dark: true },
  ];
  const LINKS = [
    { from: 'browser', to: 'server', t: wordAt('asks', S0, 1, T_SERVER - 0.2) - 0.05, bend: -40 },
    { from: 'server', to: 'cache', t: wordAt('asks', T_SERVER, 1, T_CACHE - 0.2) - 0.05, bend: 40 },
    { from: 'cache', to: 'db', t: T_MISS, bend: -40, dashed: true, label: 'miss' },
  ];
  kick(T_DB + 0.03, 0.7, 0.7);
  cue(S0, 'swoosh', -6);
  LINKS.forEach(l => cue(l.t, 'tick', -6));
  cue(T_DB, 'thud', -3);

  SC.flow = {
    s0: S0,
    label: '// 02 - how it works',
    readout: t => ({ k: 'HOPS', v: String(LINKS.filter(l => t >= l.t).length), hot: t >= T_MISS }),
    back: (T, K, t) => ambientBackdrop(T, K, t, { kind: 'grid', speed: 60 }),
    cam: t => driftCam(t, S0, S1, { lean: NODES.map(n => [n.t, n.x, n.y]), k: 0.1 }),
    draw: (T, K, t) => {
      flowDiagram(T, K, t, { nodes: NODES, links: LINKS });
      // the payoff: the database box gets a stamp on its word
      if (t >= T_DB) stamp(K, T, 'SLOW', 820, 1100, t - T_DB - 0.15, { size: 70, rot: 8 });
    },
  };
})();
