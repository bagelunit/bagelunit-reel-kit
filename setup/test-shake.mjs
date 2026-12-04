#!/usr/bin/env node
// The shake check (studio/tools/shakecheck.py, also the "shake" row of kit qa and kit verify), on made-up videos, ffmpeg and numpy only:
//   - a steady slow pan and a hard cut with a white flash frame PASS
//   - the whole picture vibrating (a few pixels back and forth every frame) FAILS
//   - only a small label hopping left and right on a still picture FAILS (the case a whole-picture measure misses)
//   - a one-way move that stops (a push, then still) and a label that moves once PASS
// Needs ffmpeg and numpy: SKIPPED without. Run in CI: node setup/test-shake.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = path.join(REPO, 'studio', 'tools', 'shakecheck.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const has = (c, a = ['-version']) => spawnSync(c, a, { stdio: 'ignore' }).status === 0;
if (!has('ffmpeg') || spawnSync(PY, ['-c', 'import numpy'], { stdio: 'ignore' }).status !== 0) {
  console.log('SKIPPED: needs ffmpeg and numpy');
  process.exit(0);
}
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'shake-test-')));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });

const MAKE = `
import subprocess, sys, numpy as np
W, H, N = 270, 480, 120
rng = np.random.default_rng(7)
def tex(seed):
    r = np.random.default_rng(seed)
    a = r.random(((H + 16) // 8 + 1, (W + 80) // 8 + 1))
    big = np.kron(a, np.ones((8, 8)))[:H + 16, :W + 80]
    return (big * 200 + 20).astype(np.uint8)
T1, T2 = tex(1), tex(2)
def frame(kind, i):
    base = T1
    if kind == 'pan':
        x = i // 2
        f = base[8:H + 8, x:x + W].copy()
    elif kind == 'cut':
        f = (T1 if i < 60 else T2)[8:H + 8, 8:W + 8].copy()
        if i == 60: f[:] = 255
    elif kind == 'vibrate':
        off = (5 if i % 2 else -5) if 30 <= i < 80 else 0
        f = np.roll(base[8:H + 8, 8:W + 8], off, axis=1).copy()
    elif kind == 'label':
        f = base[8:H + 8, 8:W + 8].copy()
        off = (4 if i % 2 else -4) if 30 <= i < 80 else 0
        f[150:330, 30:250] = np.roll(T2[8:H + 8, 8:W + 8], off, axis=1)[150:330, 30:250]    # a big textured panel hopping 8 px
    elif kind == 'push':
        off = min(i, 40)
        f = np.roll(base[8:H + 8, 8:W + 8], off, axis=1).copy()
    elif kind == 'labelonce':
        f = base[8:H + 8, 8:W + 8].copy()
        off = 0 if i < 60 else 12
        f[150:330, 30:250] = np.roll(T2[8:H + 8, 8:W + 8], off, axis=1)[150:330, 30:250]
    return f
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', f'{W}x{H}', '-r', '30', '-i', '-',
                      '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '12', sys.argv[2]], stdin=subprocess.PIPE)
for i in range(N):
    p.stdin.write(frame(sys.argv[1], i).tobytes())
p.stdin.close(); p.wait()
`;
const mk = (kind) => {
  const out = path.join(tmp, kind + '.mp4');
  const r = spawnSync(PY, ['-c', MAKE, kind, out], { encoding: 'utf8' });
  assert.equal(r.status, 0, `${kind}: ${r.stderr}`);
  return out;
};
const run = (video) => {
  const r = spawnSync(PY, [TOOL, video, '--json'], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  assert.ok(r.stdout.trim(), r.stderr);
  return { status: r.status, ...JSON.parse(r.stdout) };
};
let ok = 0;
const check = (c, m) => { assert.ok(c, m); console.log('ok   ' + m); ok++; };

for (const kind of ['pan', 'cut', 'push', 'labelonce']) {
  const r = run(mk(kind));
  check(r.result === 'PASS' && r.status === 0, `${kind}: not a shake (${r.result}, ${r.seconds_flagged} s flagged)`);
}
let r = run(mk('vibrate'));
check(r.result === 'FAIL' && r.status === 1 && r.seconds_flagged >= 0.8, `the whole picture vibrating FAILS (${r.seconds_flagged} s flagged, ${JSON.stringify(r.stretches)})`);
r = run(mk('label'));
check(r.result === 'FAIL' && r.status === 1, `only a panel hopping left and right on a still picture FAILS (${r.seconds_flagged} s flagged, ${JSON.stringify(r.stretches)})`);
// the scene renderer takes each picture BEFORE it inspects the page (the inspection used to run first on every third frame, so every third
// frame of a scene video came out different: labels blinking, shading shifting, a picture that seemed to vibrate)
{
  const src = fs.readFileSync(path.join(REPO, 'studio', 'tools', 'scenes.mjs'), 'utf8');
  const loop = src.slice(src.indexOf('async function renderOne'), src.indexOf('await done;'));
  const shot = loop.indexOf("Page.captureScreenshot"), inspect = loop.indexOf('view.inspect(t)'), collect = loop.indexOf('ontext.collect(view.page)');
  check(shot > 0 && inspect > shot && collect > shot, 'scenes.mjs: the screenshot of a frame is taken before the page is inspected or probed');
}
// no style engine may register a shake that moves the picture: every shake-like registration is an amplitude of 0
{
  const dir = path.join(REPO, 'studio', 'styles');
  const bad = [];
  for (const style of fs.readdirSync(dir)) {
    for (const rel of ['engine.js', path.join('runtime', 'engine.js'), path.join('runtime', 'stage.js')]) {
      const f = path.join(dir, style, rel);
      if (!fs.existsSync(f)) continue;
      fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
        if (/shakes?\.push\(/.test(l) && /\b(amp|power):(?!\s*0\s*[,}])\s*[^,}\s][^,}]*/.test(l)) bad.push(`${style}/${rel}:${i + 1}`);
        if (/\bshakeFn\b/.test(l) && /(cam|camera)\.(tx|ty|tz)\s*\+=/.test(l)) bad.push(`${style}/${rel}:${i + 1}`);
      });
    }
  }
  check(bad.length === 0, 'no style engine registers a shake with an amplitude above 0' + (bad.length ? ': ' + bad.join(', ') : ''));
}
console.log(`\nshake check: ${ok} checks passed`);
