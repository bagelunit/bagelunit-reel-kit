#!/usr/bin/env node
// Plan versus render (studio/tools/tracecheck.py), with no key and no network, in temp folders. Every video here is made by ffmpeg from
// flat colour, boxes that land at exact times, an idle box that sways all the time, and film grain from the noise filter, with a
// matching visual-plan.json and a made-up build/words.json, so the answer is known in advance:
//  1. tracecheck.py --selftest (the window, status, still, zone and mask logic on made-up numbers)
//  2. refusals: no visual-plan.json, nothing rendered
//  (a) a box lands exactly on every beat and the background changes at every cut: PASS, every beat HIT, zones right, no still
//      shot; the same at 1080x1920 with grain, and as a 540x960 draft (build/draft.mp4)
//  (b) every box lands 0.5 s after its word: LATE findings and FAIL
//  (c) a full frame drifting all the time and nothing on the beats: beats MISSED (constant motion is not a hit), liveness fine
//  (d) a flat grey frame with grain only: ERRORs for still shots and the flat hook
//  (e) one cut where nothing changes: an ERROR for that cut only
//  (f) the plan puts a shot's hero in the wrong band: a zone WARN for that shot
//  and build/trace.json: written by default with the video's and the plan's SHA-256, not written with --no-write.
// Skips with a message when ffmpeg is missing.
//   node setup/test-trace.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TRACE = path.join(REPO, 'studio', 'tools', 'tracecheck.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (cond, m) => (cond ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const trace = (...a) => spawnSync(PY, [TRACE, ...a], { encoding: 'utf8' });
const has = (cmd) => spawnSync(cmd, ['-version'], { stdio: 'ignore' }).status === 0;
const writeJSON = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n');
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// -- 1. selftest ---------------------------------------------------------------------------------------------------------
{
  const r = trace('--selftest');
  check(r.status === 0 && /selftest: ok/.test(out(r)), `tracecheck.py --selftest${r.status ? ': ' + out(r).slice(-600) : ''}`);
}
if (!has('ffmpeg') || !has('ffprobe')) {
  console.log('SKIPPED: ffmpeg is not installed, so no test video can be made (the selftest above still ran)');
  process.exit(failures ? 1 : 0);
}
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kit-trace-')));

// -- the fixture: 18 words 0.45 s apart, three shots (top, middle, lower), two beats a shot 1.35 s apart ----------------
const WORDS = Array.from({ length: 18 }, (_, i) => ({ w: `word${i}`, s: +(0.1 + 0.45 * i).toFixed(3), e: +(0.1 + 0.45 * i + 0.3).toFixed(3) }));
const TAIL = 0.6;
const END = +(WORDS[17].e + TAIL).toFixed(3);           // 8.65
const cutAt = (i) => (i === 0 ? 0 : +Math.min(WORDS[i].s, Math.max(WORDS[i].s - 0.1, WORDS[i - 1].e)).toFixed(3));
const SHOTS = [
  { id: '01-hook', words: [0, 5], zone: 'top', y: 400, beats: [1, 4] },
  { id: '02-middle', words: [6, 11], zone: 'middle', y: 900, beats: [7, 10] },
  { id: '03-lower', words: [12, 17], zone: 'lower', y: 1350, beats: [13, 16] },
].map((s, k, all) => ({ ...s, t0: cutAt(s.words[0]), t1: k + 1 < all.length ? cutAt(all[k + 1].words[0]) : END }));

function planFor(zones = {}) {
  return {
    version: 1, style: 'print',
    concept: { world: 'a test card', props: ['box', 'card', 'stamp'], wow: ['a box lands'], test: 'made for the trace test' },
    shots: SHOTS.map((s) => ({
      id: s.id, name: s.id, words: s.words, t0: s.t0, t1: s.t1, idea: 'a box lands on each beat', hero: 'the red box',
      zone: zones[s.id] || s.zone, on_stage: [], alive: ['the grey box sways'], camera: 'cut', new_props: [], tool: 'code', asset: '',
      sound: [], visual: '',
      beats: s.beats.map((i) => ({ word: WORDS[i].w, index: i, t: WORDS[i].s, action: 'a red box lands' })),
    })),
  };
}

