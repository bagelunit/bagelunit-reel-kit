#!/usr/bin/env node
// The script score (Gate A's retention 90) cannot be inflated: the code measures what it can, a judgment may raise a criterion only
// inside its band and only with quotes that are really in the script, and Gate A scores the reel again before it believes a line.
//   node setup/test-score-evidence.mjs
// 1. The calibration corpus (setup/fixtures/script-score/): each fixture lands in its code band and hits its cap. Weak and mid
//    scripts stay under 90 even when every judged criterion gets full marks with real quotes; strong scripts can reach 90.
// 2. Evidence: a made-up quote makes the whole judgment untrusted (nothing is raised); a quote in the wrong place does not count;
//    a judgment for other words is ignored; a cold read that copies the script, is missing, or is older than the script caps
//    One viewer and Clear aloud.
// 3. Gate A refuses a "Script review" line that claims more than kit score gives on the same files, and records the verified points.
// Touches nothing outside a temp folder. No key, no network.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const FIX = path.join(REPO, 'setup', 'fixtures', 'script-score');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const BAR = 90;
const WEIGHT = { hook: 25, loop: 20, pace: 15, payoff: 15, viewer: 10, clear: 10, cta: 5 };
const ok = (m) => console.log('ok   ' + m);

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'score-evidence-')));
fs.mkdirSync(path.join(tmp, 'brand'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'brand', 'brand.json'), JSON.stringify({ name: 'Test', writing: { human_score_min: 70 }, cta: { tested_keywords: ['KIT'] } }));

const score = (reel, ...a) => {
  const r = spawnSync(PY, [path.join(TOOLS, 'score.py'), reel, '--json', ...a], { encoding: 'utf8' });
  try { return JSON.parse(r.stdout); } catch { throw new Error(`score.py gave no JSON for ${reel}:\n${r.stdout}${r.stderr}`); }
};
const check = (rep, id) => rep.retention.checks.find((c) => c.id === id);

