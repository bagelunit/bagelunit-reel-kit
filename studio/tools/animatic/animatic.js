/* BagelUnit Reel Kit · the animatic page runtime
   kit animatic (tools/animatic.mjs) writes animatic.html into a reel folder with window.ANIMATIC, a digest of visual-plan.json timed
   on build/words.json and coloured with the style's palette. This file draws it as a wireframe storyboard on one 2D canvas,
   1080x1920, as a pure function of t: no wall clock, no randomness, so frames can be drawn in any order and are byte-identical.
   It fills window.studio (styles/STYLE-RULES.md): ready, length, show(t), grab 'canvas'. No cues and no quiet regions, so a render
   of the animatic never touches the reel's own build/sfx.json or build/motion_mask.json.
   Switches: ?t=3.5 one frame, ?play live with audio/vo.mp3 (click), ?only=<shot id> one shot, ?scale=0.5 a smaller canvas
   (same drawing, scaled), ?sheet the contact sheet (one still per shot with its idea and beats) instead of the video frame.
   window.animatic.state(t) returns what frame t shows (used by setup/test-animatic.mjs). */
(() => {
  'use strict';
  const A = window.ANIMATIC;
  const P = A.palette;
  const Q = new URLSearchParams(location.search);
  const W = 1080, H = 1920;
  const SAFE = { x: 60, y: 250, w: 900, h: 1370 };
  const FONT = { display: '"Barlow Condensed", "Fallback", sans-serif', body: 'Inter, "Fallback", sans-serif', mono: '"JetBrains Mono", "Fallback", monospace' };
  const HEADER_TOP = 268;
  const CAP = { top: 1446, bottom: 1604, size: 62, lead: 70, maxW: 840, cx: SAFE.x + SAFE.w / 2, maxWords: 7 };
  const REGION_GAP = 22;
  const words = A.words, shots = A.shots;

  /* ── small helpers ─────────────────────────────────────────────────────────────────────────────────────────────── */
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const easeOut = (k) => 1 - Math.pow(1 - clamp(k), 3);
  const TAU = Math.PI * 2;
  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const setFont = (ctx, weight, size, family) => { ctx.font = `${weight} ${size}px ${family}`; };
  const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };
  const secs = (t) => `${t.toFixed(2)}s`;

  // word wrap with a cache (the text, font and width decide the lines, so the cache is safe and keeps frames fast)
  const wrapCache = new Map();
  function wrap(ctx, text, maxW, maxLines = 99) {
    const key = `${ctx.font}|${maxW}|${maxLines}|${text}`;
    if (wrapCache.has(key)) return wrapCache.get(key);
    const lines = [];
    let line = '';
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxW || !line) line = next;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      let last = kept[maxLines - 1] + '...';
      while (ctx.measureText(last).width > maxW && last.length > 4) last = last.slice(0, -4).trimEnd() + '...';
      kept[maxLines - 1] = last;
      wrapCache.set(key, kept);
      return kept;
    }
    wrapCache.set(key, lines);
    return lines;
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function hatch(ctx, x, y, w, h, color, gap = 16, width = 3) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath();
    for (let k = -h; k < w; k += gap) { ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); }
    ctx.stroke();
    ctx.restore();
  }
  // a pill with text; returns its width. fill/stroke/text colours, or null to skip one
  function pill(ctx, x, y, text, { size = 20, weight = 700, family = FONT.mono, fill = null, stroke = null, color = P.fg, padX = 14, h = 36, align = 'left' } = {}) {
    setFont(ctx, weight, size, family);
    const w = Math.ceil(ctx.measureText(text).width) + padX * 2;
    const left = align === 'right' ? x - w : x;
    rr(ctx, left, y, w, h, h / 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(text, left + padX, y + h / 2 + 1);
    return w;
  }
  const pillWidth = (ctx, text, size = 20, weight = 700, family = FONT.mono, padX = 14) => { setFont(ctx, weight, size, family); return Math.ceil(ctx.measureText(text).width) + padX * 2; };

  function shotIndexAt(t) {
    let i = 0;
    for (let k = 0; k < shots.length; k++) if (shots[k].t0 <= t + 1e-9) i = k;
    return i;
  }
  function wordIndexAt(t) {   // the last word that has started by t, or -1
    let lo = 0, hi = words.length - 1, found = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (words[mid].s <= t + 1e-9) { found = mid; lo = mid + 1; } else hi = mid - 1; }
    return found;
  }

  /* ── per-shot layout, worked out once after the fonts load (it depends on text widths only) ───────────────────────── */
  const layouts = [];
  function layoutShot(ctx, s) {
    const L = {};
    // the header: shot id and name, then the idea in up to two lines
    setFont(ctx, 700, 38, FONT.body);
    L.idea = wrap(ctx, s.idea || '(no idea written)', SAFE.w - 40, 2);
    L.headerBottom = HEADER_TOP + 44 + 14 + L.idea.length * 48 + 10;
    const top = L.headerBottom + REGION_GAP, bottom = CAP.top - REGION_GAP;
    const box = s.box;
    L.box = box;
    // the visible inside of the hero box: under the header, above the caption
    const inner = { x: box.x + 26, w: box.w - 52, y0: Math.max(box.y + 22, top), y1: Math.min(box.y + box.h - 22, bottom) };
    if (s.zoneBad) { inner.y0 = box.y + 20; inner.y1 = box.y + box.h - 16; }
    L.inner = inner;
    // on-stage tiles and alive indicators flow together in rows at the foot of the box
    const items = [...(s.on_stage || []).map((x) => ({ kind: 'tile', text: x })), ...(s.alive || []).map((x) => ({ kind: 'alive', text: x }))];
    const rows = [];
    let row = [], rowW = 0;
    for (const it of items) {
      setFont(ctx, it.kind === 'tile' ? 600 : 500, 23, FONT.body);
      const label = wrap(ctx, it.text, inner.w - 70, 1)[0] || '';
      const w = Math.ceil(ctx.measureText(label).width) + (it.kind === 'tile' ? 58 : 52);
      if (row.length && rowW + 10 + w > inner.w) { rows.push(row); row = []; rowW = 0; }
      row.push({ ...it, label, w }); rowW += (row.length > 1 ? 10 : 0) + w;
    }
    if (row.length) rows.push(row);
    const hero = s.hero || '(no hero)';
    // the hero label: the biggest size from 76 down to 44 that fits in two lines
    let size = 76, heroLines;
    for (; size >= 44; size -= 4) { setFont(ctx, 800, size, FONT.display); heroLines = wrap(ctx, hero.toUpperCase(), inner.w - 40, 2); if (heroLines.length <= 1 || (heroLines.length === 2 && size <= 64)) break; }
    setFont(ctx, 800, size, FONT.display);
    heroLines = wrap(ctx, hero.toUpperCase(), inner.w - 40, 2);
    L.hero = { size, lines: heroLines, h: 30 + heroLines.length * size * 0.98 };
    const space = inner.y1 - inner.y0;
    const maxRows = Math.max(0, Math.floor((space - L.hero.h - 20) / 50));
    L.rows = rows.slice(0, Math.max(1, maxRows));
    L.rowsH = L.rows.length ? L.rows.length * 50 - 8 : 0;
    // where the beat chips go: the larger free stretch above or below the box (when it is tall enough), else inside the box
    const above = s.zoneBad ? bottom - top : box.y - REGION_GAP - top;
    const below = s.zoneBad ? 0 : bottom - (box.y + box.h + REGION_GAP);
    if (s.zoneBad) L.chips = { x: SAFE.x, w: SAFE.w, y0: top, y1: bottom, inside: false };
    else if (Math.max(above, below) >= 230) L.chips = above >= below ? { x: SAFE.x, w: SAFE.w, y0: top, y1: box.y - REGION_GAP, inside: false } : { x: SAFE.x, w: SAFE.w, y0: box.y + box.h + REGION_GAP, y1: bottom, inside: false };
    else L.chips = { x: inner.x, w: inner.w, y0: inner.y0 + L.hero.h + 18, y1: inner.y1 - L.rowsH - 16, inside: true };
    // the hero label sits at the top of the box when the chips share it, else in the middle of the free inside
    const labelSpace = inner.y1 - inner.y0 - (L.rowsH ? L.rowsH + 14 : 0);
    L.hero.y = L.chips.inside ? inner.y0 : inner.y0 + Math.max(0, (labelSpace - L.hero.h) / 2);
    L.rowsY = inner.y1 - L.rowsH;
    // the beat chips' sizes
    L.beats = s.beats.map((b) => {
      setFont(ctx, 600, 31, FONT.body);
      const text = b.bad && !b.action ? `NO ACTION WRITTEN for "${b.word}"` : b.action;
      const lines = wrap(ctx, text, L.chips.w - 44, 3);
      return { lines, h: 18 + 26 + 8 + lines.length * 39 + 12 };
    });
    // caption pages: the shot's words in groups of up to two lines, a new page after a sentence ends
    L.pages = [];
    setFont(ctx, 800, CAP.size, FONT.display);
    let page = [];
    const flush = () => { if (page.length) L.pages.push(placePage(ctx, page)); page = []; };
    for (let k = s.w0; k <= s.w1; k++) {
      const trial = [...page, k];
      if (page.length && (page.length >= CAP.maxWords || placePage(ctx, trial).lines > 2)) flush();
      page.push(k);
      if (/[.?!]["')\]]*$/.test(words[k].w)) flush();
    }
    flush();
    return L;
  }
  // a caption page laid out in full, so words appear in place as they are spoken and the line never jumps
  function placePage(ctx, idx) {
    const space = ctx.measureText(' ').width;
    const lines = [];
    let cur = [], curW = 0;
    for (const k of idx) {
      const text = words[k].w.toUpperCase(), w = ctx.measureText(text).width;
      if (cur.length && curW + space + w > CAP.maxW) { lines.push({ items: cur, w: curW }); cur = []; curW = 0; }
      cur.push({ k, text, w }); curW += (cur.length > 1 ? space : 0) + w;
    }
    if (cur.length) lines.push({ items: cur, w: curW });
    const placed = [];
    const y0 = lines.length > 1 ? CAP.top + 12 : CAP.top + 12 + CAP.lead / 2;
    lines.forEach((ln, li) => {
      let x = CAP.cx - ln.w / 2;
      for (const it of ln.items) { placed.push({ k: it.k, text: it.text, x, y: y0 + li * CAP.lead, w: it.w }); x += it.w + space; }
    });
    const wide = Math.max(...lines.map((l) => l.w));
    return { from: idx[0], to: idx.at(-1), lines: lines.length, placed, box: { x: CAP.cx - wide / 2 - 26, y: y0 - 12, w: wide + 52, h: lines.length * CAP.lead + 14 } };
  }

  /* ── what frame t shows (pure) ─────────────────────────────────────────────────────────────────────────────────── */
  function model(t) {
    const i = shotIndexAt(t), s = shots[i], L = layouts[i], lt = t - s.t0, dur = s.t1 - s.t0;
    const k = wordIndexAt(t);
    const page = k >= s.w0 && k <= s.w1 ? L.pages.find((p) => k >= p.from && k <= p.to) : null;
    const chips = s.beats.map((b, n) => ({ ...b, n })).filter((b) => b.t <= t + 1e-9);
    return {
      t, i, shot: s, layout: L, lt, dur,
      word: k >= 0 ? k : null,
      page, caption: page ? page.placed.filter((p) => p.k <= k).map((p) => p.text).join(' ') : '',
      chips,
      cut: i > 0 && lt < 0.35 ? 1 - lt / 0.35 : 0,
    };
  }

  /* ── painting ──────────────────────────────────────────────────────────────────────────────────────────────────── */
  function paintBackground(ctx) {
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
    // the platform's own interface covers the right edge and the bottom: shade it faintly
    ctx.fillStyle = rgba(P.fg, 0.035);
    ctx.fillRect(SAFE.x + SAFE.w, 0, W - SAFE.x - SAFE.w, H);
    ctx.fillRect(0, SAFE.y + SAFE.h, SAFE.x + SAFE.w, H - SAFE.y - SAFE.h);
    // a faint dot grid inside the safe area (storyboard paper)
    ctx.fillStyle = rgba(P.fg, 0.07);
    for (let y = SAFE.y + 45; y < SAFE.y + SAFE.h; y += 90) for (let x = SAFE.x + 45; x < SAFE.x + SAFE.w; x += 90) ctx.fillRect(x - 2, y - 2, 4, 4);
    // the safe area, dashed
    ctx.save();
    ctx.setLineDash([14, 10]); ctx.lineWidth = 2; ctx.strokeStyle = rgba(P.fg, 0.28);
    ctx.strokeRect(SAFE.x, SAFE.y, SAFE.w, SAFE.h);
    ctx.restore();
    setFont(ctx, 500, 17, FONT.mono); ctx.fillStyle = rgba(P.fg, 0.4); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillText('SAFE AREA', SAFE.x, SAFE.y - 10);
    ctx.textAlign = 'right';
    ctx.fillText('PLATFORM CAPTION AND BUTTONS', SAFE.x + SAFE.w, H - 24);
    ctx.textAlign = 'left';
    if (A.placements) paintPlacements(ctx);
  }
  // a reel that declares feed placements (reel.json "placements"): each crop's top and bottom edge, and the box every crop keeps
  function paintPlacements(ctx) {
    const PL = A.placements, S = PL.safe;
    ctx.save();
    ctx.setLineDash([4, 8]); ctx.lineWidth = 2; ctx.strokeStyle = rgba(P.fg, 0.32);
    setFont(ctx, 500, 15, FONT.mono); ctx.fillStyle = rgba(P.fg, 0.45); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'right';
    for (const c of PL.crops) {
      for (const y of [c.y0, c.y1]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillText(`${c.id} CROP`, W - 8, c.y0 + 18); ctx.fillText(`${c.id} CROP`, W - 8, c.y1 - 8);
    }
    ctx.setLineDash([14, 10]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(P.fg, 0.5);
    ctx.strokeRect(S.x, S.y, S.w, S.h);
    ctx.textAlign = 'left';
    ctx.fillText(`SAFE FOR ${PL.ids.join(', ')}`, S.x + 8, S.y + S.h - 10);
    ctx.restore();
  }

  function paintTopBand(ctx, m) {
    const { t, i } = m;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    setFont(ctx, 700, 40, FONT.mono); ctx.fillStyle = P.fg;
    ctx.fillText(fmt(t), SAFE.x, 66);
    const tcW = ctx.measureText(fmt(t)).width;
    setFont(ctx, 500, 26, FONT.mono); ctx.fillStyle = P.dim;
    ctx.fillText(` / ${fmt(A.length)}`, SAFE.x + tcW, 66);
    ctx.textAlign = 'right';
    setFont(ctx, 700, 32, FONT.mono); ctx.fillStyle = P.fg;
    ctx.fillText(`SHOT ${String(i + 1).padStart(2, '0')}/${String(shots.length).padStart(2, '0')}`, 1020, 64);
    ctx.textAlign = 'center';
    setFont(ctx, 600, 18, FONT.mono); ctx.fillStyle = P.dim;
    ctx.fillText(`ANIMATIC  ${A.styleName.toUpperCase()}`, 600, 40);
    ctx.textAlign = 'left';
    // the progress bar with a tick on every cut and a dot on every beat
    const x0 = SAFE.x, x1 = 1020, y = 88, bw = x1 - x0, X = (tt) => x0 + (bw * tt) / A.length;
    rr(ctx, x0, y, bw, 10, 5); ctx.fillStyle = rgba(P.fg, 0.12); ctx.fill();
    ctx.fillStyle = rgba(P.accent, 0.22); ctx.fillRect(X(m.shot.t0), y - 6, X(m.shot.t1) - X(m.shot.t0), 22);
    rr(ctx, x0, y, Math.max(10, X(t) - x0), 10, 5); ctx.fillStyle = P.accent; ctx.fill();
    for (const s of shots.slice(1)) { ctx.fillStyle = rgba(P.fg, 0.55); ctx.fillRect(Math.round(X(s.t0)) - 1, y - 9, 3, 28); }
    for (const s of shots) for (const b of s.beats) {
      ctx.beginPath(); ctx.arc(X(b.t), y + 32, 3.5, 0, TAU);
      ctx.fillStyle = b.bad ? P.error : b.t <= t ? P.fg : rgba(P.fg, 0.3); ctx.fill();
    }
  }

  // the meta row between the top band and the safe area: what makes this shot, the camera, the zone, any problems
  function paintMeta(ctx, m) {
    const s = m.shot, y = 142;
    let x = SAFE.x;
    const toolBad = s.tool !== 'code' && !s.asset;
    const MS = { size: 22, h: 40 };
    x += pill(ctx, x, y, s.toolLabel, { ...MS, fill: toolBad ? P.error : s.tool === 'code' ? null : P.fg, stroke: s.tool === 'code' ? rgba(P.fg, 0.55) : null, color: toolBad ? P.onError : s.tool === 'code' ? P.fg : P.bg }) + 10;
    if (s.tool !== 'code') x += pill(ctx, x, y, s.asset ? s.asset : 'NO ASSET', { ...MS, weight: 500, stroke: toolBad ? P.error : rgba(P.fg, 0.45), color: toolBad ? P.error : P.fg }) + 10;
    const camHit = s.cameraT != null && m.t >= s.cameraT ? clamp(1 - (m.t - s.cameraT) / 0.6) : 0;
    const cam = `CAM ${(s.cameraKind || s.camera || '?').toUpperCase()}${s.cameraWord ? ` ON "${s.cameraWord.toUpperCase()}"` : ''}`;
    pill(ctx, x, y, cam, { ...MS, weight: 600, fill: camHit > 0 ? rgba(P.accent, 0.25 + 0.6 * camHit) : rgba(P.fg, 0.06), color: P.fg, stroke: s.camera ? null : P.error });
    // right: zone and problems
    const zoneTxt = s.zoneBad ? 'ZONE ?' : `ZONE ${s.zone.toUpperCase()}`;
    let rx = 1020;
    if (s.problems.length) rx -= pill(ctx, rx, y, `${s.problems.length} PROBLEM${s.problems.length > 1 ? 'S' : ''}`, { ...MS, fill: P.error, color: P.onError, align: 'right' }) + 10;
    pill(ctx, rx, y, zoneTxt, { ...MS, weight: 600, stroke: s.zoneBad ? P.error : rgba(P.fg, 0.45), color: s.zoneBad ? P.error : P.fg, align: 'right' });
    // the cut marker: which word the cut lands on
    if (m.cut > 0) {
      ctx.save(); ctx.globalAlpha = clamp(m.cut * 1.6);
      pill(ctx, 1020, 196, `CUT ON "${(words[s.w0] ? words[s.w0].w : '').toUpperCase()}"`, { fill: P.accent, color: P.onAccent, align: 'right', size: 21, h: 38 });
      ctx.restore();
    }
  }

  function paintHeader(ctx, m) {
    const s = m.shot, L = m.layout;
    // a card in the background colour so the idea stays readable over a top or full hero box
    rr(ctx, SAFE.x - 6, HEADER_TOP - 14, SAFE.w + 12, L.headerBottom - HEADER_TOP + 18, 14);
    ctx.fillStyle = rgba(P.bg, 0.94); ctx.fill();
    let x = SAFE.x + 14;
    x += pill(ctx, x, HEADER_TOP, s.id, { size: 24, fill: P.accent, color: P.onAccent, h: 44, padX: 16 }) + 14;
    if (s.name) { setFont(ctx, 600, 26, FONT.body); ctx.fillStyle = P.dim; ctx.textBaseline = 'middle'; ctx.fillText(wrap(ctx, s.name, 1020 - x - 160, 1)[0], x, HEADER_TOP + 23); }
    setFont(ctx, 500, 22, FONT.mono); ctx.fillStyle = P.dim; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(`${secs(s.t0)} - ${secs(s.t1)}`, SAFE.x + SAFE.w - 14, HEADER_TOP + 23);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    setFont(ctx, 700, 38, FONT.body); ctx.fillStyle = s.idea ? P.fg : P.error;
    L.idea.forEach((line, n) => ctx.fillText(line, SAFE.x + 14, HEADER_TOP + 44 + 14 + 36 + n * 48));
  }

  // the camera word as a gentle transform of the hero box; the box always breathes a little so the frame is never still
  function cameraTransform(s, t, lt, dur) {
    let sx = 1, dx = 3 * Math.sin((TAU * t) / 5.1), dy = 2 * Math.sin((TAU * t) / 6.7);
    const kind = s.cameraKind;
    const from = s.cameraT != null ? s.cameraT : s.t0;
    if (kind === 'push') sx += 0.045 * easeOut((t - from) / Math.max(0.6, s.t1 - from));
    if (kind === 'drift' || kind === 'hold-with-drift' || kind === 'hold') { dx += 12 * Math.sin((TAU * lt) / Math.max(2, dur * 1.6)); dy += 6 * Math.sin((TAU * lt) / 4.3); }
    if (kind === 'kick' && t >= from) sx += 0.07 * Math.exp(-(t - from) * 7);
    if (kind === 'whip' && lt < 0.3) dx += (1 - easeOut(lt / 0.3)) * 340;
    return { sx, dx, dy };
  }

  function paintHero(ctx, m) {
    const s = m.shot, L = m.layout, box = L.box, t = m.t;
    const bad = s.zoneBad || !s.hero;
    const cam = cameraTransform(s, t, m.lt, m.dur);
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    ctx.save();
    ctx.translate(cx + cam.dx, cy + cam.dy); ctx.scale(cam.sx, cam.sx); ctx.translate(-cx, -cy);
    const col = bad ? P.error : P.accent;
    rr(ctx, box.x, box.y, box.w, box.h, 18);
    ctx.fillStyle = rgba(col, bad ? 0.1 : 0.06); ctx.fill();
    if (bad) hatch(ctx, box.x, box.y, box.w, box.h, rgba(P.error, 0.22), 18, 3);
    else {   // the storyboard placeholder cross
      ctx.save(); rr(ctx, box.x, box.y, box.w, box.h, 18); ctx.clip();
      ctx.strokeStyle = rgba(P.accent, 0.14); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(box.x, box.y); ctx.lineTo(box.x + box.w, box.y + box.h); ctx.moveTo(box.x + box.w, box.y); ctx.lineTo(box.x, box.y + box.h); ctx.stroke();
      ctx.restore();
    }
    rr(ctx, box.x, box.y, box.w, box.h, 18);
    ctx.lineWidth = bad ? 5 : 3.5; ctx.strokeStyle = col; ctx.stroke();
    // the hero label on a backing so the cross never runs through the words
    const inner = L.inner, hy = L.hero.y;
    setFont(ctx, 800, L.hero.size, FONT.display);
    const textW = Math.max(...L.hero.lines.map((l) => ctx.measureText(l).width), 160);
    rr(ctx, cx - textW / 2 - 22, hy - 4, textW + 44, L.hero.h + 10, 12);
    ctx.fillStyle = rgba(P.bg, 0.9); ctx.fill();
    setFont(ctx, 700, 18, FONT.mono); ctx.fillStyle = bad ? P.error : P.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(bad ? (s.zoneBad ? `HERO OUTSIDE THE SAFE AREA: ${s.zoneBad.toUpperCase()}` : 'NO HERO WRITTEN') : 'HERO', cx, hy + 4);
    setFont(ctx, 800, L.hero.size, FONT.display); ctx.fillStyle = P.fg;
    L.hero.lines.forEach((line, n) => ctx.fillText(line, cx, hy + 30 + n * L.hero.size * 0.98));
    ctx.textAlign = 'left';
    // on-stage tiles and alive indicators
    let ry = L.rowsY;
    L.rows.forEach((row, rn) => {
      const rowW = row.reduce((a, it) => a + it.w, 0) + (row.length - 1) * 10;
      let x = cx - rowW / 2;
      row.forEach((it, n) => {
        const j = rn * 7 + n;
        if (it.kind === 'tile') {
          rr(ctx, x, ry, it.w, 42, 10); ctx.fillStyle = rgba(P.bg, 0.92); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(P.fg, 0.5); ctx.stroke();
          ctx.strokeStyle = P.fg; ctx.lineWidth = 2.5; ctx.strokeRect(x + 14, ry + 13, 16, 16);
          setFont(ctx, 600, 23, FONT.body); ctx.fillStyle = P.fg; ctx.textBaseline = 'middle'; ctx.fillText(it.label, x + 42, ry + 22);
        } else {
          const bob = 3 * Math.sin(TAU * (t * 0.5 + j * 0.31));
          const yy = ry + bob;
          rr(ctx, x, yy, it.w, 42, 21); ctx.fillStyle = rgba(P.bg, 0.92); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(P.accent, 0.6); ctx.stroke();
          const r = 6 + 2.5 * Math.sin(TAU * (t * 1.3 + j * 0.27));
          ctx.beginPath(); ctx.arc(x + 22, yy + 21, r, 0, TAU); ctx.fillStyle = P.accent; ctx.fill();
          ctx.beginPath(); ctx.arc(x + 22, yy + 21, r + 5 + 4 * ((t * 1.3 + j * 0.27) % 1), 0, TAU); ctx.strokeStyle = rgba(P.accent, 0.35 * (1 - ((t * 1.3 + j * 0.27) % 1))); ctx.lineWidth = 2; ctx.stroke();
          setFont(ctx, 500, 23, FONT.body); ctx.fillStyle = P.fg; ctx.textBaseline = 'middle'; ctx.fillText(it.label, x + 38, yy + 22);
        }
        x += it.w + 10;
      });
      ry += 50;
    });
    ctx.restore();
  }

  function paintChips(ctx, m) {
    const L = m.layout, R = L.chips, s = m.shot;
    if (!m.chips.length) return;
    // newest at the bottom; drop the oldest when they do not fit
    let list = m.chips, total = () => list.reduce((a, c) => a + L.beats[c.n].h + 10, 0) - 10;
    let dropped = 0;
    const avail = R.y1 - R.y0;
    while (list.length > 1 && total() + (dropped ? 30 : 0) > avail) { list = list.slice(1); dropped++; }
    let y = R.y0;
    if (dropped) { setFont(ctx, 600, 20, FONT.mono); ctx.fillStyle = P.dim; ctx.textBaseline = 'top'; ctx.fillText(`+${dropped} EARLIER`, R.x + 4, y); y += 30; }
    const newest = m.chips[m.chips.length - 1].n;
    for (const c of list) {
      const B = L.beats[c.n], age = m.t - c.t, k = easeOut(age / 0.2);
      const hot = clamp(1 - age / 0.9);
      ctx.save();
      ctx.globalAlpha = k;
      const oy = (1 - k) * 18;
      const bad = Boolean(c.bad);
      rr(ctx, R.x, y + oy, R.w, B.h, 14);
      ctx.fillStyle = bad ? rgba(P.error, 0.1) : hot > 0 ? rgba(P.accent, 0.08 + 0.14 * hot) : rgba(P.bg, 0.94);
      ctx.fill();
      if (bad) hatch(ctx, R.x, y + oy, R.w, B.h, rgba(P.error, 0.18), 16, 2);
      rr(ctx, R.x, y + oy, R.w, B.h, 14);
      ctx.lineWidth = bad ? 4 : c.n === newest ? 3 : 2;
      ctx.strokeStyle = bad ? P.error : c.n === newest ? P.accent : rgba(P.fg, 0.28);
      ctx.stroke();
      if (c.n === newest && !bad) { ctx.fillStyle = P.accent; ctx.fillRect(R.x, y + oy + 12, 6, B.h - 24); }
      setFont(ctx, 700, 20, FONT.mono); ctx.textBaseline = 'top'; ctx.fillStyle = bad ? P.error : P.dim;
      ctx.fillText(`${secs(c.t)}  ON "${String(c.word).toUpperCase()}"${bad && c.bad !== 'no action' ? `  ${c.bad.toUpperCase()}` : ''}`, R.x + 22, y + oy + 16);
      setFont(ctx, 600, 31, FONT.body); ctx.fillStyle = bad ? P.error : P.fg;
      B.lines.forEach((line, n) => ctx.fillText(line, R.x + 22, y + oy + 16 + 32 + n * 39));
      ctx.restore();
      y += B.h + 10;
    }
  }

  function paintCaption(ctx, m) {
    if (!m.page) return;
    const p = m.page, k = m.word, s = m.shot;
    const beatWords = new Set(s.beats.map((b) => b.index));
    ctx.save();
    // the backing covers the words spoken so far (their places come from the whole page, so nothing jumps as words arrive)
    const said = p.placed.filter((it) => it.k <= k);
    const bx0 = Math.min(...said.map((it) => it.x)) - 26, bx1 = Math.max(...said.map((it) => it.x + it.w)) + 26;
    const by1 = Math.max(...said.map((it) => it.y)) + CAP.lead + 2;
    rr(ctx, bx0, p.box.y, bx1 - bx0, by1 - p.box.y, 16);
    ctx.fillStyle = rgba(P.bg, 0.9); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = rgba(P.fg, 0.14); ctx.stroke();
    setFont(ctx, 800, CAP.size, FONT.display); ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    for (const it of p.placed) {
      if (it.k > k) break;
      const age = m.t - words[it.k].s, pop = easeOut(age / 0.12);
      ctx.globalAlpha = 0.35 + 0.65 * pop;
      ctx.fillStyle = it.k === k ? P.accentText : P.fg;
      ctx.fillText(it.text, it.x, it.y + (1 - pop) * 8);
      if (beatWords.has(it.k)) { ctx.fillStyle = P.accent; ctx.fillRect(it.x, it.y + CAP.size - 2, it.w * pop, 7); }
    }
    ctx.restore();
  }

  function paintCut(ctx, m) {
    if (m.cut <= 0) return;
    ctx.fillStyle = rgba(P.accent, 0.12 * m.cut); ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 16 * m.cut; ctx.strokeStyle = rgba(P.accent, m.cut); ctx.strokeRect(8 * m.cut, 8 * m.cut, W - 16 * m.cut, H - 16 * m.cut);
  }

  function drawFrame(ctx, t) {
    const m = model(t);
    ctx.save();
    paintBackground(ctx);
    paintHero(ctx, m);
    paintChips(ctx, m);
    paintCaption(ctx, m);
    paintHeader(ctx, m);
    paintTopBand(ctx, m);
    paintMeta(ctx, m);
    paintCut(ctx, m);
    ctx.restore();
    return m;
  }

  /* ── the contact sheet: one still per shot (at the middle of its beats) with its idea and beats ─────────────────── */
  const SHEET = { cols: Math.min(4, shots.length), panelW: 420, gap: 30, margin: 44, head: 170 };
  SHEET.stillH = Math.round((SHEET.panelW * H) / W);
  function sheetMoment(s) {
    const ts = s.beats.map((b) => b.t).filter((x) => x >= s.t0 && x < s.t1);
    const mid = ts.length ? (Math.min(...ts) + Math.max(...ts)) / 2 : (s.t0 + s.t1) / 2;
    const after = ts.length ? Math.min(...ts) + 0.3 : s.t0 + 0.4;   // past the first pop-in, so its chip is fully drawn
    return clamp(Math.max(mid, after), s.t0 + 0.36, s.t1 - 0.02);
  }
  function sheetText(ctx, s) {   // the lines under a still, measured
    const w = SHEET.panelW - 8, out = [];
    setFont(ctx, 600, 22, FONT.body);
    out.push({ kind: 'hero', lines: wrap(ctx, `HERO (${s.zoneBad ? 'zone ?' : s.zone}): ${s.hero || 'none'}`, w, 2), font: [600, 22, FONT.body], lh: 28, color: s.zoneBad || !s.hero ? P.error : P.dim });
    setFont(ctx, 700, 25, FONT.body);
    out.push({ kind: 'idea', lines: wrap(ctx, s.idea || '(no idea written)', w, 4), font: [700, 25, FONT.body], lh: 32, color: s.idea ? P.fg : P.error, gap: 8 });
    for (const b of s.beats) {
      setFont(ctx, 500, 21, FONT.body);
      const text = b.action || 'NO ACTION WRITTEN';
      out.push({ kind: 'beat', head: `${b.t.toFixed(2)}  "${String(b.word).toUpperCase()}"`, lines: wrap(ctx, text, w - 18, 3), font: [500, 21, FONT.body], lh: 27, color: b.bad ? P.error : P.fg, gap: 8 });
    }
    if (s.camera) { setFont(ctx, 500, 19, FONT.mono); out.push({ kind: 'cam', lines: wrap(ctx, `camera: ${s.camera}`, w, 2), font: [500, 19, FONT.mono], lh: 25, color: P.dim, gap: 8 }); }
    const h = 52 + out.reduce((a, o) => a + (o.gap || 0) + (o.head ? 26 : 0) + o.lines.length * o.lh, 0);
    return { out, h };
  }
  function sheetSize(ctx) {
    const rows = Math.ceil(shots.length / SHEET.cols);
    const texts = shots.map((s) => sheetText(ctx, s));
    const rowH = [];
    for (let r = 0; r < rows; r++) rowH.push(SHEET.stillH + Math.max(...texts.slice(r * SHEET.cols, r * SHEET.cols + SHEET.cols).map((x) => x.h)) + SHEET.gap + 8);
    const w = SHEET.margin * 2 + SHEET.cols * SHEET.panelW + (SHEET.cols - 1) * SHEET.gap;
    return { w, h: SHEET.margin + SHEET.head + rowH.reduce((a, b) => a + b, 0) + SHEET.margin - SHEET.gap, rowH, texts };
  }
  function drawSheet(ctx, size) {
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, size.w, size.h);
    const x0 = SHEET.margin;
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    setFont(ctx, 800, 60, FONT.display); ctx.fillStyle = P.fg;
    ctx.fillText(`ANIMATIC SHEET  ${A.name.toUpperCase()}`, x0, SHEET.margin);
    setFont(ctx, 500, 24, FONT.mono); ctx.fillStyle = P.dim;
    ctx.fillText(A.summary, x0, SHEET.margin + 72);
    if (A.world) { setFont(ctx, 500, 24, FONT.body); ctx.fillStyle = P.fg; ctx.fillText(wrap(ctx, `World: ${A.world}`, size.w - 2 * x0, 1)[0], x0, SHEET.margin + 110); }
    let y = SHEET.margin + SHEET.head;
    shots.forEach((s, n) => {
      const c = n % SHEET.cols, r = Math.floor(n / SHEET.cols);
      if (c === 0 && r > 0) y += size.rowH[r - 1];
      const x = x0 + c * (SHEET.panelW + SHEET.gap);
      const k = SHEET.panelW / W;
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, SHEET.panelW, SHEET.stillH); ctx.clip();
      ctx.translate(x, y); ctx.scale(k, k);
      drawFrame(ctx, sheetMoment(s));
      ctx.restore();
      ctx.lineWidth = 2; ctx.strokeStyle = s.problems.length ? P.error : rgba(P.fg, 0.35); ctx.strokeRect(x, y, SHEET.panelW, SHEET.stillH);
      // the label row
      let ty = y + SHEET.stillH + 12;
      let lx = x + pill(ctx, x, ty, s.id, { size: 21, fill: P.accent, color: P.onAccent, h: 34, padX: 12 }) + 10;
      setFont(ctx, 500, 19, FONT.mono); ctx.fillStyle = P.dim; ctx.textBaseline = 'middle';
      ctx.fillText(`${s.t0.toFixed(1)}-${s.t1.toFixed(1)}s`, lx, ty + 18);
      const toolBad = s.tool !== 'code' && !s.asset;
      pill(ctx, x + SHEET.panelW, ty, s.tool === 'code' ? 'CODE' : `${s.toolLabel}${s.asset ? '' : ' ?'}`, { size: 18, h: 34, padX: 10, align: 'right', fill: toolBad ? P.error : s.tool === 'code' ? null : P.fg, stroke: s.tool === 'code' ? rgba(P.fg, 0.5) : null, color: toolBad ? P.onError : s.tool === 'code' ? P.fg : P.bg });
      ty += 46;
      ctx.textBaseline = 'top';
      for (const o of size.texts[n].out) {
        ty += o.gap || 0;
        if (o.head) { setFont(ctx, 700, 19, FONT.mono); ctx.fillStyle = o.color === P.error ? P.error : P.accentText; ctx.fillText(o.head, x, ty); ty += 26; }
        setFont(ctx, ...o.font); ctx.fillStyle = o.color;
        o.lines.forEach((line) => { ctx.fillText(line, x + (o.kind === 'beat' ? 18 : 0), ty); ty += o.lh; });
      }
    });
  }

  /* ── the page handshake ────────────────────────────────────────────────────────────────────────────────────────── */
  const canvas = document.getElementById('c');
  const scale = Math.max(0.1, Math.min(2, Number(Q.get('scale')) || 1));
  const sheetMode = Q.has('sheet');
  const only = Q.get('only');
  const onlyShot = only ? shots.find((s) => s.id === only) : null;
  // a software canvas: Chromium moves a GPU canvas to software after a few pixel reads, which changes anti-aliasing, so frames would
  // depend on what was read before. Software from the start keeps every frame byte-identical (and makes the JPEG grab cheaper).
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let sheet = null;

  async function boot() {
    const faces = [`800 ${CAP.size}px "Barlow Condensed"`, '800 60px "Barlow Condensed"', '700 38px Inter', '600 31px Inter', '500 23px Inter',
      '700 40px "JetBrains Mono"', '500 26px "JetBrains Mono"'];
    await Promise.all(faces.map((f) => document.fonts.load(f).catch(() => null)));
    await document.fonts.ready;
    for (const s of shots) layouts.push(layoutShot(ctx, s));
    if (sheetMode) {
      sheet = sheetSize(ctx);
      canvas.width = sheet.w; canvas.height = sheet.h;
    } else {
      canvas.width = Math.round((W * scale) / 2) * 2; canvas.height = Math.round((H * scale) / 2) * 2;
    }
  }
  const ready = boot();

  function show(t) {
    if (sheetMode) { ctx.setTransform(1, 0, 0, 1, 0, 0); drawSheet(ctx, sheet); return; }
    let tt = Math.max(0, Math.min(Number(t) || 0, A.length - 1e-6));
    if (onlyShot) tt = Math.min(onlyShot.t0 + tt, onlyShot.t1 - 1e-6);
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawFrame(ctx, tt);
  }

  window.studio = {
    ready,
    length: sheetMode ? 1 : onlyShot ? onlyShot.t1 - onlyShot.t0 : A.length,
    show,
    grab: 'canvas',
  };
  // what frame t shows, for tests and tools: the shot, the hero and where its box is, the beats on screen, the caption so far
  window.animatic = {
    state(t) {
      const m = model(Math.max(0, Math.min(Number(t) || 0, A.length - 1e-6)));
      return {
        t: m.t, shot: m.shot.id, index: m.i, hero: m.shot.hero, heroBad: Boolean(m.shot.zoneBad || !m.shot.hero), zoneBad: m.shot.zoneBad || null,
        box: m.layout.box, chipsRegion: m.layout.chips, chips: m.chips.map((c) => ({ word: c.word, action: c.action, t: c.t, bad: c.bad || null })),
        caption: m.caption, cut: m.cut > 0, problems: m.shot.problems,
      };
    },
    sheetMoment: (id) => { const s = shots.find((x) => x.id === id); return s ? sheetMoment(s) : null; },
  };

  ready.then(() => {
    if (Q.has('t')) show(Number(Q.get('t')));
    else if (Q.has('play')) {
      document.body.classList.add('fit');
      show(0);
      const audio = new Audio('audio/vo.mp3');
      canvas.addEventListener('click', () => {
        audio.currentTime = 0; audio.play();
        const tick = () => { show(audio.currentTime); if (!audio.paused && !audio.ended) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
    } else show(0);
  });
})();
