#!/usr/bin/env node
// The visual critic (studio/tools/look.py, kit look), its row in kit verify, and the build-stage fix loop (studio/tools/fixloop.py
// `build`), no key and no network, in temp folders. Needs ffmpeg and numpy for parts 1 to 4 (each says SKIPPED without); part 5 (the
// loop) needs only Python, with a made-up verify report (BAGELUNIT_FIX_VERIFY_JSON) and made-up draft bytes.
//  1. objective checks on made-up videos: a low-contrast text box is flagged and a high-contrast one is not; crowding and margins from
//     a text-box file; a pop (a hard jump away from a planned cut) is detected and not when the plan has a cut there; the stutter metric
//     tells smooth motion from judder (frames repeated between moving frames)
//  2. prepare: contact sheets (at most 9 frames, wide enough to read 44 px type), the brief with every frame's time, the plan's expected
//     action, the measured items, the checklist categories and the finding format
//  3. record: a valid findings file is stored with the video's sha256 and counts; a bad severity, category, area, time, sheet, empty fix,
//     an empty review that does not say how many sheets it saw, and a review for another video are all refused; status says what is open
//  4. verify's look row: none on a draft is a WARN with the exact words, none on a final is a FAIL, clean is PASS, minor or objective
//     warnings WARN, major or an objective error FAIL, a review of an older video counts as none
//  5. the build-stage loop: NEXT render, edit, look-prepare, review, record, edit with the work order; PASS; the best round is kept and
//     restore-best puts its shot files back; CONVERGED after the round limit and after three rounds without gain; a near miss earns 2
//   node setup/test-look.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kit-look-')));
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m, extra = '') => (c ? ok(m) : fail(m + (extra ? '\n' + extra : '')));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const run = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...o });
const has = (c) => !spawnSync(c, ['-version'], { stdio: 'ignore' }).error;
const HAS_FFMPEG = has('ffmpeg') && has('ffprobe');
const HAS_NUMPY = spawnSync(PY, ['-c', 'import numpy'], { stdio: 'ignore' }).status === 0;
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const wj = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n'); };
const rj = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const look = (reel, ...a) => run(PY, [path.join(TOOLS, 'look.py'), reel, ...a]);
const ff = (...a) => run('ffmpeg', ['-v', 'error', '-y', ...a]);

function reelOf(name) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, 'build'), { recursive: true });
  wj(path.join(dir, 'reel.json'), { style: 'print' });
  return dir;
}
const base = (w = 540, h = 960, d = 4) => `color=c=0x203040:s=${w}x${h}:r=30:d=${d}`;

