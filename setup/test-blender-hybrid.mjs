#!/usr/bin/env node
// The Blender hybrid layer: studio/blender (lib, recipes), studio/tools/blender.py (kit blender), studio/tools/blenderfit.py
// (kit blender-fit) and the compositing parts (styles/print/parts/blenderlayer.js, styles/depth/parts/blenderlayer.js). No network.
//   Without Blender: every .py compiles; the word-to-frame maths (beat.py); blender-fit's verdicts, warnings and recipe picks on
//   made-up plans; --apply sets only high-confidence untouched shots, keeps a backup and never touches an author's shot, and applies
//   nothing when Blender is missing; kit blender plan maps beat words to frames (cut and scenes alignment) and writes cues.json;
//   refusals (Blender missing, a shot id or model path that leaves the reel); check on synthetic RGBA frames (PASS, and FAIL for a
//   missing, black, opaque, cut-off frame and a beat off its word); the Print layer's frame choice and asset registration.
//   With Blender (skipped with a message when it is missing): the stage order is enforced, a 320x568 clay still, and a 6-frame RGBA
//   sequence of two recipes rendered and checked.
//   node setup/test-blender-hybrid.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const BLENDER_PY = path.join(TOOLS, 'blender.py');
const FIT_PY = path.join(TOOLS, 'blenderfit.py');
const LIB = path.join(REPO, 'studio', 'blender', 'lib');
const started = Date.now();
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));

const PY = ['python3', 'python'].find((c) => spawnSync(c, ['-c', 'import sys; assert sys.version_info[0] == 3'], { encoding: 'utf8' }).status === 0);
if (!PY) { console.log('SKIPPED: Python 3 was not found, so the Blender hybrid tests did not run'); process.exit(0); }
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'blender-hybrid-')));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
const NOPE = path.join(tmp, 'no-blender-here');
const run = (args, env = {}) => spawnSync(PY, args, { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...env }, timeout: 120000 });
const bl = (reel, ...a) => run([BLENDER_PY, reel, ...a]);
const blNo = (reel, ...a) => run([BLENDER_PY, reel, ...a], { BLENDER_PATH: NOPE });
const json = (r, what) => { try { return JSON.parse(r.stdout); } catch { fail(`${what}: no JSON (${(r.stderr || r.stdout).slice(-400)})`); return null; } };
const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ── a tiny PNG writer (RGBA, no filter) for synthetic frames ──
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
function png(w, h, px) {               // px(x, y) -> [r, g, b, a]
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 4 + 1) + 1 + x * 4; const [r, g, b, a] = px(x, y); raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const pngInfo = (file) => { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] }; };

// ── made-up words: word k is spoken at k * 0.4 s for 0.3 s; one short word (index 30) makes a 6-frame shot ──
function words() {
  const ws = [];
  let t = 0;
  for (let k = 0; k < 40; k++) {
    if (k === 30) { ws.push({ w: 'boom', s: +(t + 0.1).toFixed(3), e: +(t + 0.2).toFixed(3) }); t += 0.3; continue; }   // 0.1 s before: cut at t
    ws.push({ w: `word${k}`, s: +t.toFixed(3), e: +(t + 0.3).toFixed(3) });
    t += 0.4;
  }
  return ws;
}
const W = words();
function reel(name, style, shots, extra = {}) {
  const d = path.join(tmp, 'brand', 'reels', name);
  fs.mkdirSync(path.join(d, 'build'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'brand', 'brand.json'), JSON.stringify({ name: 'b', colors: { background: '#F5EFE6', ink: '#191614', accent: '#F2542D' } }));
  fs.writeFileSync(path.join(d, 'reel.json'), JSON.stringify({ style, presenter: false, ...extra }));
  fs.writeFileSync(path.join(d, 'build', 'words.json'), JSON.stringify(W));
  fs.writeFileSync(path.join(d, 'visual-plan.json'), JSON.stringify({ version: 1, style, shots }, null, 2));
  return d;
}
const shot = (id, words, o = {}) => ({ id, words, idea: '', hero: '', zone: 'full', beats: [], alive: ['x'], camera: 'drift', tool: 'code', asset: '', ...o });
const beatAt = (i, action = 'hit') => ({ word: W[i].w, index: i, t: W[i].s, action });

