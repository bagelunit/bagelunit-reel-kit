#!/usr/bin/env node
// kit verify (studio/tools/verify.py), the builder brief (kit plan <reel> brief, studio/tools/plan.py) and kit qa's --only and
// --no-write (studio/tools/qa.py), with no key and no network, in temp folders:
//  1. the brief, for print, depth, talking and four scenes styles: every assigned shot's beats with their word indices, the
//     neighbours' hand-off, the style's own manual, word helper, files and check loop; --solo; --out; a bad shot id is refused
//  2. qa.py --only motion,text,frozen,black and --no-write on a made-up video: just those rows, build/qa.json never written by
//     either, an unknown check refused; the default run still writes build/qa.json
//  3. verify on a reel with a made-up draft and final (ffmpeg only): the rows per style kind, a stale render flagged, a FAIL row
//     gives exit 1 and names the fix and its re-check command, a draft is never failed on spec, loudness or sync, build/qa.json of
//     the final is untouched, --no-write, --json, --verbose, trace absent is SKIPPED (a copy of the engine without tracecheck.py)
//  4. with a browser: a real print reel (kit start --anywhere, the built-in local voice, a draft render) verifies with the
//     expected rows, and its final (kit render --final, kit export) shows the qa row
// Parts 2 to 4 need ffmpeg (and numpy for kit qa and pace); part 4 needs the browser and a local voice. Each says SKIPPED without.
//   node setup/test-verify.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(REPO, 'studio');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kit-verify-')));
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (cond, m, extra = '') => (cond ? ok(m) : fail(m + (extra ? '\n' + extra : '')));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const N = (x) => x.replace(/\r\n/g, '\n').replace(/\\/g, '/'); // one newline and one slash, so a Windows path and a CRLF file compare equal
const run = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, cwd: tmp, env: { ...process.env, PYTHONIOENCODING: 'utf-8' }, ...o });
const py = (tool, ...a) => run(PY, [path.join(STUDIO, 'tools', tool), ...a]);
const kit = (...a) => run('node', [path.join(STUDIO, 'tools', 'kit.mjs'), ...a]);
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJSON = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n'); };
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const has = (cmd) => !spawnSync(cmd, ['-version'], { stdio: 'ignore' }).error;
const HAS_FFMPEG = has('ffmpeg') && has('ffprobe');
const HAS_NUMPY = spawnSync(PY, ['-c', 'import numpy'], { stdio: 'ignore' }).status === 0;

// -- fixtures --------------------------------------------------------------------------------------------------------------
const SCRIPT = 'Your phone keyboard is smaller than your thumb. So how do you hit the right letter 9 times out of 10? '
  + 'The keyboard guesses. Every key has an invisible target that grows and shrinks. Save this for the next time you type.';
