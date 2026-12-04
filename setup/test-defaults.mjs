// kit defaults that every reel meets by construction: decorative counters are not claims, the voice speed, the handle clear of the buttons, a gap check that needs real gaps
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert'; import { spawnSync as rawSpawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
// Windows: python is not python3, tools print UTF-8, and output has CRLF
const spawnSync = (c, a, o = {}) => {
  const r = rawSpawn(c === 'python3' && process.platform === 'win32' ? 'python' : c, a, { ...o, env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...(o.env || {}) } });
  for (const k of ['stdout', 'stderr']) if (typeof r[k] === 'string') r[k] = r[k].replace(/\r\n/g, '\n');
  return r;
};
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), tools = path.join(root, 'studio', 'tools');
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
// an empty facts table blocks a script that states something claim-like, not plain advice
const fb = fs.mkdtempSync(path.join(os.tmpdir(), 'nofacts-')); fs.mkdirSync(path.join(fb, 'brand'), { recursive: true }); fs.mkdirSync(path.join(fb, 'reels', 'r'), { recursive: true });
fs.writeFileSync(path.join(fb, 'brand', 'brand.json'), '{"name":"t"}'); fs.writeFileSync(path.join(fb, 'brand', 'facts.md'), '| Claim | Source | Cleared | Notes |\n|---|---|---|---|\n| | | | |\n');
const factsOf = (txt) => { fs.writeFileSync(path.join(fb, 'reels', 'r', 'script.txt'), txt); return spawnSync('python3', [path.join(tools, 'facts.py'), path.join(fb, 'reels', 'r'), 'check', '--scope', 'script'], { encoding: 'utf8' }).stdout; };
assert.match(factsOf('Write a short list first. Then give one person a timer.\n'), /NO-CLAIMS/, 'plain advice passes with an empty table');
assert.doesNotMatch(factsOf('Write a short list first. Then give one person a timer.\n'), /ERROR\s+NO-FACTS/);
assert.match(factsOf('Turn on an alert, like Sentry, that pings you.\n'), /ERROR\s+NO-FACTS/, 'a real name needs a cleared row');
assert.match(factsOf('Studies show a short list helps.\n'), /ERROR\s+NO-FACTS/, 'a claim phrase needs a cleared row');
assert.match(factsOf('Avoid these three mistakes.\n'), /ERROR\s+NUMBER-NOT-CLEARED/, 'a spoken number is still checked');
// a story with invented characters ("fiction": true in reel.json) names nobody real; studies and numbers are still checked
fs.writeFileSync(path.join(fb, 'reels', 'r', 'reel.json'), '{"fiction": true}');
assert.doesNotMatch(factsOf('Why can the little robot Mochi not sleep? Then Hikari hums.\n'), /ERROR\s+NO-FACTS/, 'an invented name in a fiction reel is not a claim');
assert.match(factsOf('Scientists say Mochi sleeps.\n'), /ERROR\s+NO-FACTS/, 'a claim phrase in a fiction reel is still checked');
assert.match(factsOf('Mochi counts three stars.\n'), /ERROR\s+NUMBER-NOT-CLEARED/, 'a spoken number in a fiction reel is still checked');
fs.rmSync(path.join(fb, 'reels', 'r', 'reel.json'));
assert.match(factsOf('Turn on an alert, like Sentry, that pings you.\n'), /ERROR\s+NO-FACTS/, 'without the flag a real name needs a cleared row');
// brand.json voice speed and voice are read (found ignored on the first one-line run)
const vb = fs.mkdtempSync(path.join(os.tmpdir(), 'vspeed-')); fs.mkdirSync(path.join(vb, 'brand'), { recursive: true }); fs.mkdirSync(path.join(vb, 'reels', 'r'), { recursive: true });
fs.writeFileSync(path.join(vb, 'brand', 'brand.json'), JSON.stringify({ name: 't', voice: { speed: 1.0, voice_id: 'abc123' } })); fs.writeFileSync(path.join(vb, 'reels', 'r', 'reel.json'), '{}');
r = py(`import kitcore; o = kitcore.voice_settings(${JSON.stringify(path.join(vb, 'reels', 'r'))}); print(o['speed'], o['voice_id'])`); assert.equal(r.stdout.trim(), '1 abc123', r.stderr);
// kit script --sync-plan: a cue that is no longer spoken is replaced, a payoff beat is added, the script is never touched
const sp = path.join(tmp, 'sp'); fs.mkdirSync(sp, { recursive: true });
fs.writeFileSync(path.join(sp, 'script.txt'), 'Avoid these mistakes today.\nThe third one hurts.\nFirst mistake: no agenda.\nSo write a short list first.\nSave this.\n');
fs.writeFileSync(path.join(sp, 'script-plan.json'), JSON.stringify({ viewer: 'v', promise: 'p', announced_count: null, beats: [{ id: 1, role: 'context', says: 'Avoid these mistakes today.', words: 9, cue: 'table' }, { id: 2, role: 'item', says: 'First mistake: no agenda.', words: 5, cue: ['agenda', 'clock'] }] }));
r = spawnSync('python3', [path.join(tools, 'scriptlint.py'), sp, '--sync-plan'], { encoding: 'utf8' });
assert.match(r.stdout, /cue \['table'\] is not spoken any more; now "avoid"/); assert.match(r.stdout, /no payoff beat: added one/);
const fixed = JSON.parse(fs.readFileSync(path.join(sp, 'script-plan.json'), 'utf8'));
assert.equal(fixed.beats[0].cue, 'avoid'); assert.deepEqual(fixed.beats.find((b) => b.id === 2).cue, ['agenda']); assert.ok(fixed.beats.some((b) => b.role === 'payoff'));
assert.match(fs.readFileSync(path.join(sp, 'script.txt'), 'utf8'), /^Avoid these mistakes today\./);
// red flags: risky kinds of line are warned about, with the safer wording; plain advice is not
const rf = (line) => spawnSync('python3', [path.join(tools, 'redflags.py'), line], { encoding: 'utf8' }).stdout;
assert.match(rf('Now his company is worth more than the biggest rival.'), /ranking/); assert.match(rf('Now his company is worth more than the biggest rival.'), /price-or-worth/);
assert.match(rf('He was the first company ever to do it.'), /first-or-only/); assert.match(rf('Ninety percent of people skip this.'), /round-stat/);
assert.match(rf('She famously said we ship fast.'), /quote/); assert.match(rf('Write a short list before anyone sits down.'), /0 hit/);
console.log('test-defaults: 44 checks passed');
