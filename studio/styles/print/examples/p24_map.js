/* P24 · MAP. A no-face "where" beat on an invented street map (never a real place's map or a real company's): the user's pin drops
   and pulses like a radar, the far server's pin drops on "far", a long route draws to it and a latency chip climbs; on "edge" a pin
   drops next door, the route redraws short, and the chip falls back. The streets drift under the pins and a dot keeps driving the
   route, so the map is never still.
   Technique: mapBoard (parts/explain.js) with pins, a route and a "here" pulse; liveStat for the number; driftCam leaning to the
   newest pin. The cue words come from this example's script ("A user far away waits longer, so serve them from the edge next
   door."); use words from yours. */
(() => {
  const S0 = wordAt('user', wordAt('two', 0, 1, 10), 1, 10.5) - 0.3;
  const T_FAR = wordAt('far', S0, 1, S0 + 0.6), T_LONGER = wordAt('longer', T_FAR, 1, S0 + 1.4), T_EDGE = wordAt('edge', T_LONGER, 1, S0 + 2.6);
  const S1 = sentenceAfter(T_EDGE) - 0.1;
  const MAP = { x: 70, y: 280, w: 940, h: 700 };
  const PINS = [
    { id: 'you', u: 0.3, v: 0.62, label: 'you', t: S0 + 0.1 },
    { id: 'far', u: 0.78, v: 0.16, label: 'origin', t: T_FAR },
    { id: 'edge', u: 0.46, v: 0.78, label: 'edge', t: T_EDGE },
  ];
  cue(S0 + 0.1, 'pop', -4);
  cue(T_FAR, 'pop', -4);
  cue(T_EDGE, 'stamp', -3);
  kick(T_EDGE + 0.03, 0.7, 0.7);

  SC.map = {
    s0: S0,
    label: '// 04 - the edge',
    back: (T, K, t) => ambientBackdrop(T, K, t, { kind: 'stripes', speed: 50 }),
    cam: t => driftCam(t, S0, S1, { lean: PINS.map(p => [p.t, MAP.x + p.u * MAP.w, MAP.y + p.v * MAP.h]), k: 0.07 }),
    draw: (T, K, t) => {
      const route = t < T_EDGE ? { via: ['you', 'far'], t0: T_FAR + 0.15, t1: T_LONGER } : { via: ['you', 'edge'], t0: T_EDGE + 0.1, t1: T_EDGE + 0.5 };
      mapBoard(T, K, MAP.x, MAP.y, MAP.w, MAP.h, t, { pins: PINS, route, here: 'you', seed: 7 });
      liveStat(T, K, 120, 1030, 600, 260, t, {   // ends above the pill captions (screen y 1500)
        label: 'wait', suffix: ' ms', size: 110, roll: 0.7, keys: [[S0, 40], [T_LONGER, 380], [T_EDGE + 0.3, 30]], hot: tt => tt >= T_EDGE, spark: true,
      });
    },
  };
})();
