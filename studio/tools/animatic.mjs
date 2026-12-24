// animatic.mjs · kit animatic <reel> [--scale 0.5] [--out build/animatic.mp4] [--no-audio] [--fps 30]
// Draws the reel's visual plan (visual-plan.json, playbook/visual-plan.md) as a wireframe video with the real voice under it, so the
// timing, the pace and the layout can be seen at Gate B before any shot code exists. It only runs on a plan that passed
// `kit plan <reel> check` in this exact version (build/plan-check.json carries the plan's SHA-256).
//
// What it writes, in the reel folder:
//   animatic.html            a generated page (window.ANIMATIC, the plan digest, plus tools/animatic/animatic.js); written on every run
//   build/animatic.mp4       the wireframe video (or --out), at --scale (default 0.5, 540x960), with audio/vo.mp3 unless --no-audio
//   build/animatic-sheet.jpg one still per shot, 4 across, with its id, idea, hero and beats under it
//   build/animatic.json      {plan_sha256, rendered_at, video_sha256, seconds, ...} for Gate B
//
// It uses the same machinery as kit render: the reel's local server (tools/server.mjs), the studio's headless browser
// (tools/session.mjs openReel), the machine-wide render lock (exclusive) and an ffmpeg pipe of JPEG frames. It does not depend on the
// style's engine, only on its palette (STYLES.json, or the theme for print, talking and depth), so it works for every style.
// kit.mjs calls animatic(reel, flags); `node tools/animatic.mjs <reel folder> [flags]` runs it by itself.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exclusive, openReel } from './session.mjs';
import * as styleLib from './styles.mjs';
import * as aspects from './aspects.mjs';

export const TAIL = 0.6;                          // seconds after the last word, as the style pages do
export const SAFE = { x: 60, y: 250, w: 900, h: 1370 };
export const ZONES = { top: [250, 700], middle: [700, 1250], lower: [1250, 1620], full: [250, 1620] };   // playbook/visual-plan.md
export const OUTSIDE = { x: 60, y: 1650, w: 900, h: 230 };   // where a hero with no valid zone is drawn: in the platform's own strip, in red
const TOOLS = { code: 'CODE', blender: '3D', generated: 'GENERATED', clip: 'CLIP' };
const CAMERAS = ['hold-with-drift', 'push', 'drift', 'kick', 'cut', 'whip', 'hold'];
const ERROR_RED = '#E5252A';

const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const where = (dir) => { const r = path.relative(process.cwd(), dir); return !r ? '.' : r.startsWith('..') ? dir : r; };

/* ── palettes: scenes styles carry theirs in STYLES.json; the shot styles take it from their theme ─────────────────────── */
// print (styles/print/runtime/engine.js THEMES) and talking (styles/talking/runtime/th.js) presets: paper, accent, ink
const THEMES = {
  print: { studio: ['#F3F1EC', '#F2542D', '#151515'], harbor: ['#EDF0F2', '#1F5EFF', '#12161D'], ochre: ['#F3EEE2', '#D49A1E', '#1A1712'], ink: ['#F1F1EF', '#151515', '#0F0F0F'] },
  talking: { studio: ['#F4F1EA', '#E5482D', '#161514'], harbor: ['#EDF1F1', '#0B6E99', '#0F1B22'], ochre: ['#F5F0E3', '#D4911A', '#1B1712'], ink: ['#F2F1EE', '#1C1C1C', '#111111'] },
  depth: { studio: ['#E9DFD1', '#D9653B', '#17161A'] },   // warm plaster, the depth overlay accent, its ink (styles/depth/runtime/overlay.js)
};
const OLD_THEME_NAMES = { clay: 'studio', cobalt: 'harbor', forest: 'ochre', mono: 'ink' };

