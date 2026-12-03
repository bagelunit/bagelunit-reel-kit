#!/usr/bin/env node
// The hook workbench (studio/tools/hook.py), the plan checks in scriptlint (a visual and a spoken cue word on every beat)
// and the no-face explainer script rules (picture-ability, change rate, caption pace, show do not say, numbers, payoff picture):
// no key, no network.
//   node setup/test-hook.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const run = (script, args) => spawnSync(PY, [path.join(TOOLS, script), ...args], { encoding: 'utf8' });
const ok = (m) => console.log('ok   ' + m);

for (const s of ['hook.py', 'scriptlint.py']) {
  const r = run(s, ['--selftest']);
  assert.equal(r.status, 0, `${s} selftest failed:\n${r.stdout}${r.stderr}`);
  ok(`${s} selftest`);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-'));
const reel = path.join(tmp, 'reel');
fs.mkdirSync(reel);
fs.writeFileSync(path.join(reel, 'hooks.txt'), [
  '# candidate hooks', '1. How to get more views.', '2. Avoid these 5 mistakes if you want your first 10,000 views in 10 days.',
  '3. Hey everyone, today I want to talk about views.', '4. Every key on your phone is smaller than your thumb. So how do you hit the right letter?',
].join('\n'));
const r = run('hook.py', [reel, '--topic', 'views']);
assert.equal(r.status, 0, r.stdout + r.stderr);
const md = fs.readFileSync(path.join(reel, 'build', 'hooks.md'), 'utf8');
assert.match(md, /Avoid these 5 mistakes/);
const rows = md.split('\n').filter((l) => /^\| \d+ \|/.test(l));
assert.equal(rows.length, 4, 'four hooks ranked');
assert.match(rows[0], /Avoid these 5 mistakes/, 'the full ladder hook ranks first');
assert.match(rows[rows.length - 1], /ERROR/, 'the greeting hook ranks last with an ERROR');
ok('kit hook ranks a hooks file, writes build/hooks.md, puts the greeting last');

const none = run('hook.py', [path.join(tmp, 'missing')]);
assert.notEqual(none.status, 0);
ok('kit hook refuses a missing file in plain words');

const facts = path.join(tmp, 'facts.md');
fs.writeFileSync(facts, '| 10,000 views | seen | yes |\n');
const fr = run('hook.py', ['--hook', 'Avoid these 5 mistakes if you want your first 10,000 views in 10 days.', '--facts', facts]);
assert.match(fr.stdout, /number\(s\) not in the cleared facts: 5, 10/);
ok('a number that is not in the cleared facts is flagged');

// plan checks: a cue on a word the script never says is an error; a beat with no visual is flagged
const sreel = path.join(tmp, 'script-reel');
fs.mkdirSync(sreel);
fs.writeFileSync(path.join(sreel, 'script.txt'), 'Your shop has one lock that matters. Check it every night before you leave. That is the whole job.\n');
fs.writeFileSync(path.join(sreel, 'script-plan.json'), JSON.stringify({ viewer: 'a shop owner', promise: 'know the one lock that matters', beats: [
  { id: 1, role: 'context', says: 'x', visual: 'a lock slams shut', cue: 'lock', words: 8 },
  { id: 2, role: 'payoff', says: 'y', visual: '', cue: 'banana', words: 12 }] }));
const lr = run('scriptlint.py', [sreel]);
assert.match(lr.stdout + lr.stderr, /never says it/);
assert.match(lr.stdout + lr.stderr, /no "visual"/);
ok('kit script errors on a cue word that is never spoken and flags a beat with no picture');

// the no-face explainer rules: an abstract script is flagged on every rule (WARN by default, ERROR for picture-ability on a
// constant-motion reel or a brand with qa.motion constant); a picture-led script passes clean; a talking head skips them
const ABSTRACT = [
  'Growth matters more than most people realise. Here is why.',
  'It is important to think about quality every single day if you want to see real long term success in what you do and how you approach it.',
  'Success is not about luck, it is about having the right mindset and the right approach and the right strategy that you can believe in.',
  'When you focus on value and you understand the process, the results take care of themselves and the growth becomes something real.',
  'Look at this on screen, the difference is clear and it really matters.',
  'Overall it went 3 better and 12 more than it was, and 40 higher, and 7 again.',
  'In the end it is all about the journey and the potential that it has for you.',
  'Follow for more.',
].join('\n');
const GOOD = [
  'Your bank charges you to be poor. Here is the fee nobody reads.',
  'Every month your balance dips under 500 dollars for one day.',
  'That one day costs you a 12 dollar fee.',
  'Now open your banking app and find the minimum balance line.',
  'Set an alert at 600 dollars, so your phone buzzes before the dip.',
  'Move one bill to the day after payday.',
  'The fee stops, and the money stays in your pocket.',
  'That is a dinner out every month, paid for by an alert on your phone.',
  'Send this to the friend who always pays that fee.',
].join('\n');
const RULES = [/nothing to draw \(/, /closing line before the ask is abstract/, /held over 4 s/, /between ideas on average/, /long lines in a row/,
  /joined by "and"/, /describes or reads the screen/, /nothing to draw it on/];
const NEW = /nothing to draw|closing line|held over|between ideas|long lines in a row|joined by "and"|reads the screen|no-face explainer|hold one picture/;
const lintReel = (dir, script, reelJson) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'script.txt'), script + '\n');
  if (reelJson) fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify(reelJson));
  const res = run('scriptlint.py', [dir, '--json']);
  const body = res.stdout.slice(0, res.stdout.lastIndexOf('}') + 1);
  return { status: res.status, findings: JSON.parse(body).findings, out: res.stdout + res.stderr };
};
const levelOf = (findings, re) => (findings.find(([, , m]) => re.test(m)) || [])[0];