if (HAS_FFMPEG && HAS_NUMPY) {
  // ---- 1. objective checks ---------------------------------------------------------------------------------------------
  // (a) contrast: a grey-on-grey box and a white-on-black box on the same frame (text drawn as three bars each; boxes in 1080x1920 px)
  const C = reelOf('contrast');
  const bars = (x, y, col) => [0, 1, 2].map((i) => `drawbox=x=${x + 12 + i * 90}:y=${y + 10}:w=60:h=30:color=${col}:t=fill`).join(',');
  const draft = path.join(C, 'build', 'draft.mp4');
  let r = ff('-f', 'lavfi', '-i', `color=c=0x6e6e6e:s=540x960:r=30:d=3,${bars(50, 400, '0x787878')},drawbox=x=45:y=595:w=310:h=60:color=black:t=fill,${bars(50, 600, 'white')}`,
    '-pix_fmt', 'yuv420p', draft);
  check(r.status === 0 && fs.existsSync(draft), 'made-up video for the contrast check');
  wj(path.join(C, 'build', 'text_boxes.json'), { seconds: 3, boxes: [
    { t0: 0, t1: 3, x: 100, y: 800, w: 300 * 2 / 1, h: 100, size: 56, label: 'faint' },
    { t0: 0, t1: 3, x: 100, y: 1200, w: 300 * 2 / 1, h: 100, size: 56, label: 'good' }] });
  r = look(C, 'prepare', '--json');
  const prep = rj(path.join(C, 'build', 'look', 'prepare.json'));
  const con = prep.objective.checks.find((c) => c.name === 'contrast');
  check(r.status === 0 && con.items.length === 1 && con.items[0].label === 'faint' && con.items[0].ratio < 2 && con.items[0].level === 'error' && con.status === 'FAIL',
    'a grey-on-grey text box is flagged as an unreadable contrast error and the white-on-black box is not', JSON.stringify(con));
  check(prep.objective.errors >= 1, 'the objective errors are counted in prepare.json');

  // (b) crowding and margins from a text-box file
  wj(path.join(C, 'build', 'text_boxes.json'), { seconds: 3, boxes: [
    ...Array.from({ length: 7 }, (_, k) => ({ t0: 0, t1: 3, x: 100, y: 300 + k * 150, w: 400, h: 60, size: 56, label: `line ${k}` })),
    { t0: 0, t1: 3, x: 10, y: 1700, w: 300, h: 60, size: 56, label: 'near the edge' },
    { t0: 0, t1: 3, x: 500, y: 1580, w: 300, h: 60, size: 56, label: 'low' },
    { t0: 0, t1: 3, x: 110, y: 330, w: 400, h: 60, size: 56, label: 'overlaps line 0' }] });
  look(C, 'prepare', '--json');
  const o2 = rj(path.join(C, 'build', 'look', 'prepare.json')).objective;
  const cr = o2.checks.find((c) => c.name === 'crowding'), mg = o2.checks.find((c) => c.name === 'margins');
  check(cr.status === 'FAIL' && cr.items.some((i) => i.count >= 9) && cr.items.some((i) => /drawn over each other/.test(i.what)),
    'nine text boxes at once (an error) and two drawn over each other are flagged', JSON.stringify(cr));
  check(mg.items.some((i) => i.level === 'error' && /frame edge/.test(i.what)) && mg.items.some((i) => /platform strip/.test(i.what)), 'a box within 24 px of the edge is an error, one in a platform strip a warning', JSON.stringify(mg));

  // (c) a pop: blue to yellow at 2.0 s with no cut in the plan; then the same with the cut planned
  const P = reelOf('pop');
  r = ff('-f', 'lavfi', '-i', 'color=c=blue:s=540x960:r=30:d=2', '-f', 'lavfi', '-i', 'color=c=yellow:s=540x960:r=30:d=2', '-filter_complex', '[0][1]concat=n=2:v=1:a=0', '-pix_fmt', 'yuv420p', path.join(P, 'build', 'draft.mp4'));
  const plan = (cut) => ({ version: 1, shots: [{ id: '01-a', t0: 0, t1: cut, idea: 'the blue hook', beats: [{ word: 'one', index: 0, t: 0.5, action: 'a ring pops' }] },
    { id: '02-b', t0: cut, t1: 4, idea: 'the yellow payoff', beats: [{ word: 'two', index: 5, t: 3, action: 'a number slams in' }] }] });
  wj(path.join(P, 'visual-plan.json'), plan(3.0));   // the plan's only cut is at 3.0 s: the jump at 2.0 s is not one of its cuts
  look(P, 'prepare', '--json');
  let pops = rj(path.join(P, 'build', 'look', 'prepare.json')).objective.checks.find((c) => c.name === 'pops');
  check(pops.items.length === 1 && Math.abs(pops.items[0].time - 2.0) < 0.1 && pops.status === 'FAIL', 'a hard jump at 2.0 s with no cut planned there is a pop', JSON.stringify(pops));
  wj(path.join(P, 'visual-plan.json'), plan(2.0));
  look(P, 'prepare', '--json');
  pops = rj(path.join(P, 'build', 'look', 'prepare.json')).objective.checks.find((c) => c.name === 'pops');
  check(pops.status === 'PASS' && pops.items.length === 0, 'the same jump at a planned cut is not a pop');
  fs.rmSync(path.join(P, 'visual-plan.json'));
  look(P, 'prepare', '--json');
  pops = rj(path.join(P, 'build', 'look', 'prepare.json')).objective.checks.find((c) => c.name === 'pops');
  check(pops.status === 'SKIPPED' && /no visual-plan/.test(pops.detail), 'without a plan or shot list a pop cannot be told from a cut: SKIPPED, with the reason');

  // (d) stutter: smooth motion vs frames repeated between moving frames (30 fps through 24 fps and back)
  const mover = `${base(540, 960, 5)}[b];color=c=white:s=80x800:r=30:d=5[w];[b][w]overlay=x='mod(t*200,460)':y=80`;
  const S1 = reelOf('smooth'), S2 = reelOf('stutter');
  ff('-f', 'lavfi', '-i', mover, '-pix_fmt', 'yuv420p', path.join(S1, 'build', 'draft.mp4'));
  ff('-f', 'lavfi', '-i', mover, '-vf', 'fps=24,fps=30', '-pix_fmt', 'yuv420p', path.join(S2, 'build', 'draft.mp4'));
  look(S1, 'prepare', '--json'); look(S2, 'prepare', '--json');
  const st1 = rj(path.join(S1, 'build', 'look', 'prepare.json')).objective.checks.find((c) => c.name === 'stutter');
  const st2 = rj(path.join(S2, 'build', 'look', 'prepare.json')).objective.checks.find((c) => c.name === 'stutter');
  check(st1.status === 'PASS' && st2.status !== 'PASS' && st2.items.length >= 1 && st2.items[0].rate >= 0.08, 'smooth motion passes the stutter metric; repeated frames between moving frames do not',
    JSON.stringify([st1, st2]));

  // ---- 2. prepare: sheets and the brief ------------------------------------------------------------------------------------
  wj(path.join(P, 'visual-plan.json'), plan(2.0));
  r = look(P, 'prepare');
  const pp = rj(path.join(P, 'build', 'look', 'prepare.json'));
  const brief = fs.readFileSync(path.join(P, 'build', 'look', 'brief.md'), 'utf8');
  const times = pp.sheets.flatMap((s) => s.frames.map((f) => f.t));
  check(r.status === 0 && pp.sheets.length >= 1 && pp.sheets.every((s) => s.frames.length <= 9 && fs.existsSync(path.join(P, s.file))), 'prepare writes build/look/sheet-NN.jpg with at most 9 frames each');
  check(times.some((t) => Math.abs(t - 0) < 0.01) && times.some((t) => Math.abs(t - 2.05) < 0.02) && times.some((t) => Math.abs(t - 2.2) < 0.02) && times.some((t) => Math.abs(t - 0.7) < 0.02)
    && times.some((t) => Math.abs(t - 1) < 0.02) && times.some((t) => Math.abs(t - 3) < 0.02), 'the frames include the first frame, the cut and 0.2 s after it, a beat 0.2 s after its time and the quarter points');
  const width = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', path.join(P, pp.sheets[0].file)]).stdout.trim();
  check(Number(width) >= 1200, `a sheet is wide enough to read 44 px type (${width} px for 3 frames across)`);
  check(/Already measured by code/.test(brief) && /EXPECTED on this beat: a ring pops/.test(brief) && /shot 02-b: the yellow payoff/.test(brief) && /Adjacent pairs/.test(brief)
    && ['text', 'spacing', 'imagery', 'font', 'animation', 'brand', 'seam'].every((c) => brief.includes(`**${c}**`)) && /"severity": "major"/.test(brief) && /playbook\/visual-review\.md/.test(brief),
  'the brief lists every frame with its time and the plan\'s expected action, what was measured, every checklist category and the finding format');
  r = look(P, 'prepare', '--per-sheet', '12', '--json');
  check(rj(path.join(P, 'build', 'look', 'prepare.json')).sheets.every((s) => s.frames.length <= 9), '--per-sheet is capped at 9 frames');
  look(P, 'prepare', '--json');

  // ---- 3. record and status ---------------------------------------------------------------------------------------------------
  const N = pp.sheets.length;
  const good = { sheets_reviewed: N, findings: [{ sheet: 1, time: 0.5, area: { x: 60, y: 900, w: 600, h: 120 }, severity: 'major', category: 'text', what: 'the caption is too faint', fix: 'scenes/01-a.js: use the ink token', file: 'scenes/01-a.js' },
    { sheet: 1, time: 1.0, area: { x: 0, y: 0, w: 1080, h: 200 }, severity: 'minor', category: 'spacing', what: 'chips are uneven', fix: 'even the gap to 24 px' }] };
  const F = path.join(tmp, 'findings.json');
  r = look(P, 'status', '--json');
  let sj = JSON.parse(r.stdout);
  check(r.status === 0 && sj.state === 'none' && sj.prepared === true && /prepare|record/.test(sj.next), 'status before any review: no review, the sheets are prepared, the next command is named');
  const bad = (mut, rx, what) => {
    const d = JSON.parse(JSON.stringify(good));
    mut(d);
    wj(F, d);
    const x = look(P, 'record', '--findings', F);
    check(x.status === 1 && rx.test(out(x)) && !fs.existsSync(path.join(P, 'build', 'look.json')), `record refuses ${what}`, out(x));
  };
  bad((d) => { d.findings[0].severity = 'huge'; }, /severity "huge"/, 'an unknown severity');
  bad((d) => { d.findings[0].category = 'vibes'; }, /category "vibes"/, 'an unknown category');
  bad((d) => { d.findings[0].area = { x: 1000, y: 100, w: 200, h: 50 }; }, /outside the 1080x1920 frame/, 'an area outside the frame');
  bad((d) => { d.findings[0].fix = '  '; }, /fix is empty/, 'an empty fix');
  bad((d) => { d.findings[0].time = 99; }, /time must be/, 'a time outside the video');
  bad((d) => { d.findings[0].sheet = 40; }, /sheet must be/, 'a sheet that does not exist');
  bad((d) => { d.findings = []; delete d.sheets_reviewed; }, /how many sheets/, 'an empty review that does not say how many sheets it saw');
  bad((d) => { d.sheets_reviewed = 0; }, /look at every sheet/, 'a review that looked at fewer sheets than were prepared');
  wj(F, good);
  r = look(P, 'record', '--findings', F);
  const doc = rj(path.join(P, 'build', 'look.json'));
  check(r.status === 0 && doc.video_sha256 === sha(path.join(P, 'build', 'draft.mp4')) && doc.counts.major === 1 && doc.counts.minor === 1 && doc.counts.critical === 0
    && doc.findings.length === 2 && doc.reviewed_at && doc.objective && /first to fix: \[major\] 0.5 s text/.test(out(r)), 'a valid findings file is stored with the video\'s sha256, the counts, the time and the objective checks', out(r));
  r = look(P, 'status', '--json');
  sj = JSON.parse(r.stdout);
  check(r.status === 1 && sj.state === 'current' && sj.verdict === 'FAIL' && sj.counts.major === 1 && /\[major\]/.test(sj.first_fix), 'status: reviewed, 1 major open, FAIL (exit 1), the first thing to fix');
  // another video: new bytes, the old sheets and review no longer belong to it
  const vid = path.join(P, 'build', 'draft.mp4');
  const keep = fs.readFileSync(vid);
  ff('-f', 'lavfi', '-i', 'color=c=red:s=540x960:r=30:d=3', '-pix_fmt', 'yuv420p', vid);
  r = look(P, 'record', '--findings', F);
  check(r.status === 1 && /another video/.test(out(r)), 'record refuses a review prepared from another video than the current one', out(r));
  r = look(P, 'status', '--json');
  sj = JSON.parse(r.stdout);
  check(sj.state === 'stale' && sj.verdict === 'NONE' && sj.prepared === false && /prepare/.test(sj.next), 'status: a review of an older video counts as none, and says to prepare again');
  fs.writeFileSync(vid, keep);

  // ---- 4. verify's look row ------------------------------------------------------------------------------------------------------
  const V = reelOf('verifyrow');
  fs.copyFileSync(path.join(P, 'build', 'draft.mp4'), path.join(V, 'build', 'draft.mp4'));
  const row = (args = ['--draft']) => {
    const x = run(PY, [path.join(TOOLS, 'verify.py'), V, ...args, '--json', '--no-write']);
    try { return JSON.parse(x.stdout).checks.find((c) => c.name === 'look'); } catch { return { status: 'ERR', detail: out(x).slice(-300) }; }
  };
  const writeLook = (counts, objective = { checks: [], errors: 0, warnings: 0 }, video = path.join(V, 'build', 'draft.mp4')) => {
    const fs_ = ['critical', 'major', 'minor'].flatMap((s) => Array.from({ length: counts[s] || 0 }, () => ({ sheet: 1, time: 1, area: { x: 0, y: 0, w: 100, h: 100 }, severity: s, category: 'text', what: 'w', fix: 'f' })));
    wj(path.join(V, 'build', 'look.json'), { video: 'build/draft.mp4', video_sha256: sha(video), reviewed_at: 'now', sheets_reviewed: 1, findings: fs_,
      counts: { critical: counts.critical || 0, major: counts.major || 0, minor: counts.minor || 0 }, objective });
  };
  let R = row();
  check(R.status === 'WARN' && R.detail.startsWith('no visual review of this video yet: run kit look prepare, review the sheets, kit look record'), 'verify look: no review of a draft is a WARN with the exact words', JSON.stringify(R));
  writeLook({ minor: 1 });
  R = row();
  check(R.status === 'WARN' && /1 minor/.test(R.detail), 'verify look: only minor findings open is a WARN');
  writeLook({});
  R = row();
  check(R.status === 'PASS', 'verify look: a clean review of this video is a PASS', JSON.stringify(R));
  writeLook({}, { checks: [], errors: 0, warnings: 2 });
  check(row().status === 'WARN', 'verify look: objective warnings are a WARN');
  writeLook({ major: 1 });
  R = row();
  check(R.status === 'FAIL' && /1 major/.test(R.detail), 'verify look: a major finding open is a FAIL');
  writeLook({}, { checks: [{ name: 'contrast', status: 'FAIL', detail: 'x', items: [{ time: 1, level: 'error', ratio: 1.2, need: 3, label: 'faint' }] }], errors: 1, warnings: 0 });
  R = row();
  check(R.status === 'FAIL' && /1 error/.test(R.detail), 'verify look: an objective error is a FAIL');
  writeLook({}, undefined, path.join(P, 'build', 'draft.mp4'));
  const doc2 = rj(path.join(V, 'build', 'look.json'));
  doc2.video_sha256 = 'f'.repeat(64);
  wj(path.join(V, 'build', 'look.json'), doc2);
  R = row();
  check(R.status === 'WARN' && /another video/.test(R.detail), 'verify look: a review of an older video counts as none');
  fs.rmSync(path.join(V, 'build', 'look.json'));
  ff('-f', 'lavfi', '-i', 'color=c=0x203040:s=1080x1920:r=30:d=3', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '3', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(V, 'build', 'fin.mp4'));
  fs.mkdirSync(path.join(V, 'out'), { recursive: true });
  fs.copyFileSync(path.join(V, 'build', 'fin.mp4'), path.join(V, 'out', 'v.mp4'));
  R = row(['--final']);
  check(R.status === 'FAIL' && /no visual review/.test(R.detail), 'verify look: no review of a final (1080x1920) is a FAIL', JSON.stringify(R));
} else {
  console.log('SKIPPED parts 1 to 4: need ffmpeg and numpy');
}

