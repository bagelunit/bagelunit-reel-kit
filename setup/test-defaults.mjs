// kit defaults that every reel meets by construction: decorative counters are not claims, the voice speed, the handle clear of the buttons, a gap check that needs real gaps
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert'; import { spawnSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..'), tools = path.join(root, 'studio', 'tools');
const py = (code) => spawnSync('python3', ['-c', code], { encoding: 'utf8', cwd: tools });
let r = py(`import facts
assert facts.is_decor_number('SPILLED 6', '6', '6')
assert facts.is_decor_number('9:41', '9', '9')
assert not facts.is_decor_number('30 orders', '30', '30')
assert not facts.is_decor_number('up 40%', '40%', '40')
assert not facts.is_decor_number('2026', '2026', '2026')
assert not facts.is_decor_number('$5', '$5', '5')
assert not facts.is_decor_number('3 days', '3', '3')
assert not facts.is_decor_number('x' * 60 + ' 4', '4', '4')
print('ok')`);
assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /ok/);
r = py(`import kitcore; assert kitcore.VOICE_DEFAULTS['speed'] <= 1.05, kitcore.VOICE_DEFAULTS; print('ok')`);
assert.equal(r.status, 0, r.stderr);
const eng = fs.readFileSync(path.join(root, 'studio', 'styles', 'print', 'runtime', 'engine.js'), 'utf8');
assert.match(eng, /String\(handle\), W - SAFE_X - 40/, 'the handle sits well inside the right 120 px strip');
const mc = fs.readFileSync(path.join(tools, 'mixcheck.py'), 'utf8');
assert.match(mc, /len\(gap\) < 40/, 'the ducking check needs 2 s of real gap');
import os from 'node:os';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'defaults-')); fs.mkdirSync(path.join(tmp, 'build'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'script.txt'), 'Hello there friend.\n');
r = py(`import voice; from pathlib import Path; print(repr(voice.below_bar_problem(Path(${JSON.stringify(tmp)}))))`);
assert.match(r.stdout, /no script score|not reached|other words/, 'a voice below the bar is refused: ' + r.stdout + r.stderr);
fs.mkdirSync(path.join(tmp, 'out'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'out', 'a.mp4'), 'x');
r = spawnSync('python3', [path.join(tools, 'fixloop.py'), tmp, 'final'], { encoding: 'utf8' });
assert.match(r.stdout, /^NEXT/, 'the final stage names the next step: ' + r.stdout + r.stderr);
assert.ok(fs.existsSync(path.join(tmp, 'build', 'fix-brief-final.md')), 'the final work order is written');
// the script-shape checks: a cause line that fits one item, an unexplained name, a new thing late
const shape = (txt) => { const f = path.join(tmp, 'shape.txt'); fs.writeFileSync(f, txt); return spawnSync('python3', [path.join(tools, 'scriptshape.py'), f], { encoding: 'utf8' }).stdout; };
const items = 'Mistake one: automating a mess.\nA messy form sends messy emails.\nMistake two: no alarm.\nIf the email fails, nobody tells you.\nMistake three: building everything at once.\nAdd three more emails at once, and you cannot tell which broke.\nSave this.\n';
assert.match(shape('Three mistakes break your emails.\nIt is not the tool.\nIt is the list of steps you built.\n' + items), /THESIS-COVERAGE/, 'a cause line with no all/none is flagged');
assert.match(shape('Three mistakes break your emails.\nNone of these is the tool.\nAll three live in the steps you built.\n' + items), /clean/, 'a general cause line passes');
assert.match(shape('Three mistakes break your emails.\nTurn on an alert with Sentry.\n' + items), /NAME-GLOSS/, 'a bare name is flagged');
assert.match(shape('Three mistakes break your emails.\nTurn on an alert, like the app Sentry.\n' + items), /clean/, 'a named app with a plain word passes');
// autopilot is the default: gates and overrides on, everything that posts or spends off, loops capped at 2
const tb = JSON.parse(fs.readFileSync(path.join(root, 'template', 'brand', 'brand.json'), 'utf8')).autopilot;
assert.equal(tb.gates, true, 'gates on in a new brand folder'); assert.equal(tb.overrides, true); assert.equal(tb.max_rounds, 2);
for (const k of ['post', 'dm_replies', 'scrape', 'paid_renders', 'retime']) assert.equal(tb[k], false, k + ' stays off');
const brandDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-')); fs.mkdirSync(path.join(brandDir, 'brand')); fs.mkdirSync(path.join(brandDir, 'reels', 'r'), { recursive: true });
fs.writeFileSync(path.join(brandDir, 'brand', 'brand.json'), JSON.stringify({ autopilot: { gates: true, max_rounds: 3 } }));
r = py(`import fixloop; print(fixloop.round_cap(${JSON.stringify(path.join(brandDir, 'reels', 'r'))}, 5))`); assert.equal(r.stdout.trim(), '3', r.stderr);
fs.writeFileSync(path.join(brandDir, 'brand', 'brand.json'), JSON.stringify({ autopilot: { gates: false } }));
r = py(`import fixloop; print(fixloop.round_cap(${JSON.stringify(path.join(brandDir, 'reels', 'r'))}, 5))`); assert.equal(r.stdout.trim(), '5', 'autopilot off keeps the loop default');
// the real-sound step does not crash when its tools are missing: it says so and keeps the kit sound
const fake = path.join(tmp, 'rs'); fs.mkdirSync(path.join(fake, 'build'), { recursive: true }); fs.writeFileSync(path.join(fake, 'build', 'video.mp4'), 'x');
r = spawnSync('python3', [path.join(tools, 'realsound.py'), fake], { encoding: 'utf8', env: { ...process.env, HOME: path.join(tmp, 'nohome') } });
assert.equal(r.status, 0, 'missing real-sound tools are a soft skip: ' + r.stderr); assert.match(r.stderr, /not installed/);
assert.ok(fs.existsSync(path.join(root, 'template', '.claude', 'skills', 'make-reel', 'SKILL.md')), 'the one-line skill ships');
console.log('test-defaults: 25 checks passed');
