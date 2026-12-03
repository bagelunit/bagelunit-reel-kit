#!/usr/bin/env node
// Comic: measure how tall the lettering really is on screen, over time.
//   node studio/styles/comic/tools/letter-sizes.mjs <reel> [--fps 30] [--hold 0.4] [--json <file>]
// Run it after `kit scene <reel> check` or `kit render <reel>` (it reads the built pages in <reel>/build/scenes/*.html).
// It seeks every scene page frame by frame and reads every lettering text the page draws (balloons, captions and their labels,
// SFX, titles): its font size times the camera zoom, the way the reader's phone sees it. A text counts only while it is drawn,
// at least half opaque, on the top page and on the canvas. For each item it reports:
//   held min  the smallest size the item keeps for --hold seconds in a row (0.4 s: long enough to be read). This is the number
//             that must be 44 px or more.
//   any min   the smallest size seen at any sampled frame (entrances and exits included; for information only).
// It reads the DOM, not the engine's own numbers, so it measures any version of the comic engine the same way.
// Exit code 1 when any held min is under 44 px.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const STUDIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { launch } = await import(pathToFileURL(path.join(STUDIO, 'tools', 'chromium.mjs')).href);

const args = process.argv.slice(2);
const reel = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
if (!reel) { console.error('usage: node studio/styles/comic/tools/letter-sizes.mjs <reel> [--fps 30] [--hold 0.4] [--json <file>]'); process.exit(2); }
const FPS = Number(opt('fps', 30)), HOLD = Number(opt('hold', 0.4)), MIN = 44;
const dir = path.join(path.resolve(reel), 'build', 'scenes');
const pages = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^[^.]+\.html$/.test(f)).sort() : [];
if (!pages.length) { console.error(`no built scene pages in ${dir}: run kit scene <reel> check first`); process.exit(2); }

// one sample: [{ id, kind, label, size }] for every lettering item visible at this frame (size = smallest visible text in it)
const SAMPLE = () => {
  const W = innerWidth, H = innerHeight;
  const KINDS = ['cb-balloon', 'cb-caption', 'cb-sfx', 'cb-logo', 'cb-lettering', 'cb-title'];
  if (!window.__lsItems) {
    window.__lsItems = [...document.querySelectorAll(KINDS.map((k) => 'g.' + k).join(','))].filter((g) => !KINDS.some((k) => g.parentElement.closest('g.' + k)));
  }
  const vis = (el) => {   // drawn and at least half opaque, walking up to the root
    let a = 1;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      a *= Number(cs.opacity);   // an SVG opacity attribute is a presentation attribute, so it is in the computed opacity
    }
    return a;
  };
  // the top page: the visible .cb-page with the highest z-index
  let top = null, topZ = -1e9;
  for (const p of document.querySelectorAll('.cb-page')) { if (getComputedStyle(p).display === 'none') continue; const z = Number(p.style.zIndex || 0); if (z > topZ) { topZ = z; top = p; } }
  const out = [];
  window.__lsItems.forEach((g, id) => {
    const pg = g.closest('.cb-page');
    if (pg && pg !== top) return;
    if (vis(g) < 0.5) return;
    let best = null;
    for (const tx of g.querySelectorAll('text')) {
      const spans = tx.querySelectorAll('tspan');
      if (spans.length && ![...spans].some((s) => s.getAttribute('opacity') !== '0')) continue;
      if (vis(tx) < 0.5) continue;
      const r = tx.getBoundingClientRect();
      if (r.width < 1 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) continue;
      const m = tx.getScreenCTM();
      if (!m) continue;
      const k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
      const size = parseFloat(tx.getAttribute('font-size')) * k;
      if (!(size > 0)) continue;
      if (best == null || size < best) best = size;
    }
    if (best == null) return;
    const cls = KINDS.find((k) => g.classList.contains(k)).slice(3);
    // the words once: balloons and captions are word tspans; 3D letters are drawn several times (extrusion), so take the top copy
    const words = [...g.querySelectorAll('tspan')].map((s) => s.textContent);
    const label = (words.length ? words.join(' ') : [...g.querySelectorAll('.cb-l3d')].map((l) => l.lastElementChild?.textContent || '').join('')).replace(/\s+/g, ' ').trim();
    out.push({ id, kind: cls, label, size: Math.round(best * 10) / 10 });
  });
  return out;
};

const browser = await launch();
const report = [];
let worst = Infinity, worstAny = Infinity;
try {
  for (const f of pages) {
    const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    await ctx.route('**/*', (r) => r.abort('blockedbyclient'));
    const page = await ctx.newPage();
    await page.setContent(fs.readFileSync(path.join(dir, f), 'utf8'), { waitUntil: 'load' });
    await page.evaluate(() => window.__scene.ready);
    const dur = await page.evaluate(() => window.__scene.duration);
    const n = Math.floor(dur * FPS);
    const items = new Map();
    for (let i = 0; i < n; i++) {
      const t = i / FPS;
      await page.evaluate((tt) => window.__scene.seek(tt), t);
      const got = await page.evaluate(SAMPLE);
      const seen = new Set();
      for (const it of got) {
        seen.add(it.id);
        if (!items.has(it.id)) items.set(it.id, { kind: it.kind, label: it.label, runs: [], cur: null });
        const rec = items.get(it.id);
        if (it.label.length > rec.label.length) rec.label = it.label;
        if (!rec.cur) { rec.cur = []; rec.runs.push(rec.cur); }
        rec.cur.push([t, it.size]);
      }
      for (const [id, rec] of items) if (!seen.has(id)) rec.cur = null;
    }
    await ctx.close();
    const rows = [];
    for (const [, rec] of items) {
      let held = Infinity, any = Infinity, shown = 0;
      for (const run of rec.runs) {
        shown += run.length / FPS;
        for (const [, s] of run) any = Math.min(any, s);
        const need = Math.max(1, Math.round(HOLD * FPS));
        for (let i = 0; i + need <= run.length; i++) {
          let mx = 0;
          for (let j = i; j < i + need; j++) mx = Math.max(mx, run[j][1]);
          held = Math.min(held, mx);
        }
      }
      rows.push({ kind: rec.kind, label: rec.label.slice(0, 40), held: held === Infinity ? null : held, any, shown: Math.round(shown * 100) / 100 });
      if (held !== Infinity) worst = Math.min(worst, held);
      worstAny = Math.min(worstAny, any);
    }
    report.push({ scene: f, duration: dur, items: rows });
    console.log(`\n${f} (${dur.toFixed(2)} s)`);
    for (const r of rows) console.log(`  ${r.held != null && r.held < MIN ? 'SMALL' : 'ok   '} ${r.kind.padEnd(9)} held min ${r.held == null ? '  (fleeting)' : String(r.held.toFixed(1)).padStart(6) + ' px'}  any ${r.any.toFixed(1).padStart(6)} px  shown ${r.shown.toFixed(2)} s  "${r.label}"`);
  }
} finally { await browser.close().catch(() => {}); }
console.log(`\nsmallest lettering held for ${HOLD} s: ${worst === Infinity ? 'none' : worst.toFixed(1) + ' px'} (must be ${MIN} or more); smallest at any frame: ${worstAny === Infinity ? 'none' : worstAny.toFixed(1) + ' px'}`);
const jf = opt('json', null);
if (jf) fs.writeFileSync(jf, JSON.stringify({ hold: HOLD, fps: FPS, heldMin: worst, anyMin: worstAny, scenes: report }, null, 1));
process.exit(worst < MIN ? 1 : 0);
