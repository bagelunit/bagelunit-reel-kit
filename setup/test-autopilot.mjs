#!/usr/bin/env node
// The autopilot layer (kit gate <reel> auto, kit present, kit gaps), no key, no network, everything in temp folders:
//   1. gate auto refuses with the flags off and says exactly what is missing and that the owner must switch it on
//   2. with autopilot.gates on it records Gates A and B when their checks pass, labelled [AUTOPILOT], and never records Gate C
//   3. it never overrides anything: a failing fact check, the gate order and every --skip flag typed on the command line stay refusals
//   4. kit present: no score and no review anywhere on the card; measured information, what the kit flagged, a stale video; it writes
//      PRESENT.md and never records a gate
//   5. kit gaps: parses the capability map, counts a failing check repeated across made-up reels as a kit gap, writes brand/gaps.md
// The expensive check Gate A calls (the fact check record) is replaced in a small Python harness, so the real gate code runs on made-up
// evidence. Run in CI: node setup/test-autopilot.mjs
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
const py = (args) => spawnSync(PY, args, { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });

// the real gate.py with the fact check stubbed: FACTS=PASS|FAIL decides it
const HARNESS = `
import os, sys
sys.path.insert(0, ${JSON.stringify(TOOLS)})
import facts, gate
facts.status_for = lambda project, scope, facts_path=None: (os.environ.get('FACTS', 'PASS'), 'made up')
sys.argv = ['gate.py'] + sys.argv[1:]
gate.main()
`;
const hf = path.join(tmp, 'harness.py');
W(hf, HARNESS);
const gateAuto = (reel, env, ...a) => spawnSync(PY, [hf, reel, 'auto', ...a], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...env } });

function brandFolder(name, autopilot) {
  const b = path.join(tmp, name);
  W(path.join(b, 'brand', 'brand.json'), { name, autopilot });
  return b;
}
function reelIn(brand, slug) {
  const r = path.join(brand, 'reels', slug);
  W(path.join(r, 'reel.json'), '{"style":"print"}');
  W(path.join(r, 'script.txt'), 'You have until Friday to cut the fee.\nAsk for the lower rate.\n');
  W(path.join(r, 'approvals.md'), '# Approvals\n');
  return r;
}
const text = (r) => fs.readFileSync(path.join(r, 'approvals.md'), 'utf8');

// ---------------------------------------------------------------- 1. flags off
{
  const b = brandFolder('off', { gates: false });
  const r = reelIn(b, 'r1');
  const res = gateAuto(r, {}, '--gate', 'A');
  check(res.status === 1, 'gate auto exits 1 with autopilot.gates off');
  check(/autopilot\.gates is false/.test(out(res)) && /owner must switch it on/.test(out(res)), 'it says the owner must switch it on');
  check(!/Gate A \(script\) approved/.test(text(r)), 'nothing was recorded with the flag off');
  const r2 = reelIn(b, 'r2');
  const res2 = gateAuto(r2, { FACTS: 'FAIL' }, '--gate', 'A');
  check(res2.status === 1 && /needs a current fact check/.test(out(res2)), 'with the flag off it lists exactly what is missing (the fact check)');
  const none = path.join(tmp, 'loose', 'r');
  W(path.join(none, 'reel.json'), '{}'); W(path.join(none, 'script.txt'), 'Hello there friend.\n');
  check(gateAuto(none, {}, '--gate', 'A').status === 1, 'a reel outside a brand folder counts as flags off');
}

