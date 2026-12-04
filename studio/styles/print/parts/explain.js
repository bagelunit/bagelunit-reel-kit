/* BagelUnit Reel Kit print · explain
   Building blocks for the modern explainer, all in the print look and all pure functions of the reel time t:
     driftCam(t, S0, S1, o)                          a camera that never locks (push, sway, a lean), back at rest on both cuts
     flowDiagram(T, K, t, o)                         boxes and arrows: nodes pop in on their words, links draw on, packets run along them
     codeEditor(T, K, x, y, w, h, o)                 a code window: lines type in on their words, tokens tinted, a band slides to a line
     wordStack(T, K, t, lines, o)                    kinetic type: each line slams in on its word, older lines ride up and shrink
     mapBoard(T, K, x, y, w, h, t, o)                an invented street map: pins drop, a route draws pin to pin, a dot keeps driving it
   Every readable word here is 46 px or more in scene space (mono 40), about 48 px on screen after the 0.88 safe-zone scale, so the text check
   passes; the small grey bits (line numbers, a file name) are texture (lib.js text, o.texture). Coordinates are scene space.
   Worked scenes: examples/p21_flow.js, p22_code.js, p23_kinetic.js. */

/* ---------- driftCam ---------- */
// The camera for a scene that must never hold still (playbook/explainer.md): a slow push across the scene, a figure-eight sway and an
// optional lean toward a point, eased in over the first 0.4 s and out over the last 0.3 s, so the cut on either side is at rest.
// o: { push: 0.04 (extra zoom by the scene's end), base: 0.012 (zoom held all scene), sway: 12 (px), lean: [[t, x, y], ...] (scene
//      points to lean toward, springing from one to the next), k: 0.08 (how far it leans), seed }
function driftCam(t, S0, S1, o = {}) {
  const push = o.push ?? 0.04, base = o.base ?? 0.012, sway = o.sway ?? 12, k = o.k ?? 0.08, seed = o.seed ?? 0;
  const env = E.inOutCubic(clamp((t - S0) / 0.4)) * (1 - E.inOutCubic(clamp((t - (S1 - 0.32)) / 0.3)));
  const prog = E.inOutSine(clamp((t - S0) / Math.max(0.5, S1 - S0)));
  let lx = 0, ly = 0;
  if (o.lean && o.lean.length) {
    lx = springTo(t, [[-1e9, 0]].concat(o.lean.map(([at, x]) => [at, (W / 2 - x) * k])), 1.3, 0.6);
    ly = springTo(t, [[-1e9, 0]].concat(o.lean.map(([at, , y]) => [at, (H / 2 - y) * k * 0.6])), 1.3, 0.6);
  }
  return {
    x: (Math.sin(t * 0.83 + seed) * sway + lx) * env,
    y: (Math.cos(t * 0.61 + seed * 1.7) * sway * 0.7 + ly) * env,
    z: 1 + (base + push * prog) * env,
    r: Math.sin(t * 0.47 + seed) * 0.004 * env,
  };
}

