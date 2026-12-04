#!/usr/bin/env node
// The autopilot layer (kit gate <reel> auto, kit present, kit gaps), no key, no network, everything in temp folders:
//   1. gate auto refuses with the flags off and says exactly what is missing and that the owner must switch it on
//   2. with autopilot.gates on it records Gates A and B when their checks pass, labelled [AUTOPILOT], and never records Gate C
//   3. it never overrides facts (or a skip flag typed on the command line); it overrides the script score only with autopilot.overrides on
//      AND a CONVERGED fix loop ledger, with the reason "autopilot: loop converged at <score> against <bar>"
//   4. kit present: with and without a look.json, with a stale video; it writes PRESENT.md and never records a gate
//   5. kit gaps: parses the capability map, counts a failing check repeated across made-up reels as a kit gap, writes brand/gaps.md
// The expensive checks Gate A calls (the fact check record, the re-score) are replaced in a small Python harness, so the real gate code runs on
// made-up evidence. Run in CI: node setup/test-autopilot.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'autopilot-')));
const W = (f, body) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body, null, 1)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const py = (args) => spawnSync(PY, args, { encoding: 'utf8' });

// the real gate.py with the fact check and the re-score stubbed: FACTS=PASS|FAIL decides the fact check, SCORE is what kit score "gives"
const HARNESS = `
import os, sys
sys.path.insert(0, ${JSON.stringify(TOOLS)})
import facts, score, gate
facts.status_for = lambda project, scope, facts_path=None: (os.environ.get('FACTS', 'PASS'), 'made up')
score.verify_for_gate = lambda project, seconds=45: {'retention': {'score': float(os.environ.get('SCORE', '92')), 'bar': 90, 'checks': [], 'capped_by_lint': False}, 'judgment': {}, 'coldread': {'ok': True}}
score.human_for = lambda raw, project: (80.0, 70.0)
sys.argv = ['gate.py'] + sys.argv[1:]
gate.main()
`;
const hf = path.join(tmp, 'harness.py');
W(hf, HARNESS);
const gateAuto = (reel, env, ...a) => spawnSync(PY, [hf, reel, 'auto', ...a], { encoding: 'utf8', env: { ...process.env, ...env } });
const spoken = (reel) => py(['-c', `import sys; sys.path.insert(0, ${JSON.stringify(TOOLS)}); import kitcore; print(kitcore.spoken_hash(${JSON.stringify(path.join(reel, 'script.txt'))}))`]).stdout.trim();

function brandFolder(name, autopilot) {
  const b = path.join(tmp, name);
  W(path.join(b, 'brand', 'brand.json'), { name, autopilot, writing: { human_score_min: 70 } });
  return b;
}
function reelIn(brand, slug, { review = 92 } = {}) {
  const r = path.join(brand, 'reels', slug);
  W(path.join(r, 'reel.json'), '{"style":"print"}');
  W(path.join(r, 'script.txt'), 'You have until Friday to cut the fee.\nAsk for the lower rate.\n');
  W(path.join(r, 'approvals.md'), `# Approvals\n\n- Script review: meets the bar (${review}/100; weakest: ending) [script ${spoken(r)}]\n`.replace('meets the bar', review >= 90 ? 'meets the bar' : 'not ready'));
  return r;
}
const text = (r) => fs.readFileSync(path.join(r, 'approvals.md'), 'utf8');

// ---------------------------------------------------------------- 1. flags off
{
  const b = brandFolder('off', { gates: false, overrides: false });
  const r = reelIn(b, 'r1');
  const res = gateAuto(r, {}, '--gate', 'A');
  check(res.status === 1, 'gate auto exits 1 with autopilot.gates off');
  check(/autopilot\.gates is false/.test(out(res)) && /owner must switch it on/.test(out(res)), 'it says the owner must switch it on');
  check(!/Gate A \(script\) approved/.test(text(r)), 'nothing was recorded with the flag off');
  const r2 = reelIn(b, 'r2', { review: 80 });
  const res2 = gateAuto(r2, {}, '--gate', 'A');
  check(res2.status === 1 && /script review scores 80\/100/.test(out(res2)) && /(Facts|facts)|Fact/.test(out(res2)) === false || /script review scores 80\/100/.test(out(res2)), 'with the flag off it lists exactly what is missing (the script review under the bar)');
  const none = path.join(tmp, 'loose', 'r');
  W(path.join(none, 'reel.json'), '{}'); W(path.join(none, 'script.txt'), 'Hello there friend.\n');
  check(gateAuto(none, {}, '--gate', 'A').status === 1, 'a reel outside a brand folder counts as flags off');
}