// 1. everything compiles
{
  const files = [BLENDER_PY, FIT_PY];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== '__pycache__') walk(p); } else if (e.name.endsWith('.py')) files.push(p); } })(path.join(REPO, 'studio', 'blender'));
  const r = run(['-c', 'import sys\nfor f in sys.argv[1:]:\n    compile(open(f, encoding="utf-8").read(), f, "exec")', ...files]);
  check(r.status === 0, `${files.length} Python files compile${r.status ? ': ' + r.stderr.slice(-300) : ''}`);
  const recipes = fs.readdirSync(path.join(REPO, 'studio', 'blender', 'recipes')).filter((f) => f.endsWith('.py'));
  const need = ['turntable', 'crane-reveal', 'push-in', 'pull-back', 'whip-pan', 'macro-glide', 'light-sweep', 'particle-burst', 'exploded-view', 'toon', 'text-extrude', 'pedestal'];
  check(need.every((r2) => recipes.includes(r2 + '.py')), `the shot vocabulary has a recipe each (${need.length})`);
  const md = fs.readFileSync(path.join(REPO, 'studio', 'blender', 'RECIPES.md'), 'utf8');
  check(recipes.every((f) => md.includes('`' + f.replace('.py', '') + '`')), 'RECIPES.md documents every recipe');
  const meta = json(run([BLENDER_PY, 'recipes', '--json']), 'recipes');
  check(meta && meta.length === recipes.length && meta.every((m) => m.good_for && m.not_for && m.params), 'every recipe says what it is good for, when not to use it, and its params');
}

// 2. the word-to-frame maths
{
  const r = run(['-c', `
import sys; sys.path.insert(0, ${JSON.stringify(LIB)})
import beat
assert beat.word_frame(5.04, 4.56) == 14 and beat.word_frame(4.56, 4.56) == 0 and beat.word_frame(4.575, 4.56) == 0 and beat.word_frame(4.578, 4.56) == 1
assert beat.clip_frames(4.56, 9.38) == 145 and beat.clip_frames(1.0, 1.0) == 1
cues = [0, 14, 43, 94]
env = [beat.envelope(f, cues) for f in range(145)]
assert beat.peaks(env) == cues, beat.peaks(env)
w = beat.waypoints(145, [14, 43, 94])
assert abs(w[14] - 0.25) < 1e-9 and abs(w[43] - 0.5) < 1e-9 and abs(w[94] - 0.75) < 1e-9 and w[0] == 0 and abs(w[-1] - 1) < 1e-9
assert all(b > a for a, b in zip(w, w[1:])), 'the move never parks'
print('OK')
`]);
  check(r.stdout.trim() === 'OK', 'word -> frame, the beat envelope peaks exactly on each cue, waypoints land on the cue frames and never park' + (r.stderr ? ': ' + r.stderr.slice(-300) : ''));
}