// ---------------------------------------------------------------- 2. flags on: A and B recorded, C never
{
  const b = brandFolder('on', { gates: true });
  const r = reelIn(b, 'r1');
  let res = gateAuto(r, {}, '--gate', 'A');
  check(res.status === 0, 'gate auto A records when the fact check passes: ' + out(res).slice(-300));
  check(/Gate A \(script\) approved.*\[script [0-9a-f]{12}\].*\[AUTOPILOT\]/.test(text(r)), 'the Gate A line carries the approved words\' fingerprint and is labelled [AUTOPILOT]');
  check(!/score|Script review|Review:/i.test(text(r)), 'no score and no review line anywhere in the record');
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
  // C: only with autopilot.final
  W(path.join(r, 'out', 'r1.mp4'), 'video');
  res = gateAuto(r, {}, '--gate', 'C');
  check(res.status === 1 && /autopilot\.final is false/.test(out(res)) && !/sha256: [0-9a-f]{12}/.test(text(r)), 'Gate C is not recorded with autopilot.final off');
  W(path.join(b, 'brand', 'brand.json'), { name: 'on', autopilot: { gates: true, final: true } });
  res = gateAuto(r, {}, '--gate', 'C');
  check(res.status === 1 && /kit qa has not been run/.test(out(res)) && !/sha256: [0-9a-f]{12}/.test(text(r)), 'with final on, Gate C still needs kit qa');
  W(path.join(r, 'build', 'qa.json'), { result: 'PASS', file: 'out/r1.mp4', sha256: sha(path.join(r, 'out', 'r1.mp4')), checks: [] });
  res = gateAuto(r, {}, '--gate', 'C');
  check(res.status === 0 && /sha256: [0-9a-f]{12}[\s\S]*- AUTOPILOT/.test(text(r)), 'with final on and the checks passing, Gate C records itself: ' + out(res).slice(-300));
  check(/already recorded/.test(out(gateAuto(r, {}, '--gate', 'C'))), 'the same file is not recorded twice');
  W(path.join(r, 'out', 'r1.mp4'), 'rebuilt video');
  res = gateAuto(r, {}, '--gate', 'C');
  check(res.status === 1 && /earlier version/.test(out(res)), 'a rebuilt video must pass kit qa again before Gate C');
}

// ---------------------------------------------------------------- 3. it never overrides anything
{
  const b = brandFolder('no-override', { gates: true });
  const r = reelIn(b, 'r');
  let res = gateAuto(r, { FACTS: 'FAIL' }, '--gate', 'A', '--skip-facts', 'trust me');
  check(res.status === 1 && /needs a current fact check/.test(out(res)) && !/Gate A \(script\) approved/.test(text(r)) && !/FACTS NOT RE-CHECKED/.test(text(r)),
    'a failed fact check is never overridden, and --skip-facts on the command line is ignored');
  res = gateAuto(r, { FACTS: 'PASS' }, '--gate', 'A', '--skip-qa', 'typed by hand', '--skip-order', 'typed by hand');
  check(res.status === 0 && !/typed by hand/.test(text(r)), 'a --skip flag typed by hand is not used');
  const r5 = reelIn(b, 'r5');
  check(gateAuto(r5, {}, '--gate', 'B').status === 1 && /Gate A \(script\) is not recorded/.test(out(gateAuto(r5, {}, '--gate', 'B'))), 'the order is never skipped automatically');
  const src = fs.readFileSync(path.join(TOOLS, 'gate.py'), 'utf8');
  check(!/AUTO_OVERRIDABLE|loop_converged|MIN_SCORE|review_problem|human_floor|skip-script-review|skip-review|skip-human/.test(src), 'gate.py has no score, review, loop or automatic override left');
  // the credit guard: a voice is only paid for the words that were approved
  const kc = py(['-c', `import sys; sys.path.insert(0, ${JSON.stringify(TOOLS)}); import kitcore; print(kitcore.gate_a_problem(${JSON.stringify(r)}) or 'none')`]).stdout.trim();
  check(kc === 'none', 'the approved words may be voiced: ' + kc);
  fs.appendFileSync(path.join(r, 'script.txt'), 'A new line after approval.\n');
  const kc2 = py(['-c', `import sys; sys.path.insert(0, ${JSON.stringify(TOOLS)}); import kitcore; print(kitcore.gate_a_problem(${JSON.stringify(r)}) or 'none')`]).stdout.trim();
  check(/changed after Gate A/.test(kc2), 'words changed after Gate A: the voice credit guard refuses until Gate A is recorded again');
}

