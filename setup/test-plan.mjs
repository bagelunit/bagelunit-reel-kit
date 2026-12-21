#!/usr/bin/env node
// The visual plan (studio/tools/plan.py, studio/playbook/visual-plan.md), with no key and no network, in temp folders:
//  1. plan.py --selftest
//  2. init on a fixture script and hand-made word times: contiguous shots of 1.5 to 5 s, the creative fields empty, the script
//     plan's visual and cues carried, deterministic, never over an existing plan without --force
//  3. check: fails on the empty skeleton with a finding for every unfilled field, passes on a filled plan, writes
//     build/plan-check.json with the plan's SHA-256; every rule of the contract's table has a fixture that trips it
//  4. --refresh-times after a re-voice keeps everything the author wrote
//  3b. the direction (version 2, studio/playbook/directing.md, tools/director.py): init leaves it empty, check names every missing
//     decision, every direction rule has a fixture that trips it, a version 1 plan still passes with a note and `direct` upgrades it
//  5. scaffold: print (timeline.js and scenes/<id>.js), stick-figure-folk (scenes.json and scenes/<id>.js), depth (cuts.js and
//     shots/<id>.js); never over an existing file; the stubs load (kit scene plan; with a browser, kit frames and kit scene check);
//     talking says it has no scaffold yet
//   node setup/test-plan.mjs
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
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'visual-plan-')));
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (cond, m) => (cond ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const plan = (...a) => spawnSync(PY, [path.join(STUDIO, 'tools', 'plan.py'), ...a], { encoding: 'utf8' });
const kit = (...a) => spawnSync('node', [path.join(STUDIO, 'tools', 'kit.mjs'), ...a], { encoding: 'utf8', cwd: tmp });
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJSON = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n');
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const clone = (x) => JSON.parse(JSON.stringify(x));

// -- 1. selftest ---------------------------------------------------------------------------------------------------------
{
  const r = plan('--selftest');
  check(r.status === 0 && /selftest: ok/.test(out(r)), `plan.py --selftest${r.status ? ': ' + out(r).slice(-600) : ''}`);
}

// -- fixtures ------------------------------------------------------------------------------------------------------------
const SCRIPT = [
  '# a note line, never voiced',
  'Your phone keyboard is *smaller* than your thumb. So how do you hit the right letter 9 times out of 10?',
  'The keyboard guesses. Every key has an invisible target that grows and shrinks, based on the letter you probably want next.',
  'Type a Q, and the U target swells, because almost every Q in English is followed by a U.',
  'Apple calls this touch prediction, and it runs on every single tap you make. Save this for the next time autocorrect saves you.',
].join('\n');
const SPOKEN = SCRIPT.split('\n').filter((l) => !l.startsWith('#')).join(' ').replace(/\*/g, '');
// word times by hand: about 2.7 words a second, a pause after each sentence and each comma (the house dummy pace)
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
const WORDS = fakeWords(SPOKEN);
const SCRIPT_PLAN = { viewer: 'a phone owner', promise: 'know why typos are rare', beats: [
  { id: 1, role: 'context', says: 'x', visual: 'a giant thumb hovering over tiny keys', cue: 'thumb' },
  { id: 2, role: 'item', says: 'y', so_what: 'z', visual: 'invisible targets light up around the keys', cue: 'invisible' },
  { id: 3, role: 'item', says: 'y', so_what: 'z', visual: 'the U target swells like a balloon', cue: 'swells' },
  { id: 4, role: 'ask', says: 'save', visual: 'a bookmark drops over the keyboard', cue: 'Save' }] };

function makeReel(name, style, extra = {}) {
  const dir = path.join(tmp, name);
  const r = kit('start', dir, '--style', style, '--anywhere');
  if (r.status !== 0) throw new Error(`kit start ${style}: ${out(r)}`);
  fs.mkdirSync(path.join(dir, 'build'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'script.txt'), SCRIPT + '\n');
  writeJSON(path.join(dir, 'build', 'words.json'), WORDS);
  writeJSON(path.join(dir, 'script-plan.json'), SCRIPT_PLAN);
  const rj = path.join(dir, 'reel.json');
  writeJSON(rj, { ...readJSON(rj), ...extra });
  return dir;
}
// what an author writes into a drafted plan: every creative field
function fill(p) {
  const f = clone(p);
  f.concept = { world: 'a keyboard that is secretly a carnival game', props: ['thumb', 'target rings', 'Q key', 'U balloon'],
    wow: ['the U balloon swells', 'the bookmark drops'], test: 'only a keyboard reel has targets that swell per letter' };
  f.shots.forEach((s, k) => {
    s.name = `shot ${k + 1}`;
    s.idea = `the viewer sees idea number ${k + 1}`;
    s.hero = `prop ${k + 1}`;
    s.zone = ['top', 'middle', 'lower'][k % 3];
    s.camera = 'push on the first beat';
    s.alive = ['the rings breathe'];
    s.beats.forEach((b) => { b.action = `${b.word} lands`; });
  });
  return direct(f);
}
// the direction of a filled plan: every decision written, none of them a default
function direct(f) {
  f.direction = {
    place: 'a carnival stall at night, one string of bulbs, the keyboard laid on the counter like a game',
    palette: { dark: '#15101f', light: '#f7ead0', accent: '#ff5a36' },
    light: { key: 'the string of bulbs over the stall, top of the frame', falloff: 'the fairground behind falls to deep violet' },
    lens: 'close over the counter, slightly low, the far stalls soft',
    texture: 'painted plywood, chipped enamel keys, paper tickets with grain',
    type: 'fat carnival caps on ticket stubs, the key word in the orange accent',
    motion: 'chunky wooden parts that drop and settle; the lens only glides',
    sound: { world: 'a far crowd and a slow organ, very low', contact: 'wood on wood, short and hollow', silence: 'swells' },
    peak: `${f.shots[2].id}: the U balloon swollen over the keys`,
  };
  const sizes = ['wide', 'medium', 'close', 'macro'], angles = ['eye', 'low', 'high'];
  const eases = ['settle', 'drop', 'snap', 'glide'], sounds = ['thud', 'click -3: a key', 'silent: the voice carries it'];
  f.shots.forEach((s, k) => {
    s.direct = { feel: `the trick gets clearer, part ${k + 1}`, size: sizes[k % 4], angle: angles[k % 3],
      layers: { front: 'a row of ticket stubs near the lens', subject: `prop ${k + 1} on the counter`, back: 'the lit stall and the dark fairground' },
      eye: `prop ${k + 1}, the one thing under the bulbs`, light: 'the bulbs fall on the keys, the counter edge stays dark' };
    s.beats.forEach((b, j) => {
      b.before = `a hand lifts a few frames early, beat ${k + 1}.${j + 1}`;
      b.after = `the key rocks twice and stops, beat ${k + 1}.${j + 1}`;
      b.ease = eases[(k + j) % 4];
      b.sound = sounds[(k + j) % 3];
    });
  });
  return f;
}
const findings = (r) => { try { return JSON.parse(r.stdout); } catch { return { errors: [], warnings: [], parseError: out(r) }; } };
const has = (res, level, rule, shot) => (level === 'ERROR' ? res.errors : res.warnings).some((f) => f.rule === rule && (shot === undefined || f.shot === shot));

// -- 2. init -------------------------------------------------------------------------------------------------------------
const P = makeReel('print-reel', 'print');
const PF = path.join(P, 'visual-plan.json');
{
  const r = plan(P, 'init');
  check(r.status === 0 && fs.existsSync(PF), `init writes visual-plan.json${r.status ? ': ' + out(r) : ''}`);
  const p = readJSON(PF);
  const s = p.shots;
  const lens = s.map((x) => x.t1 - x.t0);
  check(p.version === 2 && p.style === 'print' && typeof p._note === 'string' && p._note.length > 40, 'the plan has version 2 (directed), the reel\'s style and a _note explaining the fields');
  const blank = (o) => Object.values(o).every((v) => (typeof v === 'object' ? blank(v) : v === ''));
  check(p.direction && blank(p.direction) && ['place', 'palette', 'light', 'lens', 'texture', 'type', 'motion', 'sound', 'peak'].every((k) => k in p.direction)
    && s.every((x) => x.direct && blank(x.direct) && x.beats.every((b) => b.before === '' && b.after === '' && b.ease === '' && b.sound === '')),
  'init leaves the direction empty too: the reel\'s direction, each shot\'s direct, each beat\'s before, after, ease and sound');
  check(s[0].words[0] === 0 && s.at(-1).words[1] === WORDS.length - 1 && s.every((x, k) => !k || x.words[0] === s[k - 1].words[1] + 1),
    `the shots cover every word in order with no gap or overlap (${s.length} shots over ${WORDS.length} words)`);
  check(s[0].t0 === 0 && s.every((x, k) => !k || x.t0 === s[k - 1].t1) && lens.every((d) => d >= 1.5 - 1e-6 && d <= 5 + 1e-6),
    `the shots are contiguous and 1.5 to 5 s each (${Math.min(...lens).toFixed(2)} to ${Math.max(...lens).toFixed(2)} s)`);
  check(s.every((x, k) => !k || x.t0 <= WORDS[x.words[0]].s && x.t0 >= WORDS[x.words[0]].s - 0.1 - 1e-6), 'each cut falls just before its first word (0.1 s lead at most)');
  check(Math.abs(s.at(-1).t1 - WORDS.at(-1).e) < 1e-6, 'the last shot ends on the last word (no tail in reel.json)');
  const n9 = WORDS.findIndex((w) => w.w === '9');
  check(s.some((x) => x.words[0] <= n9 && x.words[1] >= n9 && x.words[0] !== n9 + 1), 'a number is never split from its shot');
  const boundary = (k) => /[.?!,;:]$/.test(WORDS[k - 1].w) || ['and', 'but', 'so'].includes(WORDS[k].w.toLowerCase());
  const odd = s.slice(1).filter((x) => !boundary(x.words[0]));
  check(odd.length <= 1, `cuts fall at sentence or clause boundaries (${odd.length} fallback cut at a pause: ${odd.map((x) => x.id).join(', ') || 'none'})`);
  check(s.every((x) => x.beats.length >= 1 && x.beats.every((b) => Math.abs(b.t - WORDS[b.index].s) < 1e-6 && b.index >= x.words[0] && b.index <= x.words[1])),
    'every shot has beats on its own words, timed from the words');
  check(s.every((x) => x.beats.every((b, i) => !i || b.t - x.beats[i - 1].t >= 0.4 - 1e-6 || ['thumb', 'invisible', 'swells', 'Save'].includes(b.word))),
    'beats are at least 0.4 s apart (cue words excepted)');
  check(s[0].beats.some((b) => b.t < 1.5), `the hook has a stressed word in its first 1.5 s (${s[0].beats.map((b) => b.word).join(', ')})`);
  check(s.some((x) => x.beats.some((b) => b.word === '9')), 'a number ranks first among the stressed words');
  const cueShots = SCRIPT_PLAN.beats.map((b) => s.find((x) => x.beats.some((y) => y.word.toLowerCase() === b.cue.toLowerCase())));
  check(cueShots.every(Boolean) && cueShots.every((x, k) => x.visual.includes(SCRIPT_PLAN.beats[k].visual)), 'every script plan cue is a beat in the shot that speaks it, carrying that beat\'s visual');
  check(s[0].visual === SCRIPT_PLAN.beats[0].visual && s[0].id === '01-hook', 'the hook shot is 01-hook and carries the first plan beat\'s visual');
  const empty = s.every((x) => !x.hero && !x.zone && !x.camera && !x.alive.length && !x.on_stage.length && !x.new_props.length && !x.sound.length
    && x.tool === 'code' && x.beats.every((b) => b.action === '')) && !p.concept.world && !p.concept.props.length && !p.concept.wow.length && !p.concept.test;
  check(empty, 'init leaves concept, hero, zone, camera, alive, on_stage, new_props, sound and every action empty, tool "code"');
  check(s.every((x) => x.idea && x.name), 'name and idea start as drafts from the shot\'s words');
  check(fs.readFileSync(PF, 'utf8').replace(/\r\n/g, '\n').startsWith('{\n  "version": 2,'), 'written with a 2-space indent');
  const before = fs.readFileSync(PF, 'utf8');
  const again = plan(P, 'init');
  check(again.status !== 0 && /already exists/.test(out(again)) && /--force/.test(out(again)) && fs.readFileSync(PF, 'utf8') === before,
    'init refuses to replace an existing plan without --force and says how');
  const forced = plan(P, 'init', '--force');
  check(forced.status === 0 && fs.readFileSync(PF, 'utf8') === before, 'init --force rewrites it, byte for byte the same (deterministic)');
  const nowords = path.join(tmp, 'no-words');
  fs.mkdirSync(nowords);
  fs.writeFileSync(path.join(nowords, 'script.txt'), 'Hello there.\n');
  writeJSON(path.join(nowords, 'reel.json'), { style: 'print' });
  const nw = plan(nowords, 'init');
  check(nw.status !== 0 && /voice\.py/.test(out(nw)) && !fs.existsSync(path.join(nowords, 'visual-plan.json')), 'init with no words.json says to voice the script first');
}
const DRAFT = readJSON(PF);

// -- 3. check ------------------------------------------------------------------------------------------------------------
const CK = path.join(P, 'build', 'plan-check.json');
const runCheck = (p, dir = P) => { writeJSON(path.join(dir, 'visual-plan.json'), p); return plan(dir, 'check', '--json'); };
{
  const r = runCheck(DRAFT);
  const res = findings(r);
  check(r.status === 1 && res.ok === false, 'check FAILS on the empty skeleton (exit 1)');
  const per = (rule, word) => DRAFT.shots.every((s) => res.errors.some((f) => f.rule === rule && f.shot === s.id && f.message.includes(word)));
  check(per('shot-card', '"idea" is still the spoken words') && per('shot-card', 'no "hero"') && per('shot-card', 'no "zone"')
    && per('shot-card', 'no "camera"') && per('shot-card', 'no "alive"') && per('beats', 'no "action"'),
  'a finding for every unfilled field of every shot (idea, hero, zone, camera, alive, each beat\'s action)');
  check(has(res, 'ERROR', 'concept'), 'and for the empty concept');
  check(has(res, 'ERROR', 'direction') && has(res, 'ERROR', 'palette') && has(res, 'ERROR', 'sound-direction')
    && DRAFT.shots.every((x) => has(res, 'ERROR', 'direct', x.id) && has(res, 'ERROR', 'beat-direction', x.id)),
  'and for the empty direction: the reel\'s, every shot\'s, every beat\'s');
  const ck = readJSON(CK);
  check(ck.ok === false && ck.plan_sha256 === sha(PF) && ck.shots === DRAFT.shots.length && Array.isArray(ck.errors) && ck.checked_at,
    'build/plan-check.json has ok, plan_sha256, shots, errors, warnings, summary, checked_at');
  const text = plan(P, 'check');
  check(/FAIL/.test(out(text)) && /summary: \d+ shots/.test(out(text)) && /01-hook/.test(out(text)), 'the plain report names each shot, prints the summary and FAIL');
}
const FILLED = fill(DRAFT);
{
  const r = runCheck(FILLED);
  const res = findings(r);
  check(r.status === 0 && res.ok === true && !res.errors.length, `check PASSES on a filled plan${res.errors.length ? ': ' + JSON.stringify(res.errors.slice(0, 3)) : ''}`);
  check(readJSON(CK).ok === true && readJSON(CK).plan_sha256 === sha(PF), 'plan-check.json records the PASS and the exact plan\'s SHA-256');
  const sm = res.summary;
  check(sm.shots === FILLED.shots.length && sm.average_shot > 1.5 && sm.beats_per_second > 0 && sm.cuts_per_second > 0 && sm.tools.code === FILLED.shots.length,
    `the summary: ${sm.shots} shots, average ${sm.average_shot} s, ${sm.beats_per_second} beats/s, ${sm.cuts_per_second} cuts/s, tools ${JSON.stringify(sm.tools)}`);
  const txt = plan(P, 'check');
  check(txt.status === 0 && /PASS/.test(out(txt)), 'the plain report says PASS');
}
// every rule in the contract's table, tripped by its own fixture
const trip = (label, mutate, level, rule, { dir = P, shot } = {}) => {
  const p = clone(FILLED);
  const sid = mutate(p);
  const res = findings(runCheck(p, dir));
  const want = shot ?? (typeof sid === 'string' ? sid : undefined);
  check(has(res, level, rule, want), `${label} -> ${level} ${rule}${want ? ' on ' + want : ''}`);
  return res;
};
trip('style differs from reel.json', (p) => { p.style = 'depth'; }, 'ERROR', 'file');
{
  fs.writeFileSync(PF, '{ "version": 1, "shots": [ }');
  const r = plan(P, 'check', '--json');
  check(r.status === 1 && has(findings(r), 'ERROR', 'file'), 'invalid JSON -> ERROR file');
}
trip('a gap between shots', (p) => { p.shots[2].words[0] += 1; return p.shots[2].id; }, 'ERROR', 'coverage');
trip('an overlap', (p) => { p.shots[3].words[0] -= 1; return p.shots[3].id; }, 'ERROR', 'coverage');
trip('a last shot that stops early', (p) => { p.shots.at(-1).words[1] -= 1; return p.shots.at(-1).id; }, 'ERROR', 'coverage');
{
  const res = trip('a shot over 8 s', (p) => {
    let k = 1;
    const end = () => WORDS[p.shots[k].words[1] + 1] ? WORDS[p.shots[k].words[1] + 1].s : WORDS.at(-1).e;
    while (end() - WORDS[p.shots[0].words[0]].s < 8.5 && k < p.shots.length - 1) k++;
    p.shots[0].words[1] = p.shots[k].words[1];
    p.shots.splice(1, k);
    return p.shots[0].id;
  }, 'ERROR', 'shot-length');
  check(res.ok === false, 'which fails the check');
}
trip('a shot of 5 to 6.5 s', (p) => {
  const k = p.shots.findIndex((s, i) => i > 0 && i < p.shots.length - 1 && WORDS[p.shots[i + 1].words[1] + 1] && (WORDS[p.shots[i + 1].words[1] + 1].s - WORDS[s.words[0]].s) > 5.1 && (WORDS[p.shots[i + 1].words[1] + 1].s - WORDS[s.words[0]].s) < 6.4);
  if (k < 0) return 'none';
  p.shots[k].words[1] = p.shots[k + 1].words[1];
  p.shots[k].beats.push(...p.shots[k + 1].beats);
  p.shots.splice(k + 1, 1);
  return p.shots[k].id;
}, 'WARN', 'shot-length');
trip('a shot under 0.8 s', (p) => {
  const s = p.shots[4];
  const extra = { ...clone(s), id: '05b-tiny', words: [s.words[1], s.words[1]], beats: [] };
  s.words[1] -= 1;
  s.beats = s.beats.filter((b) => b.index <= s.words[1]);
  const b = { word: WORDS[extra.words[0]].w.replace(/[^\w]/g, ''), index: extra.words[0], t: WORDS[extra.words[0]].s, action: 'x' };
  extra.beats = [b];
  p.shots.splice(5, 0, extra);
  return '05b-tiny';
}, 'ERROR', 'shot-length');
trip('a shot card with no hero', (p) => { p.shots[1].hero = ''; return p.shots[1].id; }, 'ERROR', 'shot-card');
trip('a zone that is not top, middle, lower or full', (p) => { p.shots[1].zone = 'left'; return p.shots[1].id; }, 'ERROR', 'shot-card');
trip('no alive item', (p) => { p.shots[2].alive = []; return p.shots[2].id; }, 'ERROR', 'shot-card');
trip('a missing beat', (p) => { p.shots[3].beats = []; return p.shots[3].id; }, 'ERROR', 'beats');
trip('too few beats for the length', (p) => { const s = p.shots.find((x, i) => i && x.t1 - x.t0 >= 2.4 && !x.beats.some((b) => ['invisible', 'swells', 'Save', 'thumb'].includes(b.word))); s.beats = s.beats.slice(0, 1); return s.id; }, 'WARN', 'beats');
trip('a beat whose word is not spoken in its shot', (p) => { const b = clone(p.shots[3].beats[0]); b.index = p.shots[5].words[0]; b.word = WORDS[b.index].w.replace(/[^\w]/g, ''); b.t = WORDS[b.index].s; p.shots[3].beats.push(b); return p.shots[3].id; }, 'ERROR', 'beat-word');
trip('a beat whose word does not match its index', (p) => { p.shots[2].beats[0].word = 'banana'; return p.shots[2].id; }, 'ERROR', 'beat-word');
trip('a beat with typed seconds that do not match the word', (p) => { p.shots[2].beats[0].t += 0.5; return p.shots[2].id; }, 'ERROR', 'beat-word');
{
  // two stressed words said 0.15 s apart (a fast phrase): move one word of the voice, beat on both
  const wj = path.join(P, 'build', 'words.json');
  const p = clone(FILLED), s = p.shots[4], b = s.beats[0], j = b.index + 1;
  const fast = clone(WORDS);
  fast[j] = { ...fast[j], s: +(fast[b.index].s + 0.15).toFixed(3) };
  writeJSON(wj, fast);
  s.beats.push({ word: WORDS[j].w.replace(/[^\w]/g, ''), index: j, t: fast[j].s, action: 'x' });
  s.beats.sort((x, y) => x.t - y.t);
  check(has(findings(runCheck(p)), 'WARN', 'beat-spacing', s.id), `two beats closer than 0.25 s -> WARN beat-spacing on ${s.id}`);
  writeJSON(wj, WORDS);
}
trip('a hook whose first beat comes after 1.5 s', (p) => { p.shots[0].beats = p.shots[0].beats.filter((b) => b.t >= 1.5); return '01-hook'; }, 'ERROR', 'hook');
trip('a hook with no visual', (p) => { p.shots[0].visual = ''; return '01-hook'; }, 'ERROR', 'hook');
trip('a last shot without the ask', (p) => {
  const a = p.shots.at(-2), b = p.shots.at(-1);
  b.words[0] = b.words[1] - 2;
  a.words[1] = b.words[0] - 1;
  a.beats.push(...b.beats.filter((x) => x.index <= a.words[1]));
  b.beats = b.beats.filter((x) => x.index >= b.words[0]);
  if (!b.beats.length) b.beats = [{ word: WORDS[b.words[0]].w.replace(/[^\w]/g, ''), index: b.words[0], t: WORDS[b.words[0]].s, action: 'x' }];
  return b.id;
}, 'WARN', 'ask');
trip('three shots in a row with the same zone and hero', (p) => { for (const k of [2, 3, 4]) { p.shots[k].zone = 'middle'; p.shots[k].hero = 'the keyboard'; } return p.shots[4].id; }, 'WARN', 'repeat');
trip('a concept with two props', (p) => { p.concept.props = ['a', 'b']; }, 'ERROR', 'concept');
trip('a concept with no test', (p) => { p.concept.test = ''; }, 'ERROR', 'concept');
trip('a script plan cue with no beat on it', (p) => {
  const s = p.shots.find((x) => x.beats.some((b) => b.word === 'invisible'));
  s.beats = s.beats.filter((b) => b.word !== 'invisible');
  return s.id;
}, 'ERROR', 'cue');
{
  const sp = path.join(P, 'script-plan.json');
  writeJSON(sp, { ...SCRIPT_PLAN, beats: [...SCRIPT_PLAN.beats, { id: 9, role: 'item', visual: 'x', cue: 'zeppelin' }] });
  trip('a script plan cue that is never spoken', () => {}, 'ERROR', 'cue');
  writeJSON(sp, SCRIPT_PLAN);
}
trip('a blender shot with no asset', (p) => { p.shots[3].tool = 'blender'; p.shots[3].asset = ''; return p.shots[3].id; }, 'ERROR', 'asset');
trip('an unknown tool', (p) => { p.shots[3].tool = 'magic'; return p.shots[3].id; }, 'ERROR', 'asset');
{
  const res = findings(runCheck((() => { const p = clone(FILLED); p.shots[3].tool = 'generated'; p.shots[3].asset = 'build/gen/04.mp4'; return p; })()));
  check(!has(res, 'ERROR', 'asset') && has(res, 'WARN', 'asset') && res.summary.tools.generated === 1, 'a generated shot that names its asset passes (a warning while the file is not made yet) and is counted in tools');
}
{
  const NF = makeReel('noface-reel', 'print', { presenter: false });
  const p = clone(FILLED);
  p.shots[2].hero = 'the presenter pointing';
  const res = findings(runCheck(p, NF));
  check(has(res, 'ERROR', 'no-face', p.shots[2].id), 'presenter as hero in a no-face reel (presenter false) -> ERROR no-face');
  const withFace = findings(runCheck(p, P));
  check(!has(withFace, 'ERROR', 'no-face'), 'the same hero in a reel with a presenter is fine (the rule is skipped)');
  const CM = makeReel('constant-reel', 'print', { motion: 'constant' });
  check(has(findings(runCheck(p, CM)), 'ERROR', 'no-face'), 'and in a constant-motion reel');
}
trip('a reel that changes less than 0.8 times a second', (p) => {
  for (const s of p.shots) s.beats = s.beats.slice(0, 1);
  p.shots[0].words[1] = p.shots[1].words[1];
  p.shots.splice(1, 1);
  p.shots[2].words[1] = p.shots[3].words[1];
  p.shots.splice(3, 1);
}, 'WARN', 'change-rate');

// -- 3b. the direction ---------------------------------------------------------------------------------------------------
trip('no key light', (p) => { p.direction.light.key = ''; }, 'ERROR', 'direction');
trip('a place made of filler words', (p) => { p.direction.place = 'a cinematic, modern, clean scene'; }, 'ERROR', 'says-nothing');
trip('filler words in a decision that is otherwise fine', (p) => { p.direction.lens = 'a cinematic low angle over the counter'; }, 'WARN', 'says-nothing');
trip('a palette with no real dark and light', (p) => { p.direction.palette = { dark: '#777777', light: '#8a8a8a', accent: '#ff5a36' }; }, 'ERROR', 'palette');
trip('an accent that is almost the light colour', (p) => { p.direction.palette.accent = '#f4e6cc'; }, 'WARN', 'palette');
trip('a silence before a word nobody says', (p) => { p.direction.sound.silence = 'banana'; }, 'ERROR', 'sound-direction');
trip('no silence decided', (p) => { p.direction.sound.silence = ''; }, 'ERROR', 'sound-direction');
{
  const p = clone(FILLED);
  p.direction.sound.silence = 'none: a list reel with no single payoff';
  const res = findings(runCheck(p));
  check(res.ok === true, 'a silence of "none" with its reason is a decision and passes');
}
trip('a peak that names no shot', (p) => { p.direction.peak = 'the best moment of the reel'; }, 'ERROR', 'direction');
trip('a shot with no direct block', (p) => { delete p.shots[1].direct; return p.shots[1].id; }, 'ERROR', 'direct');
trip('a size that is not a size', (p) => { p.shots[1].direct.size = 'big'; return p.shots[1].id; }, 'ERROR', 'direct');
trip('an angle that is not an angle', (p) => { p.shots[1].direct.angle = 'nice'; return p.shots[1].id; }, 'ERROR', 'direct');
trip('one layer only (a flat frame)', (p) => { p.shots[1].direct.layers = { front: '', subject: 'the keys', back: 'none: a plain wall' }; return p.shots[1].id; }, 'ERROR', 'direct');
trip('an eye line that decides nothing', (p) => { p.shots[1].direct.eye = 'the hero'; return p.shots[1].id; }, 'ERROR', 'says-nothing');
trip('a beat with no ease', (p) => { p.shots[1].beats[0].ease = ''; return p.shots[1].id; }, 'ERROR', 'beat-direction');
trip('a linear beat with no reason', (p) => { p.shots[1].beats[0].ease = 'linear'; return p.shots[1].id; }, 'ERROR', 'beat-direction');
trip('a wind-up of "none" with no reason', (p) => { p.shots[1].beats[0].before = 'none'; return p.shots[1].id; }, 'ERROR', 'beat-direction');
trip('a beat sound the mixers do not know', (p) => { p.shots[1].beats[0].sound = 'kaboom'; return p.shots[1].id; }, 'ERROR', 'beat-direction');
trip('the entrance nobody chose', (p) => { p.shots[1].beats[0].action = 'The card fades in'; return p.shots[1].id; }, 'WARN', 'default-move');
trip('every shot the same size', (p) => { p.shots.forEach((x) => { x.direct.size = 'medium'; }); }, 'WARN', 'shot-variety');
trip('the same wind-up copied to every beat', (p) => { p.shots.forEach((x) => x.beats.forEach((b) => { b.before = 'it pulls back a little first'; })); }, 'WARN', 'beat-direction');
trip('every beat the same ease', (p) => { p.shots.forEach((x) => x.beats.forEach((b) => { b.ease = 'settle'; })); }, 'WARN', 'beat-direction');
{
  // a version 1 plan (made before the direction existed) still passes, with one note; `direct` adds the fields and keeps the rest
  const old = clone(FILLED);
  old.version = 1;
  delete old.direction;
  old.shots.forEach((x) => { delete x.direct; x.beats.forEach((b) => { delete b.before; delete b.after; delete b.ease; delete b.sound; }); });
  const res = findings(runCheck(old));
  check(res.ok === true && has(res, 'WARN', 'direction'), 'a version 1 plan (no direction) still passes, with a note that says how to add it');
  const d = plan(P, 'direct');
  const up = readJSON(PF);
  check(d.status === 0 && /version 2/.test(out(d)) && up.version === 2 && up.shots[0].hero === old.shots[0].hero && up.concept.world === old.concept.world
    && up.direction.place === '' && up.shots[0].direct.size === '' && up.shots[0].beats[0].ease === '' && up.shots[0].beats[0].action === old.shots[0].beats[0].action,
  'plan direct adds the empty direction fields, marks the plan version 2 and keeps everything that was written');
  const keys = Object.keys(up);
  check(keys.indexOf('direction') > keys.indexOf('concept') && keys.indexOf('direction') < keys.indexOf('shots'), 'the direction sits between the concept and the shots');
  const res2 = findings(plan(P, 'check', '--json'));
  check(res2.ok === false && has(res2, 'ERROR', 'direction') && has(res2, 'ERROR', 'beat-direction'), 'and check then names every decision still missing');
  const again = plan(P, 'direct');
  check(again.status === 0 && /nothing was changed/.test(out(again)), 'a second direct changes nothing');
  runCheck(FILLED);
}
{
  // the brief hands the direction to the builder
  const b = plan(P, 'brief', '--shots', FILLED.shots[1].id);
  check(b.status === 0 && /## The direction/.test(out(b)) && /the string of bulbs over the stall/.test(out(b)) && /- Layers: front: a row of ticket stubs/.test(out(b))
    && /before: a hand lifts a few frames early/.test(out(b)) && /ease: /.test(out(b)) && /directing\.md/.test(out(b)),
  'the builder brief carries the reel\'s direction, the shot\'s lens, layers, eye and light, and every beat\'s before, after, ease and sound');
}

// -- 4. --refresh-times after a re-voice ---------------------------------------------------------------------------------
{
  writeJSON(PF, FILLED);
  const wj = path.join(P, 'build', 'words.json');
  const slower = WORDS.map((w) => ({ ...w, s: +(w.s * 1.12 + 0.05).toFixed(3), e: +(w.e * 1.12 + 0.05).toFixed(3) }));
  writeJSON(wj, slower);
  const stale = findings(plan(P, 'check', '--json'));
  check(has(stale, 'WARN', 'stale') && has(stale, 'ERROR', 'beat-word'), 'after a re-voice check warns the times are stale (and the beat seconds no longer match)');
  const r = plan(P, 'init', '--refresh-times');
  const p = readJSON(PF);
  const kept = p.shots.every((s, k) => s.hero === FILLED.shots[k].hero && s.idea === FILLED.shots[k].idea && s.camera === FILLED.shots[k].camera
    && s.beats.every((b, i) => b.action === FILLED.shots[k].beats[i].action)) && JSON.stringify(p.concept) === JSON.stringify(FILLED.concept);
  check(r.status === 0 && kept, '--refresh-times keeps the concept, every card and every action');
  check(p.shots.every((s) => s.beats.every((b) => Math.abs(b.t - slower[b.index].s) < 1e-6)) && p.shots[1].t0 !== FILLED.shots[1].t0, 'and moves t0, t1 and every beat t to the new words');
  const after = plan(P, 'check', '--json');
  check(after.status === 0 && !has(findings(after), 'WARN', 'stale'), 'and the check passes again');
  writeJSON(wj, WORDS);
  plan(P, 'init', '--refresh-times');
}

// -- 5. scaffold ---------------------------------------------------------------------------------------------------------
function engineHasBrowser() {
  try { createRequire(path.join(STUDIO, 'package.json')).resolve('playwright'); return true; } catch { return false; }
}
const BROWSER = engineHasBrowser();
if (!BROWSER) console.log('SKIPPED the browser parts (kit frames, kit scene check): no browser. Run npm install and npm run browser inside studio/.');
{
  writeJSON(PF, FILLED);
  const listBefore = fs.readdirSync(tmp).sort();
  const r = plan(P, 'scaffold');
  const ids = FILLED.shots.map((s) => s.id);
  check(r.status === 0 && fs.existsSync(path.join(P, 'timeline.plan.js')) && ids.every((id) => fs.existsSync(path.join(P, 'scenes', `${id}.js`))),
    `print scaffold writes the timeline and a scene file per shot${r.status ? ': ' + out(r) : ''}`);
  check(/timeline\.js was already there/.test(out(r)) && /mv timeline\.plan\.js timeline\.js/.test(out(r)) && fs.readFileSync(path.join(P, 'timeline.js'), 'utf8').includes("['hook', 'middle', 'cta', 'ask']"),
    'the starter\'s timeline.js is never overwritten: the plan\'s goes beside it as timeline.plan.js, with the command to swap them');
  const sc = fs.readFileSync(path.join(P, 'scenes', `${ids[4]}.js`), 'utf8');
  const s4 = FILLED.shots[4];
  check(s4.beats.every((b) => sc.includes(`wordAt(`) && sc.includes(b.action)) && sc.includes(`SC["${ids[4]}"]`) && /const S0 = CUT_05, S1 = CUT_06/.test(sc),
    'a scene stub registers SC[id], cues every beat with wordAt and lists the plan\'s actions in order');
  check(!/\b(fillRect|drawImage|fillText|stroke\(\))/.test(sc), 'a stub draws nothing (a valid empty shot)');
  const tl = fs.readFileSync(path.join(P, 'timeline.plan.js'), 'utf8');
  check(/SCENE_FILES = \[/.test(tl) && /TIMELINE = \(\) => \[/.test(tl) && (tl.match(/const CUT_\d+ = planCutAt\(/g) || []).length === ids.length - 1, 'the timeline has SCENE_FILES, one cut constant per cut and TIMELINE');
  const marker = path.join(P, 'scenes', `${ids[1]}.js`);
  fs.writeFileSync(marker, '// mine\n');
  const again = plan(P, 'scaffold');
  check(again.status === 0 && fs.readFileSync(marker, 'utf8') === '// mine\n' && /skipped scenes\/02/.test(out(again)) && /skipped timeline\.plan\.js/.test(out(again)),
    'a second scaffold skips every file that exists and lists it');
  fs.rmSync(marker);
  plan(P, 'scaffold');
  fs.renameSync(path.join(P, 'timeline.plan.js'), path.join(P, 'timeline.js'));
  check(JSON.stringify(fs.readdirSync(tmp).sort()) === JSON.stringify(listBefore), 'nothing is written outside the reel folder');
  if (BROWSER) {
    const cuts = FILLED.shots.map((s) => ((s.t0 + s.t1) / 2).toFixed(2));
    const fr = kit('frames', P, ...cuts);
    check(fr.status === 0 && !/error while drawing/i.test(out(fr)) && fs.existsSync(path.join(P, 'stills', 'sheet.jpg')), `the scaffolded print reel builds and draws a frame in every shot${fr.status ? ': ' + out(fr).slice(-400) : ''}`);
  }
}
{
  const D = makeReel('depth-reel', 'depth');
  writeJSON(path.join(D, 'visual-plan.json'), { ...FILLED, style: 'depth' });
  const r = plan(D, 'scaffold');
  const ids = FILLED.shots.map((s) => s.id);
  check(r.status === 0 && fs.existsSync(path.join(D, 'cuts.plan.js')) && ids.every((id) => fs.existsSync(path.join(D, 'shots', `${id}.js`))), 'depth scaffold writes cuts and a shot file per shot');
  const cj = fs.readFileSync(path.join(D, 'cuts.plan.js'), 'utf8');
  check(FILLED.shots.every((s, k) => cj.includes(`from: ${k ? s.words[0] : 0},`)), 'each depth cut starts on its first word index');
  check(/shot\.at\(/.test(fs.readFileSync(path.join(D, 'shots', `${ids[4]}.js`), 'utf8')), 'depth stubs cue the beats with shot.at()');
  fs.renameSync(path.join(D, 'cuts.plan.js'), path.join(D, 'cuts.js'));
  if (BROWSER) {
    const fr = kit('frames', D, '0.5', String(FILLED.shots[4].t0 + 0.5));
    check(fr.status === 0 && !/error while drawing/i.test(out(fr)), `the scaffolded depth reel builds and draws${fr.status ? ': ' + out(fr).slice(-400) : ''}`);
  }
}
{
  const S = makeReel('scenes-reel', 'stick-figure-folk');
  writeJSON(path.join(S, 'visual-plan.json'), { ...FILLED, style: 'stick-figure-folk' });
  const r = plan(S, 'scaffold');
  const ids = FILLED.shots.map((s) => s.id);
  check(r.status === 0 && fs.existsSync(path.join(S, 'scenes.plan.json')) && ids.every((id) => fs.existsSync(path.join(S, 'scenes', `${id}.js`))),
    'scenes-style scaffold writes the scenes plan and a shot file per scene (beside the starter\'s scenes.json)');
  const sj = readJSON(path.join(S, 'scenes.plan.json'));
  const narr = (s) => WORDS.slice(s.words[0], s.words[1] + 1).map((w) => w.w).join(' ');
  check(sj.scenes.length === ids.length && sj.scenes.every((x, k) => x.code === `scenes/${ids[k]}.js` && x.narration === narr(FILLED.shots[k]) && !x.template),
    'scenes.json entries are {code, narration}, the narration being the exact words of each shot');
  const stub = fs.readFileSync(path.join(S, 'scenes', `${ids[4]}.js`), 'utf8');
  check(/V\.at\("/.test(stub) && /S\.paper\(root\);/.test(stub) && /\/\/ {3}S\.write\(/.test(stub), 'a scene stub cues on V.at, opens on the starter\'s set-up lines and keeps the rest of the starter as a comment');
  fs.renameSync(path.join(S, 'scenes.plan.json'), path.join(S, 'scenes.json'));
  const pl = kit('scene', S, 'plan', '--anywhere');
  const matched = (out(pl).match(/words (\d+)\/\1:/g) || []).length;
  check(pl.status === 0 && matched === ids.length, `kit scene plan anchors every scaffolded scene to its words (${matched}/${ids.length})`);
  if (BROWSER) {
    const ck = kit('scene', S, 'check');
    check(ck.status === 0 && /no errors/.test(out(ck)), `every scaffolded scene builds and seeks with no errors (kit scene check)${ck.status ? ': ' + out(ck).slice(-500) : ''}`);
  }
}
{
  const T = path.join(tmp, 'talking-reel');
  fs.mkdirSync(path.join(T, 'build'), { recursive: true });
  writeJSON(path.join(T, 'reel.json'), { style: 'talking' });
  writeJSON(path.join(T, 'build', 'words.json'), WORDS);
  writeJSON(path.join(T, 'visual-plan.json'), { ...FILLED, style: 'talking' });
  const r = plan(T, 'scaffold');
  check(r.status === 0 && /no scaffold yet/.test(out(r)) && fs.readdirSync(T).sort().join(',') === 'build,reel.json,visual-plan.json', 'talking says it has no scaffold yet, writes nothing and exits 0');
}
{
  const broken = clone(FILLED);
  broken.shots[2].words[0] += 1;
  writeJSON(PF, broken);
  const r = plan(P, 'scaffold');
  check(r.status !== 0 && /coverage/.test(out(r)), 'scaffold refuses a plan whose shots do not cover the words');
}

fs.rmSync(tmp, { recursive: true, force: true });
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nvisual plan: all checks passed');