// 3. blender-fit on made-up plans
const FIT_SHOTS = [
  shot('01-hook', [0, 3], { idea: 'Three mistakes counted on big cards', hero: 'a headline card with the number three' }),
  shot('02-machine', [4, 7], { idea: 'The signup machine spins on its pedestal and spits out cards', hero: 'the signup machine, glossy and red', camera: 'orbit slowly' }),
  shot('03-dash', [8, 11], { idea: 'a dashboard with a bell icon and a chart', hero: 'the dashboard', tool: 'blender', asset: 'build/3d/03-dash/clip.webm' }),
  shot('04-gem', [12, 15], { idea: 'a crystal gem shatters into shards on the word', hero: 'a glass gem' }),
  shot('05-title', [16, 19], { idea: 'the brand name as a 3D title that extrudes', hero: '3D title of the brand name' }),
  shot('06-phone', [20, 23], { idea: 'the phone screen shows the notification', hero: 'a phone screen with a notification' }),
  shot('07-bottle', [24, 26], { idea: 'a bottle slides in from the left', hero: 'a bottle' }),
  shot('08-own', [27, 29], { idea: 'the product box turns on a turntable', hero: 'the product box', tool: 'blender', asset: 'renders/mine.mov' }),
  shot('09-fixed', [30, 33], { idea: 'the can rotates in a light sweep', hero: 'a can', tool_fixed: true }),
  shot('10-rest', [34, 39], { idea: 'a list of three steps', hero: 'a checklist' }),
];
{
  const d = reel('fit', 'print', FIT_SHOTS);
  const j = json(run([FIT_PY, d, '--json']), 'blender-fit --json');
  const by = Object.fromEntries((j?.shots || []).map((s) => [s.id, s]));
  check(by['01-hook']?.verdict === 'CODE' && by['10-rest']?.verdict === 'CODE' && by['06-phone']?.verdict === 'CODE', 'text, lists and a phone SCREEN are CODE');
  check(by['02-machine']?.verdict === 'BLENDER' && by['02-machine'].confidence === 'high' && by['02-machine'].subject === 'machine', 'a turning physical machine is BLENDER (high), subject machine');
  check(by['04-gem']?.verdict === 'BLENDER' && by['04-gem'].recipe === 'particle-burst', 'a shattering gem is BLENDER with the particle-burst recipe');
  check(by['05-title']?.verdict === 'BLENDER' && by['05-title'].recipe === 'text-extrude', 'a 3D title is BLENDER with text-extrude');
  check(by['07-bottle']?.verdict === 'EITHER', 'a physical object with no true-3D need is EITHER');
  check(by['03-dash']?.warnings.some((w) => /code does better/.test(w)), 'warns when Blender is used for a dashboard');
  check(by['02-machine']?.warnings.some((w) => /faking something plainly 3D/.test(w)), 'warns when code fakes a plainly 3D hero');
  check(fs.existsSync(path.join(d, 'build', 'blender-fit.json')), 'writes build/blender-fit.json');

  const before = fs.readFileSync(path.join(d, 'visual-plan.json'), 'utf8');
  const none = run([FIT_PY, d, '--apply'], { BLENDER_PATH: NOPE });
  check(/not on this computer/.test(none.stdout) && fs.readFileSync(path.join(d, 'visual-plan.json'), 'utf8') === before && !fs.existsSync(path.join(d, 'visual-plan.json.bak')),
    'without Blender --apply changes nothing and says to keep the shots in code');
  const fake = path.join(tmp, 'fake-blender'); fs.writeFileSync(fake, '#!/bin/sh\nexit 1\n'); fs.chmodSync(fake, 0o755);
  const ap = run([FIT_PY, d, '--apply'], { BLENDER_PATH: fake });
  const plan = readJSON(path.join(d, 'visual-plan.json'));
  const p = Object.fromEntries(plan.shots.map((s) => [s.id, s]));
  check(p['02-machine'].tool === 'blender' && p['02-machine'].recipe && p['02-machine'].asset === 'build/3d/02-machine/clip.webm' && p['02-machine'].tool_by === 'blender-fit',
    '--apply sets tool, recipe and asset on a high-confidence shot');
  check(p['08-own'].asset === 'renders/mine.mov' && !('recipe' in p['08-own']) && p['09-fixed'].tool === 'code' && p['03-dash'].asset === 'build/3d/03-dash/clip.webm',
    '--apply never touches a shot the author set (own asset, tool_fixed, an author-set blender shot)');
  check(p['07-bottle'].tool === 'code' && p['01-hook'].tool === 'code', '--apply leaves EITHER and CODE shots alone');
  check(fs.readFileSync(path.join(d, 'visual-plan.json.bak'), 'utf8') === before, '--apply keeps the original as visual-plan.json.bak');
  check(/applied: .*02-machine/.test(ap.stdout), '--apply says what it changed');
  const sc = reel('fit-scenes', 'comic', [FIT_SHOTS[1]]);
  run([FIT_PY, sc, '--apply'], { BLENDER_PATH: fake });
  check(readJSON(path.join(sc, 'visual-plan.json')).shots[0].asset === 'build/3d/02-machine/clip.mov', 'a scenes style gets clip.mov (ProRes 4444 keeps alpha in the ffmpeg overlay)');
}