// the video: k scales 1080x1920 canvas numbers to the picture size
function makeVideo(file, { w = 540, h = 960, late = 0, events = true, cuts = true, keepAt = null, drift = false, flat = false, grain = 0 } = {}) {
  const k = w / 1080, px = (v) => Math.round(v * k);
  const f = [`color=c=0xEFEBE3:s=${w}x${h}:r=30:d=${END}`];
  if (flat) f[0] = `color=c=0x808080:s=${w}x${h}:r=30:d=${END}`;
  else if (drift) f.push(`drawgrid=w=${px(80)}:h=${px(80)}:t=${px(20)}:c=0x404040`, 'scroll=h=0.004:v=0.002');
  else {
    if (cuts) {                                         // the cut: a new background for the middle shot (and back for the last one)
      const until = keepAt != null ? END : SHOTS[2].t0;
      f.push(`drawbox=x=0:y=0:w=iw:h=ih:color=0xC9D6E8:t=fill:enable='between(t,${SHOTS[1].t0},${until})'`);
    }
    // idle life: a grey box sways all the time (overlay, because drawbox reads its x only once)
    f[f.length - 1] += `[bg];color=c=0x333333:s=${px(240)}x${px(120)}:r=30:d=${END}[idle];[bg][idle]overlay=x='${px(120)}+${px(60)}*sin(2*PI*2*t)':y=${px(1700)}`;
    if (events) {
      for (const [n, s] of SHOTS.entries()) {
        s.beats.forEach((i, j) => {
          const t = +(WORDS[i].s + late).toFixed(3);
          const until = keepAt != null && n === keepAt ? END : s.t1;     // (e): the middle shot's boxes stay through the next cut
          f.push(`drawbox=x=${px(200 + 400 * j)}:y=${px(s.y)}:w=${px(160)}:h=${px(160)}:color=0xD9442B:t=fill:enable='between(t,${t},${until})'`);
        });
      }
    }
  }
  if (grain) f.push(`noise=alls=${grain}:allf=t+u`);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', f.join(','), '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo`,
    '-t', String(END), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg: ' + out(r).slice(-800));
}

function makeReel(name, video = {}, { zones = {}, draft = false } = {}) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, 'build'), { recursive: true });
  writeJSON(path.join(dir, 'reel.json'), { style: 'print', name, tail: TAIL });
  writeJSON(path.join(dir, 'build', 'words.json'), WORDS);
  writeJSON(path.join(dir, 'visual-plan.json'), planFor(zones));
  makeVideo(path.join(dir, 'build', draft ? 'draft.mp4' : 'video.mp4'), video);
  return dir;
}
function run(dir, ...extra) {
  const r = trace(dir, '--json', '--no-write', ...extra);
  try {
    return { status: r.status, j: JSON.parse(r.stdout), text: out(r) };
  } catch {
    return { status: r.status, j: null, text: out(r) };
  }
}
const kinds = (j, level, kind) => j.findings.filter((f) => f.level === level && f.kind === kind);
const statuses = (j) => j.beats.map((b) => b.status).join(' ');

// -- 2. refusals ---------------------------------------------------------------------------------------------------------
{
  const dir = path.join(tmp, 'refuse');
  fs.mkdirSync(path.join(dir, 'build'), { recursive: true });
  writeJSON(path.join(dir, 'reel.json'), { style: 'print', name: 'refuse' });
  let r = trace(dir);
  check(r.status !== 0 && /no visual-plan\.json/.test(out(r)), 'refuses a reel with no visual-plan.json, in plain words');
  writeJSON(path.join(dir, 'visual-plan.json'), planFor());
  r = trace(dir);
  check(r.status !== 0 && /nothing rendered yet/.test(out(r)), 'refuses a reel with nothing rendered');
}

// -- (a) on every beat ---------------------------------------------------------------------------------------------------
const exact = makeReel('a-exact');
{
  const { status, j, text } = run(exact);
  if (!j) fail('(a) trace gave no JSON: ' + text.slice(-800));
  else {
    check(status === 0 && j.result === 'PASS', `(a) boxes on every beat: PASS (${j.result}; ${j.findings.map((f) => f.kind + ' ' + f.message).join(' | ')})`);
    check(j.beats_total === 6 && j.beats_hit === 6 && j.hit_rate === 1, `(a) all 6 beats on time (${statuses(j)})`);
    check(j.beats.every((b) => b.status === 'HIT' && Math.abs(b.offset_ms) <= 100), `(a) every offset within 100 ms (${j.beats.map((b) => b.offset_ms).join(', ')})`);
    check(j.shots.every((s) => s.zone_ok === true), `(a) every shot's change is in its zone (${j.shots.map((s) => s.action_y).join(' / ')})`);
    check(j.shots.every((s) => s.still_longest === 0), '(a) no shot stands still (the idle box sways)');
    check(!kinds(j, 'ERROR', 'cut').length && !j.findings.some((f) => f.kind === 'hook'), '(a) every cut changes the picture and the hook is fine');
  }
}
{
  const dir = makeReel('a-full-grain', { w: 1080, h: 1920, grain: 10 });
  const { j, text } = run(dir);
  check(j && j.result === 'PASS' && j.beats_hit === 6, `(a) the same at 1080x1920 with film grain: PASS, 6 of 6 (${j ? statuses(j) : text.slice(-400)})`);
  check(j && j.shots.every((s) => s.zone_ok === true), '(a) 1080x1920: zones right');
}
{
  const dir = makeReel('a-draft', {}, { draft: true });
  const { j, text } = run(dir);
  check(j && j.result === 'PASS' && /draft\.mp4$/.test(j.video), `(a) a 540x960 draft in build/draft.mp4 is found and passes (${j ? j.video + ' ' + j.result : text.slice(-400)})`);
}