// ---------------------------------------------------------------- 2. flags on: A and B recorded, C never
{
  const b = brandFolder('on', { gates: true, overrides: false });
  const r = reelIn(b, 'r1');
  let res = gateAuto(r, {}, '--gate', 'A');
  check(res.status === 0, 'gate auto A records when every check passes: ' + out(res).slice(-300));
  check(/Gate A \(script\) approved.*\[AUTOPILOT\]/.test(text(r)), 'the Gate A line is labelled [AUTOPILOT]');
  check(/Script score verified: 92/.test(text(r)), 'the verified score is in the record');
  // B needs the plan and the animatic
  res = gateAuto(r, {}, '--gate', 'B');
  check(res.status === 1 && /no visual-plan\.json/.test(out(res)), 'Gate B is refused with no checked plan (its own check)');
  W(path.join(r, 'visual-plan.json'), { version: 1, style: 'print', shots: [{ id: '01' }] });
  const ps = sha(path.join(r, 'visual-plan.json'));
  W(path.join(r, 'build', 'plan-check.json'), { ok: true, result: 'PASS', plan_sha256: ps, summary: {} });
  W(path.join(r, 'build', 'animatic.mp4'), 'animatic');
  W(path.join(r, 'build', 'animatic.json'), { plan_sha256: ps, video: 'build/animatic.mp4', video_sha256: sha(path.join(r, 'build', 'animatic.mp4')) });
  res = gateAuto(r, {}, '--gate', 'B');
  check(res.status === 0 && /Gate B \(visual plan\) approved.*\[AUTOPILOT\]/.test(text(r)), 'gate auto B records with a checked plan, labelled [AUTOPILOT]: ' + out(res).slice(-200));
  // C: never
  W(path.join(r, 'out', 'r1.mp4'), 'video');
  res = gateAuto(r, {}, '--gate', 'C');
  check(res.status !== 0 && /never recorded by the autopilot/.test(out(res)) && !/sha256: [0-9a-f]{12}/.test(text(r)), 'Gate C is never recorded automatically');
}

