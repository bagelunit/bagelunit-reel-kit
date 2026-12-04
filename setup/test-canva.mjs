#!/usr/bin/env node
// The kit side of the Canva connector (studio/tools/canva.py), no network, no Canva, ffmpeg makes the pictures in temp folders:
//  brief: the exact format and size per kind, the words, the brand kit line (set or not); import: refuses a wrong size, a flat blank picture, a file that is not
//  an image and a missing file, accepts a right one into build/canva/ with provenance in build/canva.json (a second import counts up), and runs kit cover --image for a cover;
//  status. Skips with a message when ffmpeg is missing.
//   node setup/test-canva.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CANVA = path.join(REPO, 'studio', 'tools', 'canva.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const check = (c, m) => { if (c) ok(m); else { failures++; console.error('FAIL: ' + m); } };
const out = (r) => (r.stdout || '') + (r.stderr || '');
const canva = (...a) => spawnSync(PY, [CANVA, ...a], { encoding: 'utf8' });
if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) { console.log('skip: ffmpeg is not installed'); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canva-'));
const brand = path.join(tmp, 'b');
const reel = path.join(brand, 'reels', 'r');
fs.mkdirSync(reel, { recursive: true });
fs.mkdirSync(path.join(brand, 'brand'), { recursive: true });
fs.writeFileSync(path.join(brand, 'brand', 'brand.json'), JSON.stringify({ name: 'b', handle: '@b', colors: { accent: '#ff5500' }, tools: { canva: { on_brand: false, brand_kit_id: '' } } }));
fs.writeFileSync(path.join(reel, 'reel.json'), '{"style":"print"}');
const pic = (name, w, h, flat = false) => {
  const f = path.join(tmp, name);
  const src = flat ? `color=c=0xf5e6c8:s=${w}x${h}` : `testsrc2=s=${w}x${h}`;
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', src, '-frames:v', '1', f]);
  return f;
};

{ // brief
  let r = canva('brief', reel, '--kind', 'cover', '--text', 'Stop your automation breaking|3 mistakes');
  const t = out(r);
  check(r.status === 0 && /1080 x 1920/.test(t) && /Stop your automation breaking/.test(t) && /none set/.test(t) && fs.existsSync(path.join(reel, 'build', 'canva-brief.md')), 'brief: exact size, the words, and "no brand kit set" before the owner chose one');
  r = canva('brief', reel, '--kind', 'ad-4x5');
  check(/1080 x 1350/.test(out(r)) && /y 150\.\.1200/.test(out(r)), 'brief: a 4:5 ad is 1080 x 1350 with its own safe area');
  fs.writeFileSync(path.join(brand, 'brand', 'brand.json'), JSON.stringify({ name: 'b', tools: { canva: { on_brand: true, brand_kit_id: 'kABC123' } } }));
  r = canva('brief', reel);
  check(/use brand kit kABC123/.test(out(r)) && /no need to ask/.test(out(r)), 'brief: a standing brand-kit choice is used without asking');
  check(canva('brief', reel, '--kind', 'poster').status !== 0, 'brief: an unknown kind is refused');
}
{ // import refusals
  let r = canva('import', reel, '--file', pic('small.png', 540, 960), '--no-cover');
  check(r.status === 1 && /must be exactly 1080 x 1920/.test(out(r)), 'import: a wrong size is refused with the reason');
  r = canva('import', reel, '--file', pic('blank.png', 1080, 1920, true), '--no-cover');
  check(r.status === 1 && /flat colour/.test(out(r)), 'import: a blank picture is refused');
  const txt = path.join(tmp, 'page.html'); fs.writeFileSync(txt, '<html>not an image</html>');
  r = canva('import', reel, '--file', txt, '--no-cover');
  check(r.status === 1 && /export PNG/.test(out(r)), 'import: a file that is not a picture is refused');
  check(canva('import', reel, '--file', path.join(tmp, 'missing.png')).status !== 0, 'import: a missing file is an error');
  check(!fs.existsSync(path.join(reel, 'build', 'canva.json')), 'import: nothing is recorded for a refused file');
}
{ // import ok
  let r = canva('import', reel, '--file', pic('good.png', 1080, 1920), '--kind', 'cover', '--design-id', 'DAH123', '--url', 'https://canva.link/x', '--note', 'moved the handle into the safe area', '--no-cover');
  const rec = JSON.parse(fs.readFileSync(path.join(reel, 'build', 'canva.json'), 'utf8'));
  check(r.status === 0 && fs.existsSync(path.join(reel, 'build', 'canva', 'cover-1.png')) && rec.items[0].design_id === 'DAH123' && rec.items[0].note === 'moved the handle into the safe area' && rec.items[0].sha256.length === 64 && /content licence/.test(rec.licence_note), 'import: a good picture is copied into build/canva/ with its provenance and a licence note');
  r = canva('import', reel, '--file', pic('good2.png', 1080, 1920), '--kind', 'cover', '--no-cover');
  check(fs.existsSync(path.join(reel, 'build', 'canva', 'cover-2.png')) && JSON.parse(fs.readFileSync(path.join(reel, 'build', 'canva.json'), 'utf8')).items.length === 2, 'import: a second import is cover-2 and both are on record');
  r = canva('import', reel, '--file', pic('sq.png', 1080, 1080), '--kind', 'ad-1x1');
  check(r.status === 0 && fs.existsSync(path.join(reel, 'build', 'canva', 'ad-1x1-1.png')), 'import: a square ad image is accepted at 1080 x 1080 and never runs the cover step');
  r = canva('status', reel);
  check(/cover-1\.png/.test(out(r)) && /DAH123/.test(out(r)), 'status lists what is on record');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall canva checks passed');
process.exit(failures ? 1 : 0);