function fakeWords(text, wps = 2.7) {
  const words = [];
  let clock = 0.12;
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const dur = 1 / wps + Math.max(0, w.replace(/[^\p{L}\p{N}]/gu, '').length - 6) * 0.03;
    words.push({ w, s: +clock.toFixed(3), e: +(clock + dur * 0.9).toFixed(3) });
    clock += dur + (/[.?!]$/.test(w) ? 0.35 : /[,;:]$/.test(w) ? 0.15 : 0);
  }
  return words;
}
const WORDS = fakeWords(SCRIPT);
function fill(p) {
  const f = JSON.parse(JSON.stringify(p));
  f.concept = { world: 'a keyboard that is secretly a carnival game', props: ['thumb', 'target rings', 'Q key', 'U balloon'],
    wow: ['the target rings swell'], test: 'only a keyboard reel has targets that swell per letter' };
  f.shots.forEach((s, k) => {
    s.name = `shot ${k + 1}`;
    s.idea = `the viewer sees idea number ${k + 1}`;
    s.hero = `prop ${k + 1}`;
    s.zone = ['top', 'middle', 'lower'][k % 3];
    s.on_stage = [`stage piece ${k + 1}`];
    s.camera = 'push on the first beat';
    s.alive = ['the rings breathe'];
    s.new_props = [`new prop ${k + 1}`];
    if (!k) s.visual = 'a giant thumb over tiny keys';
    s.beats.forEach((b) => { b.action = `ACTION-${b.index} lands`; });
  });
  // the direction (version 2 plans, studio/playbook/directing.md): every decision written
  f.direction = {
    place: 'a carnival stall at night, one string of bulbs, the keyboard laid on the counter like a game',
    palette: { dark: '#15101f', light: '#f7ead0', accent: '#ff5a36' },
    light: { key: 'the string of bulbs over the stall, top of the frame', falloff: 'the fairground behind falls to deep violet' },
    lens: 'close over the counter, slightly low, the far stalls soft', texture: 'painted plywood, chipped enamel keys, paper tickets with grain',
    type: 'fat carnival caps on ticket stubs, the key word in the orange accent', motion: 'chunky wooden parts that drop and settle; the lens only glides',
    sound: { world: 'a far crowd and a slow organ, very low', contact: 'wood on wood, short and hollow', silence: 'none: a test reel with no single payoff' },
    peak: `${f.shots[Math.min(2, f.shots.length - 1)].id}: the U balloon swollen over the keys`,
  };
  const sizes = ['wide', 'medium', 'close', 'macro'], angles = ['eye', 'low', 'high'], eases = ['settle', 'drop', 'snap', 'glide'];
  f.shots.forEach((s, k) => {
    s.direct = { feel: `the trick gets clearer, part ${k + 1}`, size: sizes[k % 4], angle: angles[k % 3],
      layers: { front: 'a row of ticket stubs near the lens', subject: `prop ${k + 1} on the counter`, back: 'the lit stall and the dark fairground' },
      eye: `prop ${k + 1}, the one thing under the bulbs`, light: 'the bulbs fall on the keys, the counter edge stays dark' };
    s.beats.forEach((b, j) => {
      Object.assign(b, { before: `a hand lifts a few frames early, beat ${k + 1}.${j + 1}`, after: `the key rocks twice and stops, beat ${k + 1}.${j + 1}`,
        ease: eases[(k + j) % 4], sound: 'silent: a test reel' });
    });
  });
  return f;
}
// a reel of a style with the made-up words and a filled, checked plan
function makeReel(name, style, words = WORDS, script = SCRIPT) {
  const dir = path.join(tmp, name);
  const r = kit('start', dir, '--style', style, '--anywhere');
  if (r.status !== 0) throw new Error(`kit start ${style}: ${out(r)}`);
  fs.writeFileSync(path.join(dir, 'script.txt'), script + '\n');
  writeJSON(path.join(dir, 'build', 'words.json'), words);
  const init = py('plan.py', dir, 'init');
  if (init.status !== 0) throw new Error(`plan init ${style}: ${out(init)}`);
  writeJSON(path.join(dir, 'visual-plan.json'), fill(readJSON(path.join(dir, 'visual-plan.json'))));
  return dir;
}

