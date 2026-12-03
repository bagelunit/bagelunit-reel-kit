#!/usr/bin/env node
// The self-fixing script loop (studio/tools/fixloop.py), no key, no network, a made-up score report per round (BAGELUNIT_FIX_SCORE_JSON):
//  (a) round 1 with no cold read: NEXT [coldread]; with a valid cold read and no judgment: NEXT [judge]; judged but under the bar: NEXT [rewrite] and a work order
//      (weakest criterion first, the judge's own fix, the cold reader's unclear lines)
//  (b) lint errors come first: NEXT [lint]
//  (c) a passing report: PASS, exit 0
//  (d) six rounds (or three with no gain) end CONVERGED, never "ask the owner"; the best TRUSTED round (valid cold read AND applied judgment) wins over a higher untrusted score
//  (e) restore-best puts back that round's script.txt, script-plan.json, cold read and judgment
//   node setup/test-fixloop.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(REPO, 'studio', 'tools', 'fixloop.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fix-'));
const reel = path.join(tmp, 'r');
fs.mkdirSync(path.join(reel, 'build'), { recursive: true });
fs.writeFileSync(path.join(reel, 'reel.json'), '{"style":"print"}');

function round(text, rep, { cold = null, judge = null } = {}) {
  fs.writeFileSync(path.join(reel, 'script.txt'), text);
  fs.writeFileSync(path.join(reel, 'script-plan.json'), JSON.stringify({ text }));
  for (const f of ['coldread.md', 'script-judgment.json']) fs.rmSync(path.join(reel, 'build', f), { force: true });
  if (cold) fs.writeFileSync(path.join(reel, 'build', 'coldread.md'), cold);
  if (judge) fs.writeFileSync(path.join(reel, 'build', 'script-judgment.json'), JSON.stringify(judge));
  const j = path.join(tmp, 'rep.json');
  fs.writeFileSync(j, JSON.stringify(rep));
  return spawnSync(PY, [FIX, reel, 'status'], { encoding: 'utf8', env: { ...process.env, BAGELUNIT_FIX_SCORE_JSON: j } });
}
const report = (hash, score, o = {}) => ({
  result: o.pass ? 'PASS' : 'FAIL', fails: o.pass ? [] : ['retention'], script: hash,
  lint: { errors: o.lint || 0, warnings: 0, findings: o.lint ? [{ level: 'ERROR', message: 'a sentence with nothing to draw' }] : [] },
  human: { verdict: 'PASS' }, facts: { status: 'PASS' },
  coldread: { present: !!o.cold, ok: !!o.coldOk, problems: o.stale ? ['the cold read is older than script.txt: read the new words again'] : [] },
  judgment: { status: o.judged ? 'applied' : 'none' },
  retention: { score, bar: 90, checks: [
    { id: 'hook', name: 'Hook', weight: 25, points: 24, detail: 'fine', judge_note: '' },
    { id: 'clear', name: 'Clear aloud', weight: 10, points: 4, detail: 'the cold reader quoted 9 unclear lines', judge_note: 'term never explained' }] },
});
const COLD = '(d) The opening promised three mistakes.\n(e) Lines I had to hear twice:\n"the belt keeps rolling bare" did not follow.\n(g) Nothing connected after "save this".\n(h) retell';