const plainAbs = lintReel(path.join(tmp, 'abs-plain'), ABSTRACT);
for (const re of RULES) assert.ok(plainAbs.findings.some(([, , m]) => re.test(m)), `abstract script not flagged on ${re}:\n${plainAbs.out}`);
assert.equal(levelOf(plainAbs.findings, /nothing to draw \(/), 'WARN');
assert.equal(plainAbs.status, 0, 'warnings only by default:\n' + plainAbs.out);
ok('an abstract script is flagged on all six explainer rules, as warnings by default');

const constAbs = lintReel(path.join(tmp, 'abs-const'), ABSTRACT, { motion: 'constant' });
assert.equal(levelOf(constAbs.findings, /nothing to draw \(/), 'ERROR');
assert.equal(constAbs.status, 1);
assert.ok(constAbs.findings.some(([, , m]) => /in a no-face explainer/.test(m)), 'the no-face number limit applies');
const brandRoot = path.join(tmp, 'brand-ws');
fs.mkdirSync(path.join(brandRoot, 'brand'), { recursive: true });
fs.writeFileSync(path.join(brandRoot, 'brand', 'brand.json'), JSON.stringify({ name: 'Test', qa: { motion: 'constant' } }));
const brandAbs = lintReel(path.join(brandRoot, 'reels', 'abs'), ABSTRACT);
assert.equal(levelOf(brandAbs.findings, /nothing to draw \(/), 'ERROR', brandAbs.out);
ok('picture-ability is an ERROR for "motion": "constant" and for a brand with qa.motion constant');

for (const [name, cfg] of [['good-plain', null], ['good-const', { motion: 'constant', presenter: false }]]) {
  const g = lintReel(path.join(tmp, name), GOOD, cfg);
  const hits = g.findings.filter(([lvl, , m]) => lvl !== 'INFO' && NEW.test(m));
  assert.deepEqual(hits, [], `a picture-led script should pass the explainer rules (${name}):\n${g.out}`);
  assert.equal(g.status, 0, g.out);
}
ok('a concrete, picture-led script passes the explainer rules clean, constant motion included');

const talk = lintReel(path.join(tmp, 'talk'), ABSTRACT, { style: 'talking', motion: 'constant' });
assert.ok(!talk.findings.some(([, , m]) => NEW.test(m)), 'a talking head skips the picture rules:\n' + talk.out);
ok('a talking-head reel skips the picture rules (the face carries the frame)');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('\nhook workbench test passed');
