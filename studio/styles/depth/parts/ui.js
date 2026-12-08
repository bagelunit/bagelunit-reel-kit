// UI painters for live screens: app windows, a feed, a chat, a terminal, a code editor, bar and line charts, stat cards,
// toasts, a cursor, a progress bar, plus a floating glass panel to show any of them in 3D. Shots reach them as k.ui.
//
// Every painter draws on a screen's 2D canvas (the g that screen.draw / k.ui.paint hands you) and is a pure function of
// t and the cue times you pass in: no clock, no randomness, so frames render in any order. Times are absolute reel
// seconds (pass shot.at('word')). Type sizes default to what reads on a phone when the screen fills the frame width
// (body 44 px, titles 56 px, big numbers 96 px on a 900 px wide canvas); a smaller screen in a wide view needs bigger type.
//
//   const scr = shot.set.screen;                                    // or k.ui.panel(shot.root, { w: 1.2, h: 1.6 }).screen
//   k.ui.paint(scr, t, (g, w, h) => {                               // repaints once per frame, only when t moved
//     const r = k.ui.window(g, w, h, { title: 'Orders', dark: true });
//     k.ui.feed(g, r, [{ title: 'Ana', sub: '6 sourdough', at: S.tA }, { title: 'Cafe 12', sub: '30 croissants', at: S.tB }], t, { dark: true });
//   });
import * as THREE from 'three';
import { clamp, ease, settle, lerp, TAU } from '../runtime/maths.js';
import { fonts, screen as liveScreen, box, sheet, put, group, lit, paint as material, tex } from './kit3d.js';

const THEMES = {
  light: { bg: '#f7f2e8', panel: '#ffffff', head: '#ffffff', line: '#e4dccd', ink: '#1b1a20', soft: '#6f6a62', track: '#ebe4d6', bubble: '#ffffff', mine: null, code: '#fbf8f1' },
  dark: { bg: '#11141b', panel: '#1b2130', head: '#1a1e28', line: '#2c3344', ink: '#eef1f5', soft: '#9aa3b2', track: '#252c3b', bubble: '#242b3b', mine: null, code: '#0d1117' },
};
const SYNTAX = {
  dark: { kw: '#ff7b72', str: '#a5d6ff', num: '#79c0ff', com: '#8b949e', fn: '#d2a8ff', txt: '#e6edf3', gutter: '#56606e' },
  light: { kw: '#b3261e', str: '#0b6e99', num: '#7a4ec4', com: '#8a847a', fn: '#6b3fb0', txt: '#1b1a20', gutter: '#a59f94' },
};
const KW = new Set('const let var function return if else for while await async import export from new class def print true false null None True False in of yield await try catch elif self this lambda with as fn pub use mut match'.split(' '));