{ // (a)
  let r = round('v1', report('aaaaaaaaaaaa', 70));
  check(r.status === 1 && /NEXT \[coldread\]/.test(out(r)), `(a) no cold read: NEXT [coldread]${out(r) ? '' : ''}`);
  r = round('v1', report('aaaaaaaaaaaa', 78, { cold: true, coldOk: true }), { cold: COLD });
  check(/NEXT \[judge\]/.test(out(r)), '(a) valid cold read, no judgment: NEXT [judge]');
  r = round('v1', report('aaaaaaaaaaaa', 72, { cold: true, coldOk: true, judged: true }), { cold: COLD, judge: { fix: 'add a snapback to the hook', criteria: {} } });
  const brief = fs.readFileSync(path.join(reel, 'build', 'fix-brief.md'), 'utf8');
  check(/NEXT \[rewrite\]/.test(out(r)) && /REWRITE/.test(out(r)), '(a) judged and under the bar: NEXT [rewrite]');
  check(brief.indexOf('Clear aloud') < brief.indexOf('Hook') && /add a snapback to the hook/.test(brief) && /did not follow/.test(brief), '(a) the work order lists the weakest criterion first, the judge\'s fix and the unclear lines');
}
{ // (b)
  const r = round('v2', report('bbbbbbbbbbbb', 60, { lint: 1 }));
  check(/NEXT \[lint\]/.test(out(r)), '(b) a lint error comes first');
}
{ // (e prep) rounds 3..: v3 trusted 84, v4 trusted 80, v5 UNtrusted 88 (no judgment)
  round('v3', report('cccccccccccc', 84, { cold: true, coldOk: true, judged: true }), { cold: 'cold v3', judge: { fix: 'x', criteria: {} } });
  round('v4', report('dddddddddddd', 80, { cold: true, coldOk: true, judged: true }), { cold: 'cold v4', judge: { fix: 'x', criteria: {} } });
  const r = round('v5', report('eeeeeeeeee05', 88, { cold: true, coldOk: true }), { cold: 'cold v5' });
  const led = JSON.parse(fs.readFileSync(path.join(reel, 'build', 'fix-rounds.json'), 'utf8'));
  check(led.rounds.length === 5, '(d) every distinct text is a round in the ledger');
  check(/best so far 84/.test(out(r)), '(d) the best TRUSTED round (84) beats a higher score that was never judged (88)');
}
{ // (d) six rounds end CONVERGED
  const r = round('v6', report('ffffffffffff', 79, { cold: true, coldOk: true, judged: true }), { cold: 'cold v6', judge: { fix: 'x', criteria: {} } });
  check(r.status === 1 && /^CONVERGED/m.test(out(r)) && /restore-best/.test(out(r)) && /never use an owner-only override/.test(out(r)) && !/ask the owner to (carry|continue)\b/.test(out(r).replace(/Do not ask the owner to continue the loop/, '')), '(d) round 6 under the bar: CONVERGED with a plan to restore the best and go on');
  const j = JSON.parse(spawnSync(PY, [FIX, reel, 'status', '--json'], { encoding: 'utf8', env: { ...process.env, BAGELUNIT_FIX_SCORE_JSON: path.join(tmp, 'rep.json') } }).stdout);
  check(j.best.retention === 84, '(d) --json names the best round');
}
{ // near miss: a trusted best-so-far within 5 points of the bar earns 2 more rounds past the limit
  const r = round('v6b', report('f6f6f6f6f6f6', 86, { cold: true, coldOk: true, judged: true }), { cold: 'cold v6b', judge: { fix: 'x', criteria: {} } });
  check(r.status === 1 && /^NEXT/m.test(out(r)) && !/CONVERGED/.test(out(r)), '(d) round 7 at 86 (best so far, within 5 of 90) is NEXT, not CONVERGED');
  const r2 = round('v7b', report('f7f7f7f7f7f7', 87, { cold: true, coldOk: true, judged: true }), { cold: 'cold v7b', judge: { fix: 'x', criteria: {} } });
  check(/^CONVERGED/m.test(out(r2)), '(d) round 8 is the end of the extension: CONVERGED');
}
{ // (e)
  const r = spawnSync(PY, [FIX, reel, 'restore-best'], { encoding: 'utf8' });
  check(r.status === 0 && fs.readFileSync(path.join(reel, 'script.txt'), 'utf8') === 'v7b' && fs.readFileSync(path.join(reel, 'build', 'coldread.md'), 'utf8') === 'cold v7b'
    && JSON.parse(fs.readFileSync(path.join(reel, 'build', 'script-judgment.json'), 'utf8')).fix === 'x', '(e) restore-best puts back the best script, its cold read and its judgment');
}
{ // (c) a pass
  const r = round('v7', report('999999999999', 93, { pass: true, cold: true, coldOk: true, judged: true }), { cold: 'c', judge: { fix: '', criteria: {} } });
  check(r.status === 0 && /^PASS/m.test(out(r)), '(c) a passing report is PASS (exit 0)');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall fixloop checks passed');
process.exit(failures ? 1 : 0);
