#!/usr/bin/env node
// The sound plan (studio/tools/soundplan.py), no key, no network, no ffmpeg, in temp folders:
//  (a) lines "name @word [gain]" and "name @cut" become cues on the right word times and the right shot;
//  (b) "word#2", object cues, notes without "@" (counted, never cues), and a word spoken in another shot (ERROR);
//  (c) an unknown name, a gain above 0, a malformed line: ERRORs, exit 1, and build/sfx.plan.json is written empty;
//  (d) WARNs: no cue in the first 1.5 s, two big hits under 4 s apart, two cues under 0.3 s, a long shot with no cue, a riser with nothing after;
//  (e) merged_cues: a planned cue replaces an automatic one within 0.2 s and leaves the others; no plan file = the engine's cues as they are.
//   node setup/test-soundplan.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = path.join(REPO, 'studio', 'tools', 'soundplan.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const run = (...a) => spawnSync(PY, [TOOL, ...a], { encoding: 'utf8' });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'soundplan-'));

const text = 'Five mistakes block your first ten thousand views. Stop making the first mistake and the second one will follow you home tonight okay';
const words = text.split(' ').map((w, i) => ({ w, s: +(i * 0.5).toFixed(2), e: +(i * 0.5 + 0.4).toFixed(2) }));
const reel = (name, shots, sfx) => {
  const d = path.join(tmp, name);
  fs.mkdirSync(path.join(d, 'build'), { recursive: true });
  fs.writeFileSync(path.join(d, 'reel.json'), '{"style":"print"}\n');
  fs.writeFileSync(path.join(d, 'build', 'words.json'), JSON.stringify(words));
  fs.writeFileSync(path.join(d, 'visual-plan.json'), JSON.stringify({ version: 1, style: 'print', shots }));
  if (sfx) fs.writeFileSync(path.join(d, 'build', 'sfx.json'), JSON.stringify(sfx));
  return d;
};
const n = words.length;
const two = (a, b) => [{ id: '01-hook', words: [0, 8], sound: a }, { id: '02-rest', words: [9, n - 1], sound: b }];
const cues = (d) => JSON.parse(fs.readFileSync(path.join(d, 'build', 'sfx.plan.json'), 'utf8'));

{ // (a)
  const d = reel('a', two(['whoosh @cut', 'pop @ten -3', 'a low drone under the hook'], ['stamp @second']));
  const r = run(d);
  const c = cues(d);
  check(r.status === 0, `(a) PASS exits 0${r.status ? ': ' + out(r).slice(-500) : ''}`);
  const ten = words.findIndex((w) => w.w === 'ten') * 0.5;
  check(c.length === 3 && c[0].name === 'whoosh' && c[0].t === 0 && c[0].word === '(cut)', '(a) @cut lands on the shot start');
  check(c.some((x) => x.name === 'pop' && x.t === ten && x.gain === -3 && x.shot === '01-hook'), '(a) pop sits on the start of "ten" with -3 dB');
  check(c.some((x) => x.name === 'stamp' && x.shot === '02-rest' && x.word === 'second'), '(a) stamp sits on "second" in shot 2');
  check(/1 note\(s\) not turned into cues/.test(out(r)), '(a) a line with no @ is counted as a note');
  check(JSON.parse(fs.readFileSync(path.join(d, 'build', 'soundplan.json'), 'utf8')).plan_sha256.length === 64, '(a) soundplan.json records the plan hash');
}
{ // (b)
  const d = reel('b', two([{ name: 'pop', at: 'first' }, 'tick @mistakes'], ['click @the#2']));
  const r = run(d);
  check(r.status === 0, `(b) object cue and #2 resolve${r.status ? ': ' + out(r).slice(-500) : ''}`);
  const d2 = reel('b2', two(['pop @tonight'], ['pop @ten']));
  const r2 = run(d2);
  check(r2.status === 1 && /"tonight" is not spoken/.test(out(r2)) && /"ten" is not spoken/.test(out(r2)), '(b) a word spoken in the other shot is an ERROR');
}
{ // (c)
  const d = reel('c', two(['bonk @ten', 'pop @ten +6', 'pop ten'], ['pop @second 4']));
  const r = run(d);
  check(r.status === 1 && /"bonk" is not a sound/.test(out(r)) && /gain 4/.test(out(r)) && /does not read as/.test(out(r)), `(c) unknown name, gain over 0 and a malformed line are ERRORs`);
  check(cues(d).length === 0, '(c) a failing plan writes an empty sfx.plan.json');
}
{ // (d)
  const d = reel('d', two(['riser @ten', 'stamp @views'], ['stamp @first']));
  const r = run(d);
  const o = out(r);
  check(/no planned cue in the first 1\.5 s/.test(o), '(d) WARN hook has no early cue');
  check(/less than 4 s after the last big hit/.test(o), '(d) WARN two big hits under 4 s');
  const d2 = reel('d2', two(['pop @first', 'tick @first'], []));
  const o2 = out(run(d2));
  check(/apart: the mixer keeps one/.test(o2) && /02-rest runs .* with no planned cue/.test(o2), '(d) WARN cues under 0.3 s apart and a long shot with none');
  const d3 = reel('d3', two(['riser @first'], ['pop @second']));
  check(/riser at .* has no hit within 3 s/.test(out(run(d3))), '(d) WARN a riser with nothing after it');
}
{ // (e)
  const auto = [{ t: 0.05, name: 'whoosh', gain: 0 }, { t: 2.0, name: 'pop', gain: -2 }];
  const d = reel('e', two(['pop @Five'], []), auto);
  run(d);
  const py = `import sys; sys.path.insert(0, ${JSON.stringify(path.join(REPO, 'studio', 'tools'))}); import soundplan, json; print(json.dumps(soundplan.merged_cues(${JSON.stringify(d)})))`;
  const m = JSON.parse(spawnSync(PY, ['-c', py], { encoding: 'utf8' }).stdout);
  check(m.length === 2 && m[0].name === 'pop' && m[1].t === 2, '(e) a planned cue within 0.2 s replaces the automatic one, the other stays');
  fs.rmSync(path.join(d, 'build', 'sfx.plan.json'));
  const m2 = JSON.parse(spawnSync(PY, ['-c', py], { encoding: 'utf8' }).stdout);
  check(m2.length === 2 && m2[0].name === 'whoosh', '(e) no plan file: the engine\'s cues as they are');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall soundplan checks passed');
process.exit(failures ? 1 : 0);
