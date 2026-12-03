#!/usr/bin/env node
// The feedback loop (studio/tools/learn.py), no key, no network, temp brand folders with made-up reels so the answer is known:
//  (a) 5 posted reels: "too few to conclude", no pattern claimed, a "missing folder" reel is named, the file is still written
//  (b) 12 reels where a longer first sentence means a higher skip rate (and nothing else varies): a pattern on that, nothing invented,
//      "never varied" lists the always-yes number-in-hook, one style only; best and weakest hooks are quoted as written
//  (c) --no-write writes nothing; refuses outside a brand folder and with no insights.csv
//   node setup/test-learn.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEARN = path.join(REPO, 'studio', 'tools', 'learn.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const learn = (cwd, ...a) => spawnSync(PY, [LEARN, ...a], { encoding: 'utf8', cwd });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-'));

function brandWith(name, n, { phantom = 0 } = {}) {
  const b = path.join(tmp, name);
  fs.mkdirSync(path.join(b, 'brand'), { recursive: true });
  fs.writeFileSync(path.join(b, 'brand', 'brand.json'), '{"slug":"t"}');
  const rows = ['reel,date,views,avg_watch_time_s,skip_rate,shares,saves'];
  for (let i = 0; i < n; i++) {
    const words = 6 + i * 2;                                   // first sentence length grows with i
    const d = path.join(b, 'reels', `r${i}`);
    fs.mkdirSync(path.join(d, 'build'), { recursive: true });
    fs.writeFileSync(path.join(d, 'reel.json'), '{"style":"print"}');
    fs.writeFileSync(path.join(d, 'script.txt'), Array.from({ length: words }, (_, k) => (k === 0 ? '5' : 'word')).join(' ') + '. Then the rest of it here.\n');
    fs.writeFileSync(path.join(d, 'build', 'measure.json'), JSON.stringify({ duration_s: 30, words_per_s: 2.5 }));
    rows.push(`r${i},2026-11-${10 + i},${1000 + (i % 3) * 100},${20 - i},${30 + i * 4}%,${5 + i},${9}`);
  }
  for (let i = 0; i < phantom; i++) rows.push(`ghost${i},2026-12-0${i + 1},900,10,50%,1,1`);
  fs.writeFileSync(path.join(b, 'brand', 'insights.csv'), rows.join('\n') + '\n');
  return b;
}

{ // (a)
  const b = brandWith('a', 5, { phantom: 1 });
  const r = learn(b);
  const md = fs.readFileSync(path.join(b, 'brand', 'learnings.md'), 'utf8');
  check(r.status === 0 && /Too few to conclude/.test(md) && /2 more to go/.test(md) && !/## Patterns/.test(md), `(a) 6 rows with numbers (one has no folder): too few to conclude${r.status ? ': ' + out(r).slice(-300) : ''}`);
  check(/ghost0/.test(md), '(a) a row with no reel folder is named');
  check(fs.existsSync(path.join(b, 'brand', 'learnings.json')), '(a) learnings.json is written too');
}
{ // (b)
  const b = brandWith('b', 12);
  const r = learn(b, '--json');
  const j = JSON.parse(r.stdout);
  check(j.enough && j.with_numbers === 12, '(b) 12 reels are enough');
  const p = j.patterns.find((x) => x.feature === 'first_sentence_words' && x.outcome === 'skip');
  check(p && p.rho > 0.9 && /worse when words in the first sentence is higher/.test(p.text), `(b) the planted pattern is found: ${p ? p.text : 'none'}`);
  check(!j.patterns.some((x) => x.feature === 'words_per_s' || x.feature === 'duration_s'), '(b) a number that never varies claims nothing');
  check(j.untried.some((u) => /a number in the first sentence/.test(u)) && j.untried.some((u) => /one style/.test(u)), '(b) never-varied choices become experiments');
  check(j.best_hooks && j.best_hooks.length === 3 && j.weakest_hooks.length === 3 && /^5 word/.test(j.best_hooks[0].hook), '(b) best and weakest hooks are quoted as written');
  const md = fs.readFileSync(path.join(b, 'brand', 'learnings.md'), 'utf8');
  check(/never a rule and never a cause/.test(md) && /## Patterns/.test(md), '(b) the file says a pattern is a hint, not a cause');
}
{ // (c)
  const b = brandWith('c', 9);
  const before = fs.existsSync(path.join(b, 'brand', 'learnings.md'));
  learn(b, '--no-write');
  check(!before && !fs.existsSync(path.join(b, 'brand', 'learnings.md')), '(c) --no-write writes nothing');
  const bare = path.join(tmp, 'bare'); fs.mkdirSync(bare);
  const r1 = learn(bare);
  check(r1.status !== 0 && /brand folder/.test(out(r1)), '(c) refuses outside a brand folder');
  const nb = path.join(tmp, 'nocsv'); fs.mkdirSync(path.join(nb, 'brand'), { recursive: true }); fs.writeFileSync(path.join(nb, 'brand', 'brand.json'), '{}');
  const r2 = learn(nb);
  check(r2.status !== 0 && /insights\.csv/.test(out(r2)), '(c) refuses with no insights.csv');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall learn checks passed');
process.exit(failures ? 1 : 0);