/* ---------- flowDiagram ---------- */
// o = {
//   nodes: [{ id, x, y, w = 300, h = 150, label, sub, t, hot, dark }]   centred on (x, y); pops in at t; `sub` is a small mono line
//                                                                       (texture); hot: [t0, t1] or t => bool lights it in the accent
//   links: [{ from, to, t, bend = 0, label, dur = 0.4, dashed }]       draws on from t; packets run along it once it has landed
//   newest: true            the newest node gets the accent edge (the focus), until a later one lands
//   packets: true           dots keep running along every finished link (the diagram's idle life)
// } → { at(id) [x, y], focus(t) [x, y] of the newest node, box(id) }
const FLOW = { r: 26, lw: 4, label: 52, sub: 26, packetGap: 70, packetSpeed: 260 };
function flowDiagram(T, K, t, o = {}) {
  const nodes = o.nodes || [], links = o.links || [];
  const byId = {};
  nodes.forEach((n, i) => { byId[n.id] = Object.assign({ w: 300, h: 150, i }, n); });
  const shown = n => t >= (n.t ?? -1e9);
  const newest = nodes.filter(shown).sort((a, b) => (b.t ?? -1e9) - (a.t ?? -1e9))[0];
  // the node's resting centre, with its idle float and a jolt when a link lands on it
  const centre = n => {
    const sway = idleSway(t, (n.i + 1) * 1.37, 0.45 * clamp((t - (n.t ?? -9) - 0.4) / 0.5));
    let jolt = 0;
    for (const l of links) if (l.to === n.id) jolt += ring(t - (l.t + (l.dur ?? 0.4)), 4, 9) * 6;
    return [n.x + sway.dx + jolt, n.y + sway.dy];
  };
  // where the straight line from a's centre toward b leaves a's box
  const exitPoint = (n, toward) => {
    const [cx, cy] = centre(n), dx = toward[0] - cx, dy = toward[1] - cy;
    const s = Math.min((n.w / 2 + 10) / Math.max(1e-6, Math.abs(dx)), (n.h / 2 + 10) / Math.max(1e-6, Math.abs(dy)));
    return [cx + dx * s, cy + dy * s];
  };
  // links first, so the boxes sit on top of their ends
  for (const l of links) {
    const a = byId[l.from], b = byId[l.to];
    if (!a || !b || t < l.t) continue;
    const p0 = exitPoint(a, centre(b)), p1 = exitPoint(b, centre(a));
    const P = fxBow(p0, p1, l.bend || 0), dur = l.dur ?? 0.4, p = clamp((t - l.t) / dur);
    if (l.dashed) {
      K.save();
      K.setLineDash([18, 14]);
      K.lineDashOffset = -t * 40;   // the dashes crawl toward the arrow head
      cable(K, P, E.outCubic(p), C.ink, FLOW.lw + 1);
      K.restore();
    } else cable(K, P, E.outCubic(p), C.ink, FLOW.lw + 1);
    flowHead(K, P, p);
    if (o.packets !== false && p >= 1) flow(T, K, P, t, l.t + dur, { lead: 0.25, r: 7, gap: FLOW.packetGap, speed: FLOW.packetSpeed });
    if (l.label) {
      const mid = bez(P, 0.5), grown = clamp(pop(t - l.t - dur * 0.6, 3, 0.5), 0, 1.2);
      if (grown > 0) X([K], mid[0], mid[1], grown, 0, () => flowChip(K, l.label));
    }
  }
  for (const n of nodes.map(m => byId[m.id])) {
    if (!shown(n)) continue;
    const grown = clamp(pop(t - (n.t ?? -9), 2.6, 0.45), 0, 1.25);
    const hot = typeof n.hot === 'function' ? n.hot(t) : Array.isArray(n.hot) ? t >= n.hot[0] && t < n.hot[1] : false;
    const focus = hot || (o.newest !== false && newest === n);
    const [cx, cy] = centre(n);
    X([T, K], cx, cy, grown, 0, () => flowNode(T, K, t, n, focus, hot));
  }
  return {
    at: id => (byId[id] ? centre(byId[id]) : [W / 2, H / 2]),
    focus: () => (newest ? centre(byId[newest.id]) : null),
    box: id => byId[id],
  };
}
function flowNode(T, K, t, n, focus, hot) {
  const left = -n.w / 2, top = -n.h / 2;
  if (focus) glow(T, 0, 0, n.w * 0.75, n.h * 0.9, 0.35 + 0.1 * Math.sin(t * 5));
  const fill = hot ? C.red : n.dark ? C.ink : CARD;
  const ink = hot || n.dark ? '#FFFFFF' : C.ink;
  uiCard(T, K, left, top, n.w, n.h, { r: FLOW.r, fill, border: focus ? C.red : C.ink, lw: focus ? 6 : FLOW.lw });
  const face = { font: F.anton, weight: 400, size: FLOW.label, ls: 0.5 };
  const label = String(n.label || '').toUpperCase();
  while (face.size > 46 && measure(K, label, face) > n.w - 40) face.size -= 2;   // never below the reading size
  const subY = n.sub ? 22 : 0;
  text(K, label, 0, face.size * 0.36 - subY, { ...face, color: ink });
  if (n.sub) text(K, n.sub, 0, 34 + subY * 0.6, { font: F.mono, weight: 500, size: FLOW.sub, color: hot || n.dark ? '#FFE1DA' : '#8a8780', texture: true });
}
// an arrow head that opens at the end of a drawn link
function flowHead(K, P, p) {
  const open = clamp((p - 0.8) / 0.2);
  if (open <= 0) return;
  const [ax, ay] = bez(P, 0.94), [bx, by] = P[3];
  const ang = Math.atan2(by - ay, bx - ax), size = 24 * E.outBack(open);
  K.save();
  K.fillStyle = C.ink;
  polyPath(K, [[bx, by], [bx + Math.cos(ang + 2.6) * size, by + Math.sin(ang + 2.6) * size], [bx + Math.cos(ang - 2.6) * size, by + Math.sin(ang - 2.6) * size]], true);
  K.fill();
  K.restore();
}
// a link's label: a paper chip on the line
function flowChip(K, str) {
  const face = { font: F.voice, weight: 500, size: 46, ls: 1 };
  const label = String(str).toUpperCase(), w = measure(K, label, face) + 40;
  fillRR(K, -w / 2, -32, w, 64, 32, C.paper);
  strokeRR(K, -w / 2, -32, w, 64, 32, C.ink, 3);
  text(K, label, 0, 15, { ...face, color: C.ink });
}