// ---------------------------------------------------------------- 4. kit present
{
  const b = brandFolder('pres', { gates: true });
  const r = reelIn(b, 'p1');
  W(path.join(r, 'out', 'p1.mp4'), 'a video');
  W(path.join(r, 'out', 'caption.txt'), 'caption text');
  W(path.join(r, 'out', 'cover.jpg'), 'cover');
  W(path.join(r, 'format-brief.md'), '# Format: explainer\nWhy: the idea is a counted list.\n');
  W(path.join(r, 'reel.json'), { style: 'print', format: 'explainer' });
  W(path.join(r, 'approvals.md'), '# Approvals\n\n## Gate A\n\n- 2026-12-02 10:00 Gate A (script) approved: recorded by the autopilot [script abcdefabcdef] [AUTOPILOT]\n');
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
  check(/Gate A \(script\): recorded by the AUTOPILOT/.test(card), 'the card says which gates were autopilot');
  check(/Gate C \(final video\): waiting for the owner/.test(card), 'Gate C waits for the person');
  check(!/Script retention|Human score|Review:|Visual review|bar of|\/100/i.test(card), 'no score, no review and no bar anywhere on the card');
  check(/Verify: PASS \(2 checks\)/.test(card) && /beats on time 10\/11 \(91%\)/.test(card) && /3 cues/.test(card), 'verify, trace and sound cues are on the card as information');
  check(/higgsfield: 12 credits \(no ceiling set\)/.test(card), 'spend is on the card');
  check(/Format: explainer; style: print/.test(card) && /counted list/.test(card), 'format and style with the why');
  check(/## Flagged by the kit/.test(card) && /verify trace: WARN/.test(card), 'what the kit measured and flagged is listed, as information');
  check(text(r) === approvalsBefore, 'kit present never records a gate (approvals.md unchanged)');
  // stale: a plan newer than the video
  W(path.join(r, 'visual-plan.json'), { shots: [] });
  const later = new Date(Date.now() + 60000);
  fs.utimesSync(path.join(r, 'visual-plan.json'), later, later);
  res = run('--no-write');
  check(/^# Final: p1\n\n\*\*STALE: the video is older than visual-plan\.json/.test(out(res).replace(/\r\n/g, '\n')), 'a video older than the plan: STALE comes first');
}

// ---------------------------------------------------------------- 5. kit gaps
{
  const b = brandFolder('gaps', { gates: false });
  const mk = (slug, verify) => {
    const r = path.join(b, 'reels', slug);
    W(path.join(r, 'reel.json'), '{"style":"print"}');
    if (verify) W(path.join(r, 'build', 'verify.json'), { result: 'FAIL', checks: [{ name: 'pace', status: 'FAIL', detail: 'slow' }] });
  };
  mk('a', true); mk('b', true); mk('c', true); mk('d', false);
  W(path.join(b, 'brand', 'learnings.json'), { untried: ['every reel uses one style (print). Try another style on one reel and compare'], patterns: [] });
  const res = py([path.join(TOOLS, 'gaps.py'), '--brand', b, '--json', '--write']);
  const d = JSON.parse(res.stdout);
  const top = d.items[0];
  check(top.kind === 'kit-gap' && top.key === 'verify:pace' && top.reels === 3 && /in 3 of 4 reels/.test(top.evidence), 'a check failing in 3 of 4 reels is the top kit gap: ' + (top && top.evidence));
  const map = d.items.filter((i) => i.source === 'capability-map');
  check(map.some((i) => i.kind === 'gap' && /Hook multiplier/.test(i.title)) && map.some((i) => i.kind === 'part') && map.length >= 20, `the capability map's GAP and PART rows are parsed (${map.length})`);
  check(d.items.some((i) => i.source === 'learnings' && i.kind === 'never-varied' && i.owner === 'brand'), 'learnings: a never-varied choice is a brand item');
  check(d.items.findIndex((i) => i.key === 'verify:pace') < d.items.findIndex((i) => i.kind === 'gap'), 'repeated failures rank above the map\'s GAP rows');
  check(fs.existsSync(path.join(b, 'brand', 'gaps.md')), '--write puts the queue in brand/gaps.md');
}

console.log(failures ? `\n${failures} check(s) failed` : '\nautopilot (gate auto, present, gaps): ok');
process.exit(failures ? 1 : 0);