// 4. kit blender plan, refusals
const PLAN_SHOT = shot('03-machine', [4, 12], { idea: 'the signup machine turns', hero: 'the signup machine', recipe: 'turntable', tool: 'blender', asset: 'build/3d/03-machine/clip.webm',
  beats: [beatAt(5), beatAt(8), beatAt(11)], params: { subject: 'machine' } });
{
  const d = reel('plan', 'print', [shot('01', [0, 3]), PLAN_SHOT, shot('04', [13, 39])]);
  const r = blNo(d, 'plan', '--no-measure', '--json');
  const j = json(r, 'plan --json');
  const s = j?.shots?.[0];
  const t0 = Math.round((W[4].s - 0.1) * 1000) / 1000;
  check(r.status === 0 && s && s.clip_start === t0 && s.align === 'cut', `plan runs without Blender; the clip starts on the cut (${t0} s)`);
  check(s && s.cues.map((c) => c.frame).join() === [5, 8, 11].map((i) => Math.floor((W[i].s - t0) * 30 + 0.5)).join(), 'each beat word maps to round((t - clip start) * 30)');
  check(s && s.frames === Math.floor((W[13].s - 0.1 - t0) * 30 + 0.5), 'the frame count is the shot length at 30 fps');
  const cues = readJSON(path.join(d, 'build', '3d', '03-machine', 'cues.json'));
  check(cues.place.w === 900 && cues.place.h === 1370 && fs.existsSync(path.join(d, 'build', '3d', '03-machine', 'params.json')), 'cues.json (placement from the zone) and params.json are written inside the reel');
  const human = blNo(d, 'plan', '--no-measure');
  check(/clay --shot 03-machine/.test(human.stdout) && /render --shot 03-machine/.test(human.stdout) && /never automatic/.test(human.stdout) && /not on this computer/.test(human.stdout),
    'plan prints the staged steps, the cost note and the Blender-missing fallback');
  const r60 = json(blNo(d, 'plan', '--no-measure', '--json', '--fps', '60'), 'plan --fps 60');
  check(r60 && r60.shots[0].frames === s.frames * 2, '--fps 60 doubles the frames');
  const refused = blNo(d, 'clay', '--shot', '03-machine');
  check(refused.status === 2 && /never downloads/.test(refused.stdout) && /keep this shot in code/.test(refused.stdout), 'a render stage refuses politely when Blender is missing');
  const bad = reel('bad-id', 'print', [shot('../evil', [0, 39], { tool: 'blender', recipe: 'turntable' })]);
  check(blNo(bad, 'plan', '--no-measure').status === 1 && !fs.existsSync(path.join(tmp, 'brand', 'reels', 'evil')), 'a shot id that would leave the reel folder is refused');
  const bad2 = reel('bad-model', 'print', [shot('m', [0, 39], { tool: 'blender', recipe: 'turntable', params: { model: '../../secret.glb' } })]);
  check(/inside the reel folder/.test(blNo(bad2, 'plan', '--no-measure').stdout), 'a model path outside the reel folder is refused');
  const sc = reel('plan-scenes', 'comic', [shot('01', [0, 3]), PLAN_SHOT, shot('04', [13, 39])]);
  const js = json(blNo(sc, 'plan', '--no-measure', '--json'), 'scenes plan');
  const mid = Math.round(((W[3].e + W[4].s) / 2) * 30) / 30;
  check(js && js.shots[0].align === 'scene' && Math.abs(js.shots[0].clip_start - mid) < 0.001 && js.shots[0].size.join() === '1080,1920',
    'a scenes style starts the clip on the scene\'s own cut (on a frame) at full frame, so the overlay sits at 0');
}