/* ---------- codeEditor ---------- */
// o = {
//   t, title: 'main.js', size: 40, dark: true,
//   lines: [{ text, t0, t1 }]        a line appears at t0; with t1 it types in from t0 to t1 (a caret rides the end while typing)
//   band: [[t, lineIndex], ...]      an accent band springs to that line (and the line number lights up); -1 hides it
//   mark: [[t0, lineIndex, 'word'], ...]   a pen loop is drawn round that word of that line from t0
// } → { lineY(i) scene y of line i's middle, x0 the text's left edge }
const CODE_WORDS = new Set('const let var function return if else for while import from export def class async await new true false null None True False in of print'.split(' '));
const CODE_TINT = { kw: null, str: '#8FCB9B', num: '#F2C46D', com: '#8C857C', text: '#F1EAE0', lightText: C.ink, lightStr: '#2F7D4F', lightNum: '#B26B00', lightCom: '#9A9288' };
// split a line into [kind, text] tokens: comments, strings, numbers, keywords, the rest
function codeTokens(line) {
  const out = [];
  const re = /(\/\/.*$|#.*$|"[^"]*"?|'[^']*'?|`[^`]*`?|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]+\b)/g;
  let last = 0, m;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(['text', line.slice(last, m.index)]);
    const s = m[0];
    const kind = s.startsWith('//') || s.startsWith('#') ? 'com' : /^["'`]/.test(s) ? 'str' : /^\d/.test(s) ? 'num' : CODE_WORDS.has(s) ? 'kw' : 'text';
    out.push([kind, s]);
    last = m.index + s.length;
  }
  if (last < line.length) out.push(['text', line.slice(last)]);
  return out;
}
function codeEditor(T, K, x, y, w, h, o = {}) {
  const t = o.t ?? 0, size = o.size || 40, dark = o.dark !== false, lines = o.lines || [];
  const lh = Math.round(size * 1.55), bar = 76, gutter = Math.round(size * 1.7), padTop = 26;
  const face = { font: F.mono, weight: 500, size };
  const bg = dark ? '#15161A' : CARD, fg = dark ? CODE_TINT.text : CODE_TINT.lightText;
  const tint = kind => kind === 'kw' ? C.red : kind === 'str' ? (dark ? CODE_TINT.str : CODE_TINT.lightStr)
    : kind === 'num' ? (dark ? CODE_TINT.num : CODE_TINT.lightNum) : kind === 'com' ? (dark ? CODE_TINT.com : CODE_TINT.lightCom) : fg;
  uiCard(T, K, x, y, w, h, { r: 26, fill: bg });
  // the title bar: three lights and the file name (texture)
  K.save();
  rr(K, x, y, w, h, 26);
  K.clip();
  K.fillStyle = dark ? '#22232A' : '#F1EFEA';
  K.fillRect(x, y, w, bar);
  [C.red, '#CFCBC2', '#CFCBC2'].forEach((c, i) => circle(K, x + 38 + i * 30, y + bar / 2, 9, c));
  text(K, o.title || 'main.js', x + w / 2, y + bar / 2 + 10, { font: F.mono, weight: 700, size: 28, color: dark ? '#B9B2A8' : '#8a8780', texture: true });
  // the body scrolls so the newest line stays in view
  const bodyTop = y + bar, bodyH = h - bar;
  const rows = Math.max(1, Math.floor((bodyH - padTop * 2) / lh));
  const visible = lines.filter(l => t >= l.t0).length;
  const lastAt = (lines.filter(l => t >= l.t0).slice(-1)[0] || { t0: 0 }).t0;
  const prevRows = Math.max(0, visible - 1 - rows), nowRows = Math.max(0, visible - rows);
  const scroll = lerp(prevRows, nowRows, E.outCubic(clamp((t - lastAt) / 0.35))) * lh;
  clipRect(K, x, bodyTop, w, bodyH);
  const lineY = i => bodyTop + padTop + i * lh + lh / 2 - scroll;
  const x0 = x + gutter + 24;
  // the band behind one line
  if (o.band && o.band.length) {
    const keys = [[-1e9, -1]].concat(o.band);
    const cur = keys.filter(k => t >= k[0]).slice(-1)[0];
    if (cur[1] >= 0) {
      const by = springTo(t, keys.filter(k => k[1] >= 0).map(([at, i]) => [at, lineY(i)]), 2.4, 0.55);
      const grow = clamp(pop(t - keys.filter(k => k[1] >= 0)[0][0], 3, 0.5), 0, 1.1);
      fillRR(K, x + 10, by - lh / 2 + 4, (w - 20) * grow, lh - 8, 12, dark ? 'rgba(242,84,45,0.20)' : accentA(0.16));
      fillRR(K, x + 10, by - lh / 2 + 4, 8, lh - 8, 4, C.red);
    }
  }
  const bandLine = o.band ? (o.band.filter(k => t >= k[0]).slice(-1)[0] || [0, -1])[1] : -1;
  let caret = null;
  lines.forEach((l, i) => {
    if (t < l.t0) return;
    const ly = lineY(i);
    if (ly < bodyTop - lh || ly > bodyTop + bodyH + lh) return;
    const n = l.t1 ? Math.ceil(l.text.length * clamp((t - l.t0) / Math.max(0.05, l.t1 - l.t0))) : l.text.length;
    const shownText = l.text.slice(0, n);
    const appear = E.outCubic(clamp((t - l.t0) / 0.15));
    K.save();
    K.globalAlpha *= appear;
    text(K, String(i + 1), x + gutter, ly + size * 0.36, { font: F.mono, weight: 700, size: Math.round(size * 0.66), color: i === bandLine ? C.red : (dark ? '#5C5852' : '#BDB7AD'), align: 'right', texture: true });
    let cx = x0;
    for (const [kind, s] of codeTokens(shownText)) {
      text(K, s, cx, ly + size * 0.36, { ...face, weight: kind === 'kw' ? 700 : 500, color: tint(kind), align: 'left' });
      cx += measure(K, s, face);
    }
    K.restore();
    if (l.t1 && t < l.t1 + 0.5) caret = [cx + 4, ly + size * 0.36];
  });
  if (o.mark) for (const [at, i, word] of o.mark) {
    const l = lines[i];
    if (!l || t < at) continue;
    const k = l.text.indexOf(word);
    if (k < 0) continue;
    const wx = x0 + measure(K, l.text.slice(0, k), face), ww = measure(K, word, face);
    scribbleCircle(K, wx + ww / 2, lineY(i), ww / 2 + 26, lh * 0.55, P(t, at, 0.35), C.red, 6, i + 3);
  }
  if (caret) caretAt(K, caret[0], caret[1], size * 1.05, t, C.red);
  K.restore();
  return { lineY, x0 };
}

/* ---------- wordStack ---------- */
// lines = [{ text, t, hot, size }]: each line slams in on its word (scale overshoot, a tilt that settles, a puff of tone), the older
// lines ride up and shrink, and only the newest keeps the accent. hot lines sit on an accent block that wipes in left to right.
// o: { x: 540, y: 960 (where the newest line lands), size: 150, gap: 0.92 (line spacing in sizes), shrink: 0.72, max: 4, align }
// → the newest line's centre [x, y]
function wordStack(T, K, t, lines, o = {}) {
  const x = o.x ?? 540, y = o.y ?? 960, size = o.size || 150, shrink = o.shrink ?? 0.72, max = o.max || 4, gap = o.gap ?? 0.92;
  const landed = lines.filter(l => t >= l.t - 0.05);
  if (!landed.length) return null;
  let newestAt = [x, y];
  landed.forEach((l, k) => {
    const behind = landed.length - 1 - k;   // 0 = the newest
    // the line's height above the newest: springs one step up each time a newer line lands
    const ups = landed.slice(k + 1).map(m => [m.t, 1]);
    const lift = ups.reduce((sum, [at]) => sum + clamp(spring(t - at, 2.6, 0.55), 0, 1.2), 0);
    const s = (l.size || size) * Math.pow(shrink, clamp(lift, 0, max));
    const ly = y - ups.reduce((sum, [at], j) => sum + clamp(spring(t - at, 2.6, 0.55), 0, 1.2) * size * gap * Math.pow(shrink, j), 0);
    const fade = clamp(max - lift + 0.5);
    if (fade <= 0) return;
    const age = t - l.t;
    const k1 =age < 0.12 ? lerp(1.7, 1, E.inQuart(clamp(age / 0.12))) : 1 + ring(age - 0.12, 4.5, 9) * 0.06;
    const tilt = (l.tilt ?? (k % 2 ? 2.5 : -2.5)) * (1 - clamp(age / 0.5)) + Math.sin(t * 1.6 + k) * 0.5;
    const sway = idleSway(t, k * 2.3, 0.4);
    const face = { font: F.anton, weight: 400, size: s, ls: -s * 0.01 };
    const str = String(l.text).toUpperCase();
    const tw = measure(K, str, face);
    const fit = Math.min(1, 880 / Math.max(1, tw + (l.hot ? s * 0.5 : 0)));
    const cx = x + sway.dx, cy = ly + sway.dy;
    if (behind === 0) newestAt = [cx, cy];
    if (age >= 0 && age < 0.5) puff(T, cx, cy + s * 0.3, age, s / 160);
    K.save();
    K.globalAlpha *= fade;
    X([T, K], cx, cy, k1 * fit * (age < 0 ? 0 : 1), tilt, () => {
      if (l.hot) {
        const reach = E.outCubic(clamp((age - 0.05) / 0.22));
        const bw = (tw + s * 0.5) * reach, bh = s * 1.05;
        cardShadow(T, -(tw + s * 0.5) / 2, -bh / 2 - s * 0.08, bw, bh, 18);
        fillRR(K, -(tw + s * 0.5) / 2, -bh / 2 - s * 0.08, bw, bh, 18, behind === 0 ? C.red : C.ink);
      }
      const ink = l.hot ? '#FFFFFF' : behind === 0 ? C.ink : '#5E5953';
      text(K, str, 0, s * 0.34, { ...face, color: ink });
    });
    K.restore();
  });
  return newestAt;
}

/* ---------- mapBoard ---------- */
// An invented street map (no real place): blocks, a river, a park, streets in hairlines, panning slowly inside its card.
// o = {
//   t, seed: 4,
//   pins:  [{ id, u, v, label, t }]      u, v = 0..1 across the map; drops in at t with a bounce and a ring, its label pill beside it
//   route: { via: ['a', 'b', 'c'], t0, t1 }   a dashed route draws pin to pin from t0 to t1, then a dot keeps driving it
//   here:  'a'                           a pin that pulses like a radar ("you are here")
//   pan:   true                          the streets drift slowly under the pins (the map's idle life)
// } → { pin(id) [x, y] in scene space }
function mapBoard(T, K, x, y, w, h, t, o = {}) {
  const rnd = rng(o.seed ?? 4);
  const pins = o.pins || [];
  const drift = o.pan === false ? [0, 0] : [Math.sin(t * 0.31) * 26, Math.cos(t * 0.27) * 20];
  const toXY = (u, v) => [x + u * w + drift[0] * 0.4, y + v * h + drift[1] * 0.4];
  uiCard(T, K, x, y, w, h, { r: 30, fill: null });   // no crisp fill: the streets and the river are tone and must show through
  K.save();
  T.save();
  rr(K, x, y, w, h, 30);
  K.clip();
  rr(T, x, y, w, h, 30);
  T.clip();
  // the blocks: a jittered grid of tone rectangles (they print as light engraving), a park, a river
  const cell = 150, ox = x - cell + (drift[0] % cell), oy = y - cell + (drift[1] % cell);
  for (let gy = 0; gy < h / cell + 3; gy++) {
    for (let gx = 0; gx < w / cell + 3; gx++) {
      const r1 = rnd(), r2 = rnd();
      const bx = ox + gx * cell + 14, by = oy + gy * cell + 14, bw = cell - 28 - r1 * 30, bh = cell - 28 - r2 * 30;
      fillRR(T, bx, by, bw, bh, 8, r1 > 0.86 ? C.k45 : C.k20);
    }
  }
  const river = [[x - 40, y + h * 0.72 + drift[1]], [x + w * 0.35, y + h * 0.52 + drift[1]], [x + w * 0.6, y + h * 0.95 + drift[1]], [x + w + 40, y + h * 0.78 + drift[1]]];
  T.save();
  Object.assign(T, { strokeStyle: C.k45, lineWidth: 64, lineCap: 'round' });
  bezPath(T, river);
  T.stroke();
  T.restore();
  // streets: hairlines between the blocks, and two main roads
  K.save();
  Object.assign(K, { strokeStyle: HAIR, lineWidth: 3 });
  for (let gx = 0; gx < w / cell + 3; gx++) line(K, ox + gx * cell, y, ox + gx * cell, y + h, HAIR, 3, 'butt');
  for (let gy = 0; gy < h / cell + 3; gy++) line(K, x, oy + gy * cell, x + w, oy + gy * cell, HAIR, 3, 'butt');
  K.restore();
  // the route: dashed, drawn on pin to pin, then a dot keeps driving it
  const pinAt = id => {
    const p = pins.find(q => q.id === id);
    return p ? toXY(p.u, p.v) : null;
  };
  if (o.route && o.route.via && t >= o.route.t0) {
    const pts = o.route.via.map(pinAt).filter(Boolean);
    const segs = [];
    for (let i = 1; i < pts.length; i++) segs.push(fxBow(pts[i - 1], pts[i], (i % 2 ? 1 : -1) * 70));
    const total = segs.length, p = clamp((t - o.route.t0) / Math.max(0.2, (o.route.t1 ?? o.route.t0 + 1) - o.route.t0)) * total;
    K.save();
    K.setLineDash([22, 16]);
    K.lineDashOffset = -t * 50;
    segs.forEach((P, i) => cable(K, P, clamp(p - i), C.red, 9));
    K.restore();
    if (p >= total) {
      const lap = ((t - (o.route.t1 ?? o.route.t0 + 1)) * 0.35) % 1, seg = Math.min(total - 1, Math.floor(lap * total));
      const q = bez(segs[seg], lap * total - seg);
      circle(K, q[0], q[1], 16, C.ink);
      circle(K, q[0], q[1], 8, '#FFFFFF');
    } else if (p > 0) {
      const seg = Math.min(total - 1, Math.floor(p)), q = bez(segs[seg], clamp(p - seg));
      circle(K, q[0], q[1], 16, C.ink);
    }
  }
  K.restore();
  T.restore();
  // pins and their labels (over the clip, so a label may stick out of the card a little)
  for (const p of pins) {
    if (t < p.t - 0.2) continue;
    const [px, py] = toXY(p.u, p.v), age = t - p.t;
    const fall = age < 0 ? (age / 0.2) * 260 : 0;
    const squash = age >= 0 ? ring(age, 4, 9) * 0.18 : 0;
    if (age >= 0) shock(K, px, py, age, { r: 90, color: C.red, lw: 5, dur: 0.45 });
    if (o.here === p.id && age > 0.3) for (const k of [0, 0.5]) {
      const u = ((t * 0.9 + k) % 1);
      K.save();
      K.globalAlpha *= 1 - u;
      circle(K, px, py, 20 + u * 90, null, C.red, 4);
      K.restore();
    }
    glow(T, px + 10, py + 8, 46, 20, 0.5);
    X([T, K], px, py + fall, 1, 0, () => {
      K.save();
      K.scale(1 + squash, 1 - squash);
      mapPinShape(K);
      K.restore();
    });
    if (p.label && age > 0.05) {
      const grown = clamp(pop(age - 0.08, 3, 0.5), 0, 1.15);
      const face = { font: F.voice, weight: 500, size: 46, ls: 1 };
      const label = String(p.label).toUpperCase(), lw = measure(K, label, face) + 44;
      const side = px + 40 + lw > x + w + 30 ? -1 : 1;
      X([T, K], px + side * (40 + lw / 2), py - 70, grown, side * -2, () => {
        cardShadow(T, -lw / 2, -36, lw, 72, 36, 0.5);
        fillRR(K, -lw / 2, -36, lw, 72, 36, p.id === o.here ? C.red : C.ink);
        text(K, label, 0, 16, { ...face, color: '#FFFFFF' });
      });
    }
  }
  return { pin: pinAt };
}
// a map pin with its point at (0, 0)
function mapPinShape(K) {
  K.beginPath();
  K.moveTo(0, 0);
  K.bezierCurveTo(-14, -26, -34, -46, -34, -70);
  K.arc(0, -70, 34, Math.PI, 0);
  K.bezierCurveTo(34, -46, 14, -26, 0, 0);
  K.closePath();
  K.fillStyle = C.red;
  K.fill();
  Object.assign(K, { strokeStyle: C.ink, lineWidth: 4, lineJoin: 'round' });
  K.stroke();
  circle(K, 0, -70, 12, '#FFFFFF', C.ink, 3);
}