export function makeUi(swatch = {}) {
  const ACC = () => swatch.accent || '#D9653B';
  const GOOD = () => swatch.good || '#2f8f5a';
  const pal = (o) => ({ ...THEMES[o.dark ? 'dark' : 'light'] });
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)); };
  const font = (g, size, weight = 800, face = 'sans') => { g.font = `${weight} ${size}px ${fonts[face] || face}`; };
  const R = (r, w, h) => r || { x: 0, y: 0, w, h };

  // the longest prefix of words that fits maxW, line by line
  function wrap(g, text, maxW) {
    const out = []; let cur = '';
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && g.measureText(next).width > maxW) { out.push(cur); cur = word; } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  }
  // set a font that fits maxW, shrinking from size (never below min); returns the size used
  function fit(g, text, maxW, size, weight = 800, face = 'sans', min = 28) {
    let s = size; font(g, s, weight, face);
    while (s > min && g.measureText(text).width > maxW) { s -= 2; font(g, s, weight, face); }
    return s;
  }
  // a number that rolls from `from` to `to` across dur seconds from `at`
  const count = (t, at, to, dur = 1, from = 0) => Math.round(lerp(from, to, ease.out((t - at) / dur)));
  // repaint a screen at most once per frame: k.ui.paint(scr, t, (g, w, h) => ...)
  function paint(scr, t, fn, fps = 30) { const key = Math.round(t * fps); if (scr._uiKey === key) return; scr._uiKey = key; scr.draw(fn); }

  // an app window: background, a header bar with three dots and a title, an optional LIVE pill. Returns the content rect.
  function window(g, w, h, o = {}) {
    const p = pal(o), head = o.head ?? 112;
    g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
    g.fillStyle = p.head; g.fillRect(0, 0, w, head); g.fillStyle = p.line; g.fillRect(0, head - 3, w, 3);
    if (o.dots !== false) [['#ff5f56', 0], ['#ffbd2e', 1], ['#27c93f', 2]].forEach(([c, i]) => { g.fillStyle = c; g.beginPath(); g.arc(38 + i * 34, head / 2, 11, 0, TAU); g.fill(); });
    const tx = o.dots === false ? 36 : 148;
    if (o.title) { g.fillStyle = p.ink; fit(g, o.title, w - tx - (o.live != null ? 230 : 40), o.titleSize || 52); g.textBaseline = 'middle'; g.fillText(o.title, tx, head / 2 + 2); g.textBaseline = 'alphabetic'; }
    if (o.live != null) {                                       // o.live = the time the LIVE pill starts pulsing (or false)
      const on = o.live !== false && o.t >= o.live, k = on ? 0.75 + 0.25 * Math.sin((o.t || 0) * 9) : 0;
      g.fillStyle = on ? `rgba(217,52,43,${k})` : p.line; rr(g, w - 210, head / 2 - 30, 180, 60, 30); g.fill();
      g.fillStyle = '#ffffff'; font(g, 36); g.textBaseline = 'middle'; g.fillText('● LIVE', w - 192, head / 2 + 2); g.textBaseline = 'alphabetic';
    }
    return { x: 28, y: head + 24, w: w - 56, h: h - head - 48 };
  }

  // a stack of cards (orders, leads, alerts) where each lands on its `at`, newest on top; older ones slide down and stay.
  // items: [{ title, sub, at, color, tag }]
  function feed(g, r0, items, t, o = {}) {
    const p = pal(o), r = r0, size = o.size || 46, rowH = o.rowH || Math.round(size * 2.6), gap = 18;
    const live = items.filter((it) => t >= it.at - 0.25);
    live.slice().reverse().forEach((it, i) => {
      const v = clamp((t - it.at + 0.25) / 0.3), newest = i === 0;
      let y = r.y + i * (rowH + gap) - (newest ? (1 - ease.out(v)) * 60 : 0);
      if (!newest) { const nv = clamp((t - live.at(-1).at + 0.25) / 0.3); y -= (1 - ease.out(nv)) * (rowH + gap); }
      if (y > r.y + r.h - rowH * 0.5) return;
      g.globalAlpha = newest ? v : 1;
      g.fillStyle = newest && o.flash !== false ? blendHex(p.panel, it.color || ACC(), 0.12) : p.panel; rr(g, r.x, y, r.w, rowH, 18); g.fill();
      g.strokeStyle = newest ? it.color || ACC() : p.line; g.lineWidth = newest ? 5 : 3; g.stroke();
      g.fillStyle = it.color || ACC(); rr(g, r.x, y, 14, rowH, 7); g.fill();
      g.fillStyle = p.ink; fit(g, it.title, r.w - 80 - (it.tag ? 200 : 0), size); g.fillText(it.title, r.x + 40, y + rowH * 0.44);
      if (it.sub) { g.fillStyle = o.subColor || p.soft; fit(g, it.sub, r.w - 80, Math.round(size * 0.8), 700, 'mono'); g.fillText(it.sub, r.x + 40, y + rowH * 0.82); }
      if (it.tag) { font(g, 36); const tw = g.measureText(it.tag).width + 36; g.fillStyle = it.color || ACC(); rr(g, r.x + r.w - tw - 22, y + 22, tw, 56, 28); g.fill(); g.fillStyle = '#ffffff'; g.fillText(it.tag, r.x + r.w - tw - 4, y + 63); }
      g.globalAlpha = 1;
    });
  }

  // a chat: bubbles in order, each lands on its `at`. from: 'me' (right, accent) or 'them' (left). 'them' bubbles show
  // typing dots for `think` seconds first (default 0.6) and then their words appear one by one over `typeFor` (default 0.5).
  // The thread scrolls up when it overflows. msgs: [{ from, text, at, think, typeFor, name }]
  function chat(g, r, msgs, t, o = {}) {
    const p = pal(o), size = o.size || 44, pad = 26, maxW = r.w * 0.78, lh = size * 1.25, gap = 22;
    font(g, size, 700);
    const laid = msgs.map((m) => { const lines = wrap(g, m.text, maxW - pad * 2); const bw = Math.min(maxW, Math.max(...lines.map((l) => g.measureText(l).width)) + pad * 2); return { m, lines, bw, bh: lines.length * lh + pad * 1.6 }; });
    const shown = laid.filter((L) => t >= L.m.at - (L.m.from === 'me' ? 0 : L.m.think ?? 0.6));
    const total = shown.reduce((n, L) => n + L.bh + gap, 0);
    const scrollTo = Math.max(0, total - r.h), last = shown.at(-1);
    const scroll = last ? lerp(Math.max(0, total - last.bh - gap - r.h), scrollTo, ease.out((t - last.m.at + (last.m.from === 'me' ? 0 : last.m.think ?? 0.6)) / 0.35)) : 0;
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
    let y = r.y - scroll;
    for (const L of shown) {
      const { m } = L, me = m.from === 'me', v = clamp((t - m.at) / 0.25), x = me ? r.x + r.w - L.bw : r.x;
      const thinking = !me && t < m.at, typed = me ? L.lines.join(' ').split(' ').length : Math.ceil(clamp((t - m.at) / (m.typeFor ?? 0.5)) * L.lines.join(' ').split(' ').length);
      const bw = thinking ? 170 : L.bw, bh = thinking ? lh + pad * 1.6 : L.bh, s = thinking ? 1 : 0.85 + 0.15 * settle(t - m.at, 3, 0.55);
      g.save(); g.translate(me ? x + bw : x, y + bh); g.scale(s, s); g.translate(me ? -bw : 0, -bh); g.globalAlpha = me ? v : 1;
      g.fillStyle = me ? o.mine || ACC() : p.bubble; rr(g, 0, 0, bw, bh, 30); g.fill();
      if (!me) { g.strokeStyle = p.line; g.lineWidth = 3; g.stroke(); }
      if (thinking) { for (let i = 0; i < 3; i++) { g.fillStyle = p.soft; g.globalAlpha = 0.4 + 0.6 * Math.max(0, Math.sin(t * 8 - i * 0.9)); g.beginPath(); g.arc(52 + i * 34, bh / 2, 11, 0, TAU); g.fill(); } g.globalAlpha = 1; }
      else {
        g.fillStyle = me ? '#ffffff' : p.ink; font(g, size, 700); let left = typed;
        L.lines.forEach((line, i) => { const ws = line.split(' '), n = Math.min(ws.length, left); left -= n; if (n > 0) g.fillText(ws.slice(0, n).join(' '), pad, pad * 0.8 + size * 0.92 + i * lh); });
      }
      g.restore(); g.globalAlpha = 1;
      y += bh + gap;
    }
    g.restore();
  }

  // a terminal: lines in order, each starting at its `at`. kind 'cmd' types itself at cps chars a second after a prompt;
  // 'out' / 'ok' / 'err' / 'dim' pop in whole. The view scrolls when it overflows; the caret blinks on the last line.
  function terminal(g, r, lines, t, o = {}) {
    const size = o.size || 40, lh = size * 1.45, cps = o.cps || 28, prompt = o.prompt ?? '$', col = { cmd: '#e6edf3', out: '#c9d1d9', ok: '#3fb950', err: '#ff7b72', dim: '#8b949e', warn: '#e3b341' };
    if (o.bg !== false) { g.fillStyle = o.bg || '#0d1117'; rr(g, r.x, r.y, r.w, r.h, 18); g.fill(); }
    const shown = lines.filter((L) => t >= L.at);
    const fitRows = Math.floor((r.h - 40) / lh), over = Math.max(0, shown.length - fitRows);
    const prevOver = Math.max(0, shown.length - 1 - fitRows), sc = shown.length ? lerp(prevOver, over, ease.out((t - shown.at(-1).at) / 0.2)) : 0;
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); font(g, size, 700, 'mono');
    shown.forEach((L, i) => {
      const y = r.y + 30 + size + (i - sc) * lh, kind = L.kind || 'out';
      let x = r.x + 28, text = L.text;
      if (kind === 'cmd') { g.fillStyle = ACC(); g.fillText(prompt, x, y); x += g.measureText(prompt + ' ').width; text = text.slice(0, clamp(Math.floor((t - L.at) * cps), 0, text.length)); }
      g.fillStyle = col[kind] || col.out; g.fillText(text, x, y);
      if (i === shown.length - 1 && (kind !== 'cmd' || text.length < L.text.length || Math.floor(t * 3) % 2 === 0)) { g.fillStyle = '#e6edf3'; g.fillRect(x + g.measureText(text).width + 6, y - size * 0.82, size * 0.5, size * 0.98); }
    });
    g.restore();
  }

  // a code editor: src (a string, lines split on \n) types itself in from `at` at cps chars a second (cps 0: all shown);
  // line numbers, plain syntax colours, and mark: [{ line, at, color }] lights a line (1-based) from its time on.
  function code(g, r, src, t, o = {}) {
    const p = pal({ dark: o.dark !== false }), S = SYNTAX[o.dark === false ? 'light' : 'dark'], size = o.size || 38, lh = size * 1.5, cps = o.cps ?? 40;
    const lines = String(src).replace(/\t/g, '  ').split('\n'), gut = o.gutter === false ? 24 : size * 2.1;
    g.fillStyle = o.bg || p.code; rr(g, r.x, r.y, r.w, r.h, 18); g.fill();
    let left = cps ? Math.max(0, Math.floor((t - (o.at ?? -1e9)) * cps)) : Infinity;
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); font(g, size, 600, 'mono');
    lines.forEach((line, i) => {
      const y = r.y + 28 + size + i * lh; if (y > r.y + r.h) return;
      for (const m of o.mark || []) if (m.line === i + 1 && t >= m.at) { const a = clamp((t - m.at) / 0.2); g.fillStyle = hexA(m.color || ACC(), 0.22 * a); g.fillRect(r.x, y - size * 1.05, r.w, lh); g.fillStyle = hexA(m.color || ACC(), a); g.fillRect(r.x, y - size * 1.05, 8, lh); }
      if (o.gutter !== false) { g.fillStyle = S.gutter; g.textAlign = 'right'; g.fillText(String(i + 1), r.x + gut - 20, y); g.textAlign = 'left'; }
      if (left <= 0) return;
      const vis = line.slice(0, left); left -= line.length + 1;
      let x = r.x + gut;
      for (const [s, kind] of tokens(vis)) { g.fillStyle = S[kind] || S.txt; g.fillText(s, x, y); x += g.measureText(s).width; }
      if (left <= 0 && cps && Math.floor(t * 3) % 2 === 0) { g.fillStyle = S.txt; g.fillRect(x + 3, y - size * 0.85, size * 0.12, size * 1.05); }
    });
    g.restore();
  }

  // horizontal bars that grow on cue and count up: rows [[label, value, color]]; the label sits inside the bar in white,
  // the number at the right. o: at, stagger (s between rows), dur, max, unit, size, dark, hot (index of the row to flash)
  function bars(g, r, rows, t, o = {}) {
    const p = pal(o), n = rows.length, gap = o.gap ?? 22, bh = (r.h - gap * (n - 1)) / n, size = o.size || Math.min(48, bh * 0.42), max = o.max || Math.max(...rows.map((x) => x[1])) * 1.08;
    const COLS = o.colors || [ACC(), swatch.support || '#2F6F8E', '#E3A21A', '#2F8F83', '#6B5BB8'];
    rows.forEach(([label, val, c], i) => {
      const y = r.y + i * (bh + gap), u = ease.out((t - (o.at ?? 0) - i * (o.stagger ?? 0.12)) / (o.dur ?? 0.9)), v = val * u, col = c || COLS[i % COLS.length];
      g.fillStyle = p.track; rr(g, r.x, y, r.w, bh, 16); g.fill();
      const bw = Math.max(bh * 0.5, (r.w - 190) * Math.min(1, v / max));
      g.fillStyle = col; rr(g, r.x, y, bw, bh, 16); g.fill();
      if (o.hot === i && t > (o.hotAt ?? 1e9)) { g.strokeStyle = p.ink; g.lineWidth = 6; rr(g, r.x - 3, y - 3, bw + 6, bh + 6, 18); g.stroke(); }
      // the label in ink over the track and in white over the bar (two-tone), so a short bar never hides it
      fit(g, label, r.w - 230, size); const ly = y + bh / 2 + size * 0.36;
      g.fillStyle = p.ink; g.fillText(label, r.x + 26, ly);
      g.save(); rr(g, r.x, y, bw, bh, 16); g.clip(); g.fillStyle = '#ffffff'; g.fillText(label, r.x + 26, ly); g.restore();
      g.fillStyle = p.ink; font(g, Math.round(size * 1.5), 800, 'serif'); g.textAlign = 'right';
      g.fillText(fmt(v, val, o.unit), r.x + r.w - 16, y + bh / 2 + size * 0.52); g.textAlign = 'left';
    });
  }

  // a line chart that draws itself: values (any numbers), area under it, a head dot and its value tag. o: at, dur, color,
  // min, max, labels (x labels, as many as values or fewer), grid (true), size, dark, unit
  function line(g, r, values, t, o = {}) {
    const p = pal(o), col = o.color || ACC(), n = values.length, lo = o.min ?? Math.min(0, ...values), hi = o.max ?? Math.max(...values) * 1.1, size = o.size || 36;
    const pad = o.labels ? size * 1.8 : 10, X = (i) => r.x + 10 + (i / (n - 1)) * (r.w - 20), Y = (v) => r.y + r.h - pad - ((v - lo) / (hi - lo)) * (r.h - pad - 20);
    if (o.grid !== false) { g.strokeStyle = p.line; g.lineWidth = 3; for (let k = 0; k <= 3; k++) { const y = r.y + 20 + (k / 3) * (r.h - pad - 20); g.beginPath(); g.moveTo(r.x, y); g.lineTo(r.x + r.w, y); g.stroke(); } }
    if (o.labels) { g.fillStyle = p.soft; font(g, size, 700); g.textAlign = 'center'; o.labels.forEach((L, i) => { const j = o.labels.length === 1 ? 0 : (i / (o.labels.length - 1)) * (n - 1); g.fillText(L, X(j), r.y + r.h - 6); }); g.textAlign = 'left'; }
    const u = ease.both((t - (o.at ?? 0)) / (o.dur ?? 1.4)) * (n - 1); if (u <= 0) return;
    const pts = []; for (let i = 0; i <= Math.floor(u); i++) pts.push([X(i), Y(values[i])]);
    const f = u - Math.floor(u), j = Math.floor(u); if (f > 0 && j + 1 < n) pts.push([lerp(X(j), X(j + 1), f), lerp(Y(values[j]), Y(values[j + 1]), f)]);
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineTo(pts.at(-1)[0], r.y + r.h - pad); g.lineTo(pts[0][0], r.y + r.h - pad); g.closePath();
    g.fillStyle = hexA(col, 0.18); g.fill();
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = col; g.lineWidth = o.width || 10; g.lineJoin = g.lineCap = 'round'; g.stroke();
    const [hx, hy] = pts.at(-1), val = j + 1 < n ? lerp(values[j], values[j + 1], f) : values[n - 1];
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(hx, hy, 18, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(hx, hy, 11, 0, TAU); g.fill();
    if (o.tag !== false) { const s = fmt(val, values[n - 1], o.unit); font(g, Math.round(size * 1.25)); const tw = g.measureText(s).width + 30, tx = clamp(hx - tw / 2, r.x, r.x + r.w - tw), ty = Math.max(r.y, hy - 92); g.fillStyle = col; rr(g, tx, ty, tw, size * 1.25 + 26, 14); g.fill(); g.fillStyle = '#ffffff'; g.fillText(s, tx + 15, ty + size * 1.25 + 6); }
  }

  // a stat card: a label and a big number that rolls up from `at` (value: a number, or a string shown as is), an optional delta chip
  function stat(g, r, label, value, t, o = {}) {
    const p = pal(o), col = o.color || ACC(), pop = o.at != null ? 0.9 + 0.1 * settle(t - o.at, 3, 0.5) : 1;
    g.save(); g.translate(r.x + r.w / 2, r.y + r.h / 2); g.scale(pop, pop); g.translate(-r.w / 2, -r.h / 2);
    g.fillStyle = p.panel; rr(g, 0, 0, r.w, r.h, 22); g.fill(); g.strokeStyle = p.line; g.lineWidth = 3; g.stroke();
    g.fillStyle = col; rr(g, 0, 0, 14, r.h, 7); g.fill();
    g.fillStyle = p.soft; fit(g, label, r.w - 60, o.labelSize || 38); g.fillText(label, 34, 24 + (o.labelSize || 38));
    const shown = typeof value === 'number' ? fmt(value * ease.out((t - (o.at ?? -9)) / (o.dur ?? 1)), value, o.unit) : String(value);
    g.fillStyle = o.numColor || p.ink; fit(g, shown, r.w - 60, o.size || Math.min(110, r.h * 0.5), 800, 'serif'); g.fillText(shown, 32, r.h - 28);
    if (o.delta && t > (o.deltaAt ?? o.at ?? 0)) { font(g, 36); const s = o.delta, tw = g.measureText(s).width + 32, up = !/^[-−]/.test(s); g.fillStyle = up ? GOOD() : '#c8302a'; rr(g, r.w - tw - 22, 22, tw, 56, 28); g.fill(); g.fillStyle = '#fff'; g.fillText(s, r.w - tw - 6, 62); }
    g.restore();
  }

  // a notification that drops in from the top of the screen at `at` and stays (or leaves at o.until)
  function toast(g, w, text, t, at, o = {}) {
    const v = settle(t - at, 2.6, 0.6), out = o.until != null ? ease.in((t - o.until) / 0.3) : 0; if (t < at || out >= 1) return;
    const size = o.size || 42, h = o.sub ? size * 2.9 : size * 2.1, y = lerp(-h - 10, o.y ?? 24, v) - out * (h + 40), x = 24, bw = w - 48;
    g.fillStyle = 'rgba(0,0,0,.25)'; rr(g, x, y + 10, bw, h, 26); g.fill();
    g.fillStyle = o.dark ? '#1f2533' : '#ffffff'; rr(g, x, y, bw, h, 26); g.fill();
    g.fillStyle = o.color || ACC(); rr(g, x + 24, y + h / 2 - 34, 68, 68, 18); g.fill();
    g.fillStyle = o.dark ? '#eef1f5' : '#1b1a20'; fit(g, text, bw - 150, size); g.fillText(text, x + 116, y + (o.sub ? size * 1.25 : h / 2 + size * 0.36));
    if (o.sub) { g.fillStyle = o.dark ? '#9aa3b2' : '#6f6a62'; fit(g, o.sub, bw - 150, Math.round(size * 0.82), 700); g.fillText(o.sub, x + 116, y + size * 2.35); }
  }

  // PROOF CARD: the official page behind a claim. A browser window with an address bar (host + path), a heading, the quoted
  // line with a highlighter that sweeps across it from `at`, and a SOURCE badge that stamps in. Show it for news, repo,
  // demo and warning reels when the claim lands. o: { host, path, heading, quote, at, label, dark }
  function proofCard(g, w, h, t, o = {}) {
    const p = pal(o), at = o.at ?? 0.3, head = 150;
    g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
    g.fillStyle = p.head; g.fillRect(0, 0, w, head); g.fillStyle = p.line; g.fillRect(0, head - 3, w, 3);
    [['#ff5f56', 0], ['#ffbd2e', 1], ['#27c93f', 2]].forEach(([c, i]) => { g.fillStyle = c; g.beginPath(); g.arc(38 + i * 34, 44, 11, 0, TAU); g.fill(); });
    g.fillStyle = p.panel; rr(g, 28, 70, w - 56, 62, 31); g.fill();
    g.fillStyle = GOOD(); g.beginPath(); g.arc(70, 101, 10, 0, TAU); g.fill();
    g.textBaseline = 'middle'; fit(g, `${o.host || ''}${o.path || ''}`, w - 150, 36, 700, 'mono', 22);
    g.fillStyle = p.ink; g.fillText(`${o.host || ''}`, 96, 103);
    const hw = g.measureText(o.host || '').width; g.fillStyle = p.soft; g.fillText(o.path || '', 96 + hw, 103); g.textBaseline = 'alphabetic';
    let y = head + 80;
    if (o.heading) { g.fillStyle = p.soft; fit(g, o.heading, w - 90, 40, 800, 'sans', 24); wrap(g, o.heading, w - 90).slice(0, 2).forEach((ln) => { g.fillText(ln, 45, y); y += 52; }); y += 24; }
    const size = o.size || 56; font(g, size, 800, 'serif'); const lines = wrap(g, o.quote || '', w - 130), lh = Math.round(size * 1.32);
    const v = ease.out(clamp((t - at) / 0.9)), total = lines.length;
    lines.forEach((ln, i) => {
      const lw = g.measureText(ln).width, f = clamp(v * total - i);
      if (f > 0) { g.fillStyle = hexA(o.hi || '#FFE066', 0.85); g.fillRect(40, y + i * lh - size * 0.86, (lw + 20) * f, size * 1.12); }
      g.fillStyle = p.ink; g.fillText(ln, 50, y + i * lh);
    });
    const sv = clamp((t - at - 0.7) / 0.35), tag = o.label || 'OFFICIAL SOURCE';
    if (sv > 0) {
      font(g, 38, 800); const tw = g.measureText(tag).width + 56, sc = 1 + (1 - ease.out(sv)) * 0.6;
      g.save(); g.translate(w - tw / 2 - 36, h - 120); g.rotate(-0.05); g.scale(sc, sc); g.globalAlpha = sv;
      g.fillStyle = GOOD(); rr(g, -tw / 2, -34, tw, 68, 14); g.fill(); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('\u2713 ' + tag, 0, 3); g.restore(); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    }
  }

  // AI CHAT: a believable messaging screen (not the generic bubbles): a header with a back arrow, an avatar and the assistant's name
  // with an online dot, user bubbles on the right in the accent, assistant bubbles on the left with a small avatar, typing dots
  // before each assistant reply, and an input bar with a send button at the bottom. msgs: [{ from: 'me'|'ai', text, at, think }]
  // o: { name, size, dark, status, placeholder }
  function aiChat(g, w, h, t, msgs, o = {}) {
    const p = pal(o), size = o.size || Math.round(w * 0.055), pad = Math.round(w * 0.05), head = Math.round(w * 0.2), foot = Math.round(w * 0.2);
    g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
    g.fillStyle = p.head; g.fillRect(0, 0, w, head); g.fillStyle = p.line; g.fillRect(0, head - 2, w, 2);
    const ay = head / 2, ar = head * 0.3;
    g.strokeStyle = p.ink; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(pad + 16, ay - 18); g.lineTo(pad, ay); g.lineTo(pad + 16, ay + 18); g.stroke();
    const avatar = (cx, cy, r) => { const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r); gr.addColorStop(0, ACC()); gr.addColorStop(1, '#5b2bd1'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); g.fillStyle = '#ffffff'; font(g, Math.round(r * 1.15)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('\u2726', cx, cy + r * 0.06); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; };
    avatar(pad + 56 + ar, ay, ar);
    const nx = pad + 56 + ar * 2 + 18; g.fillStyle = p.ink; font(g, Math.round(size * 0.95)); g.fillText(o.name || 'AI Assistant', nx, ay - 2);
    g.fillStyle = GOOD(); g.beginPath(); g.arc(nx + 8, ay + size * 0.52, 8, 0, TAU); g.fill(); g.fillStyle = p.soft; font(g, Math.round(size * 0.62), 700); g.fillText(o.status || 'online', nx + 26, ay + size * 0.7);
    // messages, laid out top to bottom, then scrolled up if they overflow
    const maxW = w * 0.74, gap = Math.round(size * 0.55), padX = Math.round(size * 0.62), padY = Math.round(size * 0.5), lh = Math.round(size * 1.28);
    font(g, size, 600);
    const items = msgs.map((m) => { const lines = wrap(g, m.text, maxW - padX * 2); const bw = Math.min(maxW, Math.max(...lines.map((l) => g.measureText(l).width)) + padX * 2); return { m, lines, bw, bh: lines.length * lh + padY * 2 - (lh - size) * 0.2 }; });
    const live = items.filter((it) => t >= it.m.at - (it.m.from === 'ai' ? (it.m.think ?? 0.55) : 0));
    const total = live.reduce((n, it) => n + it.bh + gap, 0), areaH = h - head - foot - gap * 2;
    let y = head + gap * 1.4 - Math.max(0, total - areaH);
    g.save(); g.beginPath(); g.rect(0, head, w, h - head - foot); g.clip();
    live.forEach((it) => {
      const { m, lines, bw, bh } = it, me = m.from === 'me', think = m.from === 'ai' ? (m.think ?? 0.55) : 0, typing = m.from === 'ai' && t < m.at;
      const v = clamp((t - (m.at - think)) / (me ? 0.08 : 0.22)), x = me ? w - pad - bw : pad + (m.from === 'ai' ? ar * 1.5 + 14 : 0);
      g.globalAlpha = v;
      if (typing) {
        const dw = padX * 2 + size * 1.7; g.fillStyle = p.panel; rr(g, x, y, dw, size * 1.9, size * 0.95); g.fill(); g.strokeStyle = p.line; g.lineWidth = 3; g.stroke();
        for (let i = 0; i < 3; i++) { g.fillStyle = hexA(p.soft, 0.45 + 0.55 * Math.max(0, Math.sin(t * 8 - i * 0.9))); g.beginPath(); g.arc(x + padX + size * 0.35 + i * size * 0.55, y + size * 0.95, size * 0.16, 0, TAU); g.fill(); }
        avatar(pad + ar * 0.75, y + size * 0.95, ar * 0.75); y += size * 1.9 + gap;
      } else {
        const pop = 0.92 + 0.08 * ease.out(clamp((t - m.at) / 0.2)); g.save(); g.translate(x + (me ? bw : 0), y + bh); g.scale(pop, pop); g.translate(-(x + (me ? bw : 0)), -(y + bh));
        g.fillStyle = me ? ACC() : p.panel; rr(g, x, y, bw, bh, size * 0.8); g.fill(); if (!me) { g.strokeStyle = p.line; g.lineWidth = 3; g.stroke(); }
        g.fillStyle = me ? '#ffffff' : p.ink; font(g, size, 600);
        let shown = Infinity; if (m.from === 'ai' && m.stream !== false) shown = Math.floor((t - m.at) / (m.wordGap || 0.07)) + 1;
        let used = 0; lines.forEach((ln, i) => { const ws = ln.split(' '); const take = Math.max(0, Math.min(ws.length, shown - used)); used += ws.length; if (take > 0) g.fillText(ws.slice(0, take).join(' '), x + padX, y + padY + size * 0.88 + i * lh); }); g.restore();
        if (m.from === 'ai') avatar(pad + ar * 0.75, y + bh - ar * 0.75, ar * 0.75);
        y += bh + gap;
      }
      g.globalAlpha = 1;
    });
    g.restore();
    // input bar
    const iy = h - foot + (foot - size * 1.9) / 2, iw = w - pad * 2 - size * 2.0;
    g.fillStyle = p.head; g.fillRect(0, h - foot, w, foot); g.fillStyle = p.line; g.fillRect(0, h - foot, w, 2);
    g.fillStyle = p.panel; rr(g, pad, iy, iw, size * 1.9, size * 0.95); g.fill(); g.strokeStyle = p.line; g.lineWidth = 3; g.stroke();
    const typing = msgs.find((m) => m.from === 'me' && m.typeFrom != null && t >= m.typeFrom && t < m.at);
    font(g, Math.round(size * 0.9), 600);
    if (typing) { const u = clamp((t - typing.typeFrom) / Math.max(0.2, typing.at - 0.12 - typing.typeFrom)), n = Math.ceil(typing.text.length * u); let shown = typing.text.slice(0, n); const maxTw = iw - size * 1.4; while (shown.length > 1 && g.measureText(shown).width > maxTw) shown = shown.slice(1); g.fillStyle = p.ink; g.fillText(shown, pad + size * 0.7, iy + size * 1.25); if (Math.floor(t * 3.2) % 2 === 0) { g.fillRect(pad + size * 0.7 + g.measureText(shown).width + 4, iy + size * 0.5, 4, size * 0.9); } }
    else { g.fillStyle = p.soft; g.fillText(o.placeholder || 'Message', pad + size * 0.7, iy + size * 1.25); }
    const sendAt = msgs.filter((m) => m.from === 'me' && m.typeFrom != null).map((m) => m.at).find((a) => t >= a && t < a + 0.3), pulse = sendAt != null ? 1 + 0.25 * Math.sin(Math.PI * (t - sendAt) / 0.3) : 1;
    g.fillStyle = ACC(); g.beginPath(); g.arc(w - pad - size * 0.9, iy + size * 0.95, size * 0.95 * pulse, 0, TAU); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.moveTo(w - pad - size * 0.9, iy + size * 1.4); g.lineTo(w - pad - size * 0.9, iy + size * 0.5); g.moveTo(w - pad - size * 1.25, iy + size * 0.82); g.lineTo(w - pad - size * 0.9, iy + size * 0.48); g.lineTo(w - pad - size * 0.55, iy + size * 0.82); g.stroke();
  }

  // a pointer arrow at (x, y); press 0..1 squashes it and rings a click ripple
  function cursor(g, x, y, press = 0, o = {}) {
    if (press > 0) { g.strokeStyle = hexA(o.color || ACC(), 1 - press); g.lineWidth = 6; g.beginPath(); g.arc(x, y, 20 + 60 * press, 0, TAU); g.stroke(); }
    const s = (o.size || 1) * (1 - 0.15 * Math.sin(Math.PI * clamp(press))); g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 64); g.lineTo(16, 50); g.lineTo(28, 76); g.lineTo(40, 70); g.lineTo(28, 46); g.lineTo(48, 46); g.closePath();
    g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#1b1a20'; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.restore();
  }

  // a progress bar 0..1 with an optional label and percentage
  function progress(g, r, u, o = {}) {
    const p = pal(o); u = clamp(u);
    g.fillStyle = p.track; rr(g, r.x, r.y, r.w, r.h, r.h / 2); g.fill();
    g.fillStyle = o.color || ACC(); rr(g, r.x, r.y, Math.max(r.h, r.w * u), r.h, r.h / 2); g.fill();
    if (o.label !== false) { const s = o.label ? `${o.label}  ${Math.round(u * 100)}%` : `${Math.round(u * 100)}%`; g.fillStyle = '#ffffff'; fit(g, s, r.w - 40, Math.min(44, r.h * 0.6)); g.fillText(s, r.x + 22, r.y + r.h / 2 + Math.min(44, r.h * 0.6) * 0.36); }
  }

  // a floating glass screen in 3D for any of the painters: a thin dark bezel, a self-lit face and a soft glow behind.
  // w, h in metres; px = canvas width (height follows the aspect). Returns { g (group), screen, face, frame(t) (a gentle
  // hover), spot(u, v) (an Object3D at a point of the canvas, 0..1 from the top-left: pin a k.label to a line of code) }.
  function panel(parent, { w = 1.0, h = 1.4, px = 900, glow = 1.0, bezel = 0x15171d, halo = [0.5, 0.42, 0.3], hover = 0.012 } = {}) {
    const root = group(parent), scr = liveScreen(px, Math.round((px * h) / w));
    put(box(w + 0.06, h + 0.06, 0.035, material(bezel, { rough: 0.35, map: null }), 0.03), 0, 0, -0.02, root);
    const face = put(sheet(w, h, lit(glow, glow, glow, { map: scr.tex })), 0, 0, 0.0, root); face.castShadow = false;
    const back = put(sheet(w * 1.9, h * 1.6, lit(halo[0], halo[1], halo[2], { map: tex.blob, transparent: true, add: true })), 0, 0, -0.06, root); back.renderOrder = 2;
    const base = { y: null };
    return {
      g: root, screen: scr, face,
      frame(t, seed = 0) { if (base.y == null) base.y = root.position.y; root.position.y = base.y + hover * Math.sin(TAU * 0.35 * t + seed); root.rotation.z = 0.004 * Math.sin(TAU * 0.27 * t + seed * 2); },
      spot: (u, v) => group(root, (u - 0.5) * w, (0.5 - v) * h, 0.01),
    };
  }

  return { THEMES, wrap, fit, count, paint, window, feed, chat, terminal, code, bars, line, stat, toast, cursor, progress, proofCard, aiChat, panel, rr, hexA, blend: blendHex };
}

