#!/usr/bin/env node
// Checks the score bar: Gate C refuses a /reel-review verdict under 80/100 (or with no score), accepts 80 or more, reads the older
// 4.5/5 scale, and records the owner's override. Then runs setup/test-score-evidence.mjs (Gate A: the script score cannot be
// inflated). Touches nothing outside a temp folder. Run in CI: node setup/test-score-bar.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tools = path.join(kit, 'studio', 'tools');
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'score-bar-test-')));
const reel = path.join(dir, 'r');
fs.mkdirSync(path.join(reel, 'out'), { recursive: true });
fs.writeFileSync(path.join(reel, 'out', 'r.mp4'), 'not a real video');
fs.writeFileSync(path.join(reel, 'reel.json'), '{"style":"print"}');
// Gate C also needs Gates A and B (skipped here with --skip-order), kit qa PASS for this file and a review that names it
const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(reel, 'out', 'r.mp4'))).digest('hex');
fs.mkdirSync(path.join(reel, 'build'), { recursive: true });
fs.writeFileSync(path.join(reel, 'build', 'qa.json'), JSON.stringify({ video: 'r.mp4', file: 'out/r.mp4', sha256: hash, result: 'PASS', checks: [] }));
const V = ` [video ${hash.slice(0, 12)}]`;
const approvals = path.join(reel, 'approvals.md');
const gate = (...a) => spawnSync('python3', [path.join(tools, 'gate.py'), reel, 'record', '--gate', 'C', '--skip-facts', 'test', '--skip-order', 'test', ...a], { encoding: 'utf8' });
const out = (r) => r.stdout + r.stderr;
const say = (line) => fs.writeFileSync(approvals, `# Approvals\n\n## Gate C\n\n- ${line}${V}\n`);

fs.writeFileSync(approvals, '# Approvals\n');
let r = gate();
assert.notEqual(r.status, 0); assert.match(out(r), /needs a review of 80\/100 or more.*no "Review:" line/s);

say('Review: not ready (74/100; weakest: hook has no snapback).');
r = gate(); assert.notEqual(r.status, 0); assert.match(out(r), /scores 74\/100/);

say('Review: meets the bar (3.8/5; weakest: ending drags).');          // the older scale: 3.8 is 76
r = gate(); assert.notEqual(r.status, 0); assert.match(out(r), /scores 76\/100/);

say('Review: meets the bar.');
r = gate(); assert.notEqual(r.status, 0); assert.match(out(r), /has no score/);

say('Review: not ready (92/100; must-pass 1 failed: handle hidden).');   // a must-pass failure is not "meets the bar", whatever the number
r = gate(); assert.notEqual(r.status, 0);

say('Review: meets the bar (79.9/100; weakest: ending).');
r = gate(); assert.notEqual(r.status, 0, 'under 80 by a decimal is still under');

// redo and review again: only the LAST line counts, and the old ones stay as the history
fs.writeFileSync(approvals, `# Approvals\n\n- Review: not ready (74/100; weakest: hook).\n- Review: meets the bar (92/100; weakest: ending drags after 27 s).${V}\n`);
r = gate(); assert.equal(r.status, 0, out(r));
assert.match(fs.readFileSync(approvals, 'utf8'), /Review: meets the bar \(92\/100/);
assert.ok(!/REVIEW BELOW THE BAR/.test(fs.readFileSync(approvals, 'utf8')));

say('Review: meets the bar (4/5; weakest: ending).');                 // 4 out of 5 is exactly 80
r = gate(); assert.equal(r.status, 0, out(r));

// the owner's override is written into the record
say('Review: not ready (70/100; weakest: hook).');
r = gate('--skip-review'); assert.notEqual(r.status, 0, 'an override needs a reason');
r = gate('--skip-review', 'owner wants it out today');
assert.equal(r.status, 0, out(r));
assert.match(fs.readFileSync(approvals, 'utf8'), /REVIEW BELOW THE BAR: owner wants it out today/);

// gate B does not need a review (only Gate A before it)
fs.writeFileSync(approvals, '# Approvals\n');
r = spawnSync('python3', [path.join(tools, 'gate.py'), reel, 'record', '--gate', 'B', '--skip-order', 'test', '--skip-plan', 'test'], { encoding: 'utf8' });
assert.equal(r.status, 0, out(r));

fs.rmSync(dir, { recursive: true, force: true });

// Gate A's script score: the calibration corpus, the evidence rules and the Gate A re-score (setup/test-score-evidence.mjs)
const ev = spawnSync(process.execPath, [path.join(kit, 'setup', 'test-score-evidence.mjs')], { encoding: 'utf8' });
assert.equal(ev.status, 0, `the script score evidence test failed:\n${ev.stdout}${ev.stderr}`);
console.log('score bar: ok');
