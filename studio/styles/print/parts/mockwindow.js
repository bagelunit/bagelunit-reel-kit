/* BagelUnit Reel Kit print · mockwindow
   An AI chat window drawn from code: a title bar, a conversation that builds on the voice's words, and a composer at the bottom.
   It is generic on purpose (a spark glyph and the words you give it; no real product's name, logo or colours), so one part dresses
   as any assistant. Everything is a pure function of the reel time t, and nothing in it ever holds still: the spinner turns, the
   caret blinks, the send button breathes, and the conversation scrolls up as it grows.

   aiWindow(T, K, x, y, w, h, o) draws the window with its top-left at (x, y). Wrap it in X([T, K], ...) to move or scale it.
   o = {
     t,                       reel time (required)
     title: 'assistant',      the title in the bar
     model: 'Model 1',        the chip in the composer
     placeholder: 'Reply…',   the composer's empty text
     steps: [ ... ]           what happens, in order (each starts at a time you take from the voice, e.g. wordAt('duel'))
   }
   steps (every one has t0, the second it appears):
     { kind: 'user',   t0, t1, text }   typed into the composer from t0 to t1, sent at t1, and it lands as a message
     { kind: 'status', t0, t1, text }   a line with a spinner that turns into a tick at t1 ("Working")
     { kind: 'tool',   t0, t1, text }   a chip with a spinner then a tick ("Using the duel skill")
     { kind: 'answer', t0, t1, text }   text that streams in from t0 to t1
     { kind: 'card',   t0, label, text, h }   a result card that pops in (label in mono, text big; h = height, default fits the text)
   Returns { body: {x, y, w, h} } (the conversation area). */

const MW = { grey: '#8a8780', chip: '#F1EFEA', bubble: '#ECE9E2', bar: 84, composer: 230, pad: 30, gap: 22 };