// 5. check on synthetic frames (no Blender needed, but ffprobe is)
if (spawnSync('ffprobe', ['-version']).status !== 0) console.log('SKIPPED part 5: ffprobe (ffmpeg) is not installed, so the check on synthetic frames did not run');
else {
  const d = reel('check', 'print', [shot('01', [0, 3]), PLAN_SHOT, shot('04', [13, 39])]);
  const j = json(blNo(d, 'plan', '--no-measure', '--json'), 'plan for check');
  const n = j.shots[0].frames, cues = j.shots[0].cues.map((c) => c.frame);
  const sd = path.join(d, 'build', '3d', '03-machine'), fd = path.join(sd, 'frames');
  const FW = 90, FH = 137;
  const draw = (o = {}) => {
    fs.rmSync(fd, { recursive: true, force: true }); fs.mkdirSync(fd, { recursive: true });
    for (let f = 0; f < n; f++) {
      if (o.skip === f) continue;
      const swell = cues.includes(f) ? 6 : (cues.some((c) => Math.abs(c - f) === 1) ? 3 : 0);
      const half = 18 + swell, cx = o.edge ? 8 : 45, cy = 68;
      const col = o.black === f ? [2, 2, 2] : [226, 59, 46];
      fs.writeFileSync(path.join(fd, String(f).padStart(4, '0') + '.png'), png(FW, FH, (x, y) => {
        if (Math.abs(x - cx) <= half && Math.abs(y - cy) <= half) return [...col, 255];
        return o.opaque === f ? [240, 240, 240, 255] : [0, 0, 0, 0];
      }));
    }
    fs.writeFileSync(path.join(sd, 'build.json'), JSON.stringify({ params_sha: 'x', keyed_beats: o.keyed || cues, edge_ok: false, coverage: null }));
  };
  const ck = () => { const r = blNo(d, 'check', '--shot', '03-machine', '--json'); return { r, j: json(r, 'check') }; };
  draw();
  let c = ck();
  check(c.r.status === 0 && c.j?.result === 'PASS' && c.j.beats.every((b) => b.delta === 0 && b.pixel_peak === b.frame), `check PASSes clean frames (${n} frames; keyed and pixel peaks on every beat)`
    + (c.j && c.j.result !== 'PASS' ? ': ' + c.j.errors.join('; ') : ''));
  check(fs.existsSync(path.join(sd, 'report.json')), 'check writes report.json');
  draw({ skip: 3 }); c = ck();
  check(c.r.status === 1 && c.j.errors.some((e) => /missing frames 3/.test(e)), 'a missing frame FAILs');
  draw({ black: 2 }); c = ck();
  check(c.j.errors.some((e) => /black on frames 2/.test(e)), 'a black frame FAILs');
  draw({ opaque: 4 }); c = ck();
  check(c.j.errors.some((e) => /^alpha: .*frames 4/.test(e)), 'an opaque background FAILs the transparency band');
  draw({ edge: true }); c = ck();
  check(c.j.errors.some((e) => /^edges:/.test(e)), 'a subject cut by the frame edge FAILs');
  draw({ keyed: cues.map((q) => q + 3) }); c = ck();
  check(c.j.errors.some((e) => /^beats:/.test(e)), 'a beat more than 1 frame off its word FAILs');
  const wordsNow = readJSON(path.join(d, 'build', 'words.json'));
  wordsNow[8].s += 0.2; fs.writeFileSync(path.join(d, 'build', 'words.json'), JSON.stringify(wordsNow));
  draw(); c = ck();
  check(c.j.errors.some((e) => /^plan:/.test(e)), 'a re-voice after the render is caught (the beat frames moved)');
  fs.writeFileSync(path.join(d, 'build', 'words.json'), JSON.stringify(W));
  fs.rmSync(fd, { recursive: true, force: true }); c = ck();
  check(c.r.status === 1 && /render first/.test(c.j.errors.join()), 'check without frames FAILs and says to render first');
}

// 6. the compositing parts
{
  const code = fs.readFileSync(path.join(REPO, 'studio', 'styles', 'print', 'parts', 'blenderlayer.js'), 'utf8');
  const drawn = [];
  const ctxStub = { save() {}, restore() {}, drawImage: (...a) => drawn.push(a), globalAlpha: 1 };
  const sandbox = {
    console: { warn() {} }, ASSETS: [], IMG: {},
    XMLHttpRequest: class { open(m, u) { this.u = u; } send() { this.status = 200; this.responseText = JSON.stringify({ fps: 30, frames: 4, clip_start: 2.0, place: { x: 60, y: 250, w: 900, h: 1370 }, frames_dir: 'build/3d/s1/frames' }); } },
    hasPixels: (im) => Boolean(im && im.naturalWidth),
    containImg: (ctx, im, x, y, w, h) => { ctx.drawImage(im, x, y, w, h); return { x, y, w, h }; },
    coverImg: (ctx, im, x, y, w, h) => ctx.drawImage(im, x, y, w, h),
  };
  vm.createContext(sandbox);
  const api = vm.runInContext(code + '\n;({ blenderClip, blenderLayer, blenderFrameAt, BLENDER })', sandbox);
  const clip = api.blenderClip('s1');
  check(sandbox.ASSETS.length === 4 && sandbox.ASSETS[3][1] === 'build/3d/s1/frames/0003.png' && clip.from === 2, 'print: blenderClip reads cues.json and registers every frame with ASSETS (preloaded before frame 0)');
  const fa = (t, b, a) => api.blenderFrameAt(clip, t, b, a);
  check(fa(1.9) === null && fa(1.9, 'hold') === 0 && fa(2.0) === 0 && fa(2.0 + 1 / 30) === 1 && fa(2.0 + 0.016) === 0 && fa(2.0 + 0.017) === 1 && fa(9) === 3 && fa(9, 'hide', 'hide') === null,
    'print: the frame for reel time t is the nearest rendered frame (hidden before, held after)');
  sandbox.ASSETS.forEach(([k]) => { sandbox.IMG[k] = { naturalWidth: 900, naturalHeight: 1370 }; });
  const box = api.blenderLayer(ctxStub, ctxStub, 2.07, { shot: 's1' });
  check(box && box.frame === 2 && drawn.length === 1 && drawn[0][1] === 60 && drawn[0][4] === 1370, 'print: blenderLayer draws that frame into the placement box and returns it');
  check(api.blenderLayer(ctxStub, ctxStub, 2.07, { shot: 'nope' }) === null, 'print: an unregistered shot draws nothing (and warns once)');
  try {
    const dep = await import(pathToFileURL(path.join(REPO, 'studio', 'styles', 'depth', 'parts', 'blenderlayer.js')).href);
    const same = [1.9, 2.0, 2.016, 2.017, 2.1, 9].every((t) => dep.frameAt(clip, t) === api.blenderFrameAt(clip, t));
    check(same && typeof dep.blenderPlane === 'function', 'depth: blenderPlane exists and picks the same frame as print for every t');
  } catch (e) {
    console.log('note: the depth part was not imported (' + e.message.split('\n')[0] + '); studio/node_modules may be missing');
  }
}

