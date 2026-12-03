#!/usr/bin/env node
// The style recommender (studio/tools/stylepick.py), no key, no network, temp folders: known topics go to the right styles; a no-face constant-motion reel drops
// styles that need a face or cannot stay in motion; a brand's own style list is the only pool; the brand's own numbers nudge; a style the owner already chose is
// kept and only noted; the fit data covers every registered style; `kit start --topic` picks the style and --style still wins.
//   node setup/test-stylepick.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PICK = path.join(REPO, 'studio', 'tools', 'stylepick.py');
const KIT = path.join(REPO, 'studio', 'tools', 'kit.mjs');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));
const pick = (...a) => { const r = spawnSync(PY, [PICK, ...a, '--json'], { encoding: 'utf8' }); try { return JSON.parse(r.stdout); } catch { fail('no json: ' + (r.stderr || r.stdout).slice(-300)); return { picks: [], dropped: [] }; } };
const top = (t, ...a) => pick('--topic', t, ...a).picks.map((p) => p.id);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stylepick-'));

{ // the registry covers every style
  const reg = JSON.parse(fs.readFileSync(path.join(REPO, 'studio', 'styles', 'STYLES.json'), 'utf8')).styles;
  const missing = reg.filter((s) => !s.fit || !s.fit.domains || !Object.keys(s.fit.domains).length || !s.fit.energy || !s.fit.presenter || !s.fit.best_for).map((s) => s.id);
  check(!missing.length, `every one of the ${reg.length} styles has a complete fit block${missing.length ? ': missing ' + missing.join(', ') : ''}`);
}
{ // topics
  check(top('why muscles grow when you lift heavy, the science of strength')[0] === 'inked-body', 'strength science -> inked-body');
  check(top('survival rules if you wake up in the woods, never move')[0] === 'icon-signal', 'survival rules -> icon-signal');
  check(top('a bedtime story about a sleepy bear')[0] === 'bedtime-story', 'a bedtime story -> bedtime-story');
  check(top('a city growing from a fort to a skyscraper skyline over centuries')[0] === 'skyline-rush', 'a growing city -> skyline-rush');
  check(top('how a startup founder built a tech empire')[0] === 'origin-story', 'a founder story -> origin-story');
  check(['deep-zoom', 'clean-shapes'].includes(top('why the universe is made of atoms, from an ice crystal down to quarks')[0]), 'atoms and scale -> deep-zoom or clean-shapes');
  const h = top('how the Roman empire fell, a story in three battles');
  check(h.slice(0, 3).every((id) => ['doodle-world', 'mini-chronicle', 'brush-strokes'].includes(id)), `Roman history -> a history style (got ${h.slice(0, 3)})`);
}
{ // a reel: steps and tips, no face, constant motion
  const d = path.join(tmp, 'brand', 'reels', 'r');
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'brand', 'brand.json'), JSON.stringify({ name: 'b', host: { type: 'none', enabled: false } }));
  fs.writeFileSync(path.join(d, 'reel.json'), JSON.stringify({ style: 'bedtime-story', presenter: false, motion: 'constant' }));
  fs.writeFileSync(path.join(d, 'script.txt'), 'Avoid these three automation mistakes. Mistake one: automating a mess. Mistake two: no alarm. Mistake three: building everything at once. Add one alert so your workflow tells you.');
  const j = pick(d);
  check(j.picks[0].id === 'print' && j.shapes.includes('steps'), `no-face steps reel -> print, shape steps (got ${j.picks[0].id})`);
  check(j.dropped.some((x) => x.id === 'talking') && j.dropped.some((x) => x.id === 'bedtime-story' && /never be still/.test(x.dropped)), 'talking (needs a face) and calm styles (cannot stay in motion) are dropped');
  const r = spawnSync(PY, [PICK, d], { encoding: 'utf8' });
  check(/note: reel.json already uses "bedtime-story"/.test(r.stdout) && /owner chose it/.test(r.stdout), 'a style already in reel.json is kept and only noted');
  // the brand's own pool
  fs.writeFileSync(path.join(tmp, 'brand', 'brand.json'), JSON.stringify({ name: 'b', host: { type: 'none' }, styles: ['marker-board', 'clean-shapes'] }));
  const p2 = pick(d).picks.map((x) => x.id);
  check(p2.length <= 2 && p2.every((x) => ['marker-board', 'clean-shapes'].includes(x)), `the brand's style list is the only pool (got ${p2})`);
  // learned numbers
  fs.writeFileSync(path.join(tmp, 'brand', 'brand.json'), JSON.stringify({ name: 'b', host: { type: 'none' } }));
  const base = pick(d).picks.find((x) => x.id === 'marker-board').score;
  fs.writeFileSync(path.join(tmp, 'brand', 'learnings.json'), JSON.stringify({ enough: true, patterns: [{ kind: 'style', best: 'marker-board', worst: 'print' }] }));
  const lr = pick(d);
  check(lr.picks.find((x) => x.id === 'marker-board').score > base, "a style that beat the brand's median gets a nudge");
}
{ // kit start
  const b = path.join(tmp, 'b2'); fs.mkdirSync(b, { recursive: true });
  const a = spawnSync(process.execPath, [KIT, 'start', path.join(b, 'r1'), '--topic', 'why muscles grow when you lift heavy', '--anywhere'], { encoding: 'utf8' });
  check(/^style: inked-body/m.test(a.stdout) && JSON.parse(fs.readFileSync(path.join(b, 'r1', 'reel.json'), 'utf8')).style === 'inked-body', 'kit start --topic picks the style and says why');
  const c = spawnSync(process.execPath, [KIT, 'start', path.join(b, 'r2'), '--topic', 'why muscles grow', '--style', 'print', '--anywhere'], { encoding: 'utf8' });
  check(JSON.parse(fs.readFileSync(path.join(b, 'r2', 'reel.json'), 'utf8')).style === 'print', '--style always wins over the pick');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall stylepick checks passed');
process.exit(failures ? 1 : 0);