const hexOk = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
function mix(a, b, k) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((A >> s) & 255) * (1 - k) + ((B >> s) & 255) * k);
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// the animatic's colours for a reel: {bg, fg, accent, muted} from the style, plus derived text colours that stay readable on any palette
export function paletteFor(cfg) {
  const style = cfg.style, info = styleLib.info(style);
  let base;
  if (info && info.palette && hexOk(info.palette.background) && hexOk(info.palette.foreground) && hexOk(info.palette.accent)) {
    base = { bg: info.palette.background, fg: info.palette.foreground, accent: info.palette.accent, muted: hexOk(info.palette.muted) ? info.palette.muted : null, source: 'STYLES.json' };
  } else {
    const table = THEMES[style] || THEMES.print;
    const th = typeof cfg.theme === 'string' ? { preset: cfg.theme } : cfg.theme && typeof cfg.theme === 'object' ? cfg.theme : {};
    const preset = table[OLD_THEME_NAMES[th.preset] || th.preset] || table.studio;
    base = { bg: preset[0], accent: preset[1], fg: preset[2], muted: null, source: `${THEMES[style] ? style : 'print'} theme ${th.preset && table[OLD_THEME_NAMES[th.preset] || th.preset] ? th.preset : 'studio'}` };
    if (hexOk(th.paper)) base.bg = th.paper.trim();
    if (hexOk(th.accent)) base.accent = th.accent.trim();
    if (hexOk(th.ink)) base.fg = th.ink.trim();
  }
  const up = (h) => h.toUpperCase();
  const bg = up(base.bg), fg = up(base.fg), accent = up(base.accent);
  return {
    bg, fg, accent, muted: base.muted ? up(base.muted) : mix(fg, bg, 0.45), source: base.source,
    dim: mix(fg, bg, 0.4),                                                  // secondary text (a style's own "muted" can be a light tint)
    onAccent: contrast(accent, bg) >= contrast(accent, fg) ? bg : fg,       // text set on an accent fill
    accentText: contrast(accent, bg) >= 2.2 ? accent : fg,                  // the accent as text on the background, when it reads
    error: ERROR_RED, onError: '#FFFFFF',
  };
}

/* ── the gate in front: a plan that passed its check, for this exact file ───────────────────────────────────────────────── */
export class AnimaticError extends Error {}
const refuse = (msg) => { throw new AnimaticError(msg); };

const passed = (c) => c && (c.pass === true || c.passed === true || c.ok === true || ['PASS', 'PASSED'].includes(String(c.result ?? c.status ?? c.verdict ?? '').toUpperCase()));
const checkedSha = (c) => c && (c.plan_sha256 ?? c.sha256 ?? c.plan_sha ?? null);

// reads the plan, its check, the words and reel.json; refuses in plain words when any is missing, failed or stale
export function loadPlan(reel) {
  const dir = reel.dir, me = where(dir);
  const planFile = path.join(dir, 'visual-plan.json');
  if (!fs.existsSync(planFile)) refuse(`there is no visual-plan.json in ${me} yet. Draft it with  kit plan ${me} init , write the creative fields, then  kit plan ${me} check .`);
  let plan;
  try { plan = readJSON(planFile); } catch (e) { refuse(`visual-plan.json is not valid JSON (${e.message}). Fix it, then run  kit plan ${me} check .`); }
  const planSha = sha256(planFile);
  const checkFile = path.join(dir, 'build', 'plan-check.json');
  if (!fs.existsSync(checkFile)) refuse(`the plan has not been checked yet (no build/plan-check.json). Run  kit plan ${me} check , fix what it lists, then run kit animatic again.`);
  let check;
  try { check = readJSON(checkFile); } catch { refuse(`build/plan-check.json cannot be read. Run  kit plan ${me} check  again.`); }
  if (!passed(check)) refuse(`the last plan check FAILED (build/plan-check.json). Fix what it lists in visual-plan.json, then run  kit plan ${me} check  until it says PASS.`);
  if (checkedSha(check) !== planSha) refuse(`visual-plan.json changed after it was checked (build/plan-check.json is for another version of the plan). Run  kit plan ${me} check  again.`);
  const wordsFile = path.join(dir, 'build', 'words.json');
  if (!fs.existsSync(wordsFile)) refuse(`there is no build/words.json in ${me}: voice the script first. The animatic times every shot on the spoken words.`);
  let words = readJSON(wordsFile);
  if (words && !Array.isArray(words) && Array.isArray(words.words)) words = words.words;
  if (!Array.isArray(words) || !words.length) refuse('build/words.json has no words in it: voice the script again.');
  if (!Array.isArray(plan.shots) || !plan.shots.length) refuse(`visual-plan.json has no shots. Run  kit plan ${me} init , then check it.`);
  return { plan, planSha, check, words: words.map((w) => ({ w: String(w.w ?? w.word ?? ''), s: Number(w.s ?? w.start), e: Number(w.e ?? w.end ?? w.s ?? w.start) })) };
}

