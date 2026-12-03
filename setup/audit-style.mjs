#!/usr/bin/env node
// Audit one style end to end, with no key and no network: start a reel from the style's starter, make a stand-in or local voice,
// check it, render it at full size, run the picture checks (motion, text size and safe zone, frozen and black stretches) and cut a
// contact sheet to LOOK at. Nothing leaves the output folder.
//   node setup/audit-style.mjs <style id> [--out <folder>] [--keep]
// Needs the browser the studio uses (npm install and npm run browser inside studio/). Prints one report; exit code 1 when a hard
// check fails. The sheet is out/<id>/stills/sheet.jpg: always look at it, "no problems" is necessary, not sufficient.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(REPO, 'studio');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith('--'));
const flag = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
if (!id) { console.error('usage: node setup/audit-style.mjs <style id> [--out <folder>]'); process.exit(2); }

const reg = JSON.parse(fs.readFileSync(path.join(STUDIO, 'styles', 'STYLES.json'), 'utf8'));
const style = reg.styles.find((s) => s.id === id);
if (!style) { console.error(`no style "${id}". Styles: ${reg.styles.map((s) => s.id).join(', ')}`); process.exit(2); }
const out = path.resolve(flag('out') && flag('out') !== true ? flag('out') : path.join(os.tmpdir(), 'style-audit'));
const dir = path.join(out, id);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const run = (cmd, a, o = {}) => spawnSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 26, ...o });
const kit = (...a) => run(process.execPath, [path.join(STUDIO, 'tools', 'kit.mjs'), ...a, '--anywhere']);
const tail = (r, n = 6) => ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-n).join('\n');
let hard = 0;
const say = (m) => console.log(m);
const bad = (m) => { hard++; say(`FAIL  ${m}`); };

say(`== audit: ${style.name} (${id}, ${style.kind}) ==`);
const s1 = kit('start', dir, '--style', id);
if (s1.status !== 0) { bad(`kit start: ${tail(s1)}`); process.exit(1); }
say('ok    kit start made a reel from the starter');

// the voice: the local voice for a shot style, the stand-in tone for a scenes style (times are fake but real enough to cue on)
if (id === 'talking') { say('SKIP  talking needs a face video: the audit stops after start'); process.exit(0); }
let v;
if (style.kind === 'scenes') v = kit('scene', dir, 'stand-in');
else v = run(PY, [path.join(STUDIO, 'tools', 'voice.py'), dir, '--provider', 'local']);
if (v.status !== 0) { bad(`voice: ${tail(v)}`); process.exit(1); }
say('ok    voice made');

if (style.kind === 'scenes') {
  const plan = kit('scene', dir, 'plan');
  say(`${plan.status === 0 ? 'ok   ' : 'FAIL '} kit scene plan\n${tail(plan, 8).replace(/^/gm, '      ')}`);
  if (plan.status !== 0) hard++;
  const chk = kit('scene', dir, 'check');
  const full = chk.stdout + chk.stderr;
  const clean = chk.status === 0 && /scene check: no errors/.test(full);
  const problems = full.split('\n').filter((l) => /outside the safe area|PROBLEMS|not seekable|changed after seeking|\berror\b/i.test(l) && !/scene check: no errors|LOOK at every sheet/.test(l));
  if (!clean) { hard++; say(`FAIL  kit scene check (${problems.length} problem line(s)):\n${problems.slice(0, 14).map((l) => '      ' + l.trim()).join('\n') || '      ' + full.trim().split('\n').slice(-3).join(' | ')}`); }
  else say('ok    kit scene check: no errors, nothing outside the safe area, seeking is stable');
}

const r = kit('render', dir, '--final');
if (r.status !== 0) { bad(`kit render: ${tail(r, 10)}`); process.exit(1); }
say(`ok    ${(r.stdout + r.stderr).trim().split('\n').filter((l) => /^render:/.test(l)).pop() || 'rendered'}`);
const video = path.join(dir, 'build', 'video.mp4');
const q = run(PY, [path.join(STUDIO, 'tools', 'qa.py'), dir, video]);
for (const l of q.stdout.split('\n')) if (/^(PASS|WARN|FAIL|SKIPPED)\s+(motion|text|frozen|black)\b/.test(l)) {
  say((l.startsWith('PASS') ? 'ok    ' : l.startsWith('WARN') || l.startsWith('SKIPPED') ? 'note  ' : 'FAIL  ') + l.replace(/^\S+\s+/, ''));
  if (l.startsWith('FAIL')) hard++;
}
const len = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).stdout) || 10;
const times = [0.3, 0.2, 0.4, 0.55, 0.75, 0.92].map((f) => (len * f).toFixed(2));
const f = kit('frames', dir, ...times, '--sheet');
say(`${f.status === 0 ? 'ok   ' : 'FAIL '} frames at ${times.join(', ')} s: ${path.join(dir, 'stills', 'sheet.jpg')}  <- LOOK at this`);
if (f.status !== 0) hard++;
say(hard ? `\n${id}: ${hard} hard problem(s)` : `\n${id}: no hard problems (still read the sheet)`);
process.exit(hard ? 1 : 0);