// ---------------------------------------------------------------- 3. overrides
function ledger(r, n, lastScore, { verdict } = {}) {
  const rounds = [];
  for (let i = 1; i <= n; i++) {
    const hash = `h${String(i).padStart(11, '0')}`;
    rounds.push({ n: i, hash, retention: i === n ? lastScore : lastScore - (n - i) * 2, bar: 90, result: 'FAIL', fails: ['clear'], lint_errors: 0, cold_ok: true, judged: true });
  }
  const last = rounds[rounds.length - 1];
  W(path.join(r, 'build', 'fix-rounds.json'), { rounds, ...(verdict ? { verdict } : {}) });
  fs.mkdirSync(path.join(r, 'build', 'fix-rounds', last.hash), { recursive: true });
  fs.copyFileSync(path.join(r, 'script.txt'), path.join(r, 'build', 'fix-rounds', last.hash, 'script.txt'));
}
{
  // overrides off: a score under the bar is refused even when the loop converged
  const b1 = brandFolder('ov-off', { gates: true, overrides: false });
  const r1 = reelIn(b1, 'r', { review: 85 });
  ledger(r1, 6, 85);
  let res = gateAuto(r1, { SCORE: '85' }, '--gate', 'A');
  check(res.status === 1 && /script review scores 85\/100/.test(out(res)) && /autopilot\.overrides is false/.test(out(res)) && !/Gate A \(script\) approved/.test(text(r1)),
    'under the bar with overrides off: refused, and it says why');

  // overrides on, but no ledger / not converged: refused
  const b2 = brandFolder('ov-on', { gates: true, overrides: true, max_rounds: 6 });
  const r2 = reelIn(b2, 'r', { review: 85 });
  res = gateAuto(r2, { SCORE: '85' }, '--gate', 'A');
  check(res.status === 1 && /no fix loop ledger/.test(out(res)) && !/Gate A \(script\) approved/.test(text(r2)), 'overrides on but no ledger: refused');
  ledger(r2, 2, 85);
  res = gateAuto(r2, { SCORE: '85' }, '--gate', 'A');
  check(res.status === 1 && /has not converged yet/.test(out(res)), 'overrides on, loop still running (2 rounds): refused');
  // a ledger that says it passed is not "converged under the bar"
  ledger(r2, 6, 91);
  res = gateAuto(r2, { SCORE: '85' }, '--gate', 'A');
  check(res.status === 1, 'a ledger that reached the bar does not grant an override');

  // converged: recorded with the override reason and the label
  ledger(r2, 6, 85);
  res = gateAuto(r2, { SCORE: '85' }, '--gate', 'A');
  check(res.status === 0, 'overrides on and a converged ledger: recorded: ' + out(res).slice(-300));
  check(/SCRIPT REVIEW BELOW THE BAR: autopilot: loop converged at 85 against 90/.test(text(r2)) && /\[AUTOPILOT\]/.test(text(r2)),
    'the record carries "autopilot: loop converged at 85 against 90" and [AUTOPILOT]');

  // the best round is not the last one tried (a later rewrite scored lower): refused until restore-best puts the best words back,
  // then recorded with the BEST round's score. restore-best never touches the ledger, so the gate checks the text on disk.
  const r6 = reelIn(b2, 'r6', { review: 85 });
  {
    const mk = (n, retention) => ({ n, hash: `b${String(n).padStart(11, '0')}`, retention, bar: 90, result: 'FAIL', fails: ['clear'], lint_errors: 0, cold_ok: true, judged: true });
    const rounds = [mk(1, 80), mk(2, 85), mk(3, 70), mk(4, 70), mk(5, 70), mk(6, 70)];
    W(path.join(r6, 'build', 'fix-rounds.json'), { rounds });
    const snap = (h, txt) => { fs.mkdirSync(path.join(r6, 'build', 'fix-rounds', h), { recursive: true }); fs.writeFileSync(path.join(r6, 'build', 'fix-rounds', h, 'script.txt'), txt); };
    const best = fs.readFileSync(path.join(r6, 'script.txt'), 'utf8');
    snap(rounds[1].hash, best); snap(rounds[5].hash, best + 'A worse rewrite.\n');
    fs.writeFileSync(path.join(r6, 'script.txt'), best + 'A worse rewrite.\n');
    W(path.join(r6, 'approvals.md'), `# Approvals\n\n- Script review: not ready (85/100; weakest: ending) [script ${spoken(r6)}]\n`);
    res = gateAuto(r6, { SCORE: '85' }, '--gate', 'A');
    check(res.status === 1 && /best round is not the current text/.test(out(res)), 'the worse last rewrite is on disk: refused, and it says to restore the best');
    fs.writeFileSync(path.join(r6, 'script.txt'), best);   // what kit fix restore-best does
    W(path.join(r6, 'approvals.md'), `# Approvals\n\n- Script review: not ready (85/100; weakest: ending) [script ${spoken(r6)}]\n`);
    res = gateAuto(r6, { SCORE: '85' }, '--gate', 'A');
    check(res.status === 0 && /loop converged at 85 against 90/.test(text(r6)), 'after restore-best the best round is accepted even though it is not the last ledger entry: ' + out(res).slice(-200));
  }

  // the script changed after the loop: no override
  const b3 = brandFolder('ov-stale', { gates: true, overrides: true, max_rounds: 6 });
  const r3 = reelIn(b3, 'r', { review: 85 });
  ledger(r3, 6, 85);
  fs.appendFileSync(path.join(r3, 'script.txt'), 'One more line.\n');
  W(path.join(r3, 'approvals.md'), `# Approvals\n\n- Script review: not ready (85/100; weakest: ending) [script ${spoken(r3)}]\n`);
  res = gateAuto(r3, { SCORE: '85' }, '--gate', 'A');
  check(res.status === 1 && /changed after the last loop round/.test(out(res)), 'a script edited after the loop gets no override');

  // never facts: a failing fact check stays a refusal, even with both flags on, a converged loop and --skip-facts typed
  const r4 = reelIn(b2, 'r4', { review: 85 });
  ledger(r4, 6, 85);
  res = gateAuto(r4, { SCORE: '85', FACTS: 'FAIL' }, '--gate', 'A', '--skip-facts', 'trust me');
  check(res.status === 1 && /needs a current fact check/.test(out(res)) && !/Gate A \(script\) approved/.test(text(r4)) && !/FACTS NOT RE-CHECKED/.test(text(r4)),
    'a failed fact check is never overridden, and --skip-facts on the command line is ignored');
  res = gateAuto(r4, { SCORE: '85', FACTS: 'PASS' }, '--gate', 'A', '--skip-script-review', 'typed by hand');
  check(res.status === 0 && !/typed by hand/.test(text(r4)) && /autopilot: loop converged/.test(text(r4)), 'a --skip flag typed by hand is not used; only the autopilot\'s own reason is');
  // the human floor, the order and rights have no automatic override: Gate B before A is refused
  const r5 = reelIn(b2, 'r5');
  check(gateAuto(r5, {}, '--gate', 'B').status === 1 && /Gate A \(script\) is not recorded/.test(out(gateAuto(r5, {}, '--gate', 'B'))), 'the order is never skipped automatically');
  const src = fs.readFileSync(path.join(TOOLS, 'gate.py'), 'utf8');
  check(/AUTO_OVERRIDABLE = \{'skip-script-review': 'script'\}/.test(src), 'the only override the autopilot may grant is the script score');
}