// small helpers
function hexA(h, a) { const v = parseInt(String(h).replace('#', '').slice(0, 6), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; }
function blendHex(a, b, u) { const p = parseInt(a.slice(1, 7), 16), q = parseInt(String(b).slice(1, 7), 16), c = (s) => [(s >> 16) & 255, (s >> 8) & 255, s & 255]; const A = c(p), B = c(q); return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * u).toString(16).padStart(2, '0')).join(''); }
function fmt(v, final, unit = '') { const dec = Number.isInteger(final) ? 0 : 1; const s = Math.abs(final) >= 10000 ? Math.round(v).toLocaleString('en-US') : v.toFixed(dec); return unit === '%' || unit === 'x' ? s + unit : unit === '$' ? '$' + s : unit ? s + ' ' + unit : s; }
// split one line of code into [text, kind] runs: comments, strings, numbers, keywords, function names, the rest
function tokens(line) {
  const out = [], re = /(\/\/.*|#.*)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`[^`]*`?)|(\b\d[\d_.]*\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)|(\s+|[^\sA-Za-z_$\d"'`#/]+|\/)/g;
  let m;
  while ((m = re.exec(line))) {
    if (m[1]) out.push([m[1], 'com']); else if (m[2]) out.push([m[2], 'str']); else if (m[3]) out.push([m[3], 'num']);
    else if (m[4]) out.push([m[4], KW.has(m[4]) ? 'kw' : 'fn']); else if (m[5]) out.push([m[5], KW.has(m[5]) ? 'kw' : 'txt']); else out.push([m[0], 'txt']);
  }
  return out;
}