// ---- 5. the build-stage loop ------------------------------------------------------------------------------------------------------
{
  const B = reelOf('loop');
  const fixloop = (reel, ...a) => run(PY, [path.join(TOOLS, 'fixloop.py'), reel, ...a], { env: { ...process.env, BAGELUNIT_FIX_VERIFY_JSON: path.join(tmp, 'vrep.json') } });
  const verifyReport = (rows) => wj(path.join(tmp, 'vrep.json'), { result: rows.some((x) => x[1] === 'FAIL') ? 'FAIL' : 'PASS',
    checks: [['render', 'PASS', 'fresh'], ...rows, ['look', 'WARN', 'no visual review']].map(([name, status, detail]) => ({ name, status, detail: detail || name, recheck: `kit ${name} reel` })) });
  const shotFile = (reel, text) => { fs.mkdirSync(path.join(reel, 'scenes'), { recursive: true }); fs.writeFileSync(path.join(reel, 'scenes', '01-hook.js'), text); fs.writeFileSync(path.join(reel, 'timeline.js'), '// timeline\n'); };
  const draftOf = (reel, tag) => { fs.writeFileSync(path.join(reel, 'build', 'draft.mp4'), 'fake draft ' + tag); return sha(path.join(reel, 'build', 'draft.mp4')); };
  const lookJson = (reel, s, counts, findings = []) => wj(path.join(reel, 'build', 'look.json'), { video: 'build/draft.mp4', video_sha256: s, reviewed_at: 'now', sheets_reviewed: 1, findings,
    counts: { critical: 0, major: 0, minor: 0, ...counts }, objective: { checks: [], errors: 0, warnings: 0 } });
  const verdict = (r) => (out(r).match(/^(PASS|NEXT|CONVERGED)(?: \[(\w[\w-]*)\])?/m) || []).slice(1);
  wj(path.join(B, 'visual-plan.json'), { shots: [{ id: '01-hook', t0: 0, t1: 4, beats: [] }] });

  verifyReport([]);
  shotFile(B, '// v1\n');
  let r = fixloop(B, 'build');
  check(r.status === 1 && verdict(r)[0] === 'NEXT' && verdict(r)[1] === 'render', 'build loop: no draft yet is NEXT [render]', out(r));
  const s1 = draftOf(B, 'a');
  verifyReport([['pace', 'FAIL', 'below the bar; first still stretch 3.20-4.10s']]);
  r = fixloop(B, 'build');
  let order = fs.readFileSync(path.join(B, 'build', 'fix-brief-build.md'), 'utf8');
  check(verdict(r)[1] === 'edit' && /scenes\/01-hook\.js/.test(out(r)) && /\*\*pace\*\* FAIL: below the bar/.test(order) && /kit frames .* 3\.2 .*--sheet/.test(order) && /fix the CAUSE/i.test(order) && /re-render/.test(order),
    'build loop: a failing verify row is NEXT [edit]; the work order names the row, the frame times and the rule', out(r) + order);
  verifyReport([]);
  r = fixloop(B, 'build');
  check(verdict(r)[1] === 'look-prepare', 'build loop: verify clean, no review: NEXT [look-prepare]', out(r));
  wj(path.join(B, 'build', 'look', 'prepare.json'), { video_sha256: s1, sheets: [{ n: 1 }], objective: { checks: [], errors: 0, warnings: 0 } });
  r = fixloop(B, 'build');
  check(verdict(r)[1] === 'review', 'build loop: sheets prepared, no findings: NEXT [review]', out(r));
  fs.writeFileSync(path.join(B, 'build', 'look', 'findings.json'), '{}');
  fs.utimesSync(path.join(B, 'build', 'look', 'findings.json'), new Date(Date.now() + 5000), new Date(Date.now() + 5000));
  r = fixloop(B, 'build');
  check(verdict(r)[1] === 'record', 'build loop: findings written, not recorded: NEXT [record]', out(r));
  lookJson(B, s1, { major: 1 }, [{ sheet: 1, time: 2.4, area: { x: 60, y: 1500, w: 700, h: 120 }, severity: 'major', category: 'text', what: 'caption hits the belt', fix: 'move the caption up 120 px', file: 'scenes/01-hook.js' }]);
  r = fixloop(B, 'build');
  order = fs.readFileSync(path.join(B, 'build', 'fix-brief-build.md'), 'utf8');
  check(verdict(r)[1] === 'edit' && /caption hits the belt/.test(order) && /2\.4 s, text, x60 y1500 700x120/.test(order) && /FIX: move the caption up 120 px/.test(order) && /in shot 01-hook: scenes\/01-hook\.js/.test(order),
    'build loop: an open major finding is NEXT [edit] with its time, area, category, fix and the shot file in the work order', order);
  const led = rj(path.join(B, 'build', 'fix-rounds-build.json'));
  check(led.rounds.length === 1, 'build loop: the same shot files are one round however often status runs');
  check(fs.existsSync(path.join(B, 'build', 'fix-rounds-build', led.rounds[0].hash, 'scenes', '01-hook.js')), 'build loop: the shot files are snapshotted into build/fix-rounds-build/<hash>/');

  // round 2: edit, re-render (new draft), clean review -> PASS
  shotFile(B, '// v2 fixed\n');
  const s2 = draftOf(B, 'b');
  r = fixloop(B, 'build');
  check(verdict(r)[1] === 'look-prepare' && rj(path.join(B, 'build', 'fix-rounds-build.json')).rounds.length === 2, 'build loop: new shot files are round 2, the old review does not count for the new draft', out(r));
  lookJson(B, s2, {});
  r = fixloop(B, 'build', '--json');
  check(r.status === 0 && JSON.parse(r.stdout).verdict === 'PASS', 'build loop: no verify FAIL and a clean review of this draft is PASS (exit 0)', out(r));
  lookJson(B, s2, { minor: 2 });
  check(JSON.parse(fixloop(B, 'build', '--json').stdout).verdict === 'PASS', 'build loop: minor findings alone still pass');

  // the best round is kept; CONVERGED after the limit; restore-best
  const G = reelOf('conv');
  wj(path.join(G, 'visual-plan.json'), { shots: [{ id: '01-hook', t0: 0, t1: 4, beats: [] }] });
  const round = (n, rows, counts = null) => {
    shotFile(G, `// version ${n}\n`);
    const s = draftOf(G, 'g' + n);
    verifyReport(rows);
    if (counts) lookJson(G, s, counts);
    else fs.rmSync(path.join(G, 'build', 'look.json'), { force: true });
    return fixloop(G, 'build');
  };
  const two = [['pace', 'FAIL', 'x'], ['trace', 'FAIL', 'y']];
  const outs = [round(1, [['pace', 'FAIL', 'x']]), round(2, two), round(3, two), round(4, two)];
  check(outs.slice(0, 3).every((x) => verdict(x)[0] === 'NEXT'), 'build loop: rounds 1 to 3 are NEXT');
  check(verdict(outs[3])[0] === 'CONVERGED' && /restore-best/.test(out(outs[3])) && /never use an owner-only override/.test(out(outs[3])), 'build loop: 3 rounds in a row with no gain on the best is CONVERGED, with a plan to restore the best and go on', out(outs[3]));
  r = run(PY, [path.join(TOOLS, 'fixloop.py'), G, 'build', 'restore-best']);
  check(r.status === 0 && fs.readFileSync(path.join(G, 'scenes', '01-hook.js'), 'utf8') === '// version 1\n', 'build restore-best puts back the shot files of the best round (fewest verify FAILs)', out(r));
  check(!fs.existsSync(path.join(G, 'build', 'fix-rounds.json')), 'the script stage ledger is untouched by the build stage');

  // the round limit and a near miss
  const L = reelOf('limit');
  const Lround = (n, counts) => {
    fs.mkdirSync(path.join(L, 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(L, 'scenes', '01-hook.js'), `// L${n}\n`);
    const s = draftOf(L, 'l' + n);
    verifyReport([]);
    lookJson(L, s, counts);
    return fixloop(L, 'build');
  };
  const lim = [6, 5, 4, 3].map((m, i) => Lround(i + 1, { major: m }));
  check(lim.every((x) => verdict(x)[0] === 'NEXT'), 'build loop: four improving rounds are NEXT');
  const r5 = Lround(5, { major: 3 }), r6 = Lround(6, { major: 3 });
  check(verdict(r5)[0] === 'NEXT' && verdict(r6)[0] === 'CONVERGED', 'build loop: the round limit (6) is CONVERGED', out(r5) + out(r6));
  const M = reelOf('near');
  const Mround = (n, counts) => {
    fs.mkdirSync(path.join(M, 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(M, 'scenes', '01-hook.js'), `// M${n}\n`);
    const s = draftOf(M, 'm' + n);
    verifyReport([]);
    lookJson(M, s, counts);
    return run(PY, [path.join(TOOLS, 'fixloop.py'), M, 'build', '--max', '4'], { env: { ...process.env, BAGELUNIT_FIX_VERIFY_JSON: path.join(tmp, 'vrep.json') } });
  };
  const near = [6, 5, 3, 2, 1, 1].map((m, i) => Mround(i + 1, { major: m }));
  check(verdict(near[3])[0] === 'NEXT' && verdict(near[4])[0] === 'NEXT', 'build loop: a near miss (best so far, 2 majors or fewer left) goes past the limit of 4: round 5 is NEXT', out(near[3]) + out(near[4]));
  check(verdict(near[5])[0] === 'CONVERGED', 'build loop: and the extension ends once a round is not a new best', out(near[5]));
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall look checks passed');
process.exit(failures ? 1 : 0);