// greedy word wrap of str into lines no wider than maxW
const mwWrap = (K, str, maxW, o) => {
  const lines = [];
  let cur = '';
  for (const word of String(str).split(/\s+/)) {
    const next = cur ? cur + ' ' + word : word;
    if (cur && measure(K, next, o) > maxW) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
};
// a turning arc (idle life): angle comes from the clock, so the picture never holds still
const mwSpinner = (K, cx, cy, r, t, col) => {
  K.save();
  K.lineWidth = Math.max(3, r * 0.28);
  K.lineCap = 'round';
  K.strokeStyle = col;
  K.beginPath();
  K.arc(cx, cy, r, t * 7, t * 7 + Math.PI * 1.5);
  K.stroke();
  K.restore();
};
// the rising pop of a new item: 0..1 alpha and a scale with a little overshoot
const mwPop = (t, t0) => {
  const dt = t - t0;
  return { a: clamp(dt / 0.12), s: dt < 0 ? 0.9 : 0.9 + 0.1 * pop(dt, 2.6, 0.42), dy: (1 - E.outCubic(clamp(dt / 0.25))) * 26 };
};

// each step's size and look, from its own text (so the layout never jumps while text streams in)
const mwMeasure = (K, step, innerW) => {
  const body = { font: F.grot, weight: 500, size: 44 };
  if (step.kind === 'user') {
    const lines = mwWrap(K, step.text, innerW * 0.74 - 48, body);
    const w = Math.min(innerW * 0.74, Math.max(...lines.map(l => measure(K, l, body))) + 48);
    return { h: lines.length * 60 + 44, lines, w };
  }
  if (step.kind === 'answer') {
    const lines = mwWrap(K, step.text, innerW, body);
    return { h: lines.length * 62 + 10, lines };
  }
  if (step.kind === 'card') {
    const lines = mwWrap(K, step.text, innerW - 56, { font: F.grot, weight: 600, size: 46 });
    return { h: step.h || 104 + lines.length * 62 + 34, lines };
  }
  return { h: step.kind === 'tool' ? 84 : 64 };
};

const aiWindow = (T, K, x, y, w, h, o) => {
  const t = o.t, steps = o.steps || [], inner = w - MW.pad * 2;
  const accent = C.red;
  const bob = o.float === false ? 0 : Math.sin(t * 2.2) * 7 + Math.sin(t * 0.9) * 4;   // the window floats, so it is never a still frame
  T.save(); K.save();
  T.translate(0, bob); K.translate(0, bob);
  uiCard(T, K, x, y, w, h, { r: 30 });

  // title bar (its small text is chrome: the text check does not judge it)
  window.__ontextKind = 'chrome';
  K.save();
  rr(K, x, y, w, h, 30);
  K.clip();
  K.fillStyle = MW.chip;
  K.fillRect(x, y, w, MW.bar);
  ['red', 'grey', 'grey'].forEach((c, i) => circle(K, x + 36 + i * 26, y + MW.bar / 2, 8, c === 'red' ? accent : '#CFCBC2'));
  sparkle4(K, x + w / 2 - measure(K, o.title || 'assistant', { font: F.grot, weight: 700, size: 30 }) / 2 - 28, y + MW.bar / 2, 13 + Math.sin(t * 4) * 1.5, accent);   // the spark breathes
  text(K, o.title || 'assistant', x + w / 2, y + MW.bar / 2 + 10, { font: F.grot, weight: 700, size: 30, color: C.ink });
  line(K, x, y + MW.bar, x + w, y + MW.bar, HAIR, 2, 'butt');
  window.__ontextKind = null;

  // the conversation: items stack from the top and scroll up as they grow
  const body = { x, y: y + MW.bar, w, h: h - MW.bar - MW.composer };
  const items = steps.map(s => ({ s, m: mwMeasure(K, s, inner) }));
  const shown = items.filter(it => t >= (it.s.kind === 'user' ? it.s.t1 + 0.12 : it.s.t0));
  let total = MW.pad, prev = 0, cur = 0, arriveLast = 0;
  for (const it of shown) {
    total += it.m.h + MW.gap;
    prev = cur;
    cur = Math.max(0, total - body.h + MW.pad);
    arriveLast = it.s.kind === 'user' ? it.s.t1 + 0.12 : it.s.t0;
  }
  const scroll = prev + (cur - prev) * E.outCubic(clamp((t - arriveLast) / 0.5));   // a new item eases the list up
  K.save();
  clipRect(K, body.x, body.y, body.w, body.h);
  let cy = body.y + MW.pad - scroll;
  for (const it of shown) {
    const { s, m } = it, arrive = s.kind === 'user' ? s.t1 + 0.12 : s.t0, p = mwPop(t, arrive), ix = x + MW.pad;
    K.save();
    K.globalAlpha = p.a;
    K.translate(0, p.dy);
    if (s.kind === 'user') {
      const bx = x + w - MW.pad - m.w;
      fillRR(K, bx, cy, m.w, m.h, 26, MW.bubble);
      m.lines.forEach((l, i) => text(K, l, bx + 24, cy + 24 + 60 * i + 42, { font: F.grot, weight: 500, size: 44, color: C.ink, align: 'left' }));
    } else if (s.kind === 'status' || s.kind === 'tool') {
      const done = t >= s.t1, tool = s.kind === 'tool', rowH = tool ? 80 : 56;
      if (tool) {
        const tw = measure(K, s.text, { font: F.mono, weight: 500, size: 38 }) + 120;
        fillRR(K, ix, cy, tw, rowH, 16, MW.chip);
        strokeRR(K, ix, cy, tw, rowH, 16, 'rgba(17,17,17,0.14)', 2);
        text(K, s.text, ix + 24, cy + rowH / 2 + 13, { font: F.mono, weight: 500, size: 38, color: C.ink, align: 'left' });
        if (done) check(K, ix + tw - 32, cy + rowH / 2, 20, E.outCubic(clamp((t - s.t1) / 0.2)), accent, 4);
        else mwSpinner(K, ix + tw - 32, cy + rowH / 2, 10, t, accent);
      } else {
        if (done) check(K, ix + 14, cy + rowH / 2, 20, E.outCubic(clamp((t - s.t1) / 0.2)), accent, 4);
        else mwSpinner(K, ix + 14, cy + rowH / 2, 10, t, accent);
        text(K, s.text, ix + 48, cy + rowH / 2 + 14, { font: F.grot, weight: 600, size: 40, color: MW.grey, align: 'left' });
      }
    } else if (s.kind === 'answer') {
      const n = Math.ceil(s.text.length * clamp((t - s.t0) / Math.max(0.01, s.t1 - s.t0)));
      let used = 0, endX = ix, endY = cy + 46;
      m.lines.forEach((l, i) => {
        const part = l.slice(0, Math.max(0, n - used));
        used += l.length + 1;
        if (!part) return;
        text(K, part, ix, cy + 46 + 62 * i, { font: F.grot, weight: 500, size: 44, color: C.ink, align: 'left' });
        endX = ix + measure(K, part, { font: F.grot, weight: 500, size: 44 });
        endY = cy + 46 + 62 * i;
      });
      if (t < s.t1 + 0.4) caretAt(K, endX, endY, 42, t, accent);
    } else if (s.kind === 'card') {
      K.translate(x + w / 2, cy + m.h / 2);
      K.scale(p.s, p.s);
      K.translate(-(x + w / 2), -(cy + m.h / 2));
      uiCard(T, K, ix, cy, inner, m.h, { r: 24, shadow: 0 });
      fillRR(K, ix, cy + 22, 8, m.h - 44, 4, accent);
      text(K, String(s.label || '').toUpperCase(), ix + 36, cy + 62, { font: F.mono, weight: 700, size: 36, color: MW.grey, align: 'left', ls: 2 });
      m.lines.forEach((l, i) => text(K, l, ix + 36, cy + 134 + 62 * i, { font: F.grot, weight: 600, size: 46, color: C.ink, align: 'left' }));
    }
    K.restore();
    cy += m.h + MW.gap;
  }
  K.restore();

  // the composer: typed text, a model chip and a send button that breathes
  const cx = x + MW.pad, cw = w - MW.pad * 2, cyy = y + h - MW.composer + 14, ch = MW.composer - 40;
  fillRR(K, cx, cyy, cw, ch, 28, '#FFFFFF');
  strokeRR(K, cx, cyy, cw, ch, 28, 'rgba(17,17,17,0.22)', 2.5);
  const typing = steps.find(s => s.kind === 'user' && t >= s.t0 && t < s.t1 + 0.12);
  let sendT = -1;
  steps.forEach(s => { if (s.kind === 'user' && t >= s.t1) sendT = Math.max(sendT, s.t1); });
  if (typing) {
    const n = Math.ceil(typing.text.length * clamp((t - typing.t0) / Math.max(0.01, typing.t1 - typing.t0)));
    const shownText = typing.text.slice(0, n);
    const face = { font: F.grot, weight: 500, size: 42 };
    const ls = mwWrap(K, shownText, cw - 90, face), last = ls[ls.length - 1] || '';
    const rows = ls.slice(-2);
    rows.forEach((l, i) => text(K, l, cx + 28, cyy + (rows.length === 1 ? 62 : 48 + 52 * i), { ...face, color: C.ink, align: 'left' }));
    caretAt(K, cx + 28 + measure(K, last, face), cyy + (rows.length === 1 ? 62 : 48 + 52 * (rows.length - 1)), 46, t, accent);
  } else {
    text(K, o.placeholder || 'Reply…', cx + 44, cyy + 62, { font: F.grot, weight: 500, size: 42, color: '#A9A59C', align: 'left' });
    caretAt(K, cx + 22, cyy + 62, 46, t, accent);
  }
  window.__ontextKind = 'chrome';
  const chip = o.model || 'Model 1', chipW = measure(K, chip, { font: F.mono, weight: 500, size: 24 }) + 40;
  fillRR(K, cx + 24, cyy + ch - 54, 52, 38, 19, MW.chip);
  text(K, '+', cx + 50, cyy + ch - 25, { font: F.grot, weight: 700, size: 30, color: MW.grey });
  fillRR(K, cx + cw - 84 - chipW - 14, cyy + ch - 54, chipW, 38, 19, MW.chip);
  text(K, chip, cx + cw - 84 - chipW / 2 - 14, cyy + ch - 25, { font: F.mono, weight: 500, size: 24, color: MW.grey });
  window.__ontextKind = null;
  const bx = cx + cw - 46, by = cyy + ch - 36, press = sendT >= 0 ? clamp(1 - (t - sendT) / 0.2) : 0;
  const breathe = 0.18 + 0.12 * Math.sin(t * 5);
  circle(K, bx, by, 27 + 5 * breathe * 4, `rgba(${[16, 8, 0].map(sh => parseInt(String(accent).slice(1), 16) >> sh & 255).join(',')},${breathe})`);
  circle(K, bx, by, 24 - press * 3, accent);
  line(K, bx, by + 8, bx, by - 8, '#fff', 4, 'round');
  line(K, bx - 8, by - 1, bx, by - 9, '#fff', 4, 'round');
  line(K, bx + 8, by - 1, bx, by - 9, '#fff', 4, 'round');
  K.restore();
  strokeRR(K, x, y, w, h, 30, C.ink, 3);
  T.restore(); K.restore();
  return { body };
};

// a full-frame backdrop that never holds still (draw it in a scene's back(T, K, t)). It is drawn on the TONE layer, so it prints as
// engraved line shading on the real paper (grain, fibre and the corner bloom stay), like everything else in the print look.
//   ambientBackdrop(T, K, t, o)      (the older ambientBackdrop(K, t, o) still works and draws the same thing)
// o: { kind: 'stripes' | 'grid' | 'dots' | 'rings', tone: a tone grey (C.k20 stripes, C.k30 grid, dots and rings; the
//      shader prints nothing much lighter than C.k20, darker = heavier lines), speed: px per second
//      (default 70), width: stripe width / grid cell / dot spacing, angle: degrees (stripes), x, y: the rings' centre }
// Keep it faint: it is there so the motion check never sees a still frame and the eye feels a live page, not to be looked at.
const ambientBackdrop = (a, b, c, d) => {
  const oldForm = typeof b === 'number';
  const tone = oldForm ? T : a, t = oldForm ? b : c, o = (oldForm ? c : d) || {};
  const kind = o.kind || 'stripes', speed = o.speed ?? 70, ink = o.tone || ({ stripes: C.k20, grid: C.k30, dots: C.k30, rings: C.k30 })[kind] || C.k20;   // (the older o.ink, a crisp-layer colour, is ignored)
  tone.save();
  tone.fillStyle = ink;
  tone.strokeStyle = ink;
  if (kind === 'stripes') {
    const width = o.width || 130, ang = (o.angle ?? -18) * Math.PI / 180;
    tone.translate(W / 2, H / 2);
    tone.rotate(ang);
    const span = Math.hypot(W, H), off = (t * speed) % (width * 2);
    for (let sx = -span - width * 2; sx < span + width * 2; sx += width * 2) tone.fillRect(sx + off, -span, width, span * 2);
  } else if (kind === 'grid') {
    // graph paper that slides up and a little sideways: one thin rule every cell, a heavier one every fourth
    const cell = o.width || 96, ox = (t * speed * 0.35) % cell, oy = (t * speed) % cell;
    for (let x = -cell + ox, i = 0; x < W + cell; x += cell, i++) tone.fillRect(x, 0, i % 4 ? 4 : 8, H);
    for (let y = -oy, j = 0; y < H + cell; y += cell, j++) tone.fillRect(0, y, W, j % 4 ? 4 : 8);
  } else if (kind === 'dots') {
    // a field of dots drifting on a slow diagonal, each breathing a little out of step with its neighbours
    const gap = o.width || 90;
    const ox = (t * speed * 0.6) % gap, oy = (t * speed * 0.3) % gap;
    for (let y = -gap; y < H + gap; y += gap) {
      for (let x = -gap; x < W + gap; x += gap) {
        const r = 7 + 3 * Math.sin(t * 2 + x * 0.013 + y * 0.021);
        tone.beginPath();
        tone.arc(x + ox, y + oy, r, 0, TAU);
        tone.fill();
      }
    }
  } else if (kind === 'rings') {
    // rings that keep growing out of one point (a radar or a ripple behind the hero)
    const gap = o.width || 150, cx = o.x ?? W / 2, cy = o.y ?? H * 0.45, grow = (t * speed) % gap;
    tone.lineWidth = 10;
    for (let r = grow; r < Math.hypot(W, H); r += gap) {
      tone.beginPath();
      tone.arc(cx, cy, r, 0, TAU);
      tone.stroke();
    }
  }
  tone.restore();
};