// -- 1. the brief ------------------------------------------------------------------------------------------------------------
{
  const r = py('plan.py', '--selftest');
  check(r.status === 0 && /selftest: ok/.test(out(r)), `plan.py --selftest${r.status ? ': ' + out(r).slice(-500) : ''}`);
}
const STYLES = {
  print: { kind: 'shots', helper: "wordAt('word'", file: (id) => `scenes/${id}.js`, ideas: 'ideas.md' },
  depth: { kind: 'shots', helper: "shot.at('word'", file: (id) => `shots/${id}.js`, ideas: 'ideas-3d.md' },
  talking: { kind: 'shots', helper: "T('word'", file: () => 'scenes.js', ideas: 'ideas.md' },
  anime: { kind: 'scenes', helper: 'S.at("word")', file: (id) => `scenes/${id}.js`, ideas: 'ideas.md' },
  map: { kind: 'scenes', helper: 'V.at("word")', file: (id) => `scenes/${id}.js`, ideas: 'ideas.md' },
  'pixel-world': { kind: 'scenes', helper: 'S.cue("word")', file: (id) => `scenes/${id}.js`, ideas: 'ideas.md' },
  'skyline-rush': { kind: 'scenes', helper: 'S.city.cue("word")', file: (id) => `scenes/${id}.js`, ideas: 'ideas.md' },
};
for (const [style, want] of Object.entries(STYLES)) {
  const dir = makeReel(`brief-${style}`, style);
  const plan = readJSON(path.join(dir, 'visual-plan.json'));
  const chk = py('plan.py', dir, 'check');
  check(chk.status === 0, `${style}: the filled fixture plan passes kit plan check${chk.status ? '\n' + out(chk).slice(-600) : ''}`);
  const ids = plan.shots.map((s) => s.id);
  const k = 1, s = plan.shots[k], prev = plan.shots[k - 1], next = plan.shots[k + 1];
  const r = py('plan.py', dir, 'brief', '--shots', s.id);
  const b = N(out(r));
  const file = path.join(dir, 'build', `brief-${s.id}.md`);
  check(r.status === 0 && fs.existsSync(file) && N(fs.readFileSync(file, 'utf8')) === N(r.stdout).replace(/brief: written to .*\n$/, ''),
    `${style}: brief prints and writes build/brief-${s.id}.md${r.status ? '\n' + b.slice(-500) : ''}`);
  check(s.beats.every((x) => b.includes(`word ${x.index} "`) && b.includes(`ACTION-${x.index} lands`)) && b.includes(`### ${s.id} (2 of ${ids.length})`)
    && b.includes(`Words ${s.words[0]} to ${s.words[1]}`) && b.includes(`${s.words[0]} ${WORDS[s.words[0]].w} (`),
    `${style}: the shot's card has every beat with its word index and action, and the words with their indices`);
  check(b.includes(`${prev.id} ends with:`) && b.includes(`ACTION-${prev.beats.at(-1).index} lands`) && b.includes(`${next.id} starts from:`)
    && b.includes(`ACTION-${next.beats[0].index} lands`) && b.includes(`hero: ${prev.hero}`) && b.includes(`hero: ${next.hero}`),
    `${style}: the hand-off has the previous shot's end state and the next shot's start state`);
  check(!plan.shots.filter((x, i) => i !== k).some((x) => b.includes(`### ${x.id}`)), `${style}: only the assigned shot has a card`);
  const manual = want.kind === 'shots' ? [`styles/${style}/GUIDE.md`] : [`styles/${style}/SKILL.md`, `styles/${style}/docs.md`, `styles/${style}/starter/01-intro.js`];
  check(manual.every((m) => b.includes(N(path.join(STUDIO, m)))) && b.includes(N(path.join(STUDIO, 'playbook', want.ideas)))
    && b.includes(N(path.join(STUDIO, 'playbook', 'taste.md'))) && !/MISSING in this kit/.test(b) && (style === 'depth' || !b.includes('ideas-3d.md')),
    `${style}: what to read first names this style's real files (${manual.map((m) => m.split('/').pop()).join(', ')}, ${want.ideas})`);
  check(b.includes(want.helper), `${style}: the hard rules name the style's word helper ${want.helper}`);
  check(b.includes('`' + want.file(s.id) + '`'), `${style}: the file to write is ${want.file(s.id)}`);
  check(want.kind === 'scenes' ? new RegExp('kit scene \\S+ check --only ' + s.id).test(b) : b.includes(`--only ${s.id} --out ${s.id} --sheet`),
    `${style}: the check loop uses ${want.kind === 'scenes' ? 'kit scene check --only' : 'kit frames --only --out --sheet'} for the shot`);
  check(['44 px', 'x 60 to 960, y 250 to 1620', 'pure function of time', 'still for 0.3 s', 'BUILT: ' + s.id, 'Shared names', '"thumb"', '"9"'].every((x) => b.includes(x)) && /kit verify \S+ --draft/.test(b) && /kit trace \S+/.test(b),
    `${style}: the hard rules, the shared names (concept props, numbers said), the check loop and the report format are there`,
    ['44 px', 'x 60 to 960, y 250 to 1620', 'pure function of time', 'still for 0.3 s', 'BUILT: ' + s.id, 'Shared names', '"thumb"', '"9"'].filter((x) => !b.includes(x)).join(' | ') + ' | verify-line: ' + (b.match(/.*kit verify.*/) || ['none'])[0].slice(0, 160));
  if (style === 'print') {
    const bad = py('plan.py', dir, 'brief', '--shots', `${s.id},99-nope`);
    check(bad.status === 2 && out(bad).includes('no shot 99-nope') && out(bad).includes(ids.join(', ')), 'a bad shot id is an error naming the valid ids');
    const solo = py('plan.py', dir, 'brief', '--solo');
    const sb = N(out(solo));
    check(solo.status === 0 && fs.existsSync(path.join(dir, 'build', 'brief-solo.md')) && ids.every((id) => sb.includes(`### ${id} (`))
      && ids.every((id) => sb.includes(`- [ ] ${id}: written`)) && /## Checklist/.test(sb) && /You own every file|you own every file/.test(sb),
      '--solo: every shot in order, with a checklist, written to build/brief-solo.md');
    const order = ids.map((id) => sb.indexOf(`### ${id} (`));
    check(order.every((x, i) => !i || x > order[i - 1]), '--solo: the shots are in plan order');
    const two = py('plan.py', dir, 'brief', '--shots', `${ids[2]},${ids[0]}`, '--out', path.join(tmp, 'two.md'));
    check(two.status === 0 && fs.existsSync(path.join(tmp, 'two.md')) && out(two).indexOf(`### ${ids[0]}`) < out(two).indexOf(`### ${ids[2]}`)
      && out(two).includes('none, this is the hook'), '--shots in any order gives plan order; --out writes the file named; the hook has no hand-off in');
    const last = py('plan.py', dir, 'brief', '--shots', ids.at(-1));
    check(last.status === 0 && out(last).includes('the reel ends on this shot'), 'the last shot\'s hand-off out says the reel ends there');
    const broken = readJSON(path.join(dir, 'visual-plan.json'));
    broken.shots[1].words[0] += 1;
    writeJSON(path.join(dir, 'visual-plan.json'), broken);
    const br = py('plan.py', dir, 'brief');
    check(br.status === 1 && /structure is valid/.test(out(br)), 'a plan with a coverage gap gets no brief');
    writeJSON(path.join(dir, 'visual-plan.json'), plan);
    const nogate = py('plan.py', dir, 'brief', '--shots', ids[0]);
    check(/Gate B is not recorded/.test(out(nogate)), 'the brief says when Gate B is not recorded yet');
  }
}