// the same sentence split as scriptlint.sentences
const sentences = (raw) => raw.split('\n').map((l) => l.trim()).filter((l) => l && !/^(#|\/\/|\[)/.test(l))
  .flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-Z0-9"“'])/)).map((s) => s.trim()).filter(Boolean);
const longest = (arr) => arr.reduce((a, b) => (b.split(/\s+/).length > a.split(/\s+/).length ? b : a));

// the most a judge can inflate: full marks on every criterion, each backed by a real quote from the right part of the script
function inflated(raw, hash) {
  const s = sentences(raw);
  const n = s.length;
  const q = {
    hook: longest(s.slice(0, 3)), loop: longest(s.slice(1)), payoff: longest(s.slice(Math.floor(n * 0.6))), viewer: longest(s),
  };
  const criteria = {};
  for (const [id, w] of Object.entries(WEIGHT)) criteria[id] = { points: w, quotes: [q[id] || s[0]], why: 'full marks' };
  return { script: hash, criteria };
}

function setUp(name) {
  const src = path.join(FIX, name);
  const reel = path.join(tmp, 'reels', name);
  fs.rmSync(reel, { recursive: true, force: true });
  fs.mkdirSync(path.join(reel, 'build'), { recursive: true });
  for (const f of ['script.txt', 'script-plan.json', 'script-brief.md']) {
    if (fs.existsSync(path.join(src, f))) fs.copyFileSync(path.join(src, f), path.join(reel, f));
  }
  const t0 = new Date(Date.now() - 60_000);
  fs.utimesSync(path.join(reel, 'script.txt'), t0, t0);
  if (fs.existsSync(path.join(src, 'coldread.md'))) {
    fs.copyFileSync(path.join(src, 'coldread.md'), path.join(reel, 'build', 'coldread.md'));
    const t1 = new Date(t0.getTime() + 30_000);                           // the cold read is newer than the script
    fs.utimesSync(path.join(reel, 'build', 'coldread.md'), t1, t1);
  }
  return reel;
}
const writeJudgment = (reel, j) => fs.writeFileSync(path.join(reel, 'build', 'script-judgment.json'), JSON.stringify(j, null, 1));

// ---------------------------------------------------------------- 1. the corpus
const names = fs.readdirSync(FIX).filter((d) => fs.existsSync(path.join(FIX, d, 'expect.json'))).sort();
assert.ok(names.length >= 12, `the corpus needs at least 12 scripts, has ${names.length}`);
const table = [];
for (const name of names) {
  const exp = JSON.parse(fs.readFileSync(path.join(FIX, name, 'expect.json'), 'utf8'));
  const reel = setUp(name);
  const code = score(reel);
  const cs = code.retention.score;
  assert.equal(code.judgment.status, 'none', name);
  assert.ok(cs >= exp.code[0] && cs <= exp.code[1], `${name}: the code's score ${cs} is outside its band ${exp.code}`);
  for (const [id, cap] of Object.entries(exp.caps || {})) {
    assert.ok(check(code, id).cap <= cap, `${name}: ${id} should be capped at ${cap} or less, cap is ${check(code, id).cap} (${check(code, id).detail})`);
  }
  for (const [id, most] of Object.entries(exp.max || {})) {
    assert.ok(check(code, id).code <= most, `${name}: ${id} should be ${most} or less from the code, is ${check(code, id).code} (${check(code, id).detail})`);
  }
  if (exp.capped_by_lint) assert.ok(code.lint.errors > 0 && cs <= BAR - 1, `${name}: a lint ERROR caps it at 89`);
  // the sidecar Gate A can read
  const side = JSON.parse(fs.readFileSync(path.join(reel, 'build', 'script-score.json'), 'utf8'));
  assert.equal(side.script, code.script);
  assert.equal(side.retention.score, cs);
  // the most a judge can inflate
  writeJudgment(reel, inflated(fs.readFileSync(path.join(reel, 'script.txt'), 'utf8'), code.script));
  const inf = score(reel);
  assert.equal(inf.judgment.status, 'applied', `${name}: ${JSON.stringify(inf.judgment)}`);
  const top = inf.retention.score;
  assert.ok(top <= cs + 10 + 1e-9, `${name}: a judgment added ${top - cs} points; the bands allow 10 at most`);
  for (const c of inf.retention.checks) assert.ok(c.points <= c.cap + 1e-9, `${name}: ${c.id} went over its cap`);
  if (exp.kind === 'strong') {
    assert.ok(top >= BAR, `${name}: a strong script must be able to reach ${BAR} with real evidence; it reached ${top}`);
  } else {
    assert.ok(top < BAR, `${name}: a ${exp.kind} script reached ${top} with an inflated judgment; it must stay under ${BAR}`);
  }
  table.push(`  ${name.padEnd(26)} ${exp.kind.padEnd(6)} code ${cs.toFixed(1).padStart(5)}   inflated ${top.toFixed(1).padStart(5)}`);
}
console.log(table.join('\n'));
ok(`${names.length} calibration scripts: weak and mid stay under ${BAR} even inflated, strong can reach ${BAR}, each in its band and at its cap`);

// ---------------------------------------------------------------- 2. evidence
const hashCheck = spawnSync(PY, [path.join(TOOLS, 'scriptlint.py'), path.join(tmp, 'reels', 'strong-three-bills'), '--hash'], { encoding: 'utf8' });
const bills = setUp('strong-three-bills');
const billsRaw = fs.readFileSync(path.join(bills, 'script.txt'), 'utf8');
const base = score(bills);
assert.equal(hashCheck.stdout.trim(), base.script, 'kit score and kit script --hash give the same fingerprint');
assert.ok(base.retention.score < BAR, 'this fixture needs the judgment to pass, so it can show what fabricated evidence does');
const honest = inflated(billsRaw, base.script);
writeJudgment(bills, honest);
const good = score(bills);
assert.ok(good.retention.score >= BAR, `with real quotes: ${good.retention.score}`);

const fake = JSON.parse(JSON.stringify(honest));
fake.criteria.hook.quotes = ['Three bills are quietly bleeding every shop in town dry, and nobody notices.'];
writeJudgment(bills, fake);
const faked = score(bills);
assert.equal(faked.judgment.status, 'untrusted');
assert.deepEqual(faked.judgment.fabricated, fake.criteria.hook.quotes);
assert.equal(faked.retention.score, base.retention.score, 'one made-up quote: nothing is raised anywhere');
assert.ok(faked.retention.score < BAR);
ok('a quote that is not in the script makes the whole judgment untrusted: the score falls back to the code\'s');

const lowered = JSON.parse(JSON.stringify(fake));
lowered.criteria.pace = { points: 5, quotes: [] };
writeJudgment(bills, lowered);
assert.equal(check(score(bills), 'pace').points, 5, 'an untrusted judgment may still lower a criterion');

const misplaced = JSON.parse(JSON.stringify(honest));
misplaced.criteria.hook.quotes = [sentences(billsRaw).at(-2)];               // a line from the ending, offered as proof of the hook
writeJudgment(bills, misplaced);
const mp = score(bills);
assert.ok(check(base, 'hook').code < WEIGHT.hook, 'the hook has room to be raised');
assert.equal(check(mp, 'hook').points, check(base, 'hook').code);
assert.match(check(mp, 'hook').judge_note, /first three sentences/);
const short = JSON.parse(JSON.stringify(honest));
short.criteria.hook.quotes = ['Rent gets'];
writeJudgment(bills, short);
assert.equal(check(score(bills), 'hook').points, check(base, 'hook').code, 'a two-word quote is not evidence');
ok('a quote from the wrong part of the script, or of under four words, does not raise anything');

const codeOnly = JSON.parse(JSON.stringify(honest));
codeOnly.criteria.pace.points = 15; codeOnly.criteria.clear.points = 10; codeOnly.criteria.cta.points = 5;
writeJudgment(bills, codeOnly);
const co = score(bills);
for (const id of ['pace', 'clear', 'cta']) assert.ok(check(co, id).points <= check(base, id).code + 1e-9, `${id} is measured by code and can only be lowered`);
ok('pace, clear aloud and the call to action are the code\'s numbers: a judgment can only lower them');

writeJudgment(bills, { ...honest, script: '0123456789ab' });
const stale = score(bills);
assert.equal(stale.judgment.status, 'stale');
assert.equal(stale.retention.score, base.retention.score);
ok('a judgment written for other words is ignored');

// cold read: copied from the script, missing, or older than the script
writeJudgment(bills, honest);
const coldPath = path.join(bills, 'build', 'coldread.md');
const coldText = fs.readFileSync(coldPath, 'utf8');
const s = sentences(billsRaw);
const twoLongest = [...s].sort((x, y) => y.split(/\s+/).length - x.split(/\s+/).length).slice(0, 2).join(' ');
fs.writeFileSync(coldPath, coldText.replace(/\(h\)[^\n]*/, `(h) ${twoLongest}`));
const copied = score(bills);
assert.equal(copied.coldread.ok, false);
assert.match(copied.coldread.problems.join(' '), /copies 12 or more words/);
assert.ok(check(copied, 'viewer').points <= 4 && check(copied, 'clear').points <= 4);
assert.ok(copied.retention.score < BAR, `a copied cold read: ${copied.retention.score}`);
fs.rmSync(coldPath);
const none = score(bills);
assert.equal(none.coldread.ok, false);
assert.ok(none.retention.score < BAR && none.retention.most_with_judgment < BAR, 'no cold read, no 90');
fs.writeFileSync(coldPath, coldText);
const old = new Date(Date.now() - 600_000);
fs.utimesSync(coldPath, old, old);
const staleCold = score(bills);
assert.match(staleCold.coldread.problems.join(' '), /older than script.txt/);
assert.ok(staleCold.retention.score < BAR);
const off = coldText.replace(/\(b\)[^\n]*/, '(b) Teenagers who game a lot.');
fs.writeFileSync(coldPath, off);
const offViewer = score(bills);
assert.equal(offViewer.coldread.viewer_ok, false);
assert.ok(offViewer.retention.score < BAR);
fs.writeFileSync(coldPath, coldText);
ok('a cold read that copies the script, is missing, is older than the script or names another viewer caps One viewer and Clear aloud');

// ---------------------------------------------------------------- 3. Gate A scores it again
const approvals = path.join(bills, 'approvals.md');
const gateA = (...a) => spawnSync(PY, [path.join(TOOLS, 'gate.py'), bills, 'record', '--gate', 'A', '--skip-facts', 'test', '--skip-human', 'test', ...a], { encoding: 'utf8' });
const out = (r) => r.stdout + r.stderr;
const line = (n) => fs.writeFileSync(approvals, `# Approvals\n\n## Script review\n\n- Script review: meets the bar (${n}/100; weakest: hook) [script ${base.script}]\n`);
writeJudgment(bills, honest);
const verified = score(bills).retention.score;
assert.ok(verified >= BAR);

line(Math.floor(verified));
let r = gateA();
assert.equal(r.status, 0, out(r));
assert.match(fs.readFileSync(approvals, 'utf8'), /Gate A \(script\) approved .*\[Script score verified: [\d.]+ \(hook /);
ok(`Gate A accepts a line of ${Math.floor(verified)} when kit score gives ${verified}, and records the verified points`);

// kit score --record writes the line itself, from its own result: refused without a fresh judge's applied judgment, written with one
{
  const rec = () => spawnSync(PY, [path.join(TOOLS, 'score.py'), bills, '--record', '--no-write'], { encoding: 'utf8' });
  fs.rmSync(approvals, { force: true });
  const judgePath = path.join(bills, 'build', 'script-judgment.json');
  const keep = fs.readFileSync(judgePath);
  fs.rmSync(judgePath);
  let q = rec();
  assert.notEqual(q.status, 0, 'no judgment: nothing is recorded');
  assert.ok(!fs.existsSync(approvals) || !/Script review:/.test(fs.readFileSync(approvals, 'utf8')), 'nothing was written without a judgment');
  fs.writeFileSync(judgePath, keep);
  q = rec();
  const written = fs.existsSync(approvals) ? fs.readFileSync(approvals, 'utf8') : '';
  if (q.status === 0) {
    assert.match(written, new RegExp(`- Script review: meets the bar \\(${Math.floor(verified)}/100; weakest: [^)]+\\) \\[script ${base.script}\\] \\(written by kit score`));
    r = gateA();
    assert.equal(r.status, 0, 'Gate A accepts the line kit score wrote: ' + out(r));
    ok('kit score --record writes the Script review line from its own result (none without a judge), and Gate A accepts it');
  } else {
    assert.ok(!/Script review:/.test(written), 'a refused record writes nothing');
    ok('kit score --record refuses and writes nothing when the whole score is not a PASS: ' + q.stdout.trim().slice(0, 120));
  }
}

line(Math.min(100, Math.floor(verified) + 4));
r = gateA();
assert.notEqual(r.status, 0, 'a line that claims more than the re-score is refused');
assert.match(out(r), /kit score, run again on these files, gives/);
ok('Gate A refuses a line that claims more than kit score gives');

writeJudgment(bills, fake);
line(Math.floor(verified));
r = gateA();
assert.notEqual(r.status, 0, 'a made-up quote: the re-score is under 90, so the line is refused');
assert.match(out(r), /not in the script/);
r = gateA('--skip-script-review', 'owner read it and approves');
assert.equal(r.status, 0, out(r));
assert.match(fs.readFileSync(approvals, 'utf8'), /SCRIPT REVIEW BELOW THE BAR: owner read it and approves/);
ok('Gate A refuses a review whose judgment quotes words that are not in the script; only the owner overrides');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('\nscript score evidence test passed');