// -- (b) 0.5 s late ------------------------------------------------------------------------------------------------------
{
  const { status, j } = run(makeReel('b-late', { late: 0.5 }));
  const late = j.beats.filter((b) => b.status === 'LATE' && b.offset_ms >= 400 && b.offset_ms <= 600);
  check(late.length >= 5, `(b) boxes 0.5 s after the word: LATE (${statuses(j)}; ${j.beats.map((b) => b.offset_ms).join(', ')})`);
  check(kinds(j, 'WARN', 'beat').some((f) => /fired 0\.\d+ s after the word \(LATE\)/.test(f.message)), '(b) the finding says how late, in plain words');
  check(status === 1 && j.result === 'FAIL' && j.hit_rate < 0.7, `(b) FAIL (${j.hit_rate})`);
}

// -- (c) constant drift, nothing on the beats ---------------------------------------------------------------------------
{
  const { j } = run(makeReel('c-drift', { drift: true }));
  check(j.beats.every((b) => b.status === 'MISSED'), `(c) a frame drifting all the time: every beat MISSED, motion is not a hit (${statuses(j)})`);
  check(j.shots.every((s) => s.still_longest === 0 && s.still_share === 0), '(c) liveness is fine: nothing stands still');
  check(!j.findings.some((f) => f.kind === 'still' || f.kind === 'hook'), '(c) no still or hook finding');
  check(kinds(j, 'WARN', 'beat').some((f) => /did not change the picture: add the action on that word|did not change the picture \(/.test(f.message)), '(c) each miss says to add the action on its word');
}

// -- (d) a flat frame with grain only -------------------------------------------------------------------------------------
{
  const { status, j } = run(makeReel('d-grain', { flat: true, grain: 14 }));
  check(kinds(j, 'ERROR', 'still').length === 3, `(d) grain alone: every shot is still, an ERROR each (${kinds(j, 'ERROR', 'still').length})`);
  check(kinds(j, 'ERROR', 'hook').length === 1 && j.hook.flat_first_frame === true, '(d) the flat first frame with nothing moving is an ERROR');
  check(j.beats.every((b) => b.status === 'MISSED'), '(d) grain never counts as a beat');
  check(status === 1 && j.result === 'FAIL', '(d) FAIL');
}

// -- (e) a cut with no change ---------------------------------------------------------------------------------------------
{
  const { j } = run(makeReel('e-nocut', { keepAt: 1 }));
  const cuts = kinds(j, 'ERROR', 'cut');
  check(cuts.length === 1 && cuts[0].shot === '03-lower', `(e) the one cut where nothing changes is an ERROR, the other is not (${cuts.map((c) => c.shot).join(', ')})`);
  check(/nothing changes at the cut into 03-lower/.test(cuts[0]?.message || ''), '(e) the finding names the shot and the time');
  check(j.result === 'FAIL', '(e) FAIL');
}

// -- (f) the hero in the wrong band ---------------------------------------------------------------------------------------
{
  const dir = path.join(tmp, 'f-zone');
  fs.cpSync(exact, dir, { recursive: true });
  writeJSON(path.join(dir, 'visual-plan.json'), planFor({ '02-middle': 'lower' }));
  const { j } = run(dir);
  const z = kinds(j, 'WARN', 'zone');
  check(z.length === 1 && z[0].shot === '02-middle' && /outside its zone "lower"/.test(z[0].message), `(f) the action in the wrong band is a zone WARN for that shot only (${z.map((x) => x.shot).join(', ')})`);
  check(j.result === 'PASS', '(f) a zone mismatch alone is a warning, not a FAIL');
}

// -- build/trace.json ----------------------------------------------------------------------------------------------------
{
  const file = path.join(exact, 'build', 'trace.json');
  check(!fs.existsSync(file), '--no-write writes nothing');
  const r = trace(exact);
  check(r.status === 0 && /Beats/.test(r.stdout) && /PASS/.test(r.stdout) && fs.existsSync(file), 'the readable report prints and build/trace.json is written');
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const keys = ['ok', 'result', 'video', 'video_sha256', 'plan_sha256', 'beats_total', 'beats_hit', 'beats_missed', 'hit_rate', 'shots', 'findings', 'checked_at'];
  check(keys.every((k) => k in j), 'trace.json has every field of the contract');
  check(j.video_sha256 === sha(path.join(exact, 'build', 'video.mp4')) && j.plan_sha256 === sha(path.join(exact, 'visual-plan.json')), 'trace.json names the exact video and plan by SHA-256');
  check(j.shots.every((s) => ['id', 't0', 't1', 'still_longest', 'zone_ok'].every((k) => k in s)), 'every shot row has id, t0, t1, still_longest, zone_ok');
}

if (process.env.TRACE_KEEP) console.log('kept ' + tmp); else fs.rmSync(tmp, { recursive: true, force: true });
if (failures) {
  console.error(`\n${failures} trace check(s) failed`);
  process.exit(1);
}
console.log('\nplan vs render trace: all checks passed');