// 7. real renders, only with Blender
const found = (() => {
  const env = process.env.BLENDER_PATH;
  if (env) return fs.existsSync(env) ? env : null;
  const w = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' });
  if (w.status === 0 && w.stdout.trim()) return w.stdout.trim().split('\n')[0];
  return ['/Applications/Blender.app/Contents/MacOS/Blender'].find((p) => fs.existsSync(p)) || null;
})();
if (!found) {
  console.log('SKIPPED (no Blender on this computer): the real clay still and the 6-frame renders. Install Blender or set BLENDER_PATH to run them.');
} else {
  const six = (id, recipe, subject) => shot(id, [30, 30], { idea: 'x', hero: subject, tool: 'blender', recipe, asset: `build/3d/${id}/clip.webm`, beats: [beatAt(30)], params: { subject } });
  const d = reel('real', 'print', [shot('01', [0, 29]), six('r1', 'turntable', 'machine'), shot('02', [31, 39])]);
  const d2 = reel('real2', 'print', [shot('01', [0, 29]), six('r2', 'particle-burst', 'gem'), shot('02', [31, 39])]);
  for (const [dir, id] of [[d, 'r1'], [d2, 'r2']]) {
    const sd = path.join(dir, 'build', '3d', id);
    const order = bl(dir, 'render', '--shot', id, '--size', '320x568');
    check(order.status === 1 && /look before the full render/.test(order.stdout), `${id}: render refuses before clay, still and test`);
    const steps = ['clay', 'still', 'test'].map((st) => bl(dir, st, '--shot', id, '--size', '320x568'));
    check(steps.every((r) => r.status === 0), `${id}: clay, still and test run` + (steps.find((r) => r.status) ? ': ' + steps.find((r) => r.status).stdout.slice(-400) : ''));
    const clay = pngInfo(path.join(sd, '00-clay.png'));
    check(clay.w === 320 && clay.h === 568 && clay.colorType === 6, `${id}: 00-clay.png is a 320x568 RGBA still`);
    const ren = bl(dir, 'render', '--shot', id, '--size', '320x568');
    const frames = fs.readdirSync(path.join(sd, 'frames')).filter((f) => f.endsWith('.png'));
    const rep = readJSON(path.join(sd, 'report.json'));
    check(ren.status === 0 && frames.length === 6 && pngInfo(path.join(sd, 'frames', '0005.png')).colorType === 6, `${id}: 6 RGBA frames rendered (frames/0000-0005.png)`);
    check(rep.result === 'PASS' && rep.beats.every((b) => b.delta !== null && Math.abs(b.delta) <= 1), `${id}: check PASSes (beat on frame ${rep.beats.map((b) => b.frame)}, keyed ${rep.beats.map((b) => b.keyed)})`
      + (rep.result !== 'PASS' ? ': ' + rep.errors.join('; ') : ''));
    check(fs.existsSync(path.join(sd, 'clip.webm')) && fs.existsSync(path.join(sd, 'scene.blend')), `${id}: clip.webm and the saved scene.blend are there`);
  }
}
const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log(failures ? `\n${failures} failing (${secs} s)` : `\nall blender hybrid checks passed (${secs} s)`);
process.exit(failures ? 1 : 0);