/* ── the digest the page draws: every shot timed on the words, its zone as a box, and each problem it shows in red ─────── */
const norm = (w) => String(w ?? '').toLowerCase().replace(/[^\p{L}\p{N}%$]+/gu, '');

export function digest(reel, plan, words, palette = paletteFor(reel.cfg)) {
  const n = words.length, length = round(Math.max(words[n - 1].e, words[n - 1].s) + TAIL, 3);
  const inRange = (k) => Number.isInteger(k) && k >= 0 && k < n;
  // a reel that declares feed placements (reel.json "placements"): the zones are mapped into the safe box every crop keeps
  const multi = aspects.isMulti(reel.cfg), sbox = multi ? aspects.safeBox(reel.cfg) : null;
  const zones = multi ? aspects.zoneBands(reel.cfg) : ZONES, safe = multi ? { x: sbox[0], y: sbox[1], w: sbox[2] - sbox[0], h: sbox[3] - sbox[1] } : SAFE;
  const shots = plan.shots.map((s, i) => {
    const [a, b] = Array.isArray(s.words) ? s.words.map(Number) : [NaN, NaN];
    const w0 = inRange(a) ? a : 0, w1 = inRange(b) ? b : n - 1;
    const problems = [];
    const zone = String(s.zone ?? '').trim().toLowerCase();
    let box, zoneBad = null;
    if (zones[zone]) box = { x: safe.x, y: zones[zone][0], w: safe.w, h: zones[zone][1] - zones[zone][0] };
    else { box = { ...OUTSIDE }; zoneBad = zone ? `zone "${s.zone}" is not top, middle, lower or full` : 'no zone'; problems.push(`hero outside the safe area (${zoneBad})`); }
    if (!String(s.hero ?? '').trim()) problems.push('no hero');
    const beats = (Array.isArray(s.beats) ? s.beats : []).map((bt) => {
      const k = Number.isInteger(bt.index) ? bt.index : null;
      const t = k !== null && inRange(k) ? words[k].s : Number(bt.t) || 0;
      const action = String(bt.action ?? '').trim();
      let bad = null;
      if (!action) bad = 'no action';
      else if (k === null || k < w0 || k > w1) bad = 'word not in this shot';
      if (bad) problems.push(`beat "${bt.word ?? (k !== null && inRange(k) ? words[k].w : '?')}": ${bad}`);
      return { word: String(bt.word ?? (k !== null && inRange(k) ? words[k].w : '')), index: k, t: round(t), action, bad };
    }).sort((x, y) => x.t - y.t);
    const tool = String(s.tool || 'code').toLowerCase();
    const asset = String(s.asset ?? '').trim();
    if (tool !== 'code' && !asset) problems.push(`tool ${tool} names no asset`);
    const camera = String(s.camera ?? '').trim();
    const cameraKind = CAMERAS.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(camera)) || null;
    const cw = camera.match(/\bon\s+["'\u2018\u201c]?([^"'\u2019\u201d\s,.;]+)/i);
    let cameraT = null, cameraWord = cw ? cw[1] : null;
    if (cameraWord) for (let k = w0; k <= w1; k++) if (norm(words[k].w) === norm(cameraWord)) { cameraT = round(words[k].s); break; }
    if (!camera) problems.push('no camera');
    if (!String(s.idea ?? '').trim()) problems.push('no idea');
    return {
      id: String(s.id || `shot-${i + 1}`), name: String(s.name ?? ''), idea: String(s.idea ?? '').trim(), hero: String(s.hero ?? '').trim(),
      zone, zoneBad, box, w0, w1, t0: 0, t1: 0, beats,
      on_stage: (Array.isArray(s.on_stage) ? s.on_stage : []).map(String).filter(Boolean),
      alive: (Array.isArray(s.alive) ? s.alive : []).map(String).filter(Boolean),
      camera, cameraKind, cameraWord, cameraT,
      tool, toolLabel: TOOLS[tool] || tool.toUpperCase(), asset, problems,
    };
  });
  // cuts land on each shot's first word; the first shot starts at 0 and the last runs to the tail
  shots.forEach((s, i) => { s.t0 = i === 0 ? 0 : round(words[s.w0].s); });
  shots.forEach((s, i) => { s.t1 = i + 1 < shots.length ? shots[i + 1].t0 : length; });
  const beatsN = shots.reduce((a, s) => a + s.beats.length, 0);
  const styleName = styleLib.info(reel.cfg.style)?.name || reel.cfg.style;
  const summary = `${styleName} · ${shots.length} shots · ${length.toFixed(1)} s · avg shot ${(length / shots.length).toFixed(1)} s · ${beatsN} beats · ${((beatsN + shots.length - 1) / length).toFixed(2)} changes/s`;
  return {
    generated: 'kit animatic', name: String(reel.name || reel.cfg.name || path.basename(reel.dir)), style: reel.cfg.style, styleName,
    palette, length, summary, world: String(plan.concept?.world ?? '').trim(),
    words: words.map((w) => ({ w: w.w, s: round(w.s), e: round(w.e) })), shots,
    ...(multi ? { placements: { ids: aspects.placementsOf(reel.cfg), safe, crops: aspects.cropsOf(reel.cfg) } } : {}),
  };
}

// animatic.html: the digest inline, the runtime from the studio folder (served as /studio/...), the kit's fonts
export function pageHtml(data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
  return `<!DOCTYPE html>
<!-- GENERATED by kit animatic (studio/tools/animatic.mjs) from visual-plan.json and build/words.json. Do not edit: every run of
     kit animatic writes it again. The drawing is studio/tools/animatic/animatic.js. ?t=3.5 one frame, ?play live, ?sheet the sheet. -->
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Animatic · ${data.name.replace(/[<&]/g, '')}</title>
  <link rel="stylesheet" href="/fonts/fonts.css">
  <style>
    html, body { margin: 0; background: #000; }
    canvas { display: block; }
    body.fit canvas { height: 100vh; width: auto; cursor: pointer; margin: 0 auto; }
  </style>
</head>
<body>
<canvas id="c" width="1080" height="1920"></canvas>
<script>window.ANIMATIC = ${json};</script>
<script src="/studio/tools/animatic/animatic.js"></script>
</body>
</html>
`;
}

export const PAGE = 'animatic.html';
export function writePage(reel, data) {
  const file = path.join(reel.dir, PAGE);
  fs.writeFileSync(file, pageHtml(data));
  return file;
}

/* ── ffmpeg ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
function hasFfmpeg() { const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return !r.error && r.status === 0; }
function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) refuse(`ffmpeg failed: ${args.join(' ').slice(0, 300)}`);
}
// the same JPEG-pipe encoder kit render uses for a draft
function encoder({ fps, w, h, out }) {
  return spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
    '-vf', `scale=${w}:${h}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709`, '-r', String(fps), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
}

/* ── kit animatic ────────────────────────────────────────────────────────────────────────────────────────────────────── */
// reel: {dir, cfg, name} as kit.mjs reelAt() returns it. flags: kit.mjs's parsed flags (scale, out, no-audio, fps).
// It takes the render lock itself: kit.mjs must NOT wrap it in exclusive() (the lock is not re-entrant).
// Throws AnimaticError with a plain-words reason (kit.mjs prints it with die()).
export async function animatic(reel, flags = {}) {
  const scale = flags.scale !== undefined && flags.scale !== true ? Number(flags.scale) : 0.5;
  if (!(scale > 0.05 && scale <= 1)) refuse('--scale takes a number from 0.1 to 1 (0.5 is 540x960)');
  const fps = flags.fps !== undefined && flags.fps !== true ? Number(flags.fps) : 30;
  if (!(fps >= 1 && fps <= 60)) refuse('--fps takes a number from 1 to 60');
  const silent = Boolean(flags['no-audio']);
  const out = path.resolve(reel.dir, typeof flags.out === 'string' ? flags.out : 'build/animatic.mp4');
  const build = path.join(reel.dir, 'build');

  const { plan, planSha, words } = loadPlan(reel);
  const vo = path.join(reel.dir, 'audio', 'vo.mp3');
  if (!silent && !fs.existsSync(vo)) refuse(`there is no audio/vo.mp3 to put under the animatic: voice the script first, or run  kit animatic ${where(reel.dir)} --no-audio  for a silent one.`);
  if (!hasFfmpeg()) refuse('ffmpeg is not installed, so the animatic cannot be encoded. Install it (SETUP.md), then run kit animatic again.');

  const palette = paletteFor(reel.cfg);
  const data = digest(reel, plan, words, palette);
  writePage(reel, data);
  fs.mkdirSync(build, { recursive: true });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const picture = path.join(build, '.animatic-picture.mp4');
  const sheetFile = path.join(build, 'animatic-sheet.jpg');
  const began = Date.now(), elapsed = () => ((Date.now() - began) / 1000).toFixed(1);
  let frames = 0;

  await exclusive(async () => {
    const view = await openReel(reel, { scale, page: PAGE, query: `?scale=${scale}`, fail: refuse });
    try {
      const seconds = view.info.seconds;
      const w = Math.round((1080 * scale) / 2) * 2, h = Math.round((1920 * scale) / 2) * 2;
      const pipe = encoder({ fps, w, h, out: picture });
      let pipeError = null;
      pipe.on('error', (e) => { pipeError = e; });
      const closed = new Promise((r) => pipe.on('close', r));
      const count = Math.max(1, Math.round(seconds * fps));
      const write = async (buf) => { if (!pipe.stdin.write(buf)) await new Promise((r) => pipe.stdin.once('drain', r)); };
      await write(await view.frameAt(0, 0.9));    // the first frame through the shared path, so drawing errors are reported by time
      const BATCH = 8;                            // then several frames per round trip to the page
      for (let k = 1; k < count; k += BATCH) {
        const ts = [];
        for (let j = k; j < Math.min(count, k + BATCH); j++) ts.push(j / fps);
        const jpgs = await view.page.evaluate(async ({ ts: list }) => {
          const c = document.getElementById('c'), outList = [];
          for (const t of list) { await window.studio.show(t); outList.push(c.toDataURL('image/jpeg', 0.9).split(',')[1]); }
          return outList;
        }, { ts });
        for (const b64 of jpgs) await write(Buffer.from(b64, 'base64'));
        if ((k - 1) % (BATCH * 8) === 0) process.stdout.write(`\ranimatic ${Math.round((100 * k) / count)}%  ${elapsed()} s `);
      }
      frames = count;
      pipe.stdin.end();
      await closed;
      if (pipeError || pipe.exitCode !== 0) refuse(`ffmpeg could not encode the animatic${pipeError ? `: ${pipeError.message}` : ''}`);
      // the sheet: the same page in its sheet mode, drawn once
      const base = view.page.url().split('?')[0];
      await view.page.goto(`${base}?sheet`, { timeout: 60000 });
      await view.page.waitForFunction(() => Boolean(window.studio && window.studio.ready), null, { timeout: 30000 });
      const jpg = await view.page.evaluate(async () => { await window.studio.ready; await window.studio.show(0); return document.getElementById('c').toDataURL('image/jpeg', 0.9).split(',')[1]; });
      fs.writeFileSync(sheetFile, Buffer.from(jpg, 'base64'));
    } finally { await view.close(); }
  });

  // the voice under the picture (padded or trimmed to the picture's length), or a silent file
  if (silent) fs.renameSync(picture, out);
  else {
    ffmpeg(['-i', picture, '-i', vo, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'apad', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
      '-t', String(data.length), '-movflags', '+faststart', out]);
    fs.rmSync(picture, { force: true });
  }
  const record = {
    plan_sha256: planSha,
    rendered_at: new Date().toISOString(),
    video: path.relative(reel.dir, out).split(path.sep).join('/'),
    video_sha256: sha256(out),
    seconds: data.length,
    sheet: path.relative(reel.dir, sheetFile).split(path.sep).join('/'),
    scale, fps, frames, audio: !silent, style: reel.cfg.style,
    shots: data.shots.length, beats: data.shots.reduce((a, s) => a + s.beats.length, 0),
    problems: data.shots.flatMap((s) => s.problems.map((p) => `${s.id}: ${p}`)),
  };
  fs.writeFileSync(path.join(build, 'animatic.json'), JSON.stringify(record, null, 2) + '\n');
  process.stdout.write('\r');
  console.log(`animatic: ${path.relative(reel.dir, out)}  (${data.length.toFixed(2)} s, ${Math.round(1080 * scale)}x${Math.round(1920 * scale)}, ${fps} fps, ${silent ? 'silent' : 'with the voice'}, ${elapsed()} s)`);
  console.log(`sheet:    ${path.relative(reel.dir, sheetFile)}   (open it and the video and LOOK: one still per shot, its idea and its beats)`);
  if (record.problems.length) console.log(`drawn in red (${record.problems.length}): ${record.problems.slice(0, 8).join('; ')}${record.problems.length > 8 ? '; ...' : ''}`);
  return record;
}

/* ── by itself: node tools/animatic.mjs <reel folder> [--scale 0.5] [--out file] [--no-audio] [--fps 30] ──────────────── */
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2), flags = {};
  const target = argv[0] && !argv[0].startsWith('--') ? argv[0] : null;
  const rest = argv.slice(target ? 1 : 0);
  for (let i = 0; i < rest.length; i++) {
    if (!rest[i].startsWith('--')) continue;
    const next = rest[i + 1], takes = next !== undefined && !next.startsWith('--');
    flags[rest[i].slice(2)] = takes ? next : true;
    if (takes) i++;
  }
  if (!target) { console.error('usage: node tools/animatic.mjs <reel folder> [--scale 0.5] [--out build/animatic.mp4] [--no-audio] [--fps 30]'); process.exit(1); }
  const dir = path.resolve(target);
  let cfg = null;
  try { cfg = readJSON(path.join(dir, 'reel.json')); } catch { /* reported below */ }
  if (!cfg) { console.error(`kit: ${dir} has no reel.json, so it isn't a reel yet.`); process.exit(1); }
  try { await animatic({ dir, cfg, name: cfg.name || path.basename(dir) }, flags); }
  catch (e) { console.error(`kit: ${e.message}`); process.exit(1); }
}

export const RUNTIME = path.join(path.dirname(fileURLToPath(import.meta.url)), 'animatic', 'animatic.js');
