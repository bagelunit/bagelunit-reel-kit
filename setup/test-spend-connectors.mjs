#!/usr/bin/env node
// The connectors layer, no key, no network, temp folders: kit spend (the ledger: quote, spend, GO or ASK against the brand ceiling) and kit connectors
// (the stage map, a planned non-code shot against what is connected, spend against the ceiling).
//   node setup/test-spend-connectors.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KIT = path.join(REPO, 'studio', 'tools', 'kit.mjs');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'connectors-'));
// HOME is a temp folder, so the tools this computer really has connected (`claude mcp list`) never change the result
const env = { ...process.env, HOME: tmp, USERPROFILE: tmp, BAGELUNIT_SUGGEST_IGNORE_PATHS: '1', PATH: process.env.PATH.split(path.delimiter).filter((d) => !/blender/i.test(d)).join(path.delimiter) };
const kit = (cwd, ...a) => spawnSync(process.execPath, [KIT, ...a], { encoding: 'utf8', cwd, env });
const wj = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 2)); };

const brand = path.join(tmp, 'brand1');
wj(path.join(brand, 'brand', 'brand.json'), { slug: 'b', tools: { higgsfield: { budget_per_reel: 100 }, have: [] } });
const reel = path.join(brand, 'reels', 'r1');
wj(path.join(reel, 'reel.json'), { style: 'print' });
wj(path.join(reel, 'visual-plan.json'), { version: 1, style: 'print', shots: [{ id: '01', tool: 'code' }, { id: '02', tool: 'generated', asset: 'higgsfield clip' }] });

{ // spend
  let r = kit(reel, 'spend', '.', 'check', '--tool', 'higgsfield', '--credits', '40', '--anywhere');
  check(r.status === 0 && /^GO/.test(out(r)) && /fits/.test(out(r)), `spend check: 40 under a 100 ceiling is GO${r.status ? ': ' + out(r).slice(-300) : ''}`);
  r = kit(reel, 'spend', '.', 'add', '--tool', 'higgsfield', '--credits', '40', '--what', 'shot 02 clip', '--quote', '--anywhere');
  check(r.status === 0 && /a quote of 40/.test(out(r)), 'spend add --quote records a quote');
  r = kit(reel, 'spend', '.', 'add', '--tool', 'higgsfield', '--credits', '45', '--what', 'shot 02 clip', '--shot', '02', '--anywhere');
  check(r.status === 0, 'spend add records the real cost');
  r = kit(reel, 'spend', '.', 'check', '--tool', 'higgsfield', '--credits', '60', '--anywhere');
  check(r.status === 1 && /^ASK/.test(out(r)) && /55 left/.test(out(r)), `spend check: 60 with 55 left is ASK${r.status !== 1 ? ': ' + out(r) : ''}`);
  r = kit(reel, 'spend', '.', 'check', '--tool', 'runway', '--credits', '5', '--anywhere');
  check(r.status === 1 && /no ceiling/.test(out(r)), 'spend check: a tool with no ceiling is ASK');
  r = kit(reel, 'spend', '.', 'list', '--anywhere');
  check(/45 credits spent of 100/.test(out(r)) && !/quoted and not yet run/.test(out(r)), 'spend list: the quote is paired with its spend line');
  r = kit(reel, 'spend', '.', 'add', '--tool', 'higgsfield', '--anywhere');
  check(r.status !== 0 && /--credits/.test(out(r)), 'spend add without credits is refused');
}
{ // connectors
  let r = kit(reel, 'connectors', '.', '--json', '--anywhere');
  let j = JSON.parse(r.stdout);
  check(j.stages.length >= 8 && j.stages.some((s) => s.id === 'voice' && s.builtin), 'connectors lists every stage with the kit\'s own fallback');
  const p = j.reel.planned[0];
  check(p && p.shot === '02' && p.tool === 'generated' && p.connected === false && r.status === 1 && /NOT CONNECTED|none of/.test(r.stdout + JSON.stringify(j.problems)),
    'a planned generated shot with no connector is a problem (exit 1); the code shot is not listed');
  check(j.reel.money.higgsfield.spent === 45 && j.reel.money.higgsfield.ceiling === 100, 'connectors shows the spend against the ceiling');
  wj(path.join(brand, 'brand', 'brand.json'), { slug: 'b', tools: { have: ['higgsfield'], higgsfield: { budget_per_reel: 40 } } });
  r = kit(reel, 'connectors', '.', '--anywhere');
  check(r.status === 1 && /passes this reel's ceiling of 40/.test(out(r)) && !/NOT CONNECTED/.test(out(r)), 'a declared connector clears the shot, and spend over the ceiling is a problem');
  wj(path.join(brand, 'brand', 'brand.json'), { slug: 'b', tools: { have: ['higgsfield'], higgsfield: { budget_per_reel: 500 } } });
  r = kit(reel, 'connectors', '.', '--anywhere');
  check(r.status === 0 && /connectors: ok/.test(out(r)), 'connected and under the ceiling: ok');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall connector and spend checks passed');
process.exit(failures ? 1 : 0);