// -- 2. qa.py --only and --no-write ------------------------------------------------------------------------------------------
const mkVideo = (file, size, seconds, audio) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const a = ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=30:duration=${seconds}`];
  if (audio) a.push('-f', 'lavfi', '-i', `sine=frequency=330:duration=${seconds}`, '-c:a', 'aac', '-b:a', '128k');
  a.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-shortest', file);
  const r = spawnSync('ffmpeg', a, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr);
};
const rowsOf = (text) => [...text.matchAll(/^(PASS|WARN|FAIL|SKIPPED)\s+(\w+)\s/gm)].map((m) => m[2]);
if (!HAS_FFMPEG || !HAS_NUMPY) console.log('SKIPPED parts 2 and 3 (kit qa flags, kit verify): needs ffmpeg, ffprobe and numpy');
else {
  const Q = path.join(tmp, 'qa-reel');
  writeJSON(path.join(Q, 'reel.json'), { style: 'print', name: 'qa-reel' });
  writeJSON(path.join(Q, 'build', 'words.json'), WORDS.slice(0, 12));
  const draft = path.join(Q, 'build', 'draft.mp4');
  mkVideo(draft, '540x960', 5, false);
  const qj = path.join(Q, 'build', 'qa.json');
  let r = py('qa.py', Q, draft, '--only', 'motion,text,frozen,black', '--no-write');
  check(JSON.stringify(rowsOf(r.stdout)) === JSON.stringify(['black', 'frozen', 'motion', 'text']) && !fs.existsSync(qj) && /a partial QA/.test(r.stdout),
    'qa --only motion,text,frozen,black --no-write: just those rows, in the usual order, no build/qa.json', out(r).slice(-400));
  r = py('qa.py', Q, '--only', 'motion,black', draft);
  check(JSON.stringify(rowsOf(r.stdout)) === JSON.stringify(['black', 'motion']) && !fs.existsSync(qj),
    'qa --only alone never writes build/qa.json either (a partial QA must not look like the file\'s QA to Gate C)');
  r = py('qa.py', Q, '--no-write', draft);
  check(JSON.stringify(rowsOf(r.stdout)) === JSON.stringify(['spec', 'loudness', 'black', 'frozen', 'motion', 'shake', 'text', 'sync']) && !fs.existsSync(qj)
    && r.status === 1 && /build\/qa\.json not written/.test(r.stdout), 'qa --no-write before the video path: every check on that video (a draft fails spec), nothing written');
  r = py('qa.py', Q, draft, '--only', 'motion,colour');
  check(r.status !== 0 && /no check called colour/.test(out(r)) && !fs.existsSync(qj), 'qa --only with an unknown check is refused');
  r = py('qa.py', Q, draft);
  check(fs.existsSync(qj) && readJSON(qj).checks.length === 8 && readJSON(qj).sha256 === sha(draft), 'the default qa run still checks everything and writes build/qa.json');

  // -- 3. verify on made-up renders ------------------------------------------------------------------------------------------
  const V = makeReel('verify-print', 'print');
  const vdraft = path.join(V, 'build', 'draft.mp4');
  mkVideo(vdraft, '540x960', 9, false);
  const verify = (...a) => run(PY, [path.join(STUDIO, 'tools', 'verify.py'), V, ...a]);
  const ROWS = ['render', 'plan', 'voice', 'pace', 'effort', 'lint', 'scenes', 'trace', 'direction', 'motion', 'shake', 'text', 'frozen', 'black', 'qa'];
  const rows = (j) => Object.fromEntries(j.checks.map((c) => [c.name, c]));
  const began = Date.now();
  r = verify('--json');
  let j = JSON.parse(r.stdout);
  let R = rows(j);
  const vjson = path.join(V, 'build', 'verify.json');
  check(JSON.stringify(j.checks.map((c) => c.name)) === JSON.stringify(ROWS) && j.checks.every((c) => ['PASS', 'WARN', 'FAIL', 'SKIPPED'].includes(c.status) && c.detail && c.recheck),
    `verify has one row per check, each with a status, a detail and a re-check command (${((Date.now() - began) / 1000).toFixed(1)} s)`);
  check(['PASS', 'WARN'].includes(R.direction.status) && / director /.test(R.direction.recheck) && /of 255/.test(R.direction.detail),
    `the direction row is information only (PASS or WARN, never FAIL): ${R.direction.status}, ${R.direction.detail.slice(0, 90)}`);
  check(j.video === 'build/draft.mp4' && j.video_sha256 === sha(vdraft) && j.final === false && j.style === 'print' && j.kind === 'shots'
    && fs.existsSync(vjson) && readJSON(vjson).video_sha256 === sha(vdraft), 'it picks the newest render (the draft), names it and writes build/verify.json with its SHA-256');
  check(R.render.status === 'PASS' && R.plan.status === 'PASS' && R.scenes.status === 'SKIPPED' && R.qa.status === 'SKIPPED' && /draft/.test(R.qa.detail),
    'a print draft: render fresh, plan passes, kit scene check skipped (a shots style), the file checks skipped (a draft)');
  check(!j.checks.some((c) => c.status === 'FAIL' && /spec|loudness|sync|1080x1920|aac/.test(c.detail)) && ['PASS', 'WARN'].includes(R.motion.status)
    && R.frozen.status === 'PASS' && R.black.status === 'PASS', 'a draft (540x960, no sound) is never failed on spec, loudness or sync; the picture rows are measured');
  check(['PASS', 'WARN', 'FAIL'].includes(R.trace.status) === fs.existsSync(path.join(STUDIO, 'tools', 'tracecheck.py')), 'trace runs when the kit has tracecheck.py and the reel a plan');
  check(r.status === (j.checks.some((c) => c.status === 'FAIL') ? 1 : 0) && j.result === (r.status ? 'FAIL' : 'PASS'), 'the exit code and the result follow the rows (1 on any FAIL)');

  // a FAIL row: exit 1, the first fix and the command that re-checks it
  const PF = path.join(V, 'visual-plan.json');
  const good = readJSON(PF), bad = JSON.parse(JSON.stringify(good));
  bad.shots[1].hero = '';
  writeJSON(PF, bad);
  fs.utimesSync(vdraft, new Date(), new Date(Date.now() + 60_000));   // the render stays newer than the plan
  r = verify();
  check(r.status === 1 && /^\s+plan\s+FAIL\s+1 error/m.test(r.stdout) && /^first fix: plan: /m.test(r.stdout) && r.stdout.includes(`re-check:  kit plan ${V} check`)
    && /^verify: FAIL/m.test(r.stdout) && /\| ERROR .*no "hero"/.test(r.stdout), 'a FAIL row gives exit 1, names the first fix and its re-check, and shows its own lines', r.stdout.slice(-700));
  writeJSON(PF, good);
  fs.utimesSync(vdraft, new Date(), new Date(Date.now() + 60_000));

  // a stale render
  const shot = path.join(V, 'scenes', 'hook.js');
  fs.utimesSync(shot, new Date(), new Date(Date.now() + 180_000));
  r = verify('--json', '--no-write');
  j = JSON.parse(r.stdout);
  R = rows(j);
  check(r.status === 1 && R.render.status === 'FAIL' && /stale/.test(R.render.detail) && /scenes\/hook\.js/.test(R.render.detail) && /kit render/.test(R.render.detail)
    && j.first_fix.check === 'render', 'a shot file changed after the render: render FAIL, stale, names the file and says kit render; it is the first fix');
  fs.utimesSync(shot, new Date(), new Date(Date.now() - 3600_000));

  // the final: build/qa.json is never touched by verify
  const slug = path.basename(V), fin = path.join(V, 'out', `${slug}.mp4`);
  mkVideo(fin, '1080x1920', 9, true);
  py('qa.py', V, fin);
  const qa = path.join(V, 'build', 'qa.json'), qaBytes = fs.readFileSync(qa), qaTime = fs.statSync(qa).mtimeMs;
  r = verify('--draft', '--json');
  j = JSON.parse(r.stdout);
  check(j.video === 'build/draft.mp4' && rows(j).qa.status === 'SKIPPED', '--draft checks build/draft.mp4 even when a final is newer');
  r = verify('--final', '--json');
  j = JSON.parse(r.stdout);
  R = rows(j);
  check(j.video === `out/${slug}.mp4` && j.final === true && R.qa.status !== 'SKIPPED' && /spec (PASS|FAIL)/.test(R.qa.detail) && /loudness/.test(R.qa.detail)
    && /sync/.test(R.qa.detail) && /build\/qa\.json/.test(R.qa.detail), '--final: the newest out/ file, with the qa row (spec, loudness, sync, and whether build/qa.json is for this file)', R.qa.detail);
  check(Buffer.compare(fs.readFileSync(qa), qaBytes) === 0 && fs.statSync(qa).mtimeMs === qaTime, 'build/qa.json of the final is untouched by a draft and a final verify');
  r = verify(path.join('out', `${slug}.mp4`), '--json', '--no-write');
  check(JSON.parse(r.stdout).video === `out/${slug}.mp4`, 'a video named on the command line is the one checked');

  // --no-write, --verbose, usage
  const before = fs.readFileSync(vjson, 'utf8');
  fs.utimesSync(vjson, new Date(), new Date(Date.now() - 3600_000));
  const vt = fs.statSync(vjson).mtimeMs;
  r = verify('--draft', '--no-write', '--verbose');
  check(fs.readFileSync(vjson, 'utf8') === before && fs.statSync(vjson).mtimeMs === vt && /\n {6}\| /.test(r.stdout) && !/build\/verify\.json/.test(r.stdout),
    '--no-write leaves build/verify.json alone; --verbose shows each check\'s own output');
  r = verify('--final', '--draft');
  check(r.status === 2, '--final with --draft is a usage error (exit 2)');
  r = run(PY, [path.join(STUDIO, 'tools', 'verify.py'), path.join(tmp, 'nope')]);
  check(r.status === 2 && /not a reel folder/.test(out(r)), 'a folder that is not a reel: exit 2, says so');
  const E = makeReel('verify-empty', 'depth');
  r = run(PY, [path.join(STUDIO, 'tools', 'verify.py'), E, '--json', '--no-write']);
  j = JSON.parse(r.stdout);
  R = rows(j);
  check(r.status === 1 && R.render.status === 'FAIL' && /nothing rendered/.test(R.render.detail) && R.render.recheck.includes('kit render')
    && ['pace', 'trace', 'motion', 'text', 'frozen', 'black', 'qa'].every((n) => R[n].status === 'SKIPPED') && R.plan.status === 'PASS',
    'nothing rendered yet: render FAIL with kit render, the video rows SKIPPED, the plan still checked');

  // a scenes style: effort and lint say they do not apply; kit scene check is a row
  const A = makeReel('verify-anime', 'anime');
  mkVideo(path.join(A, 'build', 'draft.mp4'), '540x960', 9, false);
  r = run(PY, [path.join(STUDIO, 'tools', 'verify.py'), A, '--json', '--no-write']);
  j = JSON.parse(r.stdout);
  R = rows(j);
  check(j.kind === 'scenes' && R.effort.status === 'SKIPPED' && R.lint.status === 'SKIPPED' && R.scenes.status !== 'SKIPPED' && /scene/.test(R.scenes.recheck),
    `a scenes style: effort and lint SKIPPED as they say, kit scene check runs (${R.scenes.status}: ${R.scenes.detail.slice(0, 90)})`);

  // trace absent: a copy of the engine without tools/tracecheck.py
  const eng = path.join(tmp, 'engine-no-trace');
  fs.cpSync(STUDIO, eng, { recursive: true, filter: (src) => !src.split(path.sep).includes('node_modules') && !src.split(path.sep).includes('__pycache__') });
  fs.rmSync(path.join(eng, 'tools', 'tracecheck.py'), { force: true });
  r = run(PY, [path.join(eng, 'tools', 'verify.py'), V, '--draft', '--json', '--no-write']);
  R = rows(JSON.parse(r.stdout));
  check(R.trace.status === 'SKIPPED' && /tracecheck\.py is not in this kit/.test(R.trace.detail), 'tracecheck.py absent: the trace row is SKIPPED, not a failure');
}

// -- 4. a real print reel, with the browser and the local voice ----------------------------------------------------------------
function engineHasBrowser() {
  try { createRequire(path.join(STUDIO, 'package.json')).resolve('playwright'); return true; } catch { return false; }
}
if (!HAS_FFMPEG || !HAS_NUMPY) console.log('SKIPPED part 4: needs ffmpeg and numpy');
else if (!engineHasBrowser()) console.log('SKIPPED part 4 (a real print reel): no browser. Run npm install and npm run browser inside studio/.');
else {
  const P = path.join(tmp, 'real-print');
  let r = kit('start', P, '--style', 'print', '--anywhere');
  fs.writeFileSync(path.join(P, 'script.txt'), 'Your phone keyboard is smaller than your thumb. So how do you hit the right letter? The keyboard guesses the next one. Save this for later.\n');
  const v = run(PY, [path.join(STUDIO, 'tools', 'voice.py'), P, '--provider', 'local']);
  if (r.status !== 0 || v.status !== 0) console.log(`SKIPPED part 4: no local voice on this machine (${out(v).trim().split('\n').pop()})`);
  else {
    const init = py('plan.py', P, 'init');
    writeJSON(path.join(P, 'visual-plan.json'), fill(readJSON(path.join(P, 'visual-plan.json'))));
    r = kit('render', P);
    check(init.status === 0 && r.status === 0 && fs.existsSync(path.join(P, 'build', 'draft.mp4')), `kit render draws the draft${r.status ? '\n' + out(r).slice(-400) : ''}`);
    const t0 = Date.now();
    r = run(PY, [path.join(STUDIO, 'tools', 'verify.py'), P, '--draft']);
    const secs = (Date.now() - t0) / 1000;
    const table = Object.fromEntries([...r.stdout.matchAll(/^ {2}(\w+)\s+(PASS|WARN|FAIL|SKIPPED)\s+(.*)$/gm)].map((m) => [m[1], m[2]]));
    check(['render', 'plan', 'pace', 'effort', 'lint', 'scenes', 'trace', 'motion', 'text', 'frozen', 'black', 'qa'].every((n) => n in table)
      && table.render === 'PASS' && table.plan === 'PASS' && table.scenes === 'SKIPPED' && table.qa === 'SKIPPED' && table.text !== 'SKIPPED'
      && table.lint !== 'SKIPPED' && /^video: {2}build\/draft\.mp4 {2}\(draft, 540x960/m.test(r.stdout) && /^verify: (PASS|FAIL) {2}\(/m.test(r.stdout),
      `the real print draft verifies with the expected rows in ${secs.toFixed(1)} s`, r.stdout.split('\n').filter((l) => !/^ {6}\|/.test(l)).join('\n'));
    check(secs < 120, `a short draft verifies well under two minutes (${secs.toFixed(1)} s)`);
    const f = kit('render', P, '--final'), e = kit('export', P);
    if (f.status !== 0 || e.status !== 0) fail(`kit render --final / kit export: ${out(f).slice(-300)} ${out(e).slice(-300)}`);
    else {
      const qr = py('qa.py', P);
      const qa = path.join(P, 'build', 'qa.json'), before = fs.readFileSync(qa);
      r = run(PY, [path.join(STUDIO, 'tools', 'verify.py'), P, '--final', '--json']);
      const j = JSON.parse(r.stdout), R = Object.fromEntries(j.checks.map((c) => [c.name, c]));
      check(j.final && R.qa.status !== 'SKIPPED' && (qr.status !== 0 || /a PASS for this very file/.test(R.qa.detail)) && Buffer.compare(before, fs.readFileSync(qa)) === 0,
        `the exported final: the qa row reads spec, loudness and sync, says build/qa.json is for this file, and leaves it untouched (${R.qa.status})`);
    }
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nkit verify, the builder brief and the qa flags: all checks passed');