// ---------------------------------------------------------------- 4. kit present
{
  const b = brandFolder('pres', { gates: true, overrides: true });
  const r = reelIn(b, 'p1', { review: 85 });
  W(path.join(r, 'out', 'p1.mp4'), 'a video');
  W(path.join(r, 'out', 'caption.txt'), 'caption text');
  W(path.join(r, 'out', 'cover.jpg'), 'cover');
  W(path.join(r, 'format-brief.md'), '# Format: explainer\nWhy: the idea is a counted list.\n');
  W(path.join(r, 'reel.json'), { style: 'print', format: 'explainer' });
  W(path.join(r, 'approvals.md'), `# Approvals\n\n## Gate A\n\n- 2026-12-02 10:00 Gate A (script) approved: recorded by the autopilot [SCRIPT REVIEW BELOW THE BAR: autopilot: loop converged at 85 against 90 (latest: x)] [AUTOPILOT]\n- Review: meets the bar (92/100; weakest: ending) [video abcdefabcdef]\n`);
  W(path.join(r, 'build', 'script-score.json'), { retention: { score: 85, bar: 90, checks: [] } });
  ledger(r, 6, 85);
  W(path.join(r, 'build', 'verify.json'), { result: 'PASS', video_sha256: sha(path.join(r, 'out', 'p1.mp4')), checks: [{ name: 'pace', status: 'PASS', detail: 'ok' }, { name: 'trace', status: 'WARN', detail: 'one beat late' }] });
  W(path.join(r, 'build', 'trace.json'), { result: 'PASS', hit_rate: 0.91, beats_hit: 10, beats_total: 11 });
  W(path.join(r, 'build', 'soundplan.json'), { result: 'PASS', cues: [{ t: 1 }, { t: 2 }, { t: 3 }] });
  W(path.join(r, 'build', 'spend.json'), { entries: [{ tool: 'higgsfield', kind: 'spent', credits: 12, what: 'clip', at: 'x' }] });
  const approvalsBefore = text(r);
  const before = fs.statSync(path.join(r, 'out', 'p1.mp4')).mtimeMs;
  fs.utimesSync(path.join(r, 'script.txt'), new Date(before / 1000 - 100), new Date(before / 1000 - 100));
  const run = (...a) => py([path.join(TOOLS, 'present.py'), r, ...a]);
  let res = run();
  const card = out(res);
  check(res.status === 0 && fs.existsSync(path.join(r, 'PRESENT.md')), 'kit present prints a card and writes PRESENT.md');
  check(/Gate A \(script\): recorded by the AUTOPILOT/.test(card) && /Override \(autopilot\): SCRIPT REVIEW BELOW THE BAR: autopilot: loop converged at 85 against 90/.test(card), 'the card says which gates were autopilot and the override with its reason');
  check(/Gate C \(final video\): waiting for the owner/.test(card), 'Gate C waits for the owner');
  check(/Script retention score: 85/.test(card) && /Human score: \d/.test(card) && /Verify: PASS \(2 checks\)/.test(card) && /beats on time 10\/11 \(91%\)/.test(card) && /3 cues/.test(card), 'scores, verify, trace and sound cues are on the card');
  check(/higgsfield: 12 credits \(no ceiling set\)/.test(card), 'spend is on the card');
  check(/Format: explainer; style: print/.test(card) && /counted list/.test(card), 'format and style with the why');
  check(/## Still under the bar/.test(card) && /passed only by an override \(autopilot\)/.test(card) && /script retention score 85, under the bar of 90/.test(card) && /verify trace: WARN/.test(card), 'the honest under-the-bar list');
  check(/the visual review was not done \(no build\/look\.json\)/.test(card) && /Visual review: not done/.test(card), 'without a look.json it says the visual review was not done');
  check(text(r) === approvalsBefore, 'kit present never records a gate (approvals.md unchanged)');
  W(path.join(r, 'build', 'look.json'), { result: 'PASS', frames: ['a', 'b', 'c'], problems: [] });
  res = run('--json');
  const d = JSON.parse(res.stdout);
  check(d.look.present && d.look.verdict === 'PASS' && !d.under_the_bar.some((x) => /visual review/.test(x)), 'with a look.json that passed there is no visual-review item');
  // stale: a plan newer than the video
  W(path.join(r, 'visual-plan.json'), { shots: [] });
  const later = new Date(Date.now() + 60000);
  fs.utimesSync(path.join(r, 'visual-plan.json'), later, later);
  res = run('--no-write');
  check(/^# Final: p1\n\n\*\*STALE: the video is older than visual-plan\.json/.test(out(res).replace(/\r\n/g, '\n')), 'a video older than the plan: STALE comes first');
}

// ---------------------------------------------------------------- 5. kit gaps
{
  const b = brandFolder('gaps', { gates: false, overrides: false });
  const mk = (slug, lost, verify) => {
    const r = path.join(b, 'reels', slug);
    W(path.join(r, 'reel.json'), '{"style":"print"}');
    W(path.join(r, 'build', 'script-score.json'), { retention: { score: 80, bar: 90, checks: [{ id: 'clear', name: 'clear-aloud', weight: 10, points: 10 - lost, detail: 'x' }, { id: 'hook', name: 'hook', weight: 25, points: 25 }] } });
    if (verify) W(path.join(r, 'build', 'verify.json'), { result: 'FAIL', checks: [{ name: 'pace', status: 'FAIL', detail: 'slow' }] });
  };
  mk('a', 4, false); mk('b', 4, true); mk('c', 4, false); mk('d', 0, false);
  W(path.join(b, 'brand', 'learnings.json'), { untried: ['every reel uses one style (print). Try another style on one reel and compare'], patterns: [] });
  const res = py([path.join(TOOLS, 'gaps.py'), '--brand', b, '--json', '--write']);
  const d = JSON.parse(res.stdout);
  const top = d.items[0];
  check(top.kind === 'kit-gap' && top.key === 'score:clear' && top.reels === 3 && /in 3 of 4 reels/.test(top.evidence) && top.owner === 'playbook', 'a check lost in 3 of 4 reels is the top kit gap: ' + (top && top.evidence));
  const pace = d.items.find((i) => i.key === 'verify:pace');
  check(pace && pace.kind === 'reel-problem' && pace.owner === 'reel', 'a failure in one reel only is a reel problem, not a kit gap');
  const map = d.items.filter((i) => i.source === 'capability-map');
  check(map.some((i) => i.kind === 'gap' && /Hook multiplier/.test(i.title)) && map.some((i) => i.kind === 'part') && map.length >= 20, `the capability map's GAP and PART rows are parsed (${map.length})`);
  check(d.items.some((i) => i.source === 'learnings' && i.kind === 'never-varied' && i.owner === 'brand'), 'learnings: a never-varied choice is a brand item');
  check(d.items.findIndex((i) => i.key === 'score:clear') < d.items.findIndex((i) => i.kind === 'gap'), 'repeated failures rank above the map\'s GAP rows');
  check(fs.existsSync(path.join(b, 'brand', 'gaps.md')) && /score:clear|clear-aloud score lost 4\.0 points on average in 3 of 4 reels/.test(fs.readFileSync(path.join(b, 'brand', 'gaps.md'), 'utf8')), '--write puts the queue in brand/gaps.md');
}

console.log(failures ? `\n${failures} check(s) failed` : '\nautopilot (gate auto, present, gaps): ok');
process.exit(failures ? 1 : 0);
